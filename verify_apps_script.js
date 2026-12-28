const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const outputDirectory = path.join(__dirname, 'apps-script');
const backend = fs.readFileSync(path.join(outputDirectory, 'Code.gs'), 'utf8');
new vm.Script(backend, { filename: 'apps-script/Code.gs' });

const pageMapMatch = backend.match(/const APP_SCRIPT_PAGE_FILES_ = Object\.freeze\((\{[\s\S]*?\})\);/);
assert(pageMapMatch, 'Apps Script page route map is missing.');
const pageMap = vm.runInNewContext(`(${pageMapMatch[1]})`);
for (const fileName of Object.values(pageMap)) {
  assert(fs.existsSync(path.join(outputDirectory, `${fileName}.html`)), `Missing Apps Script page: ${fileName}.html`);
}

const sharedScript = fs.readFileSync(path.join(outputDirectory, 'SharedScript.html'), 'utf8');
const sharedScriptMatch = sharedScript.match(/^<script>\s*([\s\S]*?)\s*<\/script>$/);
assert(sharedScriptMatch, 'Shared Apps Script JavaScript wrapper is invalid.');
new Function(sharedScriptMatch[1]);
assert(
  sharedScript.includes("currentRoutePage === 'page-admin-master' && role === 'teacher'")
    && sharedScript.includes("currentRoutePage || (fromSession ? sessionStorage.getItem('TV_GLOBAL_PAGE') : '')"),
  'The Apps Script bundle must honor the requested route and return teachers to their home page.'
);
assert(
  sharedScript.includes("document.querySelectorAll('.home-brand').forEach(link => {")
    && sharedScript.includes('link.addEventListener(\'click\', handleHomeBrandClick)'),
  'Clicking the brand in any app page must use the explicit home route handler.'
);
const teacherAttendancePage = fs.readFileSync(path.join(outputDirectory, 'TeacherAttendance.html'), 'utf8');
assert(
  teacherAttendancePage.includes('href="?page=assignments" onclick="sessionStorage.setItem(\'TV_GLOBAL_PAGE\', \'page-director-list\')"')
    && teacherAttendancePage.includes('href="?page=index" onclick="sessionStorage.setItem(\'TV_GLOBAL_PAGE\', \'page-admin-master\')"'),
  'Apps Script teacher schedule and home links must preserve their target routes.'
);
const sharedStyles = fs.readFileSync(path.join(outputDirectory, 'SharedStyles.html'), 'utf8');
assert(
  sharedStyles.includes('#app-container .weekly-day-header > div')
    && sharedStyles.includes('min-height: 0;')
    && sharedStyles.includes('padding: 0;'),
  'The weekly day label must not inherit global header sizing and padding.'
);

const staticSchedule = fs.readFileSync(path.join(__dirname, 'schedule.html'), 'utf8');
assert(
  staticSchedule.includes('window.location.replace("assignments.html")'),
  'The old standalone schedule page must redirect to student assignments.'
);
const executiveTrackerPage = fs.readFileSync(path.join(outputDirectory, 'ExecutiveTracker.html'), 'utf8');
assert(
  (executiveTrackerPage.match(/href="\?page=index" onclick="sessionStorage\.setItem\('TV_GLOBAL_PAGE', 'page-admin-master'\)"/g) || []).length === 2,
  'The executive tracker brand and return link must explicitly navigate to the director home page.'
);
const scheduleStudentResolver = backend.match(/function scheduleStudentFromInput_\(input\) \{[\s\S]*?\n\}/);
assert(scheduleStudentResolver, 'Schedule must resolve students using their IDs.');
const resolveScheduleStudent = new Function(
  'input',
  'scheduleStudentById_',
  'scheduleStudentByName_',
  `${scheduleStudentResolver[0]}\nreturn scheduleStudentFromInput_(input);`
);
const expectedStudent = { id: 'HV002', name: 'Student' };
assert.strictEqual(
  resolveScheduleStudent({ studentId: 'HV002' }, id => id === 'HV002' ? expectedStudent : null, () => null),
  expectedStudent,
  'Schedules must resolve the selected student by ID.'
);
assert.strictEqual(
  resolveScheduleStudent({ student: 'Legacy Student' }, () => null, name => name === 'Legacy Student' ? expectedStudent : null),
  expectedStudent,
  'Legacy schedules must continue to resolve by name.'
);
const scheduleTemplate = fs.readFileSync(path.join(outputDirectory, 'Schedule.html'), 'utf8');
assert(
  scheduleTemplate.includes("window.location.replace('?page=assignments')"),
  'The Apps Script schedule route must redirect to student assignments.'
);
const weeklySchedulePage = fs.readFileSync(path.join(outputDirectory, 'WeeklySchedule.html'), 'utf8');
assert(
  weeklySchedulePage.includes('id="page-director-weekly-schedule"')
    && weeklySchedulePage.includes('id="weekly-schedule-grid"')
    && weeklySchedulePage.includes('id="weekly-schedule-class-modal"')
    && weeklySchedulePage.includes('overflow-x-auto pb-2')
    && weeklySchedulePage.includes('aria-label="Tìm học viên hoặc trợ giảng"')
    && weeklySchedulePage.includes('id="weekly-schedule-class-counts"')
    && sharedStyles.includes('grid-template-columns: minmax(0, 1fr)')
    && sharedStyles.includes('#page-director-weekly-schedule > .overflow-x-auto')
    && sharedScript.includes('function renderDirectorWeeklySchedule()')
    && sharedScript.includes('function renderWeeklyScheduleClassDetails(item)')
    && sharedScript.includes('weekly-class-stat weekly-class-stat--present')
    && sharedScript.includes('weekly-class-stat weekly-class-stat--absent')
    && sharedScript.includes('<span>Có mặt</span>')
    && sharedScript.includes('data-open-weekly-schedule-class'),
  'The weekly schedule page must render a responsive, readable grid with accessible student details.'
);
const assignmentsPage = fs.readFileSync(path.join(outputDirectory, 'Assignments.html'), 'utf8');
assert(
  teacherAttendancePage.includes('id="teacher-manager-assignment-link"')
    && teacherAttendancePage.includes('href="?page=assignments"')
    && teacherAttendancePage.includes('Phân công &amp; lịch học')
    && teacherAttendancePage.includes('id="manager-daily-summary-link"')
    && teacherAttendancePage.includes('href="?page=daily-summary"')
    && sharedScript.includes('dailySummaryLink.classList.toggle(\'hidden\', !isManager)'),
  'Manager shortcuts must link directly to the director assignment and daily summary pages.'
);
assert(
  sharedScript.includes("const hasDirectorPermissions = ['director', 'manager'].includes(currentUserRole);")
    && sharedScript.includes("if (['director', 'manager'].includes(role))")
    && sharedScript.includes("showPage(restoredPage || 'page-admin-master');")
    && sharedScript.includes("trackerLink.href = isManager")
    && sharedScript.includes("const resolvedRole = trackerManagerName === currentUserName ? 'manager' : 'teacher';")
    && sharedScript.includes("loginAs(resolvedRole, currentUserName, true);")
    && !sharedScript.includes('managerPages')
    && fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').includes('id="admin-tracker-link"'),
  'Managers must use the director dashboard and admin pages, including when restoring an older teacher-role session.'
);
assert(
  pageMap['payment-history'] === 'PaymentHistory'
    && sharedScript.includes("'page-payment-history': '?page=payment-history'")
    && sharedScript.includes('const route = APP_PAGE_ROUTES[pageId];')
    && sharedScript.includes("apiCall('getPayments')")
    && sharedScript.includes("apiCall('getPaymentReceipt'")
    && sharedScript.includes("apiCall('processPayment'"),
  'Payment history must route users by role and load records and receipt images through the authenticated API.'
);
const paymentHeadersMatch = backend.match(/const PAYMENT_HEADERS_ = \[([\s\S]*?)\];/);
assert(paymentHeadersMatch, 'The separate Payments sheet schema is missing.');
assert(
  !/payment_id|amount|package|session_count/i.test(paymentHeadersMatch[1])
    && paymentHeadersMatch[1].includes("'paid_at'")
    && paymentHeadersMatch[1].includes("'receipt_url'")
    && paymentHeadersMatch[1].includes("'covered_months'")
    && paymentHeadersMatch[1].includes("'legacy_record'")
    && paymentHeadersMatch[1].includes("'receipt_thumbnail_url'")
    && backend.includes("PAYMENTS: 'Payments'")
    && backend.includes("TVG_PAYMENT_RECEIPT_THUMBNAIL:")
    && backend.includes("case 'addLegacyPayment':")
    && backend.includes("'addLegacyPayment'")
    && /function initPaymentSheet\(\) \{[\s\S]*?ensurePaymentSheet_\(\);[\s\S]*?\n\}/.test(backend),
  'The Payments sheet must support recorded and covered months plus legacy imports without amounts, package counts, or a transaction ID.'
);
assert(
  sharedScript.includes("imageType: 'thumbnail'")
    && sharedScript.includes('PAYMENT_RECEIPT_THUMBNAIL_CACHE_LIMIT = 24')
    && sharedScript.includes('Mở ảnh gốc trên Google Drive')
    && backend.includes("requestedImageType === 'thumbnail'"),
  'Payment details must load a protected thumbnail first, cache it only for the current page session, and leave the full-size receipt available on demand.'
);
const paymentHistoryPage = fs.readFileSync(path.join(outputDirectory, 'PaymentHistory.html'), 'utf8');
const paymentIndexPage = fs.readFileSync(path.join(outputDirectory, 'Index.html'), 'utf8');
assert(
  paymentHistoryPage.includes('data-app-page="page-payment-history"')
    && paymentHistoryPage.includes('id="page-payment-history"')
    && !paymentHistoryPage.includes('id="page-admin-master"')
    && paymentHistoryPage.includes('id="payment-history-body"')
    && paymentHistoryPage.includes('Theo dõi tháng đã đóng')
    && !paymentHistoryPage.includes('Mỗi ô hiển thị ngày thanh toán (dd/mm)')
    && paymentHistoryPage.includes('onclick="resetPaymentHistoryFilters()"')
    && paymentHistoryPage.includes('id="payment-history-status" class="sr-only"')
    && paymentHistoryPage.includes('id="payment-filter-assistant"')
    && (paymentHistoryPage.match(/placeholder="dd\/mm\/yyyy"/g) || []).length === 2
    && (paymentHistoryPage.match(/class="payment-filter-native-date-picker"/g) || []).length === 2
    && (paymentHistoryPage.match(/class="payment-filter-calendar-button"/g) || []).length === 2
    && (paymentHistoryPage.match(/ui-icon--calendar fa-solid fa-calendar-days/g) || []).length === 2
    && paymentHistoryPage.includes('right: 0;')
    && paymentHistoryPage.includes('#app-container input.payment-filter-native-date-picker')
    && paymentHistoryPage.includes('min-height: 1px !important;')
    && paymentHistoryPage.includes('opacity: 0 !important;')
    && !paymentIndexPage.includes('id="page-payment-history"')
    && !teacherAttendancePage.includes('id="page-payment-history"')
    && paymentIndexPage.includes('href="?page=payment-history"')
    && teacherAttendancePage.includes('href="?page=payment-history"')
    && !sharedScript.includes('Hiển thị ${result.students.length} học viên')
    && sharedScript.includes('function resetPaymentHistoryFilters()')
    && paymentHistoryPage.includes('Tìm học viên')
    && paymentHistoryPage.includes('Trợ giảng phân công')
    && sharedScript.includes('payment-filter-from')
    && sharedScript.includes('payment-filter-to'),
  'Payment history must have compact student, assigned-assistant, and date filters without the removed helper text or visible record count.'
);
const resetPaymentFiltersSource = sharedScript.match(/function resetPaymentHistoryFilters\(\) \{[\s\S]*?\n    \}/);
assert(resetPaymentFiltersSource, 'Payment history must expose its filter reset action.');
let resetFiltersRendered = false;
const paymentFilterElements = Object.fromEntries(
  [
    'payment-filter-student', 'payment-filter-assistant',
    'payment-filter-from', 'payment-filter-to',
    'payment-filter-from-picker', 'payment-filter-to-picker'
  ]
    .map(id => [id, { value: 'filled' }])
);
new Function(
  'document',
  'renderPaymentHistory',
  `${resetPaymentFiltersSource[0]}\nreturn resetPaymentHistoryFilters();`
)({ getElementById: id => paymentFilterElements[id] }, () => { resetFiltersRendered = true; });
assert(
  Object.values(paymentFilterElements).every(filter => filter.value === '')
    && resetFiltersRendered,
  'Resetting payment filters must clear all fields and rerender the table.'
);
const paymentFilterSource = sharedScript.match(/function getFilteredPaymentHistory\(\) \{[\s\S]*?\n    \}/);
const paymentFilterDateParserSource = sharedScript.match(/function parsePaymentFilterDate\(value\) \{[\s\S]*?\n    \}/);
const paymentFilterDateFormatterSource = sharedScript.match(/function formatPaymentFilterDate\(value\) \{[\s\S]*?\n    \}/);
const paymentAssistantFilterSource = sharedScript.match(/function updatePaymentAssistantFilter\(\) \{[\s\S]*?\n    \}/);
const paymentDateSource = sharedScript.match(/function paymentDisplayDate\(value\) \{[\s\S]*?\n    \}/);
const paymentMonthSource = sharedScript.match(/function getPaymentsForStudentMonth\(payments, studentId, year, month\) \{[\s\S]*?\n    \}/);
assert(paymentFilterSource && paymentFilterDateParserSource && paymentFilterDateFormatterSource && paymentAssistantFilterSource && paymentDateSource && paymentMonthSource, 'Payment filtering, date input parsing/formatting, assistant options, month grouping, and date display helpers are required.');
assert(
  paymentFilterSource[0].includes('paymentStudentsData.filter')
    && sharedScript.includes('!Array.isArray(result.students)')
    && sharedScript.includes('paymentStudentsData = result.students'),
  'Payment history must render the student directory returned by Apps Script, not the client-side student cache.'
);
const runPaymentFilter = new Function(
  'document',
  'paymentHistoryData',
  'paymentStudentsData',
  'normalizeAssistants',
  'parsePaymentFilterDate',
  `${paymentFilterSource[0]}\nreturn getFilteredPaymentHistory();`
);
const paymentFilterValues = {
  'payment-filter-student': 'an',
  'payment-filter-assistant': '',
  'payment-filter-from': '01/03/2026',
  'payment-filter-to': '31/03/2026'
};
const parsePaymentFilterDate = new Function(
  'value',
  `${paymentFilterDateParserSource[0]}\nreturn parsePaymentFilterDate(value);`
);
const paymentFilterResult = runPaymentFilter(
  { getElementById: id => ({ value: paymentFilterValues[id] || '' }) },
  [
    { studentId: 'HV001', studentName: 'Học viên An', assistantName: 'An', paidAt: '2026-03-01' },
    { studentId: 'HV002', studentName: 'Học viên An Hai', assistantName: 'An', paidAt: '2026-03-31' },
    { studentId: 'HV003', studentName: 'Học viên An', assistantName: 'Bình', paidAt: '2026-03-15' },
    { studentId: 'HV004', studentName: 'Học viên An', assistantName: 'An', paidAt: '2026-04-01' },
    { studentId: 'HV005', studentName: 'Học viên An', assistantName: '', paidAt: '2026-03-20' }
  ],
  [
    { id: 'HV001', name: 'Học viên An', assistants: ['An'] },
    { id: 'HV002', name: 'Học viên An Hai', assistants: ['An'] },
    { id: 'HV003', name: 'Học viên An', assistants: ['Bình', 'An'] },
    { id: 'HV004', name: 'Học viên An', assistants: ['An'] },
    { id: 'HV005', name: 'Học viên An', assistants: [] }
  ],
  value => Array.isArray(value) ? value : [],
  parsePaymentFilterDate
);
assert.deepStrictEqual(
  Array.from(paymentFilterResult.payments, payment => payment.studentId),
  ['HV002', 'HV005', 'HV003', 'HV001'],
  'Payment filters must match student and include both selected date boundaries.'
);
paymentFilterValues['payment-filter-assistant'] = 'An';
assert.deepStrictEqual(
  Array.from(runPaymentFilter(
    { getElementById: id => ({ value: paymentFilterValues[id] || '' }) },
    [
      { studentId: 'HV001', studentName: 'Học viên An', paidAt: '2026-03-01' },
      { studentId: 'HV002', studentName: 'Học viên An Hai', paidAt: '2026-03-31' },
      { studentId: 'HV003', studentName: 'Học viên An', paidAt: '2026-03-15' },
      { studentId: 'HV004', studentName: 'Học viên An', paidAt: '2026-04-01' },
      { studentId: 'HV005', studentName: 'Học viên An', paidAt: '2026-03-20' }
    ],
    [
      { id: 'HV001', name: 'Học viên An', assistants: ['An'] },
      { id: 'HV002', name: 'Học viên An Hai', assistants: ['An'] },
      { id: 'HV003', name: 'Học viên An', assistants: ['Bình', 'An'] },
      { id: 'HV004', name: 'Học viên An', assistants: ['An'] },
      { id: 'HV005', name: 'Học viên An', assistants: [] }
    ],
    value => Array.isArray(value) ? value : [],
    parsePaymentFilterDate
  ).payments, payment => payment.studentId),
  ['HV002', 'HV003', 'HV001'],
  'The assigned assistant filter must include students assigned to that assistant, including multi-assistant students.'
);
paymentFilterValues['payment-filter-assistant'] = '__UNASSIGNED__';
assert.deepStrictEqual(
  Array.from(runPaymentFilter(
    { getElementById: id => ({ value: paymentFilterValues[id] || '' }) },
    [{ studentId: 'HV005', paidAt: '2026-03-20' }],
    [{ id: 'HV005', name: 'Học viên An', assistants: [] }],
    value => Array.isArray(value) ? value : [],
    parsePaymentFilterDate
  ).payments, payment => payment.studentId),
  ['HV005'],
  'The unassigned assistant filter must include only students without an assigned assistant.'
);
const assistantOptionsElement = { value: 'An', innerHTML: '' };
new Function(
  'document',
  'paymentStudentsData',
  'normalizeAssistants',
  'escapeHtml',
  `${paymentAssistantFilterSource[0]}\nreturn updatePaymentAssistantFilter();`
)(
  { getElementById: id => id === 'payment-filter-assistant' ? assistantOptionsElement : null },
  [
    { assistants: ['An', 'Bình'] },
    { assistants: ['Bình'] },
    { assistants: [] },
    { assistants: ['<Lan>'] }
  ],
  value => Array.isArray(value) ? value : [],
  value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character])
);
assert(
  assistantOptionsElement.innerHTML.includes('value="__UNASSIGNED__">Chưa phân công</option>')
    && assistantOptionsElement.innerHTML.includes('value="&lt;Lan&gt;">&lt;Lan&gt;</option>')
    && assistantOptionsElement.value === 'An',
  'Assistant filter options must include unassigned students, escape names, and preserve the selected assistant when reloading.'
);
paymentFilterValues['payment-filter-from'] = '01/04/2026';
paymentFilterValues['payment-filter-to'] = '31/03/2026';
assert(
  runPaymentFilter({ getElementById: id => ({ value: paymentFilterValues[id] || '' }) }, [], [], () => [], parsePaymentFilterDate).error,
  'Invalid payment date ranges must be reported.'
);
assert.strictEqual(parsePaymentFilterDate('29/02/2024'), '2024-02-29', 'Valid leap-day filters must be converted to ISO dates.');
assert.strictEqual(parsePaymentFilterDate('29/02/2025'), null, 'Impossible calendar dates must be rejected.');
const formatPaymentFilterDate = new Function(
  'value',
  `${paymentFilterDateFormatterSource[0]}\nreturn formatPaymentFilterDate(value);`
);
assert.strictEqual(formatPaymentFilterDate('2026-03-01'), '01/03/2026', 'Date-picker selections must display as dd/mm/yyyy.');
const formatPaymentDate = new Function('value', `${paymentDateSource[0]}\nreturn paymentDisplayDate(value);`);
assert.strictEqual(formatPaymentDate('2026-12-27'), '27/12', 'Payment dates must be displayed as dd/MM.');
const getStudentMonthPayments = new Function(
  'payments',
  'studentId',
  'year',
  'month',
  `${paymentMonthSource[0]}\nreturn getPaymentsForStudentMonth(payments, studentId, year, month);`
);
assert.deepStrictEqual(
  Array.from(getStudentMonthPayments([
    { studentId: 'HV001', paidAt: '2026-03-01' },
    { studentId: 'HV001', paidAt: '2026-03-31' },
    { studentId: 'HV001', paidAt: '2026-04-01' },
    { studentId: 'HV002', paidAt: '2026-03-15' },
    { studentId: 'HV001', paidAt: '2025-12-31', coveredMonths: ['2026-01', '2026-02', '2026-03'] }
  ], 'HV001', '2026', 3), payment => payment.paidAt),
  ['2026-03-01', '2026-03-31', '2025-12-31'],
  'Student payment cells must group receipts by their covered months, including Combo periods crossing a year boundary.'
);
assert(
  sharedScript.includes('function showLegacyPaymentImport()')
    && sharedScript.includes('id="legacy-payment-assistant-filter"')
    && sharedScript.includes('function updateLegacyPaymentStudentOptions()')
    && sharedScript.includes("apiCall('addLegacyPayment'")
    && sharedScript.includes('Combo · 3 tháng')
    && sharedScript.includes('Chọn tháng bắt đầu để xem các tháng sẽ được ghi nhận.')
    && sharedScript.includes('if (!payment.receiptUrl)'),
  'Managers and directors must be able to import old payment history with clear coverage preview and optional receipts.'
);
const legacyStudentOptionsSource = sharedScript.match(/function updateLegacyPaymentStudentOptions\(\) \{[\s\S]*?\n    \}/);
assert(legacyStudentOptionsSource, 'Legacy payment student selection must be filterable by assigned assistant.');
const legacyAssistantFilter = { value: 'An' };
const legacyStudentSelect = { value: 'HV001', innerHTML: '' };
const legacyPaymentStudents = [
  { id: 'HV001', name: 'Học viên An', assistants: ['An'] },
  { id: 'HV002', name: 'Học viên Bình', assistants: ['Bình', 'An'] },
  { id: 'HV003', name: 'Học viên Chưa phân công', assistants: [] }
];
const renderLegacyStudentOptions = new Function(
  'document',
  'paymentStudentsData',
  'normalizeAssistants',
  'escapeHtml',
  `${legacyStudentOptionsSource[0]}\nreturn updateLegacyPaymentStudentOptions();`
);
const legacyDropdownDocument = {
  getElementById: id => id === 'legacy-payment-assistant-filter' ? legacyAssistantFilter
    : id === 'legacy-payment-student' ? legacyStudentSelect : null
};
renderLegacyStudentOptions(
  legacyDropdownDocument,
  legacyPaymentStudents,
  value => Array.isArray(value) ? value : String(value || '').split(',').map(name => name.trim()).filter(Boolean),
  value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character])
);
assert(
  legacyStudentSelect.innerHTML.includes('HV001')
    && legacyStudentSelect.innerHTML.includes('HV002')
    && legacyStudentSelect.innerHTML.includes('Bình, An')
    && !legacyStudentSelect.innerHTML.includes('HV003')
    && legacyStudentSelect.value === 'HV001',
  'Assistant filtering must include all assigned students, show their assigned assistants, and preserve a matching student.'
);
legacyAssistantFilter.value = '__UNASSIGNED__';
renderLegacyStudentOptions(
  legacyDropdownDocument,
  legacyPaymentStudents,
  value => Array.isArray(value) ? value : String(value || '').split(',').map(name => name.trim()).filter(Boolean),
  value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character])
);
assert(
  legacyStudentSelect.innerHTML.includes('HV003')
    && legacyStudentSelect.innerHTML.includes('Chưa phân công')
    && !legacyStudentSelect.innerHTML.includes('HV001')
    && legacyStudentSelect.value === 'HV003',
  'The unassigned assistant filter must show only unassigned students and select a valid student.'
);
assert(
  sharedScript.includes('Array.from({ length: 12 }')
    && sharedScript.includes('Tháng ${index + 1}')
    && sharedScript.includes('min-w-[1120px]')
    && !sharedScript.includes('Trợ giảng phân công</th>')
    && !sharedScript.includes('Cấp độ / lớp</th>')
    && sharedScript.includes('data-payment-detail="${paymentIndex}"')
    && sharedScript.includes('payment-history-mobile-months')
    && sharedScript.includes('payment-history-desktop hidden md:block')
    && sharedScript.includes('${paymentButtons}</div></td>')
    && sharedScript.includes('<div class="payment-history-mobile-month-dates">${paymentButtons}</div>')
    && sharedStyles.includes('.payment-history-scroll::-webkit-scrollbar')
    && sharedStyles.includes('overflow-x: scroll;')
    && sharedStyles.includes('.payment-history-mobile-months')
    && sharedStyles.includes('.payment-history-mobile { display: none; }')
    && sharedStyles.includes('.payment-history-desktop { display: none; }'),
  'Payment history must provide clickable monthly records in a desktop table and a responsive mobile layout with a visible desktop scrollbar.'
);
const paymentRenderStart = sharedScript.indexOf('function renderPaymentHistory()');
const paymentRenderEnd = sharedScript.indexOf('async function loadPaymentHistory', paymentRenderStart);
assert(
  paymentRenderStart !== -1
    && paymentRenderEnd > paymentRenderStart
    && !sharedScript.slice(paymentRenderStart, paymentRenderEnd).includes('student.avatar')
    && !sharedScript.slice(paymentRenderStart, paymentRenderEnd).includes('getAvatarDisplayUrl'),
  'Payment history rows and cards must not render student avatars.'
);
assert(
  sharedScript.includes("assistants: currentUserRole === 'teacher' ? [currentUserName] : []"),
  'Manager-created students must follow director assignment behavior instead of being forced onto the manager.'
);
assert(
  weeklySchedulePage.includes('id="modal-student-schedule"')
    && sharedScript.includes('data-edit-student-schedule')
    && sharedScript.includes('function openStudentScheduleSeriesForm')
    && sharedScript.includes("seriesAction: 'EDIT'"),
  'The weekly calendar must let signed-in users open the full schedule editor for each student.'
);
assert(
  sharedScript.includes('data-series-occurrence="true"')
    && sharedScript.includes('data-cancel-schedule="${escapeHtml(upcoming.id)}" data-schedule-series="false" data-series-occurrence="true"')
    && sharedScript.includes('data-cancel-schedule="${escapeHtml(upcoming.seriesId)}" data-schedule-series="true"')
    && sharedScript.includes('Xóa riêng buổi học này?')
    && sharedScript.includes('Các buổi khác trong lịch lặp sẽ không bị ảnh hưởng.')
    && sharedScript.includes("apiCall('deleteSchedule'"),
  'The schedule editor must delete one recurring occurrence without ending the series.'
);
assert(
  assignmentsPage.includes('name="student-schedule-weekday"')
    && assignmentsPage.includes('value="FLEXIBLE">Buổi linh hoạt (không lặp lại theo tuần)')
    && assignmentsPage.includes('id="student-schedule-form-hint"')
    && assignmentsPage.includes('id="student-schedule-from-label"')
    && assignmentsPage.includes('role="dialog" aria-modal="true"')
    && sharedScript.includes("schedule.scheduleType = 'FLEXIBLE';")
    && sharedScript.includes('schedule.lessonDate = lessonDate;')
    && sharedScript.includes('function updateStudentScheduleFormFields')
    && !sharedScript.includes('buổi/tuần'),
  'The student schedule form must support weekly and one-off flexible lessons without showing a weekly count.'
);
assert(
  sharedScript.includes('openDirectAvatarOptions(${globalIdx})')
    && sharedScript.includes('Sửa hồ sơ')
    && sharedScript.includes("openEditStudentModal(${globalIdx})"),
  'Teacher student cards must provide direct avatar options and profile editing.'
);
assert(
  sharedScript.includes('function openStudentSchedule(studentId)')
    && sharedScript.includes('void loadScheduleDirectory()')
    && sharedScript.includes('async function saveStudentSchedule(event)')
    && fs.readFileSync(path.join(outputDirectory, 'Assignments.html'), 'utf8').includes('modal-student-schedule'),
  'Student schedules must be manageable from the assignments page using the existing app session.'
);

const teacherPersonalTaskHelper = sharedScript.match(/function isTeacherPersonalTask\(task\) \{[\s\S]*?\n    \}/);
assert(teacherPersonalTaskHelper, 'Teacher dashboard task-type helper is missing.');
const isTeacherPersonalTask = new Function(
  'task',
  'currentUserName',
  `${teacherPersonalTaskHelper[0]}\nreturn isTeacherPersonalTask(task);`
);
assert(isTeacherPersonalTask({ priority: 4, createdBy: 'An', assignees: ['An'] }, 'An'), 'The teacher dashboard must identify a self-assigned personal task.');
assert(!isTeacherPersonalTask({ priority: 4, createdBy: 'Giám Đốc', assignees: ['An', 'Bình', 'Chi'] }, 'An'), 'The teacher dashboard must not label a director-assigned team task as personal.');

const personalTaskHelper = backend.match(/function trackerIsPersonalTask_\(task\) \{[\s\S]*?\n\}/);
assert(personalTaskHelper, 'Apps Script task-type helper is missing.');
const isBackendPersonalTask = new Function(
  'task',
  `${personalTaskHelper[0]}\nreturn trackerIsPersonalTask_(task);`
);
assert(isBackendPersonalTask({ priority: 4, createdBy: 'An', assignees: ['An'] }), 'A self-assigned personal task must remain personal.');
assert(!isBackendPersonalTask({ priority: 4, createdBy: 'Giám Đốc', assignees: ['An', 'Bình', 'Chi'] }), 'A director-assigned team task must not be classified as personal.');
assert(!isBackendPersonalTask({ priority: 4, createdBy: 'Giám Đốc', assignees: ['An'] }), 'A task assigned by the director must not be personal even with one assignee.');
const trackerPage = fs.readFileSync(path.join(outputDirectory, 'ExecutiveTracker.html'), 'utf8');
const frontendPersonalTaskHelper = trackerPage.match(/function isPersonalTask\(task\) \{[\s\S]*?\n      \}/);
assert(frontendPersonalTaskHelper, 'Tracker task-type helper is missing.');
const isFrontendPersonalTask = new Function(
  'task',
  `${frontendPersonalTaskHelper[0]}\nreturn isPersonalTask(task);`
);
assert(isFrontendPersonalTask({ priority: 4, createdBy: 'An', assignees: ['An'] }), 'The tracker UI must identify a self-assigned personal task.');
assert(!isFrontendPersonalTask({ priority: 4, createdBy: 'Giám Đốc', assignees: ['An', 'Bình', 'Chi'] }), 'The tracker UI must identify a director-assigned team task.');

for (const fileName of fs.readdirSync(outputDirectory).filter(file => file.endsWith('.html'))) {
  const filePath = path.join(outputDirectory, fileName);
  const html = fs.readFileSync(filePath, 'utf8');
  const withoutTemplateTags = html.replace(/<\?!=[\s\S]*?\?>/g, '""');
  for (const match of withoutTemplateTags.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
    new Function(match[1]);
  }
  assert(!/href="[^"]+\.html(?:\?[^"]*)?"/i.test(html), `${fileName} still links to a local HTML file.`);
  assert(!/src="(?:app\.js|Logo Thien Vy\.png)"/i.test(html), `${fileName} still references a local asset.`);
}

console.log(`Apps Script bundle syntax OK; ${Object.keys(pageMap).length} routes are available.`);
