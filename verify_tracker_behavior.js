const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const vm = require('vm');
const zlib = require('zlib');

const backend = fs.readFileSync('tracker-backend.gs.txt', 'utf8');
assert.notEqual(backend.indexOf('// TRACKER GANTT'), -1, 'Workspace Tracker backend section is missing.');
const initDatabaseSource = backend.slice(
  backend.indexOf('function initDatabase()'),
  backend.indexOf('function protectAttendanceSheet_')
);
assert(!initDatabaseSource.includes('name: TAB.SCHEDULE'), 'initDatabase must not create a Schedule sheet.');
assert(
  initDatabaseSource.includes('ensureStudentScheduleColumn_(ss.getSheetByName(TAB.STUDENTS))'),
  'initDatabase must create the inline schedule column in the student sheet.'
);
assert(initDatabaseSource.includes('migrateLegacyScheduleData_(ss)'), 'Existing Schedule data must be migrated.');

let actorName = 'An';
let task;
let lockDepth = 0;
let maximumLockDepth = 0;
let lockCount = 0;
let lastHtml = '';
let hmacCallCount = 0;
const scriptCache = new Map();
const scriptProperties = new Map();
const writes = [];
function makeMockBlob(value) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value || []);
  return {
    getBytes: () => Array.from(bytes),
    getDataAsString: () => bytes.toString('utf8')
  };
}
const taskSheet = {
  getRange(row, column, _numRows, numColumns) {
    return {
      setValue(value) {
        writes.push({ row, column, value });
        if (column === 23) task.completionSubmissions = JSON.parse(value);
        if (column === 9) task.status = value;
      },
      setValues(values) {
        writes.push({ row, column, values });
      },
      clearContent() {
        writes.push({ row, column, numColumns, clear: true });
      }
    };
  }
};

const context = {
  console,
  Logger: { log() {} },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256' },
    getUuid: () => '01234567-89ab-cdef-0123-456789abcdef',
    computeDigest(algorithm, value) {
      return Array.from(crypto.createHash(algorithm).update(value).digest());
    },
    computeHmacSha256Signature(value, key) {
      hmacCallCount++;
      assert.strictEqual(typeof value, 'string', 'HMAC iterations must pass the digest as a supported string input.');
      return Array.from(crypto.createHmac('sha256', key).update(value).digest());
    },
    base64Encode(value) {
      return Buffer.from(value).toString('base64');
    },
    base64Decode(value) {
      return Array.from(Buffer.from(value, 'base64'));
    },
    newBlob(value) {
      return makeMockBlob(value);
    },
    gzip(blob) {
      return makeMockBlob(zlib.gzipSync(Buffer.from(blob.getBytes())));
    },
    ungzip(blob) {
      return makeMockBlob(zlib.gunzipSync(Buffer.from(blob.getBytes())));
    },
    formatDate(date, _timezone, format) {
      if (format === 'yyyy-MM-dd') return date.toISOString().slice(0, 10);
      return '12:00';
    }
  },
  LockService: {
    getScriptLock() {
      return {
        waitLock() {
          assert.strictEqual(lockDepth, 0, 'ScriptLock was acquired recursively.');
          lockDepth++;
          lockCount++;
          maximumLockDepth = Math.max(maximumLockDepth, lockDepth);
        },
        releaseLock() {
          lockDepth--;
        }
      };
    }
  },
  CacheService: {
    getScriptCache() {
      return {
        get: key => scriptCache.get(key) || null,
        put: (key, value) => scriptCache.set(key, value),
        remove: key => scriptCache.delete(key)
      };
    }
  },
  PropertiesService: {
    getScriptProperties() {
      return {
        getProperty: key => scriptProperties.get(key) || null,
        getProperties: () => Object.fromEntries(scriptProperties),
        setProperty: (key, value) => scriptProperties.set(key, value),
        deleteProperty: key => scriptProperties.delete(key)
      };
    }
  },
  HtmlService: {
    createHtmlOutput(html) {
      lastHtml = html;
      return { setXFrameOptionsMode() { return this; } };
    },
    XFrameOptionsMode: { ALLOWALL: 'allowall' }
  },
  ContentService: {
    MimeType: { JSON: 'json', JAVASCRIPT: 'javascript' },
    createTextOutput(text) {
      return {
        text,
        setMimeType(mimeType) {
          this.mimeType = mimeType;
          return this;
        }
      };
    }
  },
  SpreadsheetApp: {
    getActiveSpreadsheet: () => ({ getSpreadsheetTimeZone: () => 'GMT' }),
    openById: () => ({ getSpreadsheetTimeZone: () => 'GMT', getSheetByName: () => null })
  },
  Session: { getScriptTimeZone: () => 'GMT' },
  getSpreadsheet: () => ({ getSpreadsheetTimeZone: () => 'GMT' })
};
vm.createContext(context);
vm.runInContext(backend, context, { filename: 'tracker-backend.gs.txt' });
const baseRequireSheet = context.requireSheet_;

const issueTrackerSession = context.issueTrackerSession_;
context.issueTrackerSession_ = () => 'test-token';
let directorStoredPassword = 'new-secret';
const configSheet = {
  getDataRange() {
    return {
      getValues() {
        return [
          ['Cấp Độ', 'Mật Khẩu Quản Lý'],
          ['directorPassword', directorStoredPassword]
        ];
      }
    };
  },
  getRange(row, column) {
    return {
      setValue(value) {
        assert.strictEqual(row, 2);
        assert.strictEqual(column, 2);
        directorStoredPassword = value;
      }
    };
  },
  appendRow(row) {
    directorStoredPassword = row[1];
  }
};
context.requireSheet_ = () => configSheet;
context.readConfig = () => ({ directorPassword: directorStoredPassword || '123456' });
assert.strictEqual(
  context.verifyLogin_('director', '123456').status,
  'error',
  'The default director password must not bypass a configured password.'
);
directorStoredPassword = context.hashPassword_('new-secret');
assert.strictEqual(
  context.verifyLogin_('director', 'new-secret').status,
  'success',
  'Existing hashed passwords must continue to work.'
);
assert.strictEqual(directorStoredPassword, 'new-secret', 'A successful login must migrate an existing hash to plain text.');
assert.strictEqual(
  context.verifyLogin_('director', 'new-secret').status,
  'success',
  'Plain-text passwords must continue to authenticate.'
);
const hmacCallsBeforeCachedLogin = hmacCallCount;
assert.strictEqual(
  context.verifyLogin_('director', 'new-secret').status,
  'success',
  'A recently verified password must continue to authenticate from the short-lived login cache.'
);
assert(
  hmacCallCount - hmacCallsBeforeCachedLogin < 10,
  'A cached valid login must avoid repeating the full password-hash iteration loop.'
);
directorStoredPassword = '';
assert.strictEqual(
  context.verifyLogin_('director', '123456').status,
  'success',
  'The first-run default must remain available when no director password is configured.'
);
assert.strictEqual(
  context.verifyLogin_('director', '123456').mustChangePassword,
  false,
  'First-run director credentials must not force a password-change redirect.'
);
let teacherPassword = '';
let configuredTrackerManager = '';
const teacherSheet = {
  getRange(row, column) {
    assert.strictEqual(row, 2);
    assert.strictEqual(column, 2);
    return {
      getDisplayValue: () => teacherPassword,
      setValue: value => { teacherPassword = value; }
    };
  }
};
const managerConfigSheet = {
  getDataRange() {
    return {
      getValues: () => [
        ['Cấu hình', 'Giá trị'],
        ['trackerManager', configuredTrackerManager]
      ]
    };
  }
};
teacherPassword = context.hashPassword_('123456');
context.requireSheet_ = name => {
  if (name === 'TroGiang') return teacherSheet;
  if (name === 'CauHinh') return managerConfigSheet;
  throw new Error(`Unexpected sheet: ${name}`);
};
context.findRowByTeacherName = (_sheet, name) => name === 'An' ? 2 : null;
const teacherIdentity = context.verifyLogin_('An', '123456');
assert.strictEqual(teacherIdentity.status, 'success');
assert.strictEqual(teacherIdentity.role, 'teacher', 'Regular teacher accounts must keep the teacher role.');
assert.strictEqual(
  teacherIdentity.mustChangePassword,
  false,
  'Teacher accounts using the default password must not require a password-change redirect.'
);
assert.strictEqual(teacherPassword, '123456', 'Existing teacher hashes must migrate to plain text on successful login.');
configuredTrackerManager = 'An';
assert.strictEqual(
  context.verifyLogin_('An', '123456').role,
  'manager',
  'The configured manager must receive the manager role at login so manager-only sections are accessible.'
);

const protectionCalls = [];
const attendanceProtection = {
  getDescription: () => 'TVG: chỉ cập nhật điểm danh qua ứng dụng',
  setDescription: value => protectionCalls.push(['description', value]),
  setWarningOnly: value => protectionCalls.push(['warningOnly', value]),
  getEditors: () => ['editor@example.com'],
  removeEditors: editors => protectionCalls.push(['removeEditors', editors]),
  canDomainEdit: () => true,
  setDomainEdit: value => protectionCalls.push(['domainEdit', value])
};
const protectedAttendanceSheet = {
  getProtections: type => {
    assert.strictEqual(type, 'SHEET');
    return [attendanceProtection];
  },
  protect: () => {
    throw new Error('An existing TVG attendance protection should be reused.');
  }
};
context.SpreadsheetApp.ProtectionType = { SHEET: 'SHEET' };
context.protectAttendanceSheet_(protectedAttendanceSheet);
assert(protectionCalls.some(([action, value]) => action === 'warningOnly' && value === false), 'Attendance protection must block edits, not only show a warning.');
assert(protectionCalls.some(([action]) => action === 'removeEditors'), 'Attendance protection must prevent direct edits by sheet editors.');
assert(protectionCalls.some(([action, value]) => action === 'domainEdit' && value === false), 'Attendance protection must disable inherited domain-wide editing.');

const appJs = fs.readFileSync('app.js', 'utf8');
const loginAsSource = appJs.match(/function loginAs\(role, name, fromSession = false\) \{[\s\S]*?\n    \}/);
assert(loginAsSource, 'Session restoration must keep the requested home route.');
function resolveLoginRoute(currentRoutePage, savedPage, role = 'director') {
  const elements = new Map();
  [
    'screen-login', 'app-container', 'user-info-text',
    'pwd-change-username-display', 'user-role-badge',
    'renumber-student-ids-button', 'admin-nav-buttons',
    'admin-tracker-link', 'teacher-class-name'
  ].forEach(id => elements.set(id, {
    innerText: '',
    className: '',
    href: '',
    classList: { add() {}, remove() {}, toggle() {} }
  }));
  const document = {
    body: { dataset: { appPage: currentRoutePage } },
    getElementById: id => elements.get(id) || null
  };
  const storedValues = { TV_GLOBAL_PAGE: savedPage };
  const sessionStorage = {
    getItem: key => storedValues[key] || null,
    setItem: (key, value) => { storedValues[key] = String(value); }
  };
  let resolvedPage = '';
  const loginAs = new Function(
    'document', 'sessionStorage', 'updateTrackerNavigation',
    'showUpcomingBirthdays', 'initializeNotificationCenter',
    'refreshActiveStudentView', 'loadTeacherTrackerTasks', 'showPage',
    'currentUserRole', 'currentUserName', 'teacherLoginSummaryPending',
    'teacherLoginSummaryTrackerReady', 'teacherTrackerLoadSucceeded',
    `${loginAsSource[0]}\nreturn loginAs;`
  )(
    document,
    sessionStorage,
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    page => { resolvedPage = page; },
    '',
    '',
    false,
    false,
    false
  );
  loginAs(role, role === 'teacher' ? 'Teacher' : 'Director', true);
  return resolvedPage;
}
assert.strictEqual(
  resolveLoginRoute('page-admin-master', 'page-director-list'),
  'page-admin-master',
  'Opening home must not return to the last saved subpage.'
);
assert.strictEqual(
  resolveLoginRoute('page-director-weekly-schedule', 'page-teacher-attendance'),
  'page-director-weekly-schedule',
  'A direct schedule route must override a stale saved route.'
);
assert.strictEqual(
  resolveLoginRoute('page-director-list', 'page-teacher-attendance', 'teacher'),
  'page-director-list',
  'The teacher schedule directory must override a stale saved attendance route.'
);
assert.strictEqual(
  resolveLoginRoute('page-admin-master', 'page-director-weekly-schedule', 'teacher'),
  'page-teacher-attendance',
  'Teacher home must return to the teacher attendance page, not the saved schedule.'
);
const teacherAttendanceHtml = fs.readFileSync('teacher-attendance.html', 'utf8');
const teacherScheduleLink = teacherAttendanceHtml.match(/<a href="assignments\.html" onclick="([^"]*)" class="teacher-attendance-action bg-amber-400/);
assert(teacherScheduleLink, 'The teacher schedule button must set its destination before navigating.');
let selectedScheduleRoute = '';
new Function('sessionStorage', teacherScheduleLink[1])({
  setItem: (key, value) => {
    assert.strictEqual(key, 'TV_GLOBAL_PAGE');
    selectedScheduleRoute = value;
  }
});
assert.strictEqual(selectedScheduleRoute, 'page-director-list');
const teacherHomeLink = teacherAttendanceHtml.match(/<a href="index\.html" onclick="([^"]*)" aria-label="Về trang chính/);
assert(teacherHomeLink, 'The teacher home logo must explicitly select the home route.');
let selectedHomeRoute = '';
new Function('sessionStorage', teacherHomeLink[1])({
  setItem: (key, value) => {
    assert.strictEqual(key, 'TV_GLOBAL_PAGE');
    selectedHomeRoute = value;
  }
});
assert.strictEqual(selectedHomeRoute, 'page-admin-master');
const homeBrandClickSource = appJs.match(/function handleHomeBrandClick\(event\) \{[\s\S]*?\n    \}/);
assert(homeBrandClickSource, 'The home brand must have an explicit home navigation handler.');
let homeNavigationPrevented = false;
let selectedBrandPage = '';
new Function(
  'event',
  'showPage',
  `${homeBrandClickSource[0]}\nreturn handleHomeBrandClick(event);`
)(
  { preventDefault() { homeNavigationPrevented = true; } },
  page => { selectedBrandPage = page; }
);
assert(homeNavigationPrevented, 'The home brand must not follow a stale browser route.');
assert.strictEqual(selectedBrandPage, 'page-admin-master', 'The home brand must select the director overview.');
const dateFormatterSource = appJs.match(/function formatDateInputValue\(value, includeYear = true\) \{[\s\S]*?\n    \}/);
assert(dateFormatterSource, 'Date input formatter must be present in app.js.');
const formatDateInputValue = new Function(`${dateFormatterSource[0]}\nreturn formatDateInputValue;`)();
assert.strictEqual(formatDateInputValue('12'), '12/', 'The day separator must appear without manually typing a slash.');
assert.strictEqual(formatDateInputValue('120'), '12/0');
assert.strictEqual(formatDateInputValue('1203'), '12/03/', 'The month separator must appear when the month is complete.');
assert.strictEqual(formatDateInputValue('12032026'), '12/03/2026');
assert.strictEqual(formatDateInputValue('1203', false), '12/03');

const displayDateSource = appJs.match(/function formatDisplayDate\(value\) \{[\s\S]*?\n    \}/);
assert(displayDateSource, 'Date display formatter must be present in app.js.');
const formatDisplayDate = new Function(`${displayDateSource[0]}\nreturn formatDisplayDate;`)();
assert.strictEqual(formatDisplayDate('2026-03-14'), '14/03/2026');
assert.strictEqual(formatDisplayDate('14.3.2026'), '14/03/2026');
assert.strictEqual(formatDisplayDate('14-03-2026'), '14/03/2026');
assert.strictEqual(formatDisplayDate(new Date(2026, 2, 14)), '14/03/2026');

const indexHtml = fs.readFileSync('index.html', 'utf8');
assert.match(indexHtml, /id="session-editor-day"[^>]*maxlength="2"/);
assert.match(indexHtml, /<span aria-hidden="true"[^>]*>\/<\/span>/, 'The attendance date separator must be present before entering digits.');
assert.match(indexHtml, /id="session-editor-month"[^>]*maxlength="2"/);
assert.match(indexHtml, /id="session-editor-date" type="hidden"/);
assert(
  appJs.includes("const canEditAttendanceDate = ['director', 'manager'].includes(currentUserRole);")
    && appJs.includes("document.getElementById(id).disabled = !canEditAttendanceDate;")
    && appJs.includes("const dateValue = canEditAttendanceDate ? dateInput.value.trim() : existingEntry.date;"),
  'Only directors and managers may edit attendance dates in the session details editor.'
);
const studentDatePages = [
  ['index.html', indexHtml],
  ...['profiles.html', 'assignments.html', 'attendance.html', 'daily-summary.html',
    'inactive-students.html', 'teachers.html', 'levels.html', 'teacher-attendance.html',
    'change-password.html'].map(fileName => [fileName, fs.readFileSync(fileName, 'utf8')])
];
for (const [fileName, html] of studentDatePages) {
  for (const id of ['add_dob', 'add_regDate', 'edit_dob', 'edit_regDate']) {
    assert.match(html, new RegExp(`id="${id}-day"`), `${fileName} must use a separated day field for ${id}.`);
    assert.match(html, new RegExp(`id="${id}-month"`), `${fileName} must use a separated month field for ${id}.`);
    assert.match(html, new RegExp(`id="${id}-year"`), `${fileName} must use a separated year field for ${id}.`);
    assert.match(html, new RegExp(`id="${id}" type="hidden"`), `${fileName} must keep the canonical ${id} value.`);
  }
}

const dateSetterSource = appJs.match(/function setStudentDateInputValue\(id, value\) \{[\s\S]*?\n    \}/);
const segmentedDateSetupSource = appJs.match(/function setupStudentDateInput\(id\) \{[\s\S]*?\n    \}/);
assert(dateSetterSource && segmentedDateSetupSource, 'Student date fields must support fixed separators.');
const dateInputs = new Map();
const createDateInput = maxLength => ({
  value: '',
  maxLength,
  listeners: {},
  addEventListener(type, handler) {
    this.listeners[type] = handler;
  },
  focus() {
    this.focused = true;
  }
});
['date', 'date-day', 'date-month', 'date-year'].forEach((id, index) => {
  dateInputs.set(id, createDateInput(index === 3 ? 4 : 2));
});
const studentDateHelpers = new Function(
  'document',
  'formatDateForInput',
  'setupDateInput',
  `${dateSetterSource[0]}\n${segmentedDateSetupSource[0]}\nreturn { setStudentDateInputValue, setupStudentDateInput };`
)(
  { getElementById: id => dateInputs.get(id) || null },
  value => String(value || ''),
  () => {}
);
studentDateHelpers.setStudentDateInputValue('date', '14/03/2026');
assert.strictEqual(dateInputs.get('date-day').value, '14');
assert.strictEqual(dateInputs.get('date-month').value, '03');
assert.strictEqual(dateInputs.get('date-year').value, '2026');
studentDateHelpers.setupStudentDateInput('date');
dateInputs.get('date-day').value = '31';
dateInputs.get('date-day').listeners.input();
assert.strictEqual(dateInputs.get('date-month').focused, true);
dateInputs.get('date-month').value = '12';
dateInputs.get('date-month').listeners.input();
dateInputs.get('date-year').value = '2026';
dateInputs.get('date-year').listeners.input();
assert.strictEqual(dateInputs.get('date').value, '31/12/2026');
const trackerHtml = fs.readFileSync('executive-tracker.html', 'utf8');
const trackerDateHelpersSource = trackerHtml.match(/const localDate = value => \{[\s\S]*?const requestTypeLabel = type =>/);
assert(trackerDateHelpersSource, 'Tracker date and time formatters must be present.');
const trackerDateHelpers = new Function(
  `${trackerDateHelpersSource[0].slice(0, trackerDateHelpersSource[0].lastIndexOf('const requestTypeLabel'))}return { dateInputToIso, dateLabel, dateTimeLabel, formatSlashDateInput, scheduleDateLabel, timeLabel };`
)();
assert.strictEqual(trackerDateHelpers.scheduleDateLabel('2026-11-16'), '16/11');
assert.strictEqual(trackerDateHelpers.dateLabel('16.11.2026'), '16/11/2026');
assert.strictEqual(trackerDateHelpers.dateTimeLabel(new Date(2026, 10, 16, 17, 5)), '16/11/2026 17:05');
assert.strictEqual(trackerDateHelpers.formatSlashDateInput('16112026'), '16/11/2026');
assert.strictEqual(trackerDateHelpers.formatSlashDateInput('16'), '16/');
assert.strictEqual(trackerDateHelpers.dateInputToIso('16/11/2026'), '2026-11-16');
assert.strictEqual(trackerDateHelpers.dateInputToIso('31/02/2026'), '');
for (const id of ['task-start', 'task-deadline', 'schedule-date']) {
  assert.match(trackerHtml, new RegExp(`id="${id}" type="text"[^>]*placeholder="dd/mm/yyyy"`));
}
assert.strictEqual(
  trackerDateHelpers.timeLabel('Sat Dec 30 1899 17:00:00 GMT+0706 (Giờ Đông Dương)'),
  '17:00',
  'Legacy Google Sheets time values must display as HH:mm.'
);

const originalRequestRequireSheet = context.requireSheet_;
const originalRequestGetSpreadsheet = context.getSpreadsheet;
const originalFormatDate = context.Utilities.formatDate;
const requestSheet = {
  getLastRow: () => 2,
  getRange: () => ({
    getValues: () => [[
      'request-1', 'An', 'LEAVE', '2026-11-16',
        vm.runInContext("new Date('1899-12-30T10:00:00Z')", context),
        vm.runInContext("new Date('1899-12-30T10:30:00Z')", context),
      'test', 'APPROVED', '', '', ''
    ]]
  })
};
context.requireSheet_ = name => {
  assert.strictEqual(name, 'TrackerRequests');
  return requestSheet;
};
context.getSpreadsheet = () => ({ getSpreadsheetTimeZone: () => 'Asia/Ho_Chi_Minh' });
context.Utilities.formatDate = (date, _timezone, format) => format === 'HH:mm'
  ? `${String((date.getUTCHours() + 7) % 24).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
  : originalFormatDate(date, _timezone, format);
const normalizedRequests = context.trackerRequestRecords_();
assert.strictEqual(normalizedRequests[0].startTime, '17:00');
assert.strictEqual(normalizedRequests[0].endTime, '17:30');
context.requireSheet_ = originalRequestRequireSheet;
context.getSpreadsheet = originalRequestGetSpreadsheet;
context.Utilities.formatDate = originalFormatDate;

const originalSessionSpreadsheet = context.getSpreadsheet;
context.getSpreadsheet = () => ({
  getSheetByName: () => ({})
});
const durableSessionToken = issueTrackerSession({ name: 'Giám Đốc', role: 'director' });
const durableSessionKey = context.trackerSessionPropertyKey_(durableSessionToken);
const durableSession = JSON.parse(scriptProperties.get(durableSessionKey));
assert(
  durableSession.expiresAt - Date.now() <= 7 * 24 * 60 * 60 * 1000
    && durableSession.expiresAt - Date.now() > 0,
  'Tracker sessions must have a seven-day persistent expiry.'
);
scriptCache.delete(`tracker:${durableSessionToken}`);
assert.strictEqual(
  context.trackerActor_(durableSessionToken).name,
  'Giám Đốc',
  'A valid session must be restored from ScriptProperties after its cache entry is removed.'
);
assert(scriptCache.has(`tracker:${durableSessionToken}`), 'Restored sessions must repopulate the acceleration cache.');
context.handleApiAction({ action: 'logout', token: durableSessionToken });
assert(!scriptProperties.has(durableSessionKey), 'Logout must delete the persistent session.');
assert(!scriptCache.has(`tracker:${durableSessionToken}`), 'Logout must delete the cached session.');
const expiredSessionToken = 'a'.repeat(64);
scriptProperties.set(context.trackerSessionPropertyKey_(expiredSessionToken), JSON.stringify({
  name: 'Giám Đốc',
  role: 'director',
  expiresAt: Date.now() - 1
}));
assert.throws(
  () => context.trackerActor_(expiredSessionToken),
  /hết hạn/,
  'Expired persistent sessions must be rejected.'
);
assert(
  !scriptProperties.has(context.trackerSessionPropertyKey_(expiredSessionToken)),
  'Expired persistent sessions must be cleaned up on access.'
);
const legacySessionToken = 'b'.repeat(64);
scriptCache.set(`tracker:${legacySessionToken}`, JSON.stringify({
  name: 'Giám Đốc',
  role: 'director',
  mustChangePassword: false
}));
assert.strictEqual(context.trackerActor_(legacySessionToken).name, 'Giám Đốc');
assert(
  JSON.parse(scriptProperties.get(context.trackerSessionPropertyKey_(legacySessionToken))).expiresAt > Date.now(),
  'Valid cache-only sessions from before deployment must migrate to persistent storage.'
);
context.revokeTrackerSession_(legacySessionToken);
context.getSpreadsheet = originalSessionSpreadsheet;
const passwordHash = context.hashPassword_('a-secure-test-password');
assert(context.verifyPassword_('a-secure-test-password', passwordHash));
assert(!context.verifyPassword_('wrong-password', passwordHash));
const originalRequireSheet = context.requireSheet_;
const originalReadTeachers = context.readTeachers;
let addedTeacherRow;
context.requireSheet_ = () => ({ appendRow: row => { addedTeacherRow = row; } });
context.readTeachers = () => [];
assert.strictEqual(context.addTeacher('Bình', 'plain-pass').status, 'success');
assert.strictEqual(
  Array.from(addedTeacherRow).join('|'),
  'Bình|plain-pass',
  'New teacher passwords must be stored as plain text.'
);
directorStoredPassword = 'new-secret';
context.requireSheet_ = () => configSheet;
assert.strictEqual(
  context.changePassword('director', 'new-secret', 'plain-pass-2').status,
  'success'
);
assert.strictEqual(directorStoredPassword, 'plain-pass-2', 'Changed passwords must be stored as plain text.');
context.requireSheet_ = originalRequireSheet;
context.readTeachers = originalReadTeachers;
directorStoredPassword = 'new-secret';

context.trackerActor_ = token => {
  if (token === 'forced-change') {
    return { name: 'An', role: 'teacher', mustChangePassword: true };
  }
  if (token !== 'valid-token') throw new Error('Phiên đăng nhập Tracker đã hết hạn.');
  return { name: 'An', role: 'teacher' };
};
assert.throws(
  () => context.handleApiAction({ action: 'updateStudentInfo', student: { id: 'HV001' } }),
  /hết hạn/,
  'Legacy write APIs must reject requests without an authenticated session.'
);
const queueOriginalDispatchApiAction = context.dispatchApiAction_;
context.dispatchApiAction_ = () => ({ status: 'success' });
assert.strictEqual(
  context.handleApiAction({ action: 'getData', token: 'forced-change' }).status,
  'success',
  'Existing teacher sessions must not be blocked by a stale password-change requirement.'
);
context.dispatchApiAction_ = queueOriginalDispatchApiAction;
const originalManagerStudentAccessCheck = context.trackerTeacherCanAccessStudent_;
context.trackerTeacherCanAccessStudent_ = () => true;
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(
    { name: 'An', role: 'teacher' },
    'updateStudentInfo',
    { student: { id: 'HV001', name: 'Changed', feeStatus: 'Đã đóng' } }
  ),
  'Teachers must be able to edit profile fields for assigned students.'
);
context.trackerTeacherCanAccessStudent_ = () => false;
assert.throws(
  () => context.authorizeLegacyApiAction_(
    { name: 'An', role: 'teacher' },
    'updateStudentInfo',
    { student: { id: 'HV999', name: 'Changed' } }
  ),
  /sửa thông tin học viên được phân công/,
  'Teachers must not edit profiles outside their assignment.'
);
context.trackerTeacherCanAccessStudent_ = () => true;
assert.throws(
  () => context.authorizeLegacyApiAction_(
    { name: 'An', role: 'teacher' },
    'updateStudentInfo',
    { student: { id: 'HV001', assistants: ['An', 'Other'] } }
  ),
  /sửa thông tin học viên được phân công/,
  'Teachers must not change assistant assignments through profile updates.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(
    { name: 'Manager', role: 'manager' },
    'updateStudentInfo',
    { student: { id: 'HV001', classType: 'Combo' } }
  ),
  'Managers must be able to update the class type of an assigned student.'
);
context.trackerTeacherCanAccessStudent_ = () => false;
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(
    { name: 'Manager', role: 'manager' },
    'updateStudentInfo',
    { student: { id: 'HV999', classType: 'Combo' } }
  ),
  'Managers must be able to update profiles for students outside their assignment.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(
    { name: 'Manager', role: 'manager' },
    'updateFeeStatus',
    { studentId: 'HV999' }
  ),
  'Managers must have the same fee-management permissions as the director.'
);
context.trackerTeacherCanAccessStudent_ = originalManagerStudentAccessCheck;
const originalTeacherAccessCheck = context.trackerTeacherCanAccessStudent_;
context.trackerTeacherCanAccessStudent_ = (_actor, studentId) => studentId === 'HV001';
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(
    { name: 'An', role: 'teacher' },
    'processPayment',
    { studentId: 'HV001' }
  ),
  'Assigned teachers must be allowed to process payment renewal.'
);
context.trackerTeacherCanAccessStudent_ = () => false;
assert.throws(
  () => context.authorizeLegacyApiAction_(
    { name: 'An', role: 'teacher' },
    'processPayment',
    { studentId: 'HV999' }
  ),
  /gia hạn học viên được phân công/,
  'Teachers must not renew students assigned to another teacher.'
);
context.trackerTeacherCanAccessStudent_ = originalTeacherAccessCheck;

const originalApiAddRequireSheet = context.requireSheet_;
const originalApiAddTrackerActor = context.trackerActor_;
assert.strictEqual(context.canAddStudent_({ role: 'director' }), true);
assert.strictEqual(context.canAddStudent_({ role: 'teacher' }), true);
assert.strictEqual(context.canAddStudent_({ role: 'manager' }), true);
assert.strictEqual(context.canAddStudent_({ role: 'viewer' }), false);
assert.strictEqual(context.canAddStudent_(null), false);
let createdStudentRow;
let createdAttendanceRow;
const apiStudentHeader = Array.from({ length: 13 }, (_value, index) => index ? `Column ${index + 1}` : 'ID');
const apiStudentRow = ['HV001', 'Existing student', '', '', 'L1', '', '', '', '', '', '', '', 'An'];
const apiStudentRows = [apiStudentHeader, apiStudentRow];
const apiAddStudentSheet = {
  getLastColumn: () => 13,
  getMaxColumns: () => 26,
  getLastRow: () => apiStudentRows.length,
  getDataRange: () => ({ getValues: () => apiStudentRows.map(row => row.slice()) }),
  getRange: (row, column, numRows, numColumns) => ({
    getValues: () => apiStudentRows.slice(row - 1, row - 1 + (numRows || 1))
      .map(values => values.slice(column - 1, column - 1 + (numColumns || 1))),
    setValue(value) { apiStudentHeader[column - 1] = value; }
  }),
  appendRow(row) {
    createdStudentRow = row;
    apiStudentRows.push(row.slice());
  }
};
const apiInactiveHeader = Array.from({ length: 14 }, (_value, index) => index ? `Column ${index + 1}` : 'ID');
const apiAddInactiveSheet = {
  getLastColumn: () => 14,
  getMaxColumns: () => 26,
  getDataRange: () => ({ getValues: () => [apiInactiveHeader] }),
  getRange: (row, column, numRows, numColumns) => ({
    getValues: () => [apiInactiveHeader].slice(row - 1, row - 1 + (numRows || 1))
      .map(values => values.slice(column - 1, column - 1 + (numColumns || 1))),
    setValue(value) { apiInactiveHeader[column - 1] = value; }
  })
};
const apiAddAttendanceSheet = {
  getDataRange: () => ({ getValues: () => [['ID']] }),
  appendRow(row) { createdAttendanceRow = row; }
};
context.requireSheet_ = name => ({
  ThongTinHocSinh: apiAddStudentSheet,
  HocVienNghiHoc: apiAddInactiveSheet,
  DiemDanh: apiAddAttendanceSheet
}[name]);
context.trackerActor_ = token => {
  if (token === 'valid-token') return { name: 'An', role: 'teacher' };
  if (token === 'manager-token') return { name: 'Manager', role: 'manager' };
  if (token === 'director-token') return { name: 'Giám Đốc', role: 'director' };
  throw new Error('Phiên đăng nhập Tracker đã hết hạn.');
};
const addedStudentApiResult = context.handleApiAction({
  action: 'addStudent',
  token: 'valid-token',
  student: {
    id: 'HV900', name: 'Học viên kiểm tra', dob: '10/05/2018', regDate: '12/08/2026',
    level: 'Little Fox L1', classType: 'Combo', assistants: ['Người khác']
  }
});
assert.strictEqual(addedStudentApiResult.status, 'success', 'Teachers must be allowed to add students through the API.');
assert.strictEqual(addedStudentApiResult.studentId, 'HV002', 'Student IDs must be assigned sequentially by the backend, ignoring client IDs.');
assert.strictEqual(createdStudentRow[0], 'HV002');
assert.strictEqual(Object.prototype.toString.call(createdStudentRow[2]), '[object Date]', 'New student birth dates must be written as Date values.');
assert.strictEqual(createdStudentRow[2].getFullYear(), 2018);
assert.strictEqual(createdStudentRow[2].getMonth(), 4);
assert.strictEqual(createdStudentRow[2].getDate(), 10);
assert.strictEqual(Object.prototype.toString.call(createdStudentRow[5]), '[object Date]', 'New student registration dates must be written as Date values.');
assert.strictEqual(createdStudentRow[5].getFullYear(), 2026);
assert.strictEqual(createdStudentRow[5].getMonth(), 7);
assert.strictEqual(createdStudentRow[5].getDate(), 12);
assert.strictEqual(createdStudentRow[4], 'Little Fox L1');
assert.strictEqual(createdStudentRow[13], 'Combo', 'The academic level and class type must be stored separately.');
assert.strictEqual(createdStudentRow[12], 'An', 'A teacher-created student must be assigned to that teacher, ignoring client-supplied assistants.');
assert.strictEqual(createdAttendanceRow[0], 'HV002', 'Adding a student through the API must create its attendance row.');
const addedManagerStudent = context.handleApiAction({
  action: 'addStudent',
  token: 'manager-token',
  student: { id: 'HV900', name: 'Học viên của Manager', classType: 'Full', assistants: ['An'] }
});
assert.strictEqual(addedManagerStudent.status, 'success', 'Managers must be allowed to add students.');
assert.strictEqual(addedManagerStudent.studentId, 'HV003');
assert.strictEqual(createdStudentRow[12], 'An', 'Managers must retain the director’s ability to choose student assistants.');
assert.strictEqual(createdStudentRow[13], 'Full');
const addedDirectorStudent = context.handleApiAction({
  action: 'addStudent',
  token: 'director-token',
  student: { id: 'HV900', name: 'Học viên của Giám đốc', classType: 'Thường', assistants: ['An', 'Manager'] }
});
assert.strictEqual(addedDirectorStudent.status, 'success', 'Directors must be allowed to add students.');
assert.strictEqual(addedDirectorStudent.studentId, 'HV004');
assert.strictEqual(createdStudentRow[12], 'An, Manager', 'Directors must retain their selected assistant assignments.');
assert.strictEqual(createdStudentRow[13], 'Thường');
const nextStudentIdPreview = context.handleApiAction({
  action: 'getNextStudentId',
  token: 'manager-token'
});
assert.strictEqual(nextStudentIdPreview.studentId, 'HV005', 'The ID preview must follow the active roster and avoid occupied IDs.');
context.requireSheet_ = originalApiAddRequireSheet;
context.trackerActor_ = originalApiAddTrackerActor;

function makeSheet(rows) {
  return {
    rows,
    failNextDelete: false,
    getDataRange() {
      return { getValues: () => this.rows.map(row => row.slice()) };
    },
    getLastRow() {
      return this.rows.length;
    },
    getLastColumn() {
      return this.rows.reduce((max, row) => Math.max(max, row.length), 0);
    },
    getMaxColumns() {
      return Math.max(26, this.getLastColumn());
    },
    insertColumnsAfter() {},
    getRange(row, column, numRows, numColumns) {
      return {
        getValue: () => this.rows[row - 1][column - 1],
        setValue: value => {
          while (this.rows[row - 1].length < column) this.rows[row - 1].push('');
          this.rows[row - 1][column - 1] = value;
        },
        getValues: () => Array.from({ length: numRows || 1 }, (_value, rowIndex) => {
          const values = this.rows[row - 1 + rowIndex] || [];
          return Array.from(
            { length: numColumns || Math.max(values.length - column + 1, 1) },
            (_cell, index) => values[column - 1 + index] || ''
          );
        }),
        setValues: values => values.forEach((newRow, rowIndex) => {
          while (this.rows.length <= row - 1 + rowIndex) this.rows.push([]);
          while (this.rows[row - 1 + rowIndex].length < column + newRow.length - 1) {
            this.rows[row - 1 + rowIndex].push('');
          }
          newRow.forEach((value, columnIndex) => {
            this.rows[row - 1 + rowIndex][column - 1 + columnIndex] = value;
          });
        }),
        setNumberFormat() {}
      };
    },
    appendRow(row) {
      this.rows.push(row.slice());
    },
    deleteRow(row) {
      if (this.failNextDelete) {
        this.failNextDelete = false;
        throw new Error('simulated delete failure');
      }
      this.rows.splice(row - 1, 1);
    }
  };
}

const paymentHeaders = [
  'paid_at', 'student_id', 'student_name', 'assistant_name', 'academic_level',
  'class_type', 'payment_method', 'receipt_url', 'recorded_by', 'note',
  'covered_months', 'legacy_record', 'receipt_thumbnail_url'
];
const paymentStudentHeader = Array(14).fill('');
paymentStudentHeader[0] = 'ID';
paymentStudentHeader[12] = 'Trợ Giảng';
const paymentStudentA = Array(14).fill('');
paymentStudentA[0] = 'HV901';
paymentStudentA[1] = 'Học viên An';
paymentStudentA[12] = 'An';
const paymentStudentB = Array(14).fill('');
paymentStudentB[0] = 'HV902';
paymentStudentB[1] = 'Học viên Bình';
paymentStudentB[12] = 'Bình';
const paymentAccessStudents = makeSheet([paymentStudentHeader, paymentStudentA, paymentStudentB]);
const paymentInactiveHeader = Array(15).fill('');
paymentInactiveHeader[0] = 'ID';
paymentInactiveHeader[12] = 'Trợ Giảng';
paymentInactiveHeader[14] = 'Loại lớp';
const paymentInactiveStudent = Array(15).fill('');
paymentInactiveStudent[0] = 'HV903';
paymentInactiveStudent[1] = 'Học viên nghỉ';
paymentInactiveStudent[4] = 'L2';
paymentInactiveStudent[11] = 'inactive-avatar';
paymentInactiveStudent[12] = 'An';
paymentInactiveStudent[14] = 'Full';
const paymentAccessInactive = makeSheet([paymentInactiveHeader, paymentInactiveStudent]);
const paymentAccessSheet = makeSheet([
  paymentHeaders,
  ['2026-12-01', 'HV901', 'Học viên An', 'An', 'L1', 'Thường', 'Tiền mặt', 'receipt-a', 'An', ''],
  ['2026-12-02', 'HV902', 'Học viên Bình', 'Bình', 'L2', 'Full', 'Chuyển khoản', 'receipt-b', 'Bình', ''],
  ['2025-12-03', 'HV903', 'Học viên nghỉ', 'An', 'L2', 'Full', 'Tiền mặt', 'receipt-c', 'An', '']
]);
const originalPaymentAccessRequireSheet = context.requireSheet_;
context.requireSheet_ = name => name === 'Payments'
  ? paymentAccessSheet
  : name === 'ThongTinHocSinh'
    ? paymentAccessStudents
    : name === 'HocVienNghiHoc'
      ? paymentAccessInactive
      : null;
const teacherPayments = context.getPayments_({ role: 'teacher', name: 'An' });
assert.deepStrictEqual(
  Array.from(teacherPayments.payments, payment => payment.studentId),
  ['HV901'],
  'Teachers must only receive payment history for assigned active students.'
);
assert.deepStrictEqual(
  Array.from(teacherPayments.students, student => student.id),
  ['HV901'],
  'The payment API must return only active students in the payment table directory.'
);
assert.deepStrictEqual(
  Object.keys(teacherPayments.students[0]).sort(),
  ['assistants', 'avatar', 'classType', 'id', 'level', 'name'],
  'The payment directory must expose only the fields needed by the payment UI.'
);
assert.strictEqual(
  paymentAccessSheet.rows.length,
  4,
  'Hiding inactive students from the payment table must not delete their recorded payments.'
);
assert.strictEqual(
  context.getPayments_({ role: 'manager', name: 'Manager' }).payments.length,
  2,
  'Managers must receive payment history for all active students only.'
);
assert.strictEqual(
  context.getPayments_({ role: 'director', name: 'Director' }).payments.length,
  2,
  'Directors must receive payment history for all active students only.'
);
assert.throws(
  () => context.addLegacyPayment_('HV901', {
    paidAt: '2026-11-30',
    periodStart: '2026-12',
    monthCount: 3
  }, { role: 'teacher', name: 'An' }),
  /Chỉ Giám đốc hoặc Quản lý/,
  'Teachers must not import legacy payment records.'
);
const legacyPaymentResult = context.addLegacyPayment_('HV901', {
  paidAt: '2026-11-30',
  periodStart: '2026-12',
  monthCount: 3,
  paymentMethod: '',
  note: 'Nhập lại lịch sử cũ'
}, { role: 'manager', name: 'Manager' });
assert.deepStrictEqual(
  Array.from(legacyPaymentResult.coveredMonths),
  ['2026-12', '2027-01', '2027-02'],
  'Legacy combo payments must cover three consecutive calendar months across years.'
);
assert.deepStrictEqual(
  paymentAccessSheet.rows[paymentAccessSheet.rows.length - 1].slice(10),
  ['2026-12,2027-01,2027-02', true, '', ''],
  'Legacy payment records must persist coverage and legacy status separately from paid date.'
);
const managerPaymentHistory = context.getPayments_({ role: 'manager', name: 'Manager' }).payments;
assert.deepStrictEqual(
  Array.from(managerPaymentHistory[managerPaymentHistory.length - 1].coveredMonths),
  ['2026-12', '2027-01', '2027-02'],
  'The payment API must return the months covered by imported legacy records.'
);
assert.strictEqual(
  context.dispatchApiAction_({ action: 'processPayment' }, { role: 'director', name: 'Director' }).status,
  'error',
  'A payment API request without receipt details must not renew a student.'
);
context.requireSheet_ = originalPaymentAccessRequireSheet;

const classTypeHeaders = Array.from({ length: 14 }, (_value, index) => `Column ${index + 1}`);
classTypeHeaders[0] = 'ID';
classTypeHeaders[4] = 'Cấp độ';
classTypeHeaders[13] = 'Loại lớp';
const classTypeDataSheet = makeSheet([
  classTypeHeaders,
  ['HV100', 'Combo legacy', '', '', 'Combo', '', '', '', '', '', '', '', 'An', ''],
  ['HV101', 'Separate fields', '', '', 'Little Fox L1', '', '', '', '', '', '', '', 'An', 'Full']
]);
const classTypeReadResult = context.readStudents(classTypeDataSheet, makeSheet([['ID']]));
assert.strictEqual(classTypeReadResult[0].level, '', 'Legacy class-type values must not appear as academic levels.');
assert.strictEqual(classTypeReadResult[0].classType, 'Combo', 'Legacy Combo values must remain usable as class types.');
assert.strictEqual(classTypeReadResult[1].level, 'Little Fox L1');
assert.strictEqual(classTypeReadResult[1].classType, 'Full', 'New class type values must be read from their separate column.');

const classTypeUpdateSheet = makeSheet([
  classTypeHeaders.slice(),
  ['HV102', 'Legacy type', '', '', 'Combo', '', '', '', '', '', '', '', 'An', '']
]);
context.requireSheet_ = () => classTypeUpdateSheet;
assert.strictEqual(context.updateStudentInfo({ id: 'HV102', classType: 'Full' }).status, 'success');
assert.strictEqual(classTypeUpdateSheet.rows[1][4], '', 'Saving a legacy class type must clear it from the academic-level cell.');
assert.strictEqual(classTypeUpdateSheet.rows[1][13], 'Full', 'Saving a class type must write to its dedicated column.');
assert.strictEqual(context.updateStudentInfo({ id: 'HV102', regDate: '12/08/2026' }).status, 'success');
const updatedRegistrationDate = classTypeUpdateSheet.rows[1][5];
assert.strictEqual(Object.prototype.toString.call(updatedRegistrationDate), '[object Date]', 'Edited registration dates must be written as Date values.');
assert.strictEqual(updatedRegistrationDate.getFullYear(), 2026);
assert.strictEqual(updatedRegistrationDate.getMonth(), 7);
assert.strictEqual(updatedRegistrationDate.getDate(), 12);
assert.strictEqual(context.updateLevel('HV102', 'Little Fox L2').status, 'success');
assert.strictEqual(classTypeUpdateSheet.rows[1][4], 'Little Fox L2');
assert.strictEqual(classTypeUpdateSheet.rows[1][13], 'Full', 'Changing the academic level must preserve the class type.');
assert.strictEqual(context.updateStudentInfo({ id: 'HV102', classType: 'Thường' }).status, 'success');
assert.strictEqual(classTypeUpdateSheet.rows[1][13], 'Thường', 'A student class type must be switchable from Full to Thường.');

const inactiveHeaders = Array.from({ length: 15 }, (_value, index) => `Column ${index + 1}`);
inactiveHeaders[0] = 'ID';
inactiveHeaders[14] = 'Loại lớp';
const activeProfileSheet = makeSheet([['ID'], ['HV200']]);
const inactiveProfileSheet = makeSheet([
  inactiveHeaders,
  ['HV201', 'Inactive profile', '', '', 'Little Fox L1', '01/01/2025', 'Parent', '0900000000',
    'Đã đóng', 'Old address', 'Old note', 'old-avatar', 'An', 'Stopped', 'Thường']
]);
context.requireSheet_ = name => name === 'ThongTinHocSinh' ? activeProfileSheet : inactiveProfileSheet;
const inactiveProfileUpdate = context.updateStudentInfo({
  id: 'HV201',
  regDate: '12/08/2026',
  address: 'New address',
  classType: 'Full'
});
assert.strictEqual(inactiveProfileUpdate.status, 'success');
assert.strictEqual(Object.prototype.toString.call(inactiveProfileSheet.rows[1][5]), '[object Date]');
assert.strictEqual(inactiveProfileSheet.rows[1][5].getFullYear(), 2026);
assert.strictEqual(inactiveProfileSheet.rows[1][5].getMonth(), 7);
assert.strictEqual(inactiveProfileSheet.rows[1][5].getDate(), 12);
assert.strictEqual(inactiveProfileSheet.rows[1][9], 'New address');
assert.strictEqual(inactiveProfileSheet.rows[1][14], 'Full');

const migrationSheetMap = {};
const makeMigrationSheet = (name, rows) => {
  const sheet = makeSheet(rows);
  sheet.name = name;
  sheet.getName = () => sheet.name;
  sheet.setName = nextName => {
    delete migrationSheetMap[sheet.name];
    sheet.name = nextName;
    migrationSheetMap[nextName] = sheet;
    return sheet;
  };
  sheet.getRange = (row, column, numRows, numColumns) => ({
    getValues: () => sheet.rows.slice(row - 1, row - 1 + (numRows || 1))
      .map(values => values.slice(column - 1, column - 1 + (numColumns || 1))),
    setValues: values => values.forEach((newRow, rowIndex) => {
      sheet.rows[row - 1 + rowIndex][column - 1] = newRow[0];
    })
  });
  sheet.copyTo = () => makeMigrationSheet(`${name} Copy`, sheet.rows.map(row => row.slice()));
  migrationSheetMap[name] = sheet;
  return sheet;
};
const migrationSpreadsheet = {
  getSheetByName: name => migrationSheetMap[name] || null,
  getSpreadsheetTimeZone: () => 'Asia/Ho_Chi_Minh'
};
const activeStudentIdRows = Array.from({ length: 87 }, (_value, index) => [
  `HV${String(index + 1).padStart(3, '0')}`,
  `Student ${index + 1}`
]);
const activeIdSheet = makeMigrationSheet('ActiveIds', [
  ['ID', 'Name'],
  ...activeStudentIdRows
]);
const inactiveIdSheet = makeMigrationSheet('InactiveIds', [
  ['ID', 'Name'],
  ['HV412', 'Archived student']
]);
const attendanceIdSheet = makeMigrationSheet('AttendanceIds', [['ID', 'Name']]);
scriptProperties.set('TVG_STUDENT_ID_LAST_NUMBER_V1', '412');
assert.strictEqual(
  context.generateNextStudentId(activeIdSheet, inactiveIdSheet, attendanceIdSheet),
  'HV088',
  'The next ID must follow the active roster instead of a stale global sequence when the ID is unused.'
);
inactiveIdSheet.rows.push(['HV088', 'Archived student using next number']);
assert.strictEqual(
  context.generateNextStudentId(activeIdSheet, inactiveIdSheet, attendanceIdSheet),
  'HV089',
  'The generator must skip an ID still used by an inactive student.'
);
attendanceIdSheet.rows.push(['HV089', 'Attendance-only record']);
assert.strictEqual(
  context.generateNextStudentId(activeIdSheet, inactiveIdSheet, attendanceIdSheet),
  'HV090',
  'The generator must also avoid IDs that remain in attendance records.'
);
scriptProperties.delete('TVG_STUDENT_ID_LAST_NUMBER_V1');
const migrationSheets = {
  ThongTinHocSinh: makeMigrationSheet('ThongTinHocSinh', [
    ['ID', 'Name'],
    ['old-student-a', 'A'],
    ['HV404', 'B']
  ]),
  HocVienNghiHoc: makeMigrationSheet('HocVienNghiHoc', [
    ['ID', 'Name'],
    ['old-inactive-c', 'C']
  ]),
  DiemDanh: makeMigrationSheet('DiemDanh', [
    ['ID', 'Name'],
    ['HV404', 'B', 'date', 'attendance-b'],
    ['old-inactive-c', 'C', 'date', 'attendance-c'],
    ['old-student-a', 'A', 'date', 'attendance-a']
  ])
};
const originalMigrationGetSpreadsheet = context.getSpreadsheet;
const originalMigrationRequireSheet = context.requireSheet_;
context.getSpreadsheet = () => migrationSpreadsheet;
context.requireSheet_ = name => migrationSheets[name];
const migrationResult = context.renumberStudentIdsOnce();
assert.strictEqual(migrationResult.status, 'success');
assert.strictEqual(migrationResult.count, 3);
assert.deepStrictEqual(migrationSheets.ThongTinHocSinh.rows.slice(1).map(row => row[0]), ['HV001', 'HV002']);
assert.deepStrictEqual(migrationSheets.HocVienNghiHoc.rows.slice(1).map(row => row[0]), ['HV003']);
assert.deepStrictEqual(migrationSheets.DiemDanh.rows.slice(1).map(row => row[0]), ['HV002', 'HV003', 'HV001']);
assert.strictEqual(context.generateNextStudentId(
  migrationSheets.ThongTinHocSinh,
  migrationSheets.HocVienNghiHoc
), 'HV004', 'The next student ID must continue after the one-time renumbering.');
assert.strictEqual(migrationResult.backups.length, 3, 'All source sheets must be backed up before renumbering.');
assert.throws(
  () => context.renumberStudentIdsOnce(),
  /chỉ được chạy một lần/,
  'The renumbering migration must reject a second run.'
);
context.getSpreadsheet = originalMigrationGetSpreadsheet;
context.requireSheet_ = originalMigrationRequireSheet;

const attendancePermissionSheets = {
  ThongTinHocSinh: makeSheet([
    ['ID', 'Name', '', '', '', '', '', '', '', '', '', '', 'Assistants'],
    ['HV001', 'A', '', '', 'Thường', '', '', '', '', 'Đã đóng', '', '', 'Manager, An']
  ]),
  DiemDanh: makeSheet([
    ['ID', 'Name', 'Registration', 'Session 1', 'Session 2', 'Session 3', 'Session 4', 'Session 5', 'Session 6'],
    ['HV001', 'A', '', '2026-05-01\n[GHI CHÚ]\nGhi chú cũ', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06']
  ])
};
let savedAttendanceValue = '';
attendancePermissionSheets.DiemDanh.getRange = (row, column) => ({
  setValue(value) {
    savedAttendanceValue = value;
    attendancePermissionSheets.DiemDanh.rows[row - 1][column - 1] = value;
  }
});
const originalAttendanceGetSpreadsheet = context.getSpreadsheet;
context.getSpreadsheet = () => ({
  getSheetByName: name => attendancePermissionSheets[name]
});
context.requireSheet_ = name => attendancePermissionSheets[name];
const managerActor = { role: 'manager', name: 'Manager' };
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(managerActor, 'update_assistants', {}),
  'Managers must be able to access assistant assignments.'
);
assert.throws(
  () => context.authorizeLegacyApiAction_({ role: 'teacher', name: 'An' }, 'update_assistants', {}),
  /Chỉ Giám đốc/,
  'Assistant assignment management must remain unavailable to regular teachers.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(managerActor, 'updateAttendance', { studentId: 'HV999' }),
  'Managers must be able to edit attendance for students outside their own assignment.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(managerActor, 'processPayment', { studentId: 'HV999' }),
  'Managers must be able to process payments for any student.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(managerActor, 'updateStudentInfo', {
    student: { id: 'HV999', name: 'Updated student' }
  }),
  'Managers must have the same student-profile editing permissions as the director.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(managerActor, 'deleteStudent', { studentId: 'HV999' }),
  'Managers must have director-level access to administrative API actions.'
);
const teacherActor = { role: 'teacher', name: 'An' };
[
  'addTeacher',
  'deleteTeacher',
  'addLevel',
  'deleteLevel',
  'update_level',
  'moveToInactive',
  'restoreStudent',
  'saveMasterData',
  'initDatabase'
].forEach(action => {
  assert.doesNotThrow(
    () => context.authorizeLegacyApiAction_(managerActor, action, {}),
    `Managers must have director-level access to ${action}.`
  );
  assert.throws(
    () => context.authorizeLegacyApiAction_(teacherActor, action, {}),
    /Chỉ Giám đốc hoặc Manager/,
    `Regular teachers must not have director-level access to ${action}.`
  );
});
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(teacherActor, 'updateAttendance', { studentId: 'HV001' }),
  'Assigned teachers must be able to edit attendance.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(teacherActor, 'saveSchedule', {}),
  'Teaching assistants must be able to save schedule changes.'
);
assert.doesNotThrow(
  () => context.authorizeLegacyApiAction_(managerActor, 'saveSchedule', {}),
  'Managers must be able to save schedule changes without role-based restrictions.'
);
assert.strictEqual(
  context.scheduleActorCanManageStudent_(managerActor, { assistants: ['Someone else'] }),
  true,
  'Managers must be able to manage schedules for students assigned to any teaching assistant.'
);
assert.strictEqual(
  context.scheduleActorCanManageStudent_(teacherActor, { assistants: ['Someone else'] }),
  false,
  'Teaching assistants must not manage schedules for unassigned students.'
);
assert.strictEqual(
  context.scheduleActorCanManageStudent_(teacherActor, { assistants: ['An'] }),
  true,
  'Teaching assistants must be able to manage schedules for assigned students.'
);
const originalTeacherDeleteRequireSheet = context.requireSheet_;
const teacherDeleteSheet = makeSheet([
  ['Name', 'Password'],
  ['Bình', 'password-1'],
  ['An', 'password-2']
]);
const teacherDeleteStudentsSheet = makeSheet([
  Array(13).fill('Header'),
  ['HV100', 'Active student', '', '', '', '', '', '', '', '', '', '', 'Bình, An']
]);
const teacherDeleteInactiveSheet = makeSheet([
  Array(13).fill('Header'),
  ['HV101', 'Inactive student', '', '', '', '', '', '', '', '', '', '', 'Bình']
]);
const originalTeacherDeleteLookup = context.findRowByTeacherName;
context.requireSheet_ = name => ({
  TroGiang: teacherDeleteSheet,
  ThongTinHocSinh: teacherDeleteStudentsSheet,
  HocVienNghiHoc: teacherDeleteInactiveSheet
}[name]);
context.findRowByTeacherName = (_sheet, name) => name === 'Bình' ? 2 : null;
assert.strictEqual(context.findRowByTeacherName(teacherDeleteSheet, 'Bình'), 2);
assert.strictEqual(context.deleteTeacher('Bình').status, 'success');
assert.deepStrictEqual(
  teacherDeleteStudentsSheet.rows.slice(1).map(row => row[12]),
  ['An'],
  'Deleting a teaching assistant must remove their assignment from active students.'
);
assert.strictEqual(
  teacherDeleteInactiveSheet.rows[1][12],
  '',
  'Deleting a teaching assistant must also remove stale inactive-student assignments.'
);
assert.deepStrictEqual(
  teacherDeleteSheet.rows.slice(1).map(row => row[0]),
  ['An'],
  'Deleting a teaching assistant must remove only that account.'
);
context.findRowByTeacherName = originalTeacherDeleteLookup;
context.requireSheet_ = originalTeacherDeleteRequireSheet;
const originalScheduleRequireSheet = context.requireSheet_;
const originalScheduleTrackerActor = context.trackerActor_;
const initialScheduleRecord = [{
  type: 'EVENT',
  fields: {
    ID: 'event-other-ta',
    'Student ID': 'HV002',
    'TA ID': 'Other TA',
    'Schedule Type': 'FIXED',
    'Lesson Date': '2026-12-11',
    'Start Time': '09:00',
    'End Time': '10:00',
    Status: 'SCHEDULED'
  }
}];
const scheduleStudentSheet = makeSheet([
  ['ID', 'Name', '', '', 'Level', '', '', '', '', '', '', '', 'Assistants', '', 'Lịch học'],
  ['HV001', 'A', '', '', 'L1', '', '', '', '', '', '', '', 'Someone else, An', '', ''],
  ['HV002', 'B', '', '', 'L2', '', '', '', '', '', '', '', 'Other TA, An', '', JSON.stringify(initialScheduleRecord)]
]);
const scheduleEvent = context.scheduleRecordRow_('EVENT', {
  ID: 'event-other-ta',
  'Student ID': 'HV002',
  'TA ID': 'Other TA',
  'Schedule Type': 'FIXED',
  'Lesson Date': '2026-12-11',
  'Start Time': '09:00',
  'End Time': '10:00',
  Status: 'SCHEDULED'
});
const scheduleSheet = makeSheet([
  context.scheduleRecordRow_('HEADER', {}),
  scheduleEvent
]);
let scheduleBatchAppendCount = 0;
const scheduleBatchSizes = [];
scheduleSheet.appendRows = function (rows) {
  scheduleBatchAppendCount++;
  scheduleBatchSizes.push(rows.length);
  rows.forEach(row => this.appendRow(row));
};
const scheduleTeacherSheet = makeSheet([
  ['Name', 'Password'],
  ['An', 'password'],
  ['Other TA', 'password']
]);
context.requireSheet_ = name => name === 'ThongTinHocSinh'
  ? scheduleStudentSheet
  : name === 'TroGiang' ? scheduleTeacherSheet : scheduleSheet;
const batchStoreStudentSheet = makeSheet([
  ['ID', 'Name', '', '', 'Level', '', '', '', '', '', '', '', 'Assistants', '', 'Lịch học'],
  ['HV-BATCH', 'Batch Test', '', '', 'L1', '', '', '', '', '', '', '', '', '', '']
]);
const originalBatchStoreGetRange = batchStoreStudentSheet.getRange;
let batchStoreWriteCount = 0;
batchStoreStudentSheet.getRange = function (row, column, numRows, numColumns) {
  const range = originalBatchStoreGetRange.call(this, row, column, numRows, numColumns);
  if (row === 2 && column === 15) {
    const setValue = range.setValue;
    range.setValue = value => {
      batchStoreWriteCount++;
      setValue(value);
    };
  }
  return range;
};
const originalBatchStoreRequireSheet = context.requireSheet_;
context.requireSheet_ = name => name === 'ThongTinHocSinh'
  ? batchStoreStudentSheet
  : originalBatchStoreRequireSheet(name);
const persistedScheduleBatch = [
  context.scheduleRecordRow_('SERIES', { ID: 'batch-series', 'Student ID': 'HV-BATCH' }),
  context.scheduleRecordRow_('EVENT', { ID: 'batch-event', 'Student ID': 'HV-BATCH' }),
  context.scheduleRecordRow_('AUDIT', { ID: 'batch-audit', 'Original Event ID': 'batch-event' })
];
const studentScheduleStore = context.scheduleStoreSheet_();
studentScheduleStore.appendRows(persistedScheduleBatch, 'HV-BATCH');
studentScheduleStore.appendRows(persistedScheduleBatch, 'HV-BATCH');
const storedBatchRecords = JSON.parse(batchStoreStudentSheet.rows[1][14]);
assert.strictEqual(batchStoreWriteCount, 1, 'Appending multiple schedule records must write the student cell once.');
assert.strictEqual(storedBatchRecords.length, 3, 'Batch retries with identical record IDs must not duplicate records.');
context.scheduleUpdateRecordForStudent_('HV-BATCH', 'batch-event', {
  Notes: 'Updated in place',
  'Updated At': '2090-01-01T00:00:00.000Z'
}, [
  context.scheduleRecordRow_('AUDIT', { ID: 'batch-update-audit', 'Original Event ID': 'batch-event' }),
  context.scheduleRecordRow_('NOTIFICATION', { ID: 'batch-update-notification', 'Original Event ID': 'batch-event' })
]);
const updatedBatchRecords = JSON.parse(batchStoreStudentSheet.rows[1][14]);
assert.strictEqual(batchStoreWriteCount, 2, 'Updating an event and adding its audit/notification must write once.');
assert.strictEqual(updatedBatchRecords.length, 5);
assert.strictEqual(
  updatedBatchRecords.find(record => record.type === 'EVENT').fields.Notes,
  'Updated in place'
);
context.requireSheet_ = originalBatchStoreRequireSheet;
context.trackerActor_ = () => teacherActor;
const originalScheduleStudentById = context.scheduleStudentById_;
let scheduleStudentLookupCount = 0;
context.scheduleStudentById_ = studentId => {
  scheduleStudentLookupCount++;
  return originalScheduleStudentById(studentId);
};
const teacherSchedule = context.scheduleGet_('teacher-token');
assert.strictEqual(teacherSchedule.students.length, 2, 'Assistants must see all students assigned to them.');
assert.deepStrictEqual(teacherSchedule.students.map(student => student.id), ['HV001', 'HV002']);
assert.strictEqual(teacherSchedule.schedule.length, 1, 'Assistants must see schedules for their assigned students.');
assert.strictEqual(teacherSchedule.schedule[0].teacher, 'Other TA');
assert.strictEqual(teacherSchedule.classes.length, 1, 'Schedule data must also expose grouped class sessions.');
assert.strictEqual(scheduleStudentLookupCount, 0, 'Schedule loading must not look up each event’s student separately.');
context.scheduleStudentById_ = originalScheduleStudentById;
const groupedScheduleClasses = context.scheduleGroupEvents_([
  { id: 'group-event-1', studentId: 'HV001', student: 'A', date: '2099-01-01', startTime: '10:00', endTime: '11:00', teacher: 'An', status: 'PRESENT' },
  { id: 'group-event-2', studentId: 'HV002', student: 'B', date: '2099-01-01', startTime: '10:00', endTime: '11:00', teacher: 'An', status: 'ABSENT' },
  { id: 'group-event-3', studentId: 'HV003', student: 'C', date: '2099-01-01', startTime: '10:00', endTime: '11:00', teacher: 'Other TA', status: 'SCHEDULED' },
  { id: 'group-event-4', studentId: 'HV004', student: 'D', date: '2099-01-02', startTime: '10:00', endTime: '11:00', teacher: 'An', status: 'SCHEDULED' },
  { id: 'group-event-5', studentId: 'HV005', student: 'E', date: '2099-01-01', startTime: '10:00', endTime: '11:00', teacher: 'An', status: 'SCHEDULED' }
]);
assert.strictEqual(groupedScheduleClasses.length, 3, 'Classes must split when the date or teacher differs.');
assert.strictEqual(groupedScheduleClasses[0].students.length, 3);
assert.strictEqual(groupedScheduleClasses[0].students[0].status, 'ABSENT');
assert.strictEqual(groupedScheduleClasses[0].students[1].status, 'PRESENT');
assert.strictEqual(groupedScheduleClasses[0].students[2].status, 'SCHEDULED');
context.trackerActor_ = () => managerActor;
const managerSchedule = context.scheduleGet_('manager-token');
assert.strictEqual(managerSchedule.students.length, 2, 'Managers must see all students in the schedule interface.');
assert.strictEqual(managerSchedule.schedule.length, 1, 'Managers must see all assistants’ scheduled lessons.');
const originalScheduleAudit = context.scheduleAudit_;
const originalScheduleNotify = context.scheduleNotify_;
context.scheduleAudit_ = () => {};
context.scheduleNotify_ = () => {};
context.trackerActor_ = () => teacherActor;
const conflictCheck = context.scheduleCheckConflict_('teacher-token', {
  scheduleType: 'FLEXIBLE',
  studentId: 'HV002',
  lessonDate: '2026-12-11',
  startTime: '09:30',
  endTime: '10:30',
  teacher: 'Other TA'
});
assert.strictEqual(conflictCheck.status, 'error', 'Existing schedule conflicts must still be rejected.');
assert.strictEqual(conflictCheck.conflicts[0].existingStudent, 'B');
assert.strictEqual(conflictCheck.conflicts[0].type, 'STUDENT_CONFLICT');
assert.match(context.scheduleConflictMessage_(conflictCheck), /2026-12-11 09:00-10:00/);
const assistantConflictCheck = context.scheduleCheckConflict_('teacher-token', {
  scheduleType: 'FLEXIBLE',
  studentId: 'HV001',
  lessonDate: '2026-12-11',
  startTime: '09:30',
  endTime: '10:30',
  teacher: 'Other TA'
});
assert.strictEqual(
  assistantConflictCheck.status,
  'success',
  'A teacher may teach a different student during an existing lesson.'
);
const simultaneousStudentSchedule = context.scheduleSave_('teacher-token', {
  scheduleType: 'FLEXIBLE',
  studentId: 'HV001',
  lessonDate: '2026-12-11',
  startTime: '09:30',
  endTime: '10:30',
  teacher: 'Other TA'
});
assert.strictEqual(simultaneousStudentSchedule.status, 'success');
assert.throws(() => context.scheduleSave_('teacher-token', {
  scheduleType: 'FIXED',
  studentId: 'HV002',
  weekdays: ['FRI'],
  effectiveFrom: '2026-12-11',
  startTime: '09:30',
  endTime: '10:30',
  teacher: 'Other TA'
}), /Học viên B đã có lịch ngày 2026-12-11 09:00-10:00/);
const oneOffSchedule = context.scheduleSave_('teacher-token', {
  scheduleType: 'FLEXIBLE',
  studentId: 'HV001',
  lessonDate: '2098-12-30',
  startTime: '15:00',
  endTime: '16:00',
  teacher: 'Other TA'
});
assert.strictEqual(oneOffSchedule.status, 'success');
assert.strictEqual(
  context.scheduleEventRows_(teacherActor).find(item => item.id === oneOffSchedule.eventId).taId,
  'Other TA',
  'A schedule created from student assignment must use the selected assistant.'
);
const teacherScheduleSave = context.scheduleSave_('teacher-token', {
  scheduleType: 'FLEXIBLE',
  studentId: 'HV001',
  lessonDate: '2098-12-31',
  startTime: '15:00',
  endTime: '16:30'
});
assert.strictEqual(teacherScheduleSave.status, 'success', 'Assistants must be able to add schedules for any student.');
const originalScheduleEventRows = context.scheduleEventRows_;
let recurringEventReadCount = 0;
context.scheduleEventRows_ = (...args) => {
  recurringEventReadCount++;
  return originalScheduleEventRows(...args);
};
const batchCountBeforeRecurringSave = scheduleBatchAppendCount;
const recurringSchedule = context.scheduleSave_('teacher-token', {
  scheduleType: 'FIXED',
  studentId: 'HV001',
  weekdays: ['MON', 'WED'],
  effectiveFrom: '2098-01-01',
  startTime: '17:00',
  endTime: '18:30',
  teacher: 'Other TA'
});
context.scheduleEventRows_ = originalScheduleEventRows;
assert.strictEqual(recurringSchedule.generated, 16, 'One student may have multiple weekly sessions in a single series.');
assert.strictEqual(recurringEventReadCount, 1, 'Creating a recurring series must scan existing events only once.');
assert.strictEqual(scheduleBatchAppendCount, batchCountBeforeRecurringSave + 1, 'A recurring series must be persisted in one batch.');
assert.strictEqual(scheduleBatchSizes[scheduleBatchSizes.length - 1], 34, 'A two-day recurring series must batch its series, 16 events, audits, and notification.');
const recurringEvent = context.scheduleEventRows_(teacherActor)
  .find(item => item.seriesId === recurringSchedule.seriesId);
assert.strictEqual(recurringEvent.taId, 'Other TA');
context.scheduleUpdateSeries_('teacher-token', recurringSchedule.seriesId, 'END', {});
assert.strictEqual(
  scheduleSheet.rows.filter(row => row[0] === 'EVENT' && row[4] === recurringSchedule.seriesId && row[9] === 'CANCELLED').length,
  recurringSchedule.generated,
  'Ending a recurring schedule must remove its future scheduled occurrences.'
);
const originalFullWeekUuid = context.Utilities.getUuid;
let fullWeekUuidCounter = 0;
context.Utilities.getUuid = () => `full-week-${++fullWeekUuidCounter}`;
const fullWeekBatchCountBefore = scheduleBatchAppendCount;
let fullWeekEventReadCount = 0;
context.scheduleEventRows_ = (...args) => {
  fullWeekEventReadCount++;
  return originalScheduleEventRows(...args);
};
const fullWeekSchedule = context.scheduleSave_('teacher-token', {
  scheduleType: 'FIXED',
  studentId: 'HV001',
  weekdays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
  effectiveFrom: '2098-03-01',
  startTime: '17:00',
  endTime: '18:00',
  teacher: 'Other TA'
});
context.scheduleEventRows_ = originalScheduleEventRows;
context.Utilities.getUuid = originalFullWeekUuid;
assert.strictEqual(fullWeekSchedule.generated, 56, 'A full-week schedule must generate 7 sessions per week for 8 weeks.');
assert.strictEqual(fullWeekEventReadCount, 1, 'A full-week schedule must scan existing events only once.');
assert.strictEqual(scheduleBatchAppendCount, fullWeekBatchCountBefore + 1, 'A full-week schedule must be persisted in one batch.');
assert.strictEqual(scheduleBatchSizes[scheduleBatchSizes.length - 1], 114, 'A full-week batch must contain one series, 56 events, 56 audits, and one notification.');
const fullWeekEvents = originalScheduleEventRows(teacherActor)
  .filter(item => item.seriesId === fullWeekSchedule.seriesId);
assert.strictEqual(fullWeekEvents.length, 56);
assert.strictEqual(new Set(fullWeekEvents.map(item => item.lessonDate)).size, 56, 'Full-week occurrences must have unique dates.');
assert.strictEqual(
  new Set(fullWeekEvents.map(item => new Date(`${item.lessonDate}T12:00:00`).getDay())).size,
  7,
  'Full-week occurrences must cover every weekday, including Saturday and Sunday.'
);
context.trackerActor_ = () => managerActor;
const managerScheduleSave = context.scheduleSave_('manager-token', {
  scheduleType: 'FLEXIBLE',
  studentId: 'HV002',
  lessonDate: '2099-12-31',
  startTime: '17:00',
  endTime: '18:30',
  teacher: 'Other TA'
});
assert.strictEqual(managerScheduleSave.status, 'success', 'Managers must be able to add schedules for any student.');
assert(
  context.scheduleGet_('manager-token').schedule.some(event =>
    event.studentId === 'HV002' && event.teacher === 'Other TA'
  ),
  'Managers must be able to assign schedule changes to any teaching assistant.'
);
const originalScheduleDispatchWrite = context.dispatchApiWriteWithLock_;
context.dispatchApiWriteWithLock_ = payload => ({
  status: 'success',
  action: payload.action,
  locked: true
});
const serializedScheduleWrite = context.handleApiAction({
  action: 'saveSchedule',
  token: 'manager-token',
  schedule: {}
});
assert.strictEqual(
  serializedScheduleWrite.locked,
  true,
  'Schedule mutations must use the serialized write path to avoid overwriting student-row data.'
);
context.dispatchApiWriteWithLock_ = originalScheduleDispatchWrite;

const originalSeriesEditStoreRead = context.scheduleStoreRead_;
const originalSeriesEditStoreWrite = context.scheduleStoreWriteStudent_;
const originalSeriesEditStudentLookup = context.scheduleStudentById_;
const originalSeriesEditReadTeachers = context.readTeachers;
const originalSeriesEditActor = context.trackerActor_;
const originalSeriesEditUuid = context.Utilities.getUuid;
const seriesEditId = 'series-edit';
let seriesEditUuidCounter = 0;
context.Utilities.getUuid = () => `series-edit-event-${++seriesEditUuidCounter}`;
let seriesEditStoredEntries = [
  context.scheduleRecordRow_('SERIES', {
    ID: seriesEditId,
    'Student ID': 'HV-EDIT',
    'TA ID': 'An',
    'Series ID': seriesEditId,
    'Schedule Type': 'FIXED',
    'Start Time': '09:00',
    'End Time': '10:00',
    'Weekdays JSON': JSON.stringify(['MON']),
    'Effective From': '2099-01-01',
    Status: 'ACTIVE'
  }),
  context.scheduleRecordRow_('EVENT', {
    ID: 'edit-past-present',
    'Student ID': 'HV-EDIT',
    'TA ID': 'An',
    'Series ID': seriesEditId,
    'Schedule Type': 'FIXED',
    'Lesson Date': '2098-12-30',
    'Start Time': '09:00',
    'End Time': '10:00',
    Status: 'PRESENT'
  }),
  context.scheduleRecordRow_('EVENT', {
    ID: 'edit-future-1',
    'Student ID': 'HV-EDIT',
    'TA ID': 'An',
    'Series ID': seriesEditId,
    'Schedule Type': 'FIXED',
    'Lesson Date': '2099-01-01',
    'Start Time': '09:00',
    'End Time': '10:00',
    Status: 'SCHEDULED'
  }),
  context.scheduleRecordRow_('EVENT', {
    ID: 'edit-future-2',
    'Student ID': 'HV-EDIT',
    'TA ID': 'An',
    'Series ID': seriesEditId,
    'Schedule Type': 'FIXED',
    'Lesson Date': '2099-01-08',
    'Start Time': '09:00',
    'End Time': '10:00',
    Status: 'SCHEDULED'
  })
].map((values, recordIndex) => ({ studentId: 'HV-EDIT', recordIndex, values }));
let seriesEditWriteCount = 0;
context.scheduleStoreRead_ = () => seriesEditStoredEntries.map(entry => ({
  ...entry,
  values: entry.values.slice()
}));
context.scheduleStoreWriteStudent_ = (studentId, records) => {
  assert.strictEqual(studentId, 'HV-EDIT');
  seriesEditWriteCount++;
  seriesEditStoredEntries = records.map((values, recordIndex) => ({
    studentId,
    recordIndex,
    values: values.slice()
  }));
};
context.scheduleStudentById_ = studentId => studentId === 'HV-EDIT'
  ? { id: studentId, name: 'Edit Student', assistants: ['An'] }
  : null;
context.readTeachers = () => [{ name: 'An' }, { name: 'Other TA' }];
context.trackerActor_ = () => teacherActor;
const seriesEditResult = context.scheduleUpdateSeries_('teacher-token', seriesEditId, 'EDIT', {
  studentId: 'HV-EDIT',
  teacher: 'Other TA',
  weekdays: ['TUE', 'THU'],
  effectiveFrom: '2099-01-01',
  startTime: '15:00',
  endTime: '16:30',
  notes: 'Updated weekly lesson'
});
assert.strictEqual(seriesEditResult.status, 'success');
assert.strictEqual(seriesEditResult.generated, 16, 'Editing a series must apply the selected weekdays for eight weeks.');
assert.strictEqual(seriesEditWriteCount, 1, 'Editing a series must persist all updated events in one student-store write.');
const storedEditedSeries = seriesEditStoredEntries.find(entry =>
  entry.values[0] === 'SERIES' && entry.values[1] === seriesEditId
);
assert.deepStrictEqual(JSON.parse(storedEditedSeries.values[15]), ['TUE', 'THU']);
assert.strictEqual(storedEditedSeries.values[3], 'Other TA');
assert.strictEqual(storedEditedSeries.values[7], '15:00');
assert.strictEqual(storedEditedSeries.values[8], '16:30');
const preservedEditEvent = seriesEditStoredEntries.find(entry => entry.values[1] === 'edit-past-present');
assert.strictEqual(preservedEditEvent.values[9], 'PRESENT', 'Editing a series must preserve past attendance.');
const updatedSeriesEvents = seriesEditStoredEntries.filter(entry =>
  entry.values[0] === 'EVENT'
    && entry.values[4] === seriesEditId
    && entry.values[9] === 'SCHEDULED'
);
assert.strictEqual(updatedSeriesEvents.length, 16);
assert(updatedSeriesEvents.every(entry =>
  entry.values[3] === 'Other TA'
    && entry.values[7] === '15:00'
    && entry.values[8] === '16:30'
    && entry.values[10] === 'Updated weekly lesson'
));
seriesEditStoredEntries.push({
  studentId: 'HV-EDIT',
  recordIndex: seriesEditStoredEntries.length,
  values: context.scheduleRecordRow_('EVENT', {
    ID: 'edit-conflicting-event',
    'Student ID': 'HV-EDIT',
    'TA ID': 'An',
    'Schedule Type': 'FLEXIBLE',
    'Lesson Date': '2099-01-06',
    'Start Time': '17:00',
    'End Time': '18:00',
    Status: 'SCHEDULED'
  })
});
assert.throws(
  () => context.scheduleUpdateSeries_('teacher-token', seriesEditId, 'EDIT', {
    studentId: 'HV-EDIT',
    teacher: 'Other TA',
    weekdays: ['TUE', 'THU'],
    effectiveFrom: '2099-01-06',
    startTime: '17:30',
    endTime: '18:30'
  }),
  /Học viên Edit Student đã có lịch ngày 2099-01-06 17:00-18:00/,
  'Editing a series must reject conflicts before persisting changes.'
);
assert.strictEqual(seriesEditWriteCount, 1, 'Conflicting series edits must leave the stored schedule unchanged.');
context.Utilities.getUuid = originalSeriesEditUuid;
context.scheduleStoreRead_ = originalSeriesEditStoreRead;
context.scheduleStoreWriteStudent_ = originalSeriesEditStoreWrite;
context.scheduleStudentById_ = originalSeriesEditStudentLookup;
context.readTeachers = originalSeriesEditReadTeachers;
context.trackerActor_ = originalSeriesEditActor;
context.scheduleAudit_ = originalScheduleAudit;
context.scheduleNotify_ = originalScheduleNotify;
context.requireSheet_ = originalScheduleRequireSheet;
context.trackerActor_ = originalScheduleTrackerActor;

const originalInlineGetSpreadsheet = context.getSpreadsheet;
const originalInlineRequireSheet = context.requireSheet_;
const inlineStudentSheet = makeSheet([
  ['ID', 'Name', '', '', 'Level', '', '', '', '', '', '', '', 'Assistants'],
  ['HV100', 'Inline student', '', '', 'L1', '', '', '', '', '', '', '', 'An']
]);
const inlineAttendanceSheet = makeSheet([
  ['ID', 'Name', 'Registration Date', ...Array(40).fill('')],
  ['HV100', 'Inline student', '', ...Array(40).fill('')]
]);
const inlineSheets = {
  ThongTinHocSinh: inlineStudentSheet,
  DiemDanh: inlineAttendanceSheet
};
context.getSpreadsheet = () => ({
  getSheetByName: name => inlineSheets[name] || null
});
context.requireSheet_ = baseRequireSheet;
const inlineScheduleStore = context.requireSheet_('Schedule');
inlineScheduleStore.appendRow(context.scheduleRecordRow_('EVENT', {
  ID: 'inline-event',
  'Student ID': 'HV100',
  'TA ID': 'An',
  'Schedule Type': 'FLEXIBLE',
  'Lesson Date': '2099-01-02',
  'Start Time': '10:00',
  'End Time': '11:00',
  Status: 'SCHEDULED'
}));
assert.strictEqual(inlineStudentSheet.rows[0][14], 'Lịch học');
assert.strictEqual(inlineScheduleStore.getLastRow(), 2);
const originalInlineTrackerActor = context.trackerActor_;
context.trackerActor_ = () => teacherActor;
context.requireSheet_ = name => name === 'ThongTinHocSinh'
  ? inlineStudentSheet
  : name === 'Schedule' ? inlineScheduleStore : baseRequireSheet(name);
assert.strictEqual(
  context.scheduleUpdateAttendance_('teacher-token', 'inline-event', 'PRESENT').status,
  'success'
);
assert.strictEqual(
  JSON.parse(inlineStudentSheet.rows[1][14])[0].fields.Status,
  'PRESENT',
  'Attendance updates must be stored in the existing student row, not a separate sheet.'
);
assert.strictEqual(
  JSON.parse(inlineStudentSheet.rows[1][14]).filter(record => record.type === 'AUDIT').length,
  1,
  'Attendance updates must retain an audit record.'
);
const inlineScheduleValue = inlineStudentSheet.rows[1][14];
assert.strictEqual(context.ensureStudentScheduleColumn_(inlineStudentSheet), 15);
assert.strictEqual(
  inlineStudentSheet.rows[1][14],
  inlineScheduleValue,
  'Repeated initialization must preserve existing schedule data.'
);
assert.strictEqual(
  context.getSpreadsheet().getSheetByName('Schedule'),
  null,
  'Schedule storage must not create a separate Google Sheet tab.'
);
context.requireSheet_ = baseRequireSheet;
context.trackerActor_ = originalInlineTrackerActor;
const legacyScheduleSheet = makeSheet([
  Array(28).fill(''),
  context.scheduleRecordRow_('EVENT', {
    ID: 'legacy-event',
    'Student ID': 'HV100',
    'TA ID': 'An',
    'Schedule Type': 'FLEXIBLE',
    'Lesson Date': '2099-01-03',
    'Start Time': '11:00',
    'End Time': '12:00',
    Status: 'SCHEDULED'
  })
]);
context.migrateLegacyScheduleData_({
  getSheetByName: name => name === 'Schedule' ? legacyScheduleSheet : null
});
const inlineStoredRecords = JSON.parse(inlineStudentSheet.rows[1][14]);
assert(inlineStoredRecords.some(record => record.fields.ID === 'legacy-event'));
assert.strictEqual(legacyScheduleSheet.getLastRow(), 2, 'Legacy schedule data must be preserved during migration.');
context.getSpreadsheet = originalInlineGetSpreadsheet;
const originalAttendanceRequireSheet = context.requireSheet_;
const emptyAttendanceScheduleSheet = makeSheet([Array(28).fill('')]);
context.requireSheet_ = name => name === 'Schedule'
  ? emptyAttendanceScheduleSheet
  : originalAttendanceRequireSheet(name);
try {
  context.updateAttendance(
    'HV001',
    1,
    '2099-12-31\n[GHI CHÚ]\nGhi chú mới',
    managerActor
  );
} finally {
  context.requireSheet_ = originalAttendanceRequireSheet;
}
assert.strictEqual(
  savedAttendanceValue,
  '2026-05-01\n[GHI CHÚ]\nGhi chú mới',
  'Managers may update attendance notes but must not change attendance dates.'
);
assert.strictEqual(
  attendancePermissionSheets.ThongTinHocSinh.rows[1][9],
  'Chưa đóng',
  'Yellow warning at six regular-class sessions must set fee status to unpaid in column J.'
);
context.updateAttendance(
  'HV001',
  1,
  '2099-12-31\n[GHI CHÚ]\nGhi chú trợ giảng',
  teacherActor
);
assert.strictEqual(
  savedAttendanceValue,
  '2099-12-31\n[GHI CHÚ]\nGhi chú trợ giảng',
  'Assigned teachers must be able to change attendance dates.'
);
context.updateAttendance(
  'HV001',
  1,
  '2099-12-31\n[GHI CHÚ]\nGhi chú giám đốc',
  { role: 'director' }
);
assert.strictEqual(
  savedAttendanceValue,
  '2099-12-31\n[GHI CHÚ]\nGhi chú giám đốc',
  'Directors must retain the ability to change attendance dates.'
);
context.updateAttendance('HV001', 6, '', { role: 'director' });
assert.strictEqual(
  attendancePermissionSheets.ThongTinHocSinh.rows[1][9],
  'Đã đóng',
  'Removing a session below the regular-class warning threshold must set fee status to paid.'
);
context.updateAttendance('HV001', 9, '2026-06-09', managerActor);
assert.strictEqual(
  savedAttendanceValue,
  '2026-06-09',
  'Managers must write their selected date when the attendance session is empty.'
);
assert.strictEqual(context.getFeeStatusFromWarning_(11, 'Full'), 'Đã đóng');
assert.strictEqual(context.getFeeStatusFromWarning_(12, 'Full'), 'Chưa đóng');
assert.strictEqual(context.getFeeStatusFromWarning_(12, 'Combo'), 'Đã đóng');
assert.strictEqual(context.getFeeStatusFromWarning_(24, 'Combo'), 'Chưa đóng');
assert.strictEqual(context.getFeeStatusFromWarning_(30, 'Combo'), 'Chưa đóng');
context.getSpreadsheet = originalAttendanceGetSpreadsheet;

const activeStudent = ['HV001', 'A', '2000-01-01', 'F', 'L1', '2026-01-01', 'P', '0900', 'Address', 'Đã đóng', 'Note', 'Avatar', 'An'];
const moveSheets = {
  ThongTinHocSinh: makeSheet([['ID'], activeStudent]),
  DiemDanh: makeSheet([['ID'], ['HV001', 'A', '2026-01-01', '01/01/2026', ...Array(39).fill('')]]),
  HocVienNghiHoc: makeSheet([['ID']])
};
context.requireSheet_ = name => moveSheets[name];
moveSheets.ThongTinHocSinh.failNextDelete = true;
assert.throws(
  () => context.moveToInactive('HV001', 'reason'),
  /simulated delete failure/,
  'A failed cross-sheet move must report the original error.'
);
assert.strictEqual(moveSheets.ThongTinHocSinh.rows.filter(row => row[0] === 'HV001').length, 1);
assert.strictEqual(moveSheets.DiemDanh.rows.filter(row => row[0] === 'HV001').length, 1);
assert.strictEqual(moveSheets.HocVienNghiHoc.rows.length, 1);

const activeStudentHeader = Array.from({ length: 14 }, (_value, index) => `Column ${index + 1}`);
activeStudentHeader[0] = 'ID';
activeStudentHeader[13] = 'Loại lớp';
const moveSuccessSheets = {
  ThongTinHocSinh: makeSheet([activeStudentHeader, ['HV003', 'C', '2002-03-04', 'M', 'L2', '2026-02-01', 'PH C', '0912', 'Dia chi C', 'Đã đóng', 'Ghi chu C', 'Avatar C', 'An,Binh', 'Combo']]),
  DiemDanh: makeSheet([['ID'], ['HV003', 'C', '2026-02-01', ...Array(40).fill('')]]),
  HocVienNghiHoc: makeSheet([['ID']])
};
context.requireSheet_ = name => moveSuccessSheets[name];
assert.strictEqual(context.moveToInactive('HV003', 'Nghỉ do chuyển nhà').status, 'success');
const inactiveRow = moveSuccessSheets.HocVienNghiHoc.rows[1];
assert.strictEqual(inactiveRow[8], 'Đã đóng', 'Inactive sheet must preserve fee status in the correct column.');
assert.strictEqual(inactiveRow[9], 'Dia chi C', 'Inactive sheet must preserve address in the correct column.');
assert.strictEqual(inactiveRow[13], 'Nghỉ do chuyển nhà', 'Inactive sheet must preserve the inactive reason.');
assert.strictEqual(inactiveRow[14], 'Combo', 'Moving a student inactive must preserve the class type separately.');
assert.strictEqual(moveSuccessSheets.DiemDanh.rows.filter(row => row[0] === 'HV003').length, 1, 'Moving a student inactive must preserve the attendance row.');

const restoreSheets = {
  ThongTinHocSinh: makeSheet([['ID']]),
  DiemDanh: makeSheet([['ID']]),
  HocVienNghiHoc: makeSheet([['ID'], ['HV002']])
};
context.requireSheet_ = name => restoreSheets[name];
restoreSheets.HocVienNghiHoc.failNextDelete = true;
assert.throws(
  () => context.restoreStudent({ id: 'HV002', name: 'B', assistants: [] }),
  /simulated delete failure/,
  'A failed restore must report the original error.'
);
assert.strictEqual(restoreSheets.ThongTinHocSinh.rows.filter(row => row[0] === 'HV002').length, 0);
assert.strictEqual(restoreSheets.DiemDanh.rows.filter(row => row[0] === 'HV002').length, 0);
assert.strictEqual(restoreSheets.HocVienNghiHoc.rows.filter(row => row[0] === 'HV002').length, 1);

const restoreSuccessSheets = {
  ThongTinHocSinh: makeSheet([activeStudentHeader]),
  DiemDanh: makeSheet([['ID'], ['HV004', 'D', '2026-01-01', '07/01/2026', ...Array(39).fill('')]]),
  HocVienNghiHoc: makeSheet([[
    'ID', 'Name', 'DOB', 'Gender', 'Level', 'Registration', 'Parent', 'Phone',
    'Fee', 'Address', 'Note', 'Avatar', 'Assistants', 'Inactive reason', 'Loại lớp'
  ], [
    'HV004', 'D', '2001-01-01', 'F', 'L3', '2026-01-01',
    'PH D', '0988', 'Đã đóng', 'Dia chi D', 'Ghi chu D', 'Avatar D', 'An', 'Ly do', 'Full'
  ]])
};
context.requireSheet_ = name => restoreSuccessSheets[name];
assert.strictEqual(context.restoreStudent({ id: 'HV004' }).status, 'success');
const restoredRow = restoreSuccessSheets.ThongTinHocSinh.rows[1];
assert.strictEqual(restoredRow[1], 'D');
assert.strictEqual(restoredRow[8], 'Dia chi D');
assert.strictEqual(restoredRow[9], 'Đã đóng');
assert.strictEqual(restoredRow[12], 'An');
assert.strictEqual(restoredRow[13], 'Full', 'Restoring a student must preserve the class type separately.');
assert.strictEqual(restoreSuccessSheets.DiemDanh.rows.length, 2, 'Restoring a student must reuse the preserved attendance row.');
assert.strictEqual(restoreSuccessSheets.DiemDanh.rows[1][3], '07/01/2026', 'Restoring a student must preserve attendance data.');
assert.strictEqual(restoreSuccessSheets.HocVienNghiHoc.rows.some(row => row[0] === 'HV004'), false);

const reactivateSheets = {
  ThongTinHocSinh: makeSheet([
    ['ID', 'Name'],
    ['HV001', 'A'],
    ['HV003', 'C']
  ]),
  DiemDanh: makeSheet([
    ['ID', 'Name'],
    ['HV001', 'A'],
    ['HV002', 'B', '2026-01-02', '08/01/2026', ...Array(39).fill('')],
    ['HV003', 'C']
  ]),
  HocVienNghiHoc: makeSheet([
    ['ID', 'Name', 'DOB', 'Gender', 'Level', 'Registration', 'Parent', 'Phone', 'Fee', 'Address', 'Note', 'Avatar', 'Assistants', 'Inactive reason', 'Loại lớp'],
    ['HV002', 'B', '2002-02-02', 'Nữ', 'L2', '2026-01-02', 'PH B', '0902', 'Đã đóng', 'Dia chi B', 'Ghi chu B', 'Avatar B', 'An', 'Nghỉ', 'Thường']
  ])
};
context.requireSheet_ = name => reactivateSheets[name];
assert.strictEqual(context.restoreStudent({ id: 'HV002' }).status, 'success');
assert.strictEqual(
  reactivateSheets.ThongTinHocSinh.rows.filter(row => row[0] === 'HV002').length,
  1,
  'A restored inactive student must reclaim its original ID.'
);
assert.strictEqual(
  reactivateSheets.HocVienNghiHoc.rows.some(row => row[0] === 'HV002'),
  false,
  'A restored student must leave the inactive sheet.'
);
assert.strictEqual(
  reactivateSheets.DiemDanh.rows.filter(row => row[0] === 'HV002').length,
  1,
  'Restoring must preserve the existing attendance record.'
);
assert.strictEqual(
  context.generateNextStudentId(reactivateSheets.ThongTinHocSinh, reactivateSheets.HocVienNghiHoc),
  'HV004',
  'A new student must receive HV004 after HV001, HV002, and HV003 are already used.'
);

const paymentOriginalGetSpreadsheet = context.getSpreadsheet;
const originalPaymentRequireSheet = context.requireSheet_;
const initialPaymentSessions = Array.from(
  { length: 40 },
  (_value, index) => index < 14 ? `0${index + 1}/11/2026` : ''
);
const paymentStudentValues = Array(14).fill('');
paymentStudentValues[0] = 'HV500';
paymentStudentValues[9] = 'Chưa đóng';
const paymentStudentSheet = makeSheet([
  Array(14).fill(''),
  paymentStudentValues
]);
const paymentAttendanceSheet = makeSheet([
  Array(43).fill(''),
  ['HV500', 'Học viên thử', '01/01/2026', ...initialPaymentSessions]
]);
context.getSpreadsheet = () => ({});
context.requireSheet_ = name => name === 'ThongTinHocSinh'
  ? paymentStudentSheet
  : name === 'DiemDanh'
    ? paymentAttendanceSheet
    : null;
const firstPayment = context.processPayment('HV500', 12);
assert.strictEqual(firstPayment.status, 'success');
assert.strictEqual(
  paymentAttendanceSheet.rows[1].slice(3, 43).filter(Boolean).length,
  2,
  'Renewing a 14-session student with a 12-session package must preserve the two unshifted sessions.'
);
const sessionsAfterFirstPayment = paymentAttendanceSheet.rows[1].slice(3, 43);
assert.strictEqual(
  context.processPayment('HV500', 12, 14).code,
  'PAYMENT_DATA_STALE',
  'A payment request based on the pre-renewal attendance count must be rejected.'
);
const duplicatePayment = context.processPayment('HV500', 12, 2);
assert.strictEqual(duplicatePayment.code, 'PAYMENT_ALREADY_APPLIED');
assert.deepStrictEqual(
  paymentAttendanceSheet.rows[1].slice(3, 43),
  sessionsAfterFirstPayment,
  'A duplicate renewal must not shift attendance a second time.'
);
paymentAttendanceSheet.rows[1][3] = '15/11/2026';
const sessionsAfterAttendanceCorrection = paymentAttendanceSheet.rows[1].slice(3, 43);
assert.strictEqual(
  context.processPayment('HV500', 12).code,
  'PAYMENT_ALREADY_APPLIED',
  'Correcting an existing attendance date must not make a duplicate renewal eligible.'
);
assert.deepStrictEqual(
  paymentAttendanceSheet.rows[1].slice(3, 43),
  sessionsAfterAttendanceCorrection,
  'A duplicate renewal must preserve corrected attendance data.'
);
for (let index = 2; index < 12; index++) {
  paymentAttendanceSheet.rows[1][index + 3] = `0${index + 1}/12/2026`;
}
assert.strictEqual(
  context.processPayment('HV500', 12, 12).status,
  'success',
  'A later renewal must be allowed after attendance has changed since the previous payment.'
);
context.getSpreadsheet = paymentOriginalGetSpreadsheet;
context.requireSheet_ = originalPaymentRequireSheet;

const receiptStudentHeaders = Array(14).fill('');
receiptStudentHeaders[0] = 'ID';
receiptStudentHeaders[4] = 'Cấp Độ';
receiptStudentHeaders[12] = 'Trợ Giảng';
receiptStudentHeaders[13] = 'Loại lớp';
const receiptStudentValues = Array(14).fill('');
receiptStudentValues[0] = 'HV600';
receiptStudentValues[1] = 'Học viên thanh toán';
receiptStudentValues[4] = 'L1';
receiptStudentValues[9] = 'Chưa đóng';
receiptStudentValues[12] = 'An';
receiptStudentValues[13] = 'Thường';
const receiptStudentSheet = makeSheet([receiptStudentHeaders, receiptStudentValues]);
const receiptInactiveSheet = makeSheet([Array(15).fill('')]);
const receiptAttendanceSheet = makeSheet([
  Array(43).fill(''),
  ['HV600', 'Học viên thanh toán', '27/12/2026', ...Array(40).fill('')]
]);
const receiptPaymentSheet = makeSheet([paymentHeaders.slice()]);
const receiptOriginalRequireSheet = context.requireSheet_;
const receiptOriginalGetPaymentFolder = context.getPaymentReceiptFolder_;
const receiptOriginalDriveApp = context.DriveApp;
const receiptFolderId = 'private-payment-folder';
const receiptUrl = 'https://drive.google.com/file/d/receiptFile_01/view';
const receiptThumbnailUrl = 'https://drive.google.com/file/d/receiptThumb_01/view';
context.requireSheet_ = name => name === 'ThongTinHocSinh'
  ? receiptStudentSheet
  : name === 'HocVienNghiHoc'
    ? receiptInactiveSheet
  : name === 'DiemDanh'
    ? receiptAttendanceSheet
    : name === 'Payments'
      ? receiptPaymentSheet
      : null;
context.getPaymentReceiptFolder_ = () => ({ getId: () => receiptFolderId });
context.DriveApp = {
  getFileById: fileId => {
    assert(
      ['receiptFile_01', 'receiptThumb_01'].includes(fileId),
      `Unexpected receipt file requested: ${fileId}`
    );
    let hasParent = true;
    return {
      getMimeType: () => 'image/jpeg',
      getDescription: () => fileId === 'receiptThumb_01'
        ? 'TVG_PAYMENT_RECEIPT_THUMBNAIL:receiptFile_01'
        : '',
      getBlob: () => makeMockBlob(fileId === 'receiptThumb_01' ? 'thumbnail' : 'original'),
      getParents: () => ({
        hasNext: () => hasParent,
        next: () => {
          hasParent = false;
          return { getId: () => receiptFolderId };
        }
      })
    };
  }
};
const paymentWithReceipt = context.processPayment(
  'HV600',
  12,
  0,
  {
    paidAt: '2026-12-27',
    paymentMethod: 'Tiền mặt',
    receiptUrl,
    receiptThumbnailUrl,
    note: 'Đã nhận biên nhận'
  },
  { role: 'manager', name: 'Manager' }
);
assert.strictEqual(paymentWithReceipt.status, 'success');
assert.strictEqual(receiptPaymentSheet.rows.length, 2, 'A successful renewal must append one payment history row.');
assert.strictEqual(receiptPaymentSheet.rows[1][1], 'HV600');
assert.strictEqual(receiptPaymentSheet.rows[1][3], 'An');
assert.strictEqual(receiptPaymentSheet.rows[1][6], 'Tiền mặt');
assert.strictEqual(receiptPaymentSheet.rows[1][7], receiptUrl);
assert.strictEqual(receiptPaymentSheet.rows[1][12], receiptThumbnailUrl);
assert.strictEqual(receiptPaymentSheet.rows[1][8], 'Manager');
assert.strictEqual(receiptPaymentSheet.rows[1][9], 'Đã nhận biên nhận');
assert.strictEqual(
  Object.prototype.toString.call(receiptPaymentSheet.rows[1][0]),
  '[object Date]',
  'Payment dates must retain a full year value for filtering.'
);
assert(!receiptPaymentSheet.rows[1].some(value => typeof value === 'number'), 'Payment history must not record package counts or amounts.');
const receiptThumbnail = context.getPaymentReceipt_(
  { role: 'teacher', name: 'An' },
  'HV600',
  receiptUrl,
  'thumbnail'
);
assert.strictEqual(receiptThumbnail.isThumbnail, true);
assert.strictEqual(
  receiptThumbnail.dataUrl,
  `data:image/jpeg;base64,${Buffer.from('thumbnail').toString('base64')}`,
  'Authorized receipt preview requests must return the linked thumbnail rather than the original image.'
);
assert.throws(
  () => context.getPaymentReceipt_(
    { role: 'teacher', name: 'Bình' },
    'HV600',
    receiptUrl,
    'thumbnail'
  ),
  /không có quyền xem biên nhận/,
  'Teachers must not retrieve receipt thumbnails for students assigned to someone else.'
);
context.requireSheet_ = receiptOriginalRequireSheet;
context.getPaymentReceiptFolder_ = receiptOriginalGetPaymentFolder;
context.DriveApp = receiptOriginalDriveApp;

let masterDataReadCount = 0;
context.readStudents = () => {
  masterDataReadCount++;
  return [
    { id: 'HV001', assistants: ['An'] },
    { id: 'HV002', assistants: ['Bình'] }
  ];
};
context.readInactive = () => [
  { id: 'HV003', assistants: ['An'] },
  { id: 'HV004', assistants: ['Bình'] }
];
let teacherNames = ['An'];
context.readTeachers = () => teacherNames.map(name => ({ name }));
context.readConfig = () => ({ customLevels: [], trackerManager: '' });
context.requireSheet_ = () => ({});
const teacherData = context.getAllData({ name: 'An', role: 'teacher' });
assert.deepStrictEqual(teacherData.data.map(student => student.id), ['HV001']);
assert.deepStrictEqual(teacherData.inactive.map(student => student.id), ['HV003']);
const directorData = context.getAllData({ name: 'Director', role: 'director' });
assert.deepStrictEqual(
  Array.from(directorData.data, student => student.id),
  ['HV001', 'HV002'],
  'Cached master data must still return the complete dataset to director sessions.'
);
assert.strictEqual(masterDataReadCount, 1, 'Concurrent-role reads should reuse the shared compressed dataset.');
context.invalidateApiReadCaches_('updateAttendance');
context.getAllData({ name: 'An', role: 'teacher' });
assert.strictEqual(masterDataReadCount, 2, 'Student writes must invalidate the shared master-data cache.');
context.invalidateApiReadCaches_('updateScheduleAttendance');
context.getAllData({ name: 'An', role: 'teacher' });
assert.strictEqual(masterDataReadCount, 3, 'Schedule attendance must refresh the master attendance view.');
assert.deepStrictEqual(Array.from(context.getCachedLoginTeacherNames_()), ['An']);
teacherNames = ['An', 'Bình'];
assert.deepStrictEqual(
  Array.from(context.getCachedLoginTeacherNames_()),
  ['An'],
  'Login options should reuse the short-lived teacher-name cache.'
);
context.invalidateApiReadCaches_('addTeacher');
assert.deepStrictEqual(Array.from(context.getCachedLoginTeacherNames_()), ['An', 'Bình']);

const handleApiAction = context.handleApiAction;
context.handleApiAction = () => ({ status: 'success', text: '</script>' });
const postResponse = context.doPost({
  parameter: {
    apiRequestId: 'tvg_test_1',
    apiPayload: JSON.stringify({ action: 'verifyLogin', username: 'director', password: 'secret' })
  }
});
assert.match(lastHtml, /window\.parent\.postMessage/);
assert.match(lastHtml, /tvg-api-response/);
assert.match(lastHtml, /tvg_test_1/);
assert.match(lastHtml, /\\u003c\/script>/, 'API responses must escape script-breaking content.');
assert.strictEqual(typeof postResponse.setXFrameOptionsMode, 'function');
context.handleApiAction = handleApiAction;
assert.strictEqual(context.jsonpCallback_('valid.callback_1'), 'valid.callback_1');
assert.strictEqual(context.jsonpCallback_('valid);alert(1)//'), '');
assert(!/params\.callback\s*&&\s*params\.data/.test(backend), 'General API JSONP must be disabled.');

const sourceTask = () => ({
  id: 'task-1',
  title: 'Task',
  createdBy: 'Giám Đốc',
  priority: 1,
  assignees: ['Bình'],
  status: 'NEW',
  rowNumber: 2,
  completionSubmissions: {}
});
context.requireSheet_ = () => taskSheet;
context.trackerTaskRecords_ = () => [task];
context.trackerActor_ = () => ({ name: actorName, role: 'manager' });
task = sourceTask();
assert.throws(
  () => context.trackerAcceptTask_('token', task.id),
  /không được giao/,
  'Managers must not accept tasks assigned to someone else.'
);
assert.strictEqual(writes.length, 0, 'Unauthorized acceptance must not write to the sheet.');
actorName = 'Bình';
assert.strictEqual(context.trackerAcceptTask_('token', task.id).status, 'success');
assert(writes.some(write => write.column === 9 && write.value === 'IN_PROGRESS'));

context.trackerActor_ = () => ({ name: 'Giám Đốc', role: 'director' });
context.trackerIsPersonalTask_ = () => false;
context.trackerValidDate_ = value => /^\d{4}-\d{2}-\d{2}$/.test(value);
context.readTeachers = () => [{ name: 'Bình' }, { name: 'Chi' }];
context.trackerEnsureOutputColumn_ = () => {};
task = { ...sourceTask(), status: 'PENDING' };
assert.throws(
  () => context.trackerUpdateTask_('token', task.id, {
    title: 'Task',
    assignees: ['Chi'],
    startDate: '2026-11-02',
    deadline: '2026-11-03',
    deadlineTime: '17:00'
  }),
  /đang chờ duyệt/,
  'Changing assignees while a task is awaiting approval must be rejected.'
);
task = { ...sourceTask(), status: 'IN_PROGRESS', completionSubmissions: { 'Bình': { submitted: true, note: 'old' } } };
writes.length = 0;
context.trackerUpdateTask_('token', task.id, {
  title: 'Task',
  assignees: ['Chi'],
  startDate: '2026-11-02',
  deadline: '2026-11-03',
  deadlineTime: '17:00'
});
assert(
  writes.some(write => write.column === 23 && write.clear),
  'Changing assignees before approval must clear prior completion submissions.'
);

task = {
  ...sourceTask(),
  status: 'IN_PROGRESS',
  repeatWeekly: true,
  repeatWeek: '2026-10-26',
  startDate: '2026-10-26',
  deadline: '2026-10-30',
  deadlineTime: '17:00',
  completionSubmissions: {}
};
context.trackerCurrentWeekStart_ = () => '2026-11-02';
writes.length = 0;
context.trackerApplyWeeklyTaskChanges_(taskSheet, [task]);
assert(
  writes.some(write => write.column === 20 && write.numColumns === 3 && write.clear),
  'Recurring tasks must clear the prior cycle progress, blocker, and report timestamp.'
);
scriptProperties.delete('TRACKER_LAST_WEEKLY_MAINTENANCE');
let weeklyTaskReadCount = 0;
const originalTrackerTaskRecords = context.trackerTaskRecords_;
context.trackerTaskRecords_ = () => {
  weeklyTaskReadCount++;
  return [task];
};
assert.strictEqual(context.trackerMaintainWeeklyTasks_(taskSheet), true);
assert.strictEqual(context.trackerMaintainWeeklyTasks_(taskSheet), false);
assert.strictEqual(
  weeklyTaskReadCount,
  1,
  'Weekly archive and recurring-task maintenance must scan tasks only once per week.'
);
context.trackerTaskRecords_ = originalTrackerTaskRecords;

task = {
  ...sourceTask(),
  status: 'IN_PROGRESS',
  priority: 1,
  assignees: ['An', 'Bình'],
  completionSubmissions: {}
};
context.trackerActor_ = () => ({ name: actorName, role: 'teacher' });
context.trackerIsPersonalTask_ = () => false;
context.trackerEnsureOutputColumn_ = () => {};
actorName = 'An';
const originalQueueApiAction = context.queueApiAction_;
const originalDispatchApiWriteWithLock = context.dispatchApiWriteWithLock_;
context.queueApiAction_ = () => {
  throw new Error('New writes must not enter the queue.');
};
context.dispatchApiWriteWithLock_ = (payload, actor) => {
  assert.strictEqual(payload.queueRequestId, 'queue-test-1');
  assert.strictEqual(actor.name, 'An');
  return { status: 'success', mode: 'direct' };
};
const queuedWrite = context.handleApiAction({
  action: 'trackerRequestCompletion',
  token: 'token',
  queueRequestId: 'queue-test-1',
  taskId: 'task-1',
  note: 'Direct output'
});
assert.strictEqual(queuedWrite.status, 'success', 'Legacy queue IDs must not queue new writes.');
assert.strictEqual(queuedWrite.mode, 'direct', 'New writes must use the direct locked path.');
context.queueApiAction_ = originalQueueApiAction;
context.dispatchApiWriteWithLock_ = originalDispatchApiWriteWithLock;
const originalGetSpreadsheet = context.getSpreadsheet;
const originalTrackerActor = context.trackerActor_;
const originalDispatchApiAction = context.dispatchApiAction_;
const originalScriptApp = context.ScriptApp;
const queueRows = [];
const queueSheet = {
  getLastRow: () => queueRows.length,
  getRange(row, column, numRows = 1, numColumns = 1) {
    return {
      getValues() {
        return queueRows.slice(row - 1, row - 1 + numRows)
          .map(values => values.slice(column - 1, column - 1 + numColumns));
      },
      setValues(values) {
        values.forEach((value, index) => {
          const targetRow = row - 1 + index;
          while (queueRows.length <= targetRow) queueRows.push([]);
          queueRows[targetRow].splice(column - 1, value.length, ...value);
        });
      },
      createTextFinder(value) {
        return {
          matchEntireCell() { return this; },
          findNext() {
            const index = queueRows.findIndex(values => String(values[column - 1]) === value);
            return index < 0 ? null : { getRow: () => index + 1 };
          }
        };
      }
    };
  },
  appendRow(row) { queueRows.push(row); },
  setFrozenRows() {},
  hideSheet() {},
  deleteRow(row) { queueRows.splice(row - 1, 1); }
};
context.getSpreadsheet = () => ({
  getSheetByName: name => name === 'ApiRequestQueue' && queueRows.length ? queueSheet : null,
  insertSheet: () => queueSheet
});
context.trackerActor_ = () => ({ name: 'Giám Đốc', role: 'director' });
const processedQueueNotes = [];
context.dispatchApiAction_ = payload => {
  processedQueueNotes.push(payload.note);
  return { status: 'success', note: payload.note };
};
let queueTriggers = [];
context.ScriptApp = {
  getProjectTriggers: () => queueTriggers.slice(),
  deleteTrigger: trigger => { queueTriggers = queueTriggers.filter(item => item !== trigger); },
  newTrigger(handler) {
    return {
      timeBased() { return this; },
      after() { return this; },
      create() {
        const trigger = { getHandlerFunction: () => handler };
        queueTriggers.push(trigger);
        return trigger;
      }
    };
  }
};
const queuedFirst = context.queueApiAction_({
  action: 'trackerSaveNote',
  queueRequestId: 'queue-worker-1',
  taskId: 'task-1',
  note: 'First'
}, { name: 'Giám Đốc', role: 'director' });
const queuedSecond = context.queueApiAction_({
  action: 'trackerSaveNote',
  queueRequestId: 'queue-worker-2',
  taskId: 'task-1',
  note: 'Second'
}, { name: 'Giám Đốc', role: 'director' });
assert.strictEqual(queuedFirst.status, 'queued');
assert.strictEqual(queuedSecond.status, 'queued');
context.processQueuedApiRequests_();
assert.deepStrictEqual(processedQueueNotes, ['First', 'Second'], 'The queue worker must process writes in order.');
context.trackerActor_ = () => ({ name: 'Giám Đốc', role: 'director' });
const completedQueueStatus = context.trackerQueueStatus_('director-token', 'queue-worker-2');
assert.strictEqual(completedQueueStatus.request.state, 'DONE');
assert.strictEqual(completedQueueStatus.request.result.note, 'Second');
context.getSpreadsheet = originalGetSpreadsheet;
context.trackerActor_ = originalTrackerActor;
context.dispatchApiAction_ = originalDispatchApiAction;
context.ScriptApp = originalScriptApp;
lockDepth = 0;
maximumLockDepth = 0;
lockCount = 0;
actorName = 'An';
const firstSubmission = context.handleApiAction({
  action: 'trackerRequestCompletion',
  token: 'token',
  taskId: task.id,
  note: 'Output An'
});
assert.strictEqual(firstSubmission.taskStatus, 'IN_PROGRESS');
actorName = 'Bình';
const secondSubmission = context.handleApiAction({
  action: 'trackerRequestCompletion',
  token: 'token',
  taskId: task.id,
  note: 'Output Bình'
});
assert.strictEqual(secondSubmission.taskStatus, 'PENDING');
assert.strictEqual(lockCount, 2, 'Each write request should acquire exactly one ScriptLock.');
assert.strictEqual(maximumLockDepth, 1, 'Completion submission must not acquire ScriptLock recursively.');

const frontend = fs.readFileSync('app.js', 'utf8');
const trackerPage = fs.readFileSync('executive-tracker.html', 'utf8');
const localServer = fs.readFileSync('server.js', 'utf8');
assert.doesNotMatch(
  frontend,
  /queueRequestId|waitForQueuedApiCall|API_QUEUED_WRITE_ACTIONS/,
  'New frontend writes must not be queued or poll the queue status endpoint.'
);
assert(
  frontend.includes('DATA_REFRESH_DEBOUNCE_MS = 1000')
    && frontend.includes('DATA_REFRESH_MIN_INTERVAL_MS = 15000')
    && frontend.includes('dataFetchedMutationVersion >= dataRefreshVersion'),
  'Full-sheet refreshes after mutations must be coalesced and rate-limited.'
);
assert.doesNotMatch(
  backend,
  /if\s*\(payload\.queueRequestId\)\s*\{\s*const queued = queueApiAction_/,
  'New backend writes must not enter the legacy queue based on a client request ID.'
);
assert(
  frontend.includes("retryButton.style.display = loginTeacherOptionsError ? 'inline-flex' : 'none'"),
  'The retry button must stay hidden after successful loading even when UI icon styles are applied.'
);
assert(
  frontend.includes("const cachedTeachersKey = 'TV_GLOBAL_LOGIN_TEACHERS'")
    && frontend.includes('submitButton.disabled = assistantTeachers.length === 0'),
  'Cached teacher names must keep the login selector usable while the server refreshes in the background.'
);
assert.match(
  backend,
  /role: 'director',\s+mustChangePassword: false/,
  'Director login must enter the dashboard without a forced password-change redirect.'
);
assert.doesNotMatch(
  backend,
  /actor\.mustChangePassword && actor\.role !== 'director'/,
  'Accounts must not be blocked from application actions by a forced password-change flag.'
);
assert.doesNotMatch(
  frontend,
  /TV_GLOBAL_MUST_CHANGE_PASSWORD/,
  'The frontend must not redirect users with a stale forced password-change flag.'
);
const reviewNoticeHelper = frontend.match(/function collectNewTeacherTaskReviewNotices\(tasks, notifiedKeys\) \{[\s\S]*?\n    \}/);
assert(reviewNoticeHelper, 'Teacher task return notices must be deduplicated by task review update.');
const collectReviewNotices = new Function(
  'tasks',
  'notifiedKeys',
  `${reviewNoticeHelper[0]}\nreturn collectNewTeacherTaskReviewNotices(tasks, notifiedKeys);`
);
const rejectedTask = {
  id: 'task-1',
  title: 'Điền danh sách',
  status: 'IN_PROGRESS',
  updatedAt: '2026-11-02T10:00:00.000Z',
  reviewNote: 'Thiếu thông tin ở dòng 3.'
};
const noticeKey = JSON.stringify([rejectedTask.id, rejectedTask.updatedAt, rejectedTask.reviewNote]);
assert.strictEqual(
  collectReviewNotices([rejectedTask], []).length,
  1,
  'A newly returned task with a reason must notify its assignee.'
);
assert.strictEqual(
  collectReviewNotices([rejectedTask], [noticeKey]).length,
  0,
  'Refreshing the same returned task must not notify the assignee repeatedly.'
);
assert.strictEqual(
  collectReviewNotices([{ ...rejectedTask, status: 'PENDING' }], []).length,
  0,
  'A task awaiting review must not be presented as returned.'
);
assert(frontend.includes("method: 'POST'")
  && frontend.includes("'text/plain;charset=utf-8'")
  && frontend.includes('requestApi(GOOGLE_APPS_SCRIPT_URL)'),
  'Main frontend must POST API payloads directly to Apps Script from static hosting.');
assert(frontend.includes('request.token || token ||'), 'Main frontend must attach the active session token to API calls.');
assert(!frontend.includes('docs.google.com/spreadsheets/d/${spreadsheetId}/gviz'), 'Frontend must not read teacher passwords from public Sheets CSV.');
assert(frontend.includes("const requestToken = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');")
  && frontend.includes('if (!currentUserRole || !requestToken) return false;'), 'Student data must not load before login.');
assert(frontend.includes('newStudent: String(newStudent)'), 'Avatar uploads must identify new-student requests for server-side authorization.');
assert(frontend.includes('pwd.length < 4 || pwd.length > 128'), 'New teacher accounts must require passwords between 4 and 128 characters.');
assert(frontend.includes('newPwd.length < 4 || newPwd.length > 128'), 'Password changes must require passwords between 4 and 128 characters.');
assert(trackerPage.includes('Tuần hiện tại:')
  && trackerPage.includes('day >= start && day <= end'),
  'Task timelines must display the current week and only mark task-active days within it.');
assert(trackerPage.includes('@media (min-width: 701px) and (max-width: 1100px)')
  && trackerPage.includes('#management-section tbody tr'),
  'Assignment and approval tables must reflow into readable cards on compact desktop widths.');
assert(trackerPage.includes('id="tracker-loading"')
  && trackerPage.includes('id="tracker-sync-status"')
  && trackerPage.includes('id="tracker-manual-refresh"'),
  'Tracker must expose loading, synchronization and manual refresh states.');
assert(trackerPage.includes('const TRACKER_REFRESH_INTERVAL_MS = 60000;')
  && trackerPage.includes('const remainingMs = TRACKER_REFRESH_INTERVAL_MS - (Date.now() - lastTrackerRefreshAt);'),
  'Tracker background refresh must use a 60-second interval and only resume immediately when stale.');
assert(trackerPage.includes("&& !['teacher', 'manager'].includes(globalRole)"),
  'Manager sessions must be allowed through the local role gate for the manager Tracker.');
assert(trackerPage.includes("role === 'manager' && task.status === 'IN_PROGRESS' && !personal")
  && trackerPage.includes('id="tracker-completion-note-${escapeHtml(task.id)}"'),
  'Managers assigned to a team task must have a result field before submitting completion.');
assert(trackerPage.includes('TV_GLOBAL_TRACKER_PENDING_VIEW')
  && frontend.includes('TV_GLOBAL_TRACKER_PENDING_VIEW')
  && frontend.includes('window.location.replace(`executive-tracker.html?view=${encodeURIComponent(pendingView)}`)'),
  'Expired Tracker sessions must return users to login and reopen the same role entry after reauthentication.');
scriptCache.set('LOGIN_ATTEMPTS_director', '10');
assert.match(
  context.verifyLogin_('director', 'anything').message,
  /10 phút/,
  'Login attempts must be throttled after the configured failure limit.'
);
scriptCache.delete('LOGIN_ATTEMPTS_director');
assert(localServer.includes("app.listen(PORT, '127.0.0.1'"), 'The local API must not bind to public network interfaces.');
assert(!localServer.includes("app.use('/uploads'"), 'The legacy public upload directory must stay disabled.');
assert(trackerPage.includes("['apiPayload', JSON.stringify({ action, ...payload })]"), 'Tracker frontend must POST API payloads.');
assert(!frontend.includes('callAppsScriptPostMessage'),
  'Main frontend must not rely on the Apps Script iframe postMessage bridge.');
assert(trackerPage.includes('event.source !== frame.contentWindow'), 'Tracker frontend must validate the iframe message source.');
assert(!frontend.includes('callJsonp'), 'Main frontend must not fall back to JSONP.');
assert(!trackerPage.includes('callJsonp'), 'Tracker frontend must not call APIs with JSONP.');

console.log('Tracker behavior checks passed: password compatibility, POST transport, authorization, pending edits, weekly reset, and group completion.');
