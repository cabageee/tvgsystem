const assert = require('assert');
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const backend = fs.readFileSync(path.join(__dirname, 'tracker-backend.gs.txt'), 'utf8');
const scheduleHeadersMatch = backend.match(/const SCHEDULE_HEADERS_ = \[([\s\S]*?)\n\];/);
assert(scheduleHeadersMatch, 'Schedule column definitions are missing.');
const scheduleHeaders = new Function(`return [${scheduleHeadersMatch[1]}];`)();

function getBackendFunction(name) {
  const start = backend.indexOf(`function ${name}(`);
  assert.notStrictEqual(start, -1, `${name} backend function is missing.`);
  const end = backend.indexOf('\n}', start);
  assert.notStrictEqual(end, -1, `${name} backend function end is missing.`);
  return backend.slice(start, end + 2);
}

function compileBackendFunction(name, dependencies) {
  const names = Object.keys(dependencies);
  const values = names.map(dependency => dependencies[dependency]);
  return new Function(...names, `${getBackendFunction(name)}\nreturn ${name};`)(...values);
}

function createScheduleRecord(type, fields) {
  const row = new Array(scheduleHeaders.length).fill('');
  row[0] = type;
  Object.keys(fields).forEach(header => {
    row[scheduleHeaders.indexOf(header)] = fields[header];
  });
  return row;
}

function verifyEditingOneScheduledLesson() {
  const actor = { name: 'Manager', role: 'manager' };
  const originalEvent = {
    id: 'event-to-edit',
    studentId: 'student-1',
    taId: 'Old assistant',
    scheduleType: 'FIXED',
    lessonDate: '2099-12-30',
    startTime: '09:00',
    endTime: '10:00',
    status: 'SCHEDULED',
    notes: 'old note'
  };
  let updatedRecord;
  let conflictExclusion;
  const scheduleSave = compileBackendFunction('scheduleSave_', {
    trackerActor_: () => actor,
    scheduleStudentFromInput_: () => ({ id: 'student-1', name: 'Student' }),
    scheduleActorCanManageStudent_: () => true,
    scheduleActorCanManageEvent_: () => true,
    scheduleEventRows_: () => [originalEvent],
    readTeachers: () => [{ name: 'Old assistant' }, { name: 'New assistant' }],
    requireSheet_: () => ({}),
    TAB: { TEACHERS: 'Teachers' },
    scheduleMinutes_: time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)),
    scheduleTimeRange_: () => null,
    trackerValidDate_: value => /^\d{4}-\d{2}-\d{2}$/.test(value),
    scheduleCheckConflict_: (_token, _schedule, excludedId) => {
      conflictExclusion = excludedId;
      return { status: 'success' };
    },
    scheduleConflictMessage_: () => 'Schedule conflict',
    scheduleUpdateRecordForStudent_: (studentId, eventId, updates, appendedRecords) => {
      updatedRecord = { studentId, eventId, updates, appendedRecords };
    },
    scheduleAuditFields_: () => ({}),
    scheduleNotifyFields_: () => ({}),
    scheduleRecordRow_: type => [type]
  });

  const result = scheduleSave('manager-token', {
    studentId: 'student-1',
    scheduleType: 'FLEXIBLE',
    lessonDate: '2099-12-31',
    startTime: '10:00',
    endTime: '11:30',
    teacher: 'New assistant',
    notes: 'updated note'
  }, originalEvent);

  assert.strictEqual(result.status, 'success');
  assert.strictEqual(conflictExclusion, originalEvent.id, 'Editing must exclude the existing event from conflict checks.');
  assert.strictEqual(updatedRecord.studentId, 'student-1');
  assert.strictEqual(updatedRecord.eventId, originalEvent.id);
  assert.strictEqual(updatedRecord.updates['Lesson Date'], '2099-12-31');
  assert.strictEqual(updatedRecord.updates['Start Time'], '10:00');
  assert.strictEqual(updatedRecord.updates['End Time'], '11:30');
  assert.strictEqual(updatedRecord.updates['TA ID'], 'New assistant');
  assert.strictEqual(updatedRecord.updates.Notes, 'updated note');
  assert.strictEqual(updatedRecord.updates['Schedule Type'], 'FIXED', 'Changing one occurrence must retain its series type.');
}

function verifyEndingRecurringSchedule() {
  const seriesId = 'series-to-end';
  const rows = [
    scheduleHeaders,
    createScheduleRecord('SERIES', {
      ID: seriesId,
      'Student ID': 'student-1',
      'Series ID': seriesId,
      Status: 'ACTIVE'
    }),
    createScheduleRecord('EVENT', {
      ID: 'past-event',
      'Student ID': 'student-1',
      'Series ID': seriesId,
      'Lesson Date': '2026-12-10',
      Status: 'SCHEDULED'
    }),
    createScheduleRecord('EVENT', {
      ID: 'future-event',
      'Student ID': 'student-1',
      'Series ID': seriesId,
      'Lesson Date': '2026-12-12',
      Status: 'SCHEDULED'
    }),
    createScheduleRecord('EVENT', {
      ID: 'attended-future-event',
      'Student ID': 'student-1',
      'Series ID': seriesId,
      'Lesson Date': '2026-12-13',
      Status: 'PRESENT'
    })
  ];
  const sheet = {
    getLastRow: () => rows.length,
    getRange(row, column, numRows, numColumns) {
      return {
        getValues: () => rows.slice(row - 1, row - 1 + numRows)
          .map(values => values.slice(column - 1, column - 1 + numColumns)),
        setValue: value => {
          rows[row - 1][column - 1] = value;
        }
      };
    }
  };
  const auditActions = [];
  const updateSeries = compileBackendFunction('scheduleUpdateSeries_', {
    trackerActor_: () => ({ name: 'Manager', role: 'manager' }),
    scheduleEditSeries_: () => { throw new Error('EDIT should not run for END.'); },
    requireSheet_: () => sheet,
    TAB: { SCHEDULE: 'Schedule' },
    SCHEDULE_HEADERS_: scheduleHeaders,
    scheduleColumnIndex_: name => scheduleHeaders.indexOf(name) + 1,
    formatDate: () => '2026-12-11',
    scheduleFormatDateValue_: value => String(value || ''),
    scheduleAudit_: (_seriesId, action) => auditActions.push(action)
  });

  const result = updateSeries('manager-token', seriesId, 'END', {});

  assert.strictEqual(result.status, 'success');
  assert.strictEqual(rows[1][scheduleHeaders.indexOf('Status')], 'ENDED');
  assert.strictEqual(rows[1][scheduleHeaders.indexOf('Effective Until')], '2026-12-11');
  assert.strictEqual(rows[2][scheduleHeaders.indexOf('Status')], 'SCHEDULED', 'Past sessions must remain unchanged.');
  assert.strictEqual(rows[3][scheduleHeaders.indexOf('Status')], 'CANCELLED', 'Future scheduled sessions must be stopped.');
  assert.strictEqual(rows[4][scheduleHeaders.indexOf('Status')], 'PRESENT', 'Attendance already recorded must be preserved.');
  assert.deepStrictEqual(auditActions, ['SERIES_END']);
}

function verifyDeletingOneScheduledLesson() {
  const writtenValues = new Map();
  const auditActions = [];
  const notifications = [];
  const event = {
    id: 'event-to-delete',
    studentId: 'student-1',
    lessonDate: '2099-12-30',
    status: 'SCHEDULED',
    rowNumber: 2
  };
  const sheet = {
    getRange(row, column) {
      return {
        setValue: value => writtenValues.set(`${row}:${column}`, value)
      };
    }
  };
  const deleteSchedule = compileBackendFunction('scheduleDelete_', {
    trackerActor_: () => ({ name: 'Manager', role: 'manager' }),
    scheduleEventRows_: () => [event],
    scheduleActorCanManageEvent_: () => true,
    requireSheet_: () => sheet,
    TAB: { SCHEDULE: 'Schedule' },
    scheduleColumnIndex_: name => scheduleHeaders.indexOf(name) + 1,
    scheduleAudit_: (_eventId, action) => auditActions.push(action),
    scheduleNotify_: (...args) => notifications.push(args)
  });

  const result = deleteSchedule('manager-token', { id: event.id, student: 'Student' });

  assert.strictEqual(result.status, 'success');
  assert.strictEqual(writtenValues.get(`2:${scheduleHeaders.indexOf('Status') + 1}`), 'CANCELLED');
  assert(writtenValues.has(`2:${scheduleHeaders.indexOf('Updated At') + 1}`));
  assert.deepStrictEqual(auditActions, ['CANCEL']);
  assert.strictEqual(notifications.length, 1);
  assert.match(notifications[0][3], /đã được hủy/);
}

function verifyCreatingMakeupLesson() {
  const appendedRecords = [];
  const auditActions = [];
  const notifications = [];
  const todayDate = new Date();
  const today = todayDate.toISOString().slice(0, 10);
  const yesterdayDate = new Date(todayDate);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toISOString().slice(0, 10);
  const tomorrowDate = new Date(todayDate);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = tomorrowDate.toISOString().slice(0, 10);
  const originalEvent = {
    id: 'original-event',
    studentId: 'student-1',
    lessonDate: yesterday,
    scheduleType: 'FIXED',
    status: 'ABSENT'
  };
  let eventRows = [originalEvent];
  const absenceCutoff = compileBackendFunction('scheduleAbsenceCutoff_', {
    formatDate: date => date.toISOString().slice(0, 10)
  });
  const createMakeup = compileBackendFunction('scheduleCreateMakeup_', {
    trackerActor_: () => ({ name: 'Manager', role: 'manager' }),
    scheduleStudentById_: () => ({ id: 'student-1', name: 'Student' }),
    scheduleActorCanManageStudent_: () => true,
    scheduleEventRows_: () => eventRows,
    formatDate: () => today,
    scheduleAbsenceCutoff_: absenceCutoff,
    getSpreadsheet: () => ({
      getSheetByName: () => ({ getDataRange: () => ({ getValues: () => [
        ['ID', 'Name', 'Reg Date', 'Session 1'],
        ['student-1', 'Student', '', '']
      ] }) })
    }),
    scheduleAttendanceMatchesEvent_: () => false,
    readTeachers: () => [{ name: 'Assistant' }],
    requireSheet_: () => ({}),
    TAB: { TEACHERS: 'Teachers' },
    scheduleCheckConflict_: () => ({ status: 'success' }),
    Utilities: { getUuid: () => 'makeup-event' },
    scheduleAppendRecord_: (type, fields) => appendedRecords.push({ type, fields }),
    scheduleAudit_: (_eventId, action) => auditActions.push(action),
    scheduleNotify_: (...args) => notifications.push(args)
  });

  const result = createMakeup('manager-token', {
    studentId: 'student-1',
    originalEventId: originalEvent.id,
    lessonDate: tomorrow,
    startTime: '10:00',
    endTime: '11:00',
    teacher: 'Assistant',
    reason: 'Rescheduled'
  });

  assert.strictEqual(result.status, 'success');
  assert.strictEqual(result.eventId, 'makeup-event');
  assert.strictEqual(appendedRecords[0].type, 'EVENT');
  assert.strictEqual(appendedRecords[0].fields['Schedule Type'], 'MAKEUP');
  assert.strictEqual(appendedRecords[0].fields.Status, 'MAKEUP');
  assert.strictEqual(appendedRecords[0].fields['Original Event ID'], originalEvent.id);
  assert.strictEqual(appendedRecords[0].fields.Notes, 'Rescheduled');
  assert.deepStrictEqual(auditActions, ['CREATE_MAKEUP']);
  assert.strictEqual(notifications.length, 1);

  eventRows = [originalEvent, {
    id: 'active-makeup',
    studentId: 'student-1',
    lessonDate: tomorrow,
    scheduleType: 'MAKEUP',
    originalEventId: originalEvent.id,
    status: 'MAKEUP'
  }];
  assert.throws(
    () => createMakeup('manager-token', {
      studentId: 'student-1',
      originalEventId: originalEvent.id,
      lessonDate: tomorrow,
      startTime: '11:00',
      endTime: '12:00',
      teacher: 'Assistant'
    }),
    /đang xếp hoặc đã được hoàn tất/,
    'A second active makeup must not be booked for the same absence.'
  );
  eventRows = [originalEvent, {
    id: 'missed-makeup',
    studentId: 'student-1',
    lessonDate: yesterday,
    scheduleType: 'MAKEUP',
    originalEventId: originalEvent.id,
    status: 'MAKEUP'
  }];
  assert.doesNotThrow(
    () => createMakeup('manager-token', {
      studentId: 'student-1',
      originalEventId: originalEvent.id,
      lessonDate: tomorrow,
      startTime: '11:00',
      endTime: '12:00',
      teacher: 'Assistant'
    }),
    'A missed makeup may be rescheduled before the original absence expires.'
  );
  const oldDate = new Date(todayDate);
  oldDate.setDate(oldDate.getDate() - 38);
  originalEvent.lessonDate = oldDate.toISOString().slice(0, 10);
  originalEvent.status = 'ABSENT';
  eventRows = [originalEvent];
  assert.throws(
    () => createMakeup('manager-token', {
      studentId: 'student-1',
      originalEventId: originalEvent.id,
      lessonDate: tomorrow,
      startTime: '11:00',
      endTime: '12:00',
      teacher: 'Assistant'
    }),
    /hết hạn 37 ngày/,
    'An expired absence cannot be linked to a new makeup.'
  );
}

function verifyMakeupLinkExpiration() {
  const events = [
    { id: 'old-original', studentId: 'student-1', lessonDate: '2099-01-01' },
    { id: 'pending-makeup', studentId: 'student-1', scheduleType: 'MAKEUP', originalEventId: 'old-original', status: 'MAKEUP' },
    { id: 'completed-makeup', studentId: 'student-1', scheduleType: 'MAKEUP', originalEventId: 'old-original', status: 'PRESENT' },
    { id: 'orphan-makeup', studentId: 'student-1', scheduleType: 'MAKEUP', originalEventId: 'missing-original', status: 'MAKEUP' }
  ];
  const updates = [];
  const expireLinks = compileBackendFunction('scheduleExpireMakeupLinks_', {
    scheduleEventRows_: () => events,
    scheduleUpdateRecordForStudent_: (...args) => updates.push(args)
  });
  expireLinks({ role: 'manager' }, [], '2099-02-01');
  assert.deepStrictEqual(
    updates.map(update => update[1]).sort(),
    ['orphan-makeup', 'pending-makeup'],
    'Expired pending links must be cleared while completed makeup history remains linked.'
  );
  assert(updates.every(update => update[2]['Original Event ID'] === ''));
}

function verifyScheduleMutationAuthorization() {
  const event = { id: 'foreign-event', studentId: 'student-2' };
  const teacherActor = { name: 'Assistant A', role: 'teacher' };
  const deleteSchedule = compileBackendFunction('scheduleDelete_', {
    trackerActor_: () => teacherActor,
    scheduleEventRows_: () => [event],
    scheduleActorCanManageEvent_: () => false
  });
  assert.throws(
    () => deleteSchedule('teacher-token', { id: event.id }),
    /không có quyền hủy/,
    'A teacher must not cancel an unassigned student’s schedule.'
  );
  const updateAttendance = compileBackendFunction('scheduleUpdateAttendance_', {
    trackerActor_: () => teacherActor,
    scheduleEventRows_: () => [event],
    scheduleActorCanManageEvent_: () => false
  });
  assert.throws(
    () => updateAttendance('teacher-token', event.id, 'PRESENT'),
    /không có quyền điểm danh/,
    'A teacher must not mark attendance for an unassigned student.'
  );
  const createMakeup = compileBackendFunction('scheduleCreateMakeup_', {
    trackerActor_: () => teacherActor,
    scheduleStudentById_: () => ({ id: 'student-2', name: 'Other student' }),
    scheduleActorCanManageStudent_: () => false
  });
  assert.throws(
    () => createMakeup('teacher-token', { studentId: 'student-2' }),
    /không có quyền tạo buổi học bù/,
    'A teacher must not book makeup for an unassigned student.'
  );
}

function verifyTeacherScheduleReadScope() {
  const today = new Date().toISOString().slice(0, 10);
  const students = [
    ['ID', 'Name', '', '', 'Level', '', '', '', '', '', '', '', 'Assistants'],
    ['assigned', 'Assigned student', '', '', 'L1', '', '', '', '', '', '', '', 'Assistant A'],
    ['unassigned', 'Other student', '', '', 'L1', '', '', '', '', '', '', '', 'Assistant B']
  ];
  const events = [
    { id: 'assigned-event', studentId: 'assigned', lessonDate: '2099-12-30', status: 'SCHEDULED' },
    { id: 'foreign-event', studentId: 'unassigned', lessonDate: '2099-12-30', status: 'SCHEDULED' }
  ];
  const scheduleGet = compileBackendFunction('scheduleGet_', {
    trackerActor_: () => ({ role: 'teacher', name: 'Assistant A' }),
    migrateLegacyScheduleData_: () => {},
    requireSheet_: () => ({ getDataRange: () => ({ getValues: () => students }) }),
    ensureStudentScheduleColumn_: () => 14,
    TAB: { STUDENTS: 'Students', ATTENDANCE: 'Attendance' },
    scheduleActorCanManageStudent_: (actor, student) =>
      actor.role !== 'teacher' || student.assistants.includes(actor.name),
    splitAssistants: value => String(value || '').split(',').map(name => name.trim()).filter(Boolean),
    scheduleStoreRead_: () => [],
    scheduleExpireMakeupLinks_: () => {},
    getSpreadsheet: () => ({
      getSheetByName: () => ({ getDataRange: () => ({ getValues: () => [['ID', 'Name', 'Reg']] }) })
    }),
    scheduleEventRows_: () => events,
    formatDate: () => today,
    parseSessionEntry_: value => ({ date: String(value || '').split('\n')[0], eventId: '', note: '' }),
    scheduleAttendanceDateMatches_: () => false,
    scheduleAttendanceMatchesEvent_: () => false,
    scheduleAbsenceCutoff_: () => today,
    scheduleVietnameseDay_: () => '',
    scheduleGroupEvents_: scheduleEvents => scheduleEvents
  });
  const result = scheduleGet('teacher-token');
  assert.deepStrictEqual(result.students.map(student => student.id), ['assigned']);
  assert.deepStrictEqual(result.schedule.map(event => event.id), ['assigned-event']);
}

function verifyAttendanceSyncAndAutomaticAbsence() {
  const today = new Date().toISOString().slice(0, 10);
  const yesterdayDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const yesterday = yesterdayDate.toISOString().slice(0, 10);
  const sessionNoteSeparator = '\n[GHI CHÚ]\n';
  const parseSessionEntry = compileBackendFunction('parseSessionEntry_', {
    SESSION_NOTE_SEPARATOR_: sessionNoteSeparator
  });
  const dateMatches = compileBackendFunction('scheduleAttendanceDateMatches_', {
    formatDate: date => date.toISOString().slice(0, 10),
    parseSessionEntry_: parseSessionEntry
  });
  const eventIdFromAttendance = compileBackendFunction('scheduleAttendanceEventId_', {
    parseSessionEntry_: parseSessionEntry
  });
  const matchesAttendanceEvent = compileBackendFunction('scheduleAttendanceMatchesEvent_', {
    scheduleAttendanceEventId_: eventIdFromAttendance,
    scheduleAttendanceDateMatches_: dateMatches
  });
  const attendanceEntry = `${yesterday}${sessionNoteSeparator}Điểm danh buổi học`;
  assert(
    dateMatches(attendanceEntry, yesterday),
    'Attendance dates with a saved note must still match the scheduled lesson.'
  );

  const scheduleUpdateRecordCalls = [];
  const syncAttendance = compileBackendFunction('scheduleSyncAttendanceFromMaster_', {
    scheduleEventRows_: () => [{
      id: 'attendance-event',
      studentId: 'student-1',
      lessonDate: yesterday,
      status: 'SCHEDULED'
    }],
    scheduleAttendanceMatchesEvent_: matchesAttendanceEvent,
    scheduleUpdateRecordForStudent_: (...args) => scheduleUpdateRecordCalls.push(args)
  });
  syncAttendance('student-1', attendanceEntry, { role: 'director' });
  assert.strictEqual(scheduleUpdateRecordCalls.length, 1);
  assert.strictEqual(scheduleUpdateRecordCalls[0][2].Status, 'PRESENT');

  const studentRows = [
    ['ID', 'Name', '', '', 'Level', '', '', '', '', '', '', '', 'Assistants'],
    ['student-1', 'Student', '', '', 'L1', '', '', '', '', '', '', '', '']
  ];
  const attendanceRows = [
    ['ID', 'Name', 'Registration Date', 'Session 1'],
    ['student-1', 'Student', '', '']
  ];
  const createScheduleGet = event => compileBackendFunction('scheduleGet_', {
    trackerActor_: () => ({ role: 'director', name: 'Director' }),
    migrateLegacyScheduleData_: () => {},
    requireSheet_: () => ({ getDataRange: () => ({ getValues: () => studentRows }) }),
    ensureStudentScheduleColumn_: () => 14,
    TAB: { STUDENTS: 'Students', ATTENDANCE: 'Attendance' },
    scheduleActorCanManageStudent_: () => true,
    splitAssistants: () => [],
    scheduleStoreRead_: () => [],
    scheduleExpireMakeupLinks_: () => {},
    getSpreadsheet: () => ({
      getSheetByName: () => ({ getDataRange: () => ({ getValues: () => attendanceRows }) })
    }),
    scheduleEventRows_: () => [event],
    formatDate: date => date.toISOString().slice(0, 10),
    parseSessionEntry_: parseSessionEntry,
    scheduleAttendanceDateMatches_: dateMatches,
    scheduleAttendanceMatchesEvent_: matchesAttendanceEvent,
    scheduleAbsenceCutoff_: compileBackendFunction('scheduleAbsenceCutoff_', {
      formatDate: date => date.toISOString().slice(0, 10)
    }),
    scheduleVietnameseDay_: () => 'Thứ 2',
    scheduleGroupEvents_: events => events
  });

  const yesterdaySchedule = createScheduleGet({
    id: 'scheduled-event',
    studentId: 'student-1',
    lessonDate: yesterday,
    startTime: '10:00',
    endTime: '11:00',
    status: 'SCHEDULED'
  });
  assert.strictEqual(
    yesterdaySchedule('director-token').schedule[0].status,
    'ABSENT',
    'An unmarked scheduled lesson must be absent starting the next day.'
  );
  attendanceRows[1][3] = attendanceEntry;
  assert.strictEqual(
    yesterdaySchedule('director-token').schedule[0].status,
    'PRESENT',
    'A master attendance entry must override the automatic absence.'
  );

  attendanceRows[1][3] = '';
  const todaySchedule = createScheduleGet({
    id: 'today-event',
    studentId: 'student-1',
    lessonDate: today,
    startTime: '10:00',
    endTime: '11:00',
    status: 'SCHEDULED'
  });
  assert.strictEqual(
    todaySchedule('director-token').schedule[0].status,
    'SCHEDULED',
    'A lesson must not be marked absent on its scheduled day.'
  );

  const makeupAttendance = `${yesterday}${sessionNoteSeparator}★ Học bù\n[SCHEDULE_EVENT_ID:makeup-event]`;
  const makeupEvent = {
    id: 'makeup-event',
    studentId: 'student-1',
    lessonDate: yesterday,
    scheduleType: 'MAKEUP',
    originalEventId: 'original-event',
    status: 'MAKEUP'
  };
  assert.strictEqual(matchesAttendanceEvent(makeupAttendance, makeupEvent), true);
  const makeupSchedule = createScheduleGet(makeupEvent);
  attendanceRows[1][3] = makeupAttendance;
  assert.strictEqual(
    makeupSchedule('director-token').schedule[0].status,
    'PRESENT',
    'A makeup attendance entry must complete its exact makeup event.'
  );
  const regularEventOnSameDate = createScheduleGet({
    id: 'regular-event',
    studentId: 'student-1',
    lessonDate: yesterday,
    scheduleType: 'FIXED',
    status: 'SCHEDULED'
  });
  assert.strictEqual(
    regularEventOnSameDate('director-token').schedule[0].status,
    'ABSENT',
    'A makeup check-in must not count the regular lesson on the same date.'
  );

  const expiredDate = new Date();
  expiredDate.setDate(expiredDate.getDate() - 38);
  const expiredSchedule = createScheduleGet({
    id: 'expired-event',
    studentId: 'student-1',
    lessonDate: expiredDate.toISOString().slice(0, 10),
    scheduleType: 'FIXED',
    status: 'SCHEDULED'
  });
  attendanceRows[1][3] = '';
  assert.strictEqual(
    expiredSchedule('director-token').schedule[0].status,
    'EXPIRED',
    'An absence older than 37 days must leave the active tracking window.'
  );
}

function verifyMakeupAttendanceMarkerAndIdempotence() {
  const event = {
    id: 'makeup-event',
    studentId: 'student-1',
    lessonDate: '2099-12-30',
    scheduleType: 'MAKEUP',
    originalEventId: 'original-event',
    status: 'MAKEUP'
  };
  const sessions = Array(40).fill('');
  const updateCalls = [];
  const parseSessionEntry = compileBackendFunction('parseSessionEntry_', {
    SESSION_NOTE_SEPARATOR_: '\n[GHI CHÚ]\n'
  });
  const serializeSessionEntry = compileBackendFunction('serializeSessionEntry_', {
    SESSION_NOTE_SEPARATOR_: '\n[GHI CHÚ]\n'
  });
  const eventIdFromAttendance = compileBackendFunction('scheduleAttendanceEventId_', {
    parseSessionEntry_: parseSessionEntry
  });
  const scheduleUpdateAttendance = compileBackendFunction('scheduleUpdateAttendance_', {
    trackerActor_: () => ({ name: 'Manager', role: 'manager' }),
    scheduleEventRows_: () => [event],
    scheduleActorCanManageEvent_: () => true,
    getSpreadsheet: () => ({
      getSheetByName: () => ({
        getDataRange: () => ({ getValues: () => [
          ['ID', 'Name', 'Registration Date', ...Array(40).fill('')],
          ['student-1', 'Student', '', ...sessions]
        ] })
      })
    }),
    TAB: { ATTENDANCE: 'Attendance' },
    scheduleAttendanceEventId_: eventIdFromAttendance,
    scheduleAttendanceDateMatches_: () => false,
    serializeSessionEntry_: serializeSessionEntry,
    updateAttendance: (studentId, sessionIndex, value) => {
      updateCalls.push({ studentId, sessionIndex, value });
      sessions[sessionIndex - 1] = value;
      return { status: 'success' };
    },
    scheduleUpdateRecordForStudent_: (_studentId, _eventId, updates) => {
      event.status = updates.Status;
    },
    scheduleAuditFields_: () => ({}),
    scheduleRecordRow_: () => []
  });

  const firstResult = scheduleUpdateAttendance('manager-token', event.id, 'PRESENT');
  assert.strictEqual(firstResult.status, 'success');
  assert.strictEqual(updateCalls.length, 1, 'The first makeup check-in must create exactly one attendance entry.');
  assert.strictEqual(updateCalls[0].sessionIndex, 1);
  const savedEntry = parseSessionEntry(sessions[0]);
  assert.strictEqual(savedEntry.note, '★ Học bù');
  assert.strictEqual(savedEntry.eventId, event.id);

  scheduleUpdateAttendance('manager-token', event.id, 'PRESENT');
  assert.strictEqual(updateCalls.length, 1, 'Repeating attendance must not add another completed session.');
}

function verifySkippingRecurringOccurrence() {
  const writtenValues = new Map();
  const appendedRecords = [];
  const auditActions = [];
  const event = {
    id: 'event-to-skip',
    seriesId: 'series-1',
    lessonDate: '2099-12-30',
    status: 'SCHEDULED',
    rowNumber: 2
  };
  const sheet = {
    getRange(row, column) {
      return {
        setValue: value => writtenValues.set(`${row}:${column}`, value)
      };
    }
  };
  const skipOccurrence = compileBackendFunction('scheduleSkipOccurrence_', {
    trackerActor_: () => ({ name: 'Manager', role: 'manager' }),
    scheduleEventRows_: () => [event],
    scheduleActorCanManageEvent_: () => true,
    requireSheet_: () => sheet,
    TAB: { SCHEDULE: 'Schedule' },
    scheduleColumnIndex_: name => scheduleHeaders.indexOf(name) + 1,
    Utilities: { getUuid: () => 'skip-exception' },
    scheduleAppendRecord_: (type, fields) => appendedRecords.push({ type, fields }),
    scheduleAudit_: (_eventId, action) => auditActions.push(action)
  });

  const result = skipOccurrence('manager-token', event.id, 'Holiday');

  assert.strictEqual(result.status, 'success');
  assert.strictEqual(writtenValues.get(`2:${scheduleHeaders.indexOf('Status') + 1}`), 'SKIPPED');
  assert(writtenValues.has(`2:${scheduleHeaders.indexOf('Updated At') + 1}`));
  assert.strictEqual(appendedRecords[0].type, 'EXCEPTION');
  assert.strictEqual(appendedRecords[0].fields.Action, 'SKIP');
  assert.strictEqual(appendedRecords[0].fields.Reason, 'Holiday');
  assert.deepStrictEqual(auditActions, ['SKIP']);
}

function verifySeriesActionRouting() {
  let routedArguments;
  const dispatch = compileBackendFunction('dispatchApiAction_', {
    scheduleUpdateSeries_: (...args) => {
      routedArguments = args;
      return { status: 'success' };
    }
  });
  const input = { reason: 'Stop from schedule' };
  const result = dispatch({
    action: 'updateScheduleSeries',
    token: 'manager-token',
    seriesId: 'series-1',
    seriesAction: 'END',
    input
  });

  assert.strictEqual(result.status, 'success');
  assert.deepStrictEqual(routedArguments, ['manager-token', 'series-1', 'END', input]);
  assert.match(app, /const request = \{ \.\.\.payload, action \};/);
  assert.match(app, /apiCall\('updateScheduleSeries', \{[\s\S]*?seriesAction: 'EDIT'/);
  assert.match(app, /apiCall\('updateScheduleSeries', \{[\s\S]*?seriesAction: 'END'/);
}

const fetchScheduleDataMatch = app.match(
  /    async function fetchScheduleData\(forceRefresh = false\) \{[\s\S]*?\n    \}/
);
assert(fetchScheduleDataMatch, 'Schedule data refresh function is missing.');
const openStudentScheduleMatch = app.match(
  /    function openStudentSchedule\(studentId\) \{[\s\S]*?\n    \}/
);
assert(openStudentScheduleMatch, 'Student schedule opener is missing.');
assert(
  openStudentScheduleMatch[0].indexOf("modal-student-schedule').classList.remove('hidden')") <
    openStudentScheduleMatch[0].indexOf('void loadScheduleDirectory()'),
  'The student schedule modal must open before waiting for schedule data.'
);
const renderScheduleStudentBrowserMatch = app.match(
  /    function renderScheduleStudentBrowser\(\) \{[\s\S]*?\n    \}/
);
assert(renderScheduleStudentBrowserMatch, 'Schedule student directory renderer is missing.');

function verifyTeacherScheduleDirectoryAssignments() {
  const students = [
    { id: 'HV001', name: 'Assigned Student', assistants: ['Assistant A'] },
    { id: 'HV002', name: 'Other Student', assistants: ['Assistant B'] },
    { id: 'HV003', name: 'Unassigned Student', assistants: [] }
  ];
  const createRenderer = new Function(
    'document',
    'scheduleCache',
    'currentUserRole',
    'currentUserName',
    'normalizeAssistants',
    'escapeHtml',
    `${renderScheduleStudentBrowserMatch[0]}\nreturn renderScheduleStudentBrowser;`
  );
  const createElements = () => {
    const list = { innerHTML: '' };
    const empty = {
      textContent: '',
      hidden: true,
      classList: {
        toggle(_name, isHidden) { empty.hidden = isHidden; }
      }
    };
    return {
      list,
      empty,
      document: {
        getElementById(id) {
          if (id === 'schedule-student-list') return list;
          if (id === 'schedule-student-search') return { value: '' };
          if (id === 'schedule-student-empty') return empty;
          return null;
        }
      }
    };
  };
  const normalizeAssistants = value => Array.isArray(value) ? value : String(value || '').split(',');
  const escapeHtml = value => String(value);

  const teacherElements = createElements();
  createRenderer(
    teacherElements.document,
    { students },
    'teacher',
    'Assistant A',
    normalizeAssistants,
    escapeHtml
  )();
  assert.match(teacherElements.list.innerHTML, /Assigned Student/);
  assert.doesNotMatch(teacherElements.list.innerHTML, /Other Student|Unassigned Student/);

  const emptyTeacherElements = createElements();
  createRenderer(
    emptyTeacherElements.document,
    { students },
    'teacher',
    'Assistant C',
    normalizeAssistants,
    escapeHtml
  )();
  assert.strictEqual(emptyTeacherElements.empty.textContent, 'Chưa có học viên được phân công cho bạn.');

  const managerElements = createElements();
  createRenderer(
    managerElements.document,
    { students },
    'manager',
    'Manager',
    normalizeAssistants,
    escapeHtml
  )();
  assert.match(managerElements.list.innerHTML, /Assigned Student/);
  assert.match(managerElements.list.innerHTML, /Other Student/);
  assert.match(managerElements.list.innerHTML, /Unassigned Student/);
  console.log('Teacher schedule directory assignment filter OK.');
}

function createScheduleHarness(apiCall) {
  const createHarness = new Function('apiCall', `
    let scheduleCache = null;
    let scheduleCachePromise = null;
    let scheduleCacheRequestId = 0;
    const persistedSchedules = [];
    function hydrateScheduleCache() { return scheduleCache; }
    function persistScheduleCache(data) { persistedSchedules.push(data); }
    ${fetchScheduleDataMatch[0]}
    return {
      fetchScheduleData,
      getScheduleCache: () => scheduleCache,
      getPersistedSchedules: () => persistedSchedules
    };
  `);
  return createHarness(apiCall);
}

function createDeferred() {
  let resolve;
  const promise = new Promise(done => {
    resolve = done;
  });
  return { promise, resolve };
}

async function verifyForcedRefreshAndRequestOrdering() {
  const requests = [];
  const harness = createScheduleHarness(() => {
    const request = createDeferred();
    requests.push(request);
    return request.promise;
  });

  const oldRequest = harness.fetchScheduleData();
  const forcedRequest = harness.fetchScheduleData(true);
  assert.strictEqual(requests.length, 2, 'A forced refresh must start a fresh API request.');

  const joinedRefresh = harness.fetchScheduleData();
  assert.strictEqual(requests.length, 2, 'Concurrent non-forced reads should join the latest request.');

  requests[1].resolve({ status: 'success', version: 'latest' });
  await Promise.all([forcedRequest, joinedRefresh]);
  requests[0].resolve({ status: 'success', version: 'stale' });
  await oldRequest;

  assert.strictEqual(
    harness.getScheduleCache().version,
    'latest',
    'An older request must not overwrite data returned by a forced refresh.'
  );
  assert.strictEqual(
    harness.getPersistedSchedules()[0].version,
    'latest',
    'The latest successful schedule response should be persisted for quick page transitions.'
  );
  await harness.fetchScheduleData();
  assert.strictEqual(requests.length, 2, 'A populated cache should satisfy a normal read.');
  console.log('Schedule refresh behavior OK.');
}

verifyEditingOneScheduledLesson();
verifyEndingRecurringSchedule();
verifyAttendanceSyncAndAutomaticAbsence();
verifyMakeupAttendanceMarkerAndIdempotence();
verifyMakeupLinkExpiration();
verifyScheduleMutationAuthorization();
verifyTeacherScheduleReadScope();
verifyDeletingOneScheduledLesson();
verifyCreatingMakeupLesson();
verifySkippingRecurringOccurrence();
verifySeriesActionRouting();
verifyTeacherScheduleDirectoryAssignments();
console.log('Schedule edit, end-series, delete, makeup, and skip behavior OK.');
verifyForcedRefreshAndRequestOrdering().catch(error => {
  console.error(error);
  process.exitCode = 1;
});