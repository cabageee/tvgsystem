// =====================================================
// CẤU HÌNH
// =====================================================

const SPREADSHEET_ID = '1vDz0Wmc2PeQy9KnEG-w3HZaQnk1bq7TYohjgwVfOM2M';
const AVATAR_FOLDER_ID = '';
const AVATAR_FOLDER_NAME = 'Thien Vy Global - Avatar Hoc Vien';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const PAYMENT_RECEIPT_FOLDER_NAME_ = 'Thien Vy Global - Payment Receipts';
const PAYMENT_HEADERS_ = [
  'paid_at', 'student_id', 'student_name', 'assistant_name', 'academic_level',
  'class_type', 'payment_method', 'receipt_url', 'recorded_by', 'note',
  'covered_months', 'legacy_record', 'receipt_thumbnail_url'
];

const TAB = {
  STUDENTS: 'ThongTinHocSinh',
  ATTENDANCE: 'DiemDanh',
  INACTIVE: 'HocVienNghiHoc',
  TEACHERS: 'TroGiang',
  CONFIG: 'CauHinh',
  TRACKER_TASKS: 'TrackerTasks',
  TRACKER_REQUESTS: 'TrackerRequests',
  SCHEDULE: 'Schedule',
  PAYMENTS: 'Payments'
};

const SCHEDULE_HEADERS_ = [
  'Record Type', 'ID', 'Student ID', 'TA ID', 'Series ID', 'Schedule Type',
  'Lesson Date', 'Start Time', 'End Time', 'Status', 'Notes', 'Created By',
  'Created At', 'Updated At', 'Original Event ID', 'Weekdays JSON',
  'Effective From', 'Effective Until', 'Action', 'Old Data', 'New Data',
  'Recipient ID', 'Notification Type', 'Message', 'Is Read', 'Original Date',
  'Replacement Event ID', 'Reason'
];

const DEFAULT_DIRECTOR_PASSWORD = '123456';
const API_QUEUE_SHEET_NAME_ = 'ApiRequestQueue';
const API_QUEUE_HEADERS_ = [
  'Request ID', 'Status', 'Created At', 'Updated At', 'Owner Name',
  'Owner Role', 'Action', 'Payload JSON', 'Result JSON', 'Error'
];
const API_QUEUE_RETENTION_MS_ = 7 * 24 * 60 * 60 * 1000;
const API_QUEUE_CLEANUP_INTERVAL_MS_ = 24 * 60 * 60 * 1000;
const API_QUEUE_WORKER_LEASE_MS_ = 8 * 60 * 1000;
const API_QUEUE_WORKER_BATCH_MS_ = 4 * 60 * 1000;
const API_QUEUE_MAX_PAYLOAD_LENGTH_ = 45000;
const API_QUEUE_WORKER_PROPERTY_ = 'API_QUEUE_WORKER_ACTIVE';
const TRACKER_WEEKLY_MAINTENANCE_PROPERTY_ = 'TRACKER_LAST_WEEKLY_MAINTENANCE';
const STUDENT_ID_RENUMBERED_PROPERTY_ = 'TVG_STUDENT_IDS_RENUMBERED_V1';
const STUDENT_SCHEDULE_COLUMN_ = 'Lịch học';
const STUDENT_SCHEDULE_MIGRATION_PROPERTY_ = 'TVG_STUDENT_SCHEDULE_MIGRATED_V1';
const MASTER_DATA_CACHE_KEY_ = 'TVG_MASTER_DATA_CACHE_V1';
const LOGIN_OPTIONS_CACHE_KEY_ = 'TVG_LOGIN_OPTIONS_CACHE_V1';
const MASTER_DATA_CACHE_TTL_SECONDS_ = 8;
const LOGIN_OPTIONS_CACHE_TTL_SECONDS_ = 30;
const MASTER_DATA_CACHE_MAX_LENGTH_ = 90000;

function getSpreadsheet() {
  if (SPREADSHEET_ID && SPREADSHEET_ID.trim() !== '') {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }

  return SpreadsheetApp.getActiveSpreadsheet();
}

function requireSheet_(name) {
  if (name === TAB.SCHEDULE) return scheduleStoreSheet_();
  if (name === TAB.PAYMENTS) return ensurePaymentSheet_();
  const sheet = getSpreadsheet().getSheetByName(name);
  if (!sheet) {
    throw new Error(`Không tìm thấy sheet "${name}". Hãy chạy action initDatabase một lần để khởi tạo.`);
  }
  return sheet;
}

function ensurePaymentSheet_() {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(TAB.PAYMENTS);
  if (!sheet) sheet = ss.insertSheet(TAB.PAYMENTS);

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, PAYMENT_HEADERS_.length).setValues([PAYMENT_HEADERS_]);
  }
  const lastColumn = Math.max(sheet.getLastColumn(), PAYMENT_HEADERS_.length);
  const actualHeaders = sheet.getRange(1, 1, 1, lastColumn)
    .getValues()[0]
    .map(value => String(value || '').trim());
  PAYMENT_HEADERS_.forEach((header, index) => {
    if (actualHeaders[index] === header) return;
    if (!actualHeaders[index]) {
      sheet.getRange(1, index + 1).setValue(header);
      actualHeaders[index] = header;
      return;
    }
    throw new Error(
      `Cấu trúc sheet "${TAB.PAYMENTS}" không đúng tại cột ${index + 1}: `
      + `cần "${header}", đang có "${actualHeaders[index]}".`
    );
  });

  sheet.getRange(1, 1, 1, PAYMENT_HEADERS_.length)
    .setFontWeight('bold')
    .setBackground('#8B1515')
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 1).setNumberFormat('dd/MM');
  return sheet;
}

function initPaymentSheet() {
  ensurePaymentSheet_();
  const result = {
    status: 'success',
    message: `Đã khởi tạo sheet "${TAB.PAYMENTS}" với định dạng ngày dd/MM.`
  };
  Logger.log(result.message);
  return result;
}

function ensureStudentScheduleColumn_(sheet) {
  const lastColumn = Math.max(Number(sheet.getLastColumn()) || 0, 1);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
  const existingColumn = headers.findIndex(value =>
    String(value || '').trim() === STUDENT_SCHEDULE_COLUMN_
  );
  if (existingColumn !== -1) return existingColumn + 1;

  const newColumn = Math.max(lastColumn + 1, 15);
  const maxColumns = sheet.getMaxColumns();
  if (maxColumns < newColumn) {
    sheet.insertColumnsAfter(maxColumns, newColumn - maxColumns);
  }
  sheet.getRange(1, newColumn).setValue(STUDENT_SCHEDULE_COLUMN_);
  return newColumn;
}

function scheduleStoreRead_(studentValues) {
  const sheet = requireSheet_(TAB.STUDENTS);
  const column = ensureStudentScheduleColumn_(sheet);
  const rows = Array.isArray(studentValues)
    ? studentValues.slice(1).map(row => row.slice(0, column))
    : sheet.getLastRow() < 2
      ? []
      : sheet.getRange(2, 1, sheet.getLastRow() - 1, column).getValues();
  if (!rows.length) return [];

  return rows.reduce((entries, row) => {
    const studentId = String(row[0] || '').trim();
    const raw = row[column - 1];
    if (!studentId || !raw) return entries;
    let stored;
    try {
      stored = JSON.parse(String(raw));
    } catch (error) {
      throw new Error(`Dữ liệu lịch học của học viên ${studentId} không hợp lệ: ${error.message}`);
    }
    if (!Array.isArray(stored)) {
      throw new Error(`Dữ liệu lịch học của học viên ${studentId} không đúng định dạng.`);
    }
    stored.forEach((record, recordIndex) => {
      if (!record || typeof record !== 'object' || !record.type || !record.fields) {
        throw new Error(`Bản ghi lịch học ${recordIndex + 1} của học viên ${studentId} không hợp lệ.`);
      }
      const values = new Array(SCHEDULE_HEADERS_.length).fill('');
      values[0] = record.type;
      Object.keys(record.fields).forEach(header => {
        const fieldIndex = SCHEDULE_HEADERS_.indexOf(header);
        if (fieldIndex !== -1) values[fieldIndex] = record.fields[header];
      });
      entries.push({ studentId, recordIndex, values });
    });
    return entries;
  }, []);
}

function scheduleStoreWriteStudent_(studentId, records) {
  const sheet = requireSheet_(TAB.STUDENTS);
  const studentRow = findRowById(sheet, studentId);
  if (!studentRow) throw new Error(`Không tìm thấy học viên ${studentId} để lưu lịch.`);
  const column = ensureStudentScheduleColumn_(sheet);
  const packed = records.map(values => {
    const fields = {};
    values.forEach((value, index) => {
      if (value !== '' && value != null) fields[SCHEDULE_HEADERS_[index]] = value;
    });
    return { type: String(values[0] || ''), fields };
  });
  sheet.getRange(studentRow, column).setValue(JSON.stringify(packed));
}

function scheduleAppendRecordsForStudent_(studentId, records) {
  if (!Array.isArray(records) || !records.length) return;
  requireSheet_(TAB.SCHEDULE).appendRows(records, studentId);
}

function scheduleUpdateRecordForStudent_(studentId, recordId, updates, appendedRecords) {
  const ownerId = String(studentId || '').trim();
  const entries = scheduleStoreRead_().filter(entry => entry.studentId === ownerId);
  const target = entries.find(entry =>
    entry.values[0] === 'EVENT' && String(entry.values[1] || '') === String(recordId || '')
  );
  if (!target) throw new Error('Không tìm thấy bản ghi lịch cần cập nhật.');

  Object.keys(updates || {}).forEach(header => {
    target.values[scheduleColumnIndex_(header) - 1] = updates[header];
  });
  const existingIds = new Set(entries.map(entry =>
    `${String(entry.values[0] || '')}:${String(entry.values[1] || '')}`
  ));
  (appendedRecords || []).forEach(record => {
    const values = record.slice(0, SCHEDULE_HEADERS_.length);
    while (values.length < SCHEDULE_HEADERS_.length) values.push('');
    const key = `${String(values[0] || '')}:${String(values[1] || '')}`;
    if (existingIds.has(key)) return;
    entries.push({ studentId: ownerId, values });
    existingIds.add(key);
  });
  scheduleStoreWriteStudent_(ownerId, entries.map(entry => entry.values));
}

function scheduleStoreSheet_() {
  function readRows() {
    return [SCHEDULE_HEADERS_].concat(scheduleStoreRead_().map(entry => entry.values));
  }

  function writeCell(rowNumber, column, value) {
    if (rowNumber < 2) throw new Error('Không thể chỉnh sửa tiêu đề dữ liệu lịch.');
    const entries = scheduleStoreRead_();
    const entry = entries[rowNumber - 2];
    if (!entry || column < 1 || column > SCHEDULE_HEADERS_.length) {
      throw new Error('Không tìm thấy bản ghi lịch cần cập nhật.');
    }
    entry.values[column - 1] = value;
    const studentRecords = entries
      .filter(item => item.studentId === entry.studentId)
      .map(item => item.values);
    scheduleStoreWriteStudent_(entry.studentId, studentRecords);
  }

  return {
    getLastRow() {
      return scheduleStoreRead_().length + 1;
    },
    getDataRange() {
      return { getValues: readRows };
    },
    getRange(row, column, numRows, numColumns) {
      return {
        getValues() {
          const rows = readRows();
          const height = numRows || 1;
          const width = numColumns || SCHEDULE_HEADERS_.length - column + 1;
          return Array.from({ length: height }, (_value, rowIndex) =>
            Array.from({ length: width }, (_cell, columnIndex) =>
              (rows[row - 1 + rowIndex] || [])[column - 1 + columnIndex] || ''
            )
          );
        },
        getValue() {
          return this.getValues()[0][0];
        },
        setValue(value) {
          writeCell(row, column, value);
        },
        setValues(values) {
          values.forEach((valuesRow, rowIndex) => valuesRow.forEach((value, columnIndex) =>
            writeCell(row + rowIndex, column + columnIndex, value)
          ));
        }
      };
    },
    appendRow(values) {
      const record = values.slice(0, SCHEDULE_HEADERS_.length);
      while (record.length < SCHEDULE_HEADERS_.length) record.push('');
      let studentId = String(record[2] || '').trim();
      if (!studentId) {
        const reference = String(record[4] || record[14] || '').trim();
        const existing = scheduleStoreRead_().find(entry =>
          entry.values[1] === reference || entry.values[4] === reference
        );
        if (existing) studentId = existing.studentId;
      }
      if (!studentId) throw new Error('Không xác định được học viên cho bản ghi lịch.');
      const sheet = requireSheet_(TAB.STUDENTS);
      const studentRow = findRowById(sheet, studentId);
      if (!studentRow) throw new Error(`Không tìm thấy học viên ${studentId} để lưu lịch.`);
      const column = ensureStudentScheduleColumn_(sheet);
      const raw = sheet.getRange(studentRow, column).getValue();
      let stored = [];
      if (raw) {
        try {
          stored = JSON.parse(String(raw));
        } catch (error) {
          throw new Error(`Dữ liệu lịch học của học viên ${studentId} không hợp lệ: ${error.message}`);
        }
        if (!Array.isArray(stored)) {
          throw new Error(`Dữ liệu lịch học của học viên ${studentId} không đúng định dạng.`);
        }
      }
      if (stored.some(item => item && item.type === record[0]
        && String(item.fields && item.fields.ID || '') === String(record[1] || ''))) return;
      const fields = {};
      record.forEach((value, index) => {
        if (value !== '' && value != null) fields[SCHEDULE_HEADERS_[index]] = value;
      });
      stored.push({ type: String(record[0] || ''), fields });
      sheet.getRange(studentRow, column).setValue(JSON.stringify(stored));
    },
    appendRows(values, studentId) {
      const ownerId = String(studentId || '').trim();
      if (!ownerId) throw new Error('Không xác định được học viên cho các bản ghi lịch.');
      const sheet = requireSheet_(TAB.STUDENTS);
      const studentRow = findRowById(sheet, ownerId);
      if (!studentRow) throw new Error(`Không tìm thấy học viên ${ownerId} để lưu lịch.`);
      const column = ensureStudentScheduleColumn_(sheet);
      const raw = sheet.getRange(studentRow, column).getValue();
      let stored = [];
      if (raw) {
        try {
          stored = JSON.parse(String(raw));
        } catch (error) {
          throw new Error(`Dữ liệu lịch học của học viên ${ownerId} không hợp lệ: ${error.message}`);
        }
        if (!Array.isArray(stored)) {
          throw new Error(`Dữ liệu lịch học của học viên ${ownerId} không đúng định dạng.`);
        }
      }

      const existingIds = new Set(stored.map(item =>
        `${String(item && item.type || '')}:${String(item && item.fields && item.fields.ID || '')}`
      ));
      let changed = false;
      values.forEach(valuesRow => {
        const record = valuesRow.slice(0, SCHEDULE_HEADERS_.length);
        while (record.length < SCHEDULE_HEADERS_.length) record.push('');
        const type = String(record[0] || '');
        const id = String(record[1] || '');
        const key = `${type}:${id}`;
        if (existingIds.has(key)) return;
        const fields = {};
        record.forEach((value, index) => {
          if (value !== '' && value != null) fields[SCHEDULE_HEADERS_[index]] = value;
        });
        stored.push({ type, fields });
        existingIds.add(key);
        changed = true;
      });
      if (changed) sheet.getRange(studentRow, column).setValue(JSON.stringify(stored));
    }
  };
}

function migrateLegacyScheduleData_(spreadsheet) {
  const properties = PropertiesService.getScriptProperties();
  const source = spreadsheet.getSheetByName(TAB.SCHEDULE);
  if (!source || source.getLastRow() < 2) return;

  const rows = source.getRange(2, 1, source.getLastRow() - 1, SCHEDULE_HEADERS_.length).getValues();
  const destination = scheduleStoreSheet_();
  rows.forEach(row => {
    const type = String(row[0] || '');
    if (!['SERIES', 'EVENT', 'EXCEPTION', 'AUDIT', 'NOTIFICATION'].includes(type)) return;
    if (!row[2]) {
      const reference = String(type === 'EXCEPTION' ? row[4] : row[14] || '').trim();
      const related = rows.find(item =>
        String(item[1] || '') === reference || String(item[4] || '') === reference
      );
      if (!related) return;
      row[2] = related[2];
    }
    destination.appendRow(row);
  });
  properties.setProperty(STUDENT_SCHEDULE_MIGRATION_PROPERTY_, 'true');
}


// =====================================================
// WEB APP ENTRY POINT
// =====================================================

const APP_SCRIPT_PAGE_FILES_ = Object.freeze({
  'index': 'Index',
  'profiles': 'Profiles',
  'assignments': 'Assignments',
  'attendance': 'Attendance',
  'daily-summary': 'DailySummary',
  'inactive-students': 'InactiveStudents',
  'teachers': 'Teachers',
  'levels': 'Levels',
  'teacher-attendance': 'TeacherAttendance',
  'payment-history': 'PaymentHistory',
  'change-password': 'ChangePassword',
  'weekly-schedule': 'WeeklySchedule',
  'schedule': 'Schedule',
  'executive-tracker': 'ExecutiveTracker'
});

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  if (params.callback && params.avatarRequestId) {
    const callback = jsonpCallback_(params.callback);
    if (!callback) return jsonResponse({ status: 'error', message: 'Callback không hợp lệ.' });
    const result = getAvatarUploadStatus_(params.avatarRequestId);
    return ContentService
      .createTextOutput(`${callback}(${JSON.stringify(result)})`)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  const page = String(params.page || 'index');
  if (!Object.prototype.hasOwnProperty.call(APP_SCRIPT_PAGE_FILES_, page)) {
    throw new Error('Trang Apps Script không được hỗ trợ: ' + page);
  }

  const fileName = APP_SCRIPT_PAGE_FILES_[page];
  const template = HtmlService.createTemplateFromFile(fileName);
  template.appsScriptUrl = ScriptApp.getService().getUrl() || '';
  return template.evaluate().setTitle('Thiên Vy Global');
}

function doPost(e) {
  if (e && e.parameter && e.parameter.requestId) {
    return uploadAvatarToDrive_(e.parameter, e.files);
  }

  if (e && e.parameter && e.parameter.apiPayload) {
    const requestId = String(e.parameter.apiRequestId || '');
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(requestId)) {
      return jsonResponse({ status: 'error', message: 'Mã yêu cầu API không hợp lệ.' });
    }

    let result;
    try {
      if (String(e.parameter.apiPayload).length > 100000) {
        throw new Error('Dữ liệu yêu cầu vượt quá giới hạn.');
      }
      result = handleApiAction(JSON.parse(e.parameter.apiPayload));
    } catch (error) {
      result = {
        status: 'error',
        message: error && error.message ? error.message : String(error)
      };
    }
    return apiPostMessageResponse_(requestId, result);
  }

  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const result = handleApiAction(payload);

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return jsonResponse({
      status: 'error',
      message: error && error.message ? error.message : String(error)
    });
  }
}

function jsonpCallback_(value) {
  const callback = String(value || '');
  return /^[A-Za-z_$][0-9A-Za-z_$]*(\.[A-Za-z_$][0-9A-Za-z_$]*)*$/.test(callback)
    ? callback
    : '';
}

function apiPostMessageResponse_(requestId, result) {
  const message = JSON.stringify({
    type: 'tvg-api-response',
    requestId: requestId,
    result: result
  }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return HtmlService.createHtmlOutput(
    `<!doctype html><html><body><script>window.parent.postMessage(${message}, '*');</script></body></html>`
  ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function trackerSessionPropertyKey_(token) {
  const value = String(token || '');
  if (!/^[a-f0-9]{64}$/i.test(value)) return '';
  return 'TRACKER_SESSION_' + value;
}

function revokeTrackerSession_(token) {
  const cache = CacheService.getScriptCache();
  cache.remove('tracker:' + String(token || ''));
  const propertyKey = trackerSessionPropertyKey_(token);
  if (propertyKey) PropertiesService.getScriptProperties().deleteProperty(propertyKey);
}

function getAvatarUploadStatus_(requestId) {
  const id = String(requestId || '');
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) {
    return { requestId: id, success: false, error: 'Mã yêu cầu upload không hợp lệ.' };
  }

  const cachedResult = CacheService.getScriptCache().get(`AVATAR_UPLOAD_${id}`);
  return cachedResult
    ? JSON.parse(cachedResult)
    : { requestId: id, pending: true };
}

function getAvatarFolder_() {
  const configuredFolderId = String(AVATAR_FOLDER_ID || '').trim();
  if (configuredFolderId) {
    return DriveApp.getFolderById(configuredFolderId);
  }

  const properties = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const savedFolderId = properties.getProperty('AVATAR_FOLDER_ID');
    if (savedFolderId) {
      return DriveApp.getFolderById(savedFolderId);
    }

    const folder = DriveApp.createFolder(AVATAR_FOLDER_NAME);
    properties.setProperty('AVATAR_FOLDER_ID', folder.getId());
    return folder;
  } finally {
    lock.releaseLock();
  }
}

function getPaymentReceiptFolder_() {
  const properties = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const savedFolderId = properties.getProperty('PAYMENT_RECEIPT_FOLDER_ID');
    if (savedFolderId) return DriveApp.getFolderById(savedFolderId);

    const folder = DriveApp.createFolder(PAYMENT_RECEIPT_FOLDER_NAME_);
    properties.setProperty('PAYMENT_RECEIPT_FOLDER_ID', folder.getId());
    return folder;
  } finally {
    lock.releaseLock();
  }
}

function uploadAvatarToDrive_(params, files) {
  const requestId = String(params.requestId || '');
  let result;
  try {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(requestId)) {
      throw new Error('Mã yêu cầu upload không hợp lệ.');
    }
    const actor = trackerActor_(params.token);
    const studentId = String(params.studentId || '').trim();
    const uploadType = String(params.uploadType || 'avatar');
    const newStudentUpload = String(params.newStudent || '') === 'true';
    const isPaymentUpload = ['payment', 'payment-thumbnail'].includes(uploadType);
    const canUpload = isPaymentUpload
      ? Boolean(findRowById(requireSheet_(TAB.STUDENTS), studentId))
        && (trackerActorHasDirectorPermissions_(actor) || trackerTeacherCanAccessStudent_(actor, studentId))
      : newStudentUpload
        ? canAddStudent_(actor)
        : Boolean(findRowById(requireSheet_(TAB.STUDENTS), studentId))
          && (trackerActorHasDirectorPermissions_(actor) || trackerTeacherCanAccessStudent_(actor, studentId));
    if (!canUpload) {
      throw new Error(isPaymentUpload
        ? 'Bạn không có quyền tải biên nhận của học viên này.'
        : 'Bạn không có quyền cập nhật ảnh học viên này.');
    }
    if (!['avatar', 'payment', 'payment-thumbnail'].includes(uploadType)) {
      throw new Error('Loại ảnh tải lên không hợp lệ.');
    }

    const uploadedOriginal = files && files.originalFile;
    const originalFileBlob = Array.isArray(uploadedOriginal) ? uploadedOriginal[0] : uploadedOriginal;
    const mimeType = String(originalFileBlob?.getContentType() || params.mimeType || '');
    const dataUrl = String(params.dataUrl || '');
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!ALLOWED_AVATAR_TYPES.includes(mimeType)
      || (!originalFileBlob && (!match || match[1] !== mimeType))) {
      throw new Error('File không phải ảnh PNG, JPEG hoặc WebP hợp lệ.');
    }
    if (!originalFileBlob && dataUrl.length > Math.ceil(MAX_AVATAR_BYTES * 4 / 3) + 256) {
      throw new Error('Ảnh không được vượt quá 5 MB.');
    }

    const bytes = originalFileBlob ? originalFileBlob.getBytes() : Utilities.base64Decode(match[2]);
    if (bytes.length > MAX_AVATAR_BYTES) {
      throw new Error('Ảnh không được vượt quá 5 MB.');
    }

    const extensionByType = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp'
    };
    const safeName = String(params.fileName || 'avatar')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 80);
    const blob = Utilities.newBlob(
      bytes,
      mimeType,
      `${safeName || 'avatar'}_${Date.now()}.${extensionByType[mimeType]}`
    );
    const uploadedThumbnail = files && files.thumbnailFile;
    const thumbnailFileBlob = Array.isArray(uploadedThumbnail) ? uploadedThumbnail[0] : uploadedThumbnail;
    const thumbnailMimeType = String(thumbnailFileBlob?.getContentType() || params.thumbnailMimeType || '');
    const thumbnailDataUrl = String(params.thumbnailDataUrl || '');
    const thumbnailMatch = thumbnailDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
    const hasThumbnailPair = Boolean(thumbnailDataUrl);
    if (hasThumbnailPair && (
      !ALLOWED_AVATAR_TYPES.includes(thumbnailMimeType)
      || (!thumbnailFileBlob && (!thumbnailMatch || thumbnailMatch[1] !== thumbnailMimeType))
    )) {
      throw new Error('Ảnh xem trước không hợp lệ.');
    }
    if (hasThumbnailPair && !thumbnailFileBlob
      && thumbnailDataUrl.length > Math.ceil(MAX_AVATAR_BYTES * 4 / 3) + 256) {
      throw new Error('Ảnh xem trước không được vượt quá 5 MB.');
    }
    const thumbnailBytes = hasThumbnailPair
      ? (thumbnailFileBlob ? thumbnailFileBlob.getBytes() : Utilities.base64Decode(thumbnailMatch[2]))
      : [];
    if (hasThumbnailPair && thumbnailBytes.length > MAX_AVATAR_BYTES) {
      throw new Error('Ảnh xem trước không được vượt quá 5 MB.');
    }
    const thumbnailBlob = hasThumbnailPair
      ? Utilities.newBlob(
        thumbnailBytes,
        thumbnailMimeType,
        `${String(params.thumbnailFileName || 'payment-thumbnail')
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 80) || 'payment-thumbnail'}_${Date.now()}.${extensionByType[thumbnailMimeType]}`
      )
      : null;
    const relatedReceiptUrl = String(params.relatedReceiptUrl || '').trim();
    if (uploadType === 'payment-thumbnail') {
      const relatedReceiptFile = getPaymentReceiptFile_(relatedReceiptUrl);
      if (!ALLOWED_AVATAR_TYPES.includes(relatedReceiptFile.getMimeType())) {
        throw new Error('Ảnh biên nhận gốc không hợp lệ.');
      }
    }
    const folder = isPaymentUpload ? getPaymentReceiptFolder_() : getAvatarFolder_();
    const file = folder.createFile(blob);
    if (uploadType === 'avatar') {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
    if (uploadType === 'payment-thumbnail') {
      const relatedReceiptFileId = paymentReceiptFileId_(relatedReceiptUrl);
      file.setDescription(`TVG_PAYMENT_RECEIPT_THUMBNAIL:${relatedReceiptFileId}`);
    }

    let thumbnailUrl = '';
    if (thumbnailBlob) {
      const thumbnailFile = folder.createFile(thumbnailBlob);
      thumbnailFile.setDescription(`TVG_PAYMENT_RECEIPT_THUMBNAIL:${file.getId()}`);
      thumbnailUrl = `https://drive.google.com/file/d/${thumbnailFile.getId()}/view`;
    }
    result = {
      requestId: requestId,
      success: true,
      url: isPaymentUpload
        ? `https://drive.google.com/file/d/${file.getId()}/view`
        : `https://drive.google.com/uc?export=view&id=${file.getId()}`,
      thumbnailUrl
    };
  } catch (error) {
    Logger.log(`Upload ảnh ${requestId} thất bại: ${error && error.message ? error.message : String(error)}`);
    result = {
      requestId: requestId,
      success: false,
      error: error && error.message ? error.message : String(error)
    };
  }

  try {
    CacheService.getScriptCache().put(
      `AVATAR_UPLOAD_${requestId}`,
      JSON.stringify(result),
      300
    );
  } catch (cacheError) {
    Logger.log(`Không lưu được trạng thái upload avatar ${requestId}: ${cacheError.message}`);
  }

  return avatarUploadResponse_(result);
}

function avatarUploadResponse_(result) {
  const message = JSON.stringify(result).replace(/</g, '\\u003c');
  return HtmlService.createHtmlOutput(
    `<!doctype html><html><body><script>window.parent.postMessage(${message}, '*');</script></body></html>`
  ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}


// =====================================================
// KHỞI TẠO GOOGLE SHEET
// =====================================================

function initDatabase() {
  const ss = getSpreadsheet();

  const attendanceHeaders = [
    'Mã Học Viên',
    'Họ Và Tên',
    'Ngày Đăng Ký'
  ];

  for (let i = 1; i <= 40; i++) {
    attendanceHeaders.push('Buổi ' + i);
  }

  const schemas = [
    {
      name: TAB.STUDENTS,
      headers: [
        'Mã Học Viên',
        'Họ Và Tên',
        'Ngày Sinh',
        'Giới Tính',
        'Cấp Độ',
        'Ngày Đăng Ký',
        'Tên Phụ Huynh',
        'Số Điện Thoại',
        'Địa Chỉ',
        'Trạng Thái Học Phí',
        'Ghi Chú',
        'Avatar',
        'Trợ Giảng'
      ]
    },
    {
      name: TAB.ATTENDANCE,
      headers: attendanceHeaders
    },
    {
      name: TAB.INACTIVE,
      headers: [
        'Mã Học Viên',
        'Họ Và Tên',
        'Ngày Sinh',
        'Giới Tính',
        'Cấp Độ',
        'Ngày Đăng Ký',
        'Tên Phụ Huynh',
        'Số Điện Thoại',
        'Trạng Thái Học Phí',
        'Địa Chỉ',
        'Ghi Chú',
        'Avatar',
        'Trợ Giảng',
        'Lý Do Nghỉ'
      ]
    },
    {
      name: TAB.TEACHERS,
      headers: [
        'Tên Trợ Giảng',
        'Mật Khẩu'
      ]
    },
    {
      name: TAB.CONFIG,
      headers: [
        'Cấp Độ',
        'Mật Khẩu Quản Lý'
      ]
    },
    {
      name: TAB.TRACKER_TASKS,
      headers: [
        'ID', 'Nhiệm vụ', 'Người giao', 'Priority', 'Người được giao (JSON)',
        'Ngày bắt đầu', 'Deadline', 'Giờ deadline', 'Trạng thái', 'Ghi chú',
        'Hình thức phạt', 'Số sao', 'Ghi chú duyệt', 'Ngày tạo', 'Cập nhật lần cuối', 'Output', 'Ghi chú hoàn thành',
        'Lặp lại hàng tuần', 'Tuần lặp gần nhất', 'Tiến độ đã báo cáo', 'Vấn đề cần hỗ trợ', 'Ngày báo cáo tiến độ',
        'Output theo trợ giảng (JSON)', 'Thưởng/phạt theo trợ giảng (JSON)', 'Tháng lưu trữ'
      ]
    },
    {
      name: TAB.TRACKER_REQUESTS,
      headers: [
        'ID', 'Trợ Giảng', 'Loại đơn', 'Ngày', 'Giờ bắt đầu', 'Giờ kết thúc',
        'Lý do / nội dung', 'Trạng thái', 'Người duyệt', 'Ghi chú duyệt', 'Ngày tạo'
      ]
    },
    {
      name: TAB.PAYMENTS,
      headers: PAYMENT_HEADERS_
    }
  ];

  schemas.forEach(schema => {
    let sheet = ss.getSheetByName(schema.name);

    if (!sheet) {
      sheet = ss.insertSheet(schema.name);
    }

    if (sheet.getLastRow() === 0) {
      sheet
        .getRange(1, 1, 1, schema.headers.length)
        .setValues([schema.headers]);
    }

    const headerRange = sheet.getRange(
      1,
      1,
      1,
      schema.headers.length
    );
    const actualHeaders = headerRange.getValues()[0].map(value => String(value || '').trim());
    const mismatchIndex = schema.headers.findIndex((header, index) => actualHeaders[index] !== header);
    if (mismatchIndex !== -1) {
      throw new Error(
        `Cấu trúc sheet "${schema.name}" không đúng tại cột ${mismatchIndex + 1}: `
        + `cần "${schema.headers[mismatchIndex]}", đang có "${actualHeaders[mismatchIndex] || '(trống)'}".`
      );
    }

    headerRange
      .setFontWeight('bold')
      .setBackground('#8B1515')
      .setFontColor('#ffffff');

    sheet.setFrozenRows(1);
  });

  ensureStudentScheduleColumn_(ss.getSheetByName(TAB.STUDENTS));
  migrateLegacyScheduleData_(ss);
  protectAttendanceSheet_(ss.getSheetByName(TAB.ATTENDANCE));

  return {
    status: 'success',
    message: 'Đã tạo đầy đủ các sheet hệ thống'
  };
}

function protectAttendanceSheet_(sheet) {
  if (!sheet) throw new Error('Không tìm thấy sheet DiemDanh để bảo vệ.');

  const description = 'TVG: chỉ cập nhật điểm danh qua ứng dụng';
  const protection = sheet
    .getProtections(SpreadsheetApp.ProtectionType.SHEET)
    .find(item => item.getDescription() === description)
    || sheet.protect();

  protection.setDescription(description);
  protection.setWarningOnly(false);
  const editors = protection.getEditors();
  if (editors.length) protection.removeEditors(editors);
  if (protection.canDomainEdit()) protection.setDomainEdit(false);
}


// =====================================================
// ROUTER API
// =====================================================

const API_WRITE_ACTIONS_ = new Set([
  'trackerSetManager', 'trackerCreateTask', 'trackerUpdateTask', 'trackerAcceptTask',
  'trackerRequestCompletion', 'trackerCompletePersonalTask', 'trackerReviewTask', 'trackerDeleteTask',
  'trackerClearArchivedMonth',
  'trackerSaveNote', 'trackerReportProgress', 'trackerSubmitSchedule',
  'trackerReviewSchedule',     'updateFeeStatus', 'processPayment', 'addLegacyPayment', 'updateLegacyPayment', 'deletePayment', 'deletePaymentDate', 'addLevel',
  'deleteLevel', 'changePassword', 'addStudent', 'updateAttendance',
  'updateAssistants', 'update_assistants', 'updateLevel', 'update_level',
  'updateStudentInfo', 'moveToInactive', 'restoreStudent', 'saveMasterData',
  'addTeacher', 'deleteTeacher', 'initDatabase', 'renumberStudentIds',
  'getScheduleConflict', 'saveSchedule', 'deleteSchedule', 'updateScheduleAttendance',
  'getSchedule', 'createMakeupSchedule', 'skipScheduleOccurrence', 'updateScheduleSeries'
]);
const MASTER_DATA_MUTATION_ACTIONS_ = new Set([
  'trackerSetManager', 'updateFeeStatus', 'processPayment', 'addLegacyPayment', 'updateLegacyPayment', 'deletePayment', 'deletePaymentDate', 'addLevel', 'deleteLevel',
  'addStudent', 'updateAttendance', 'updateAssistants', 'update_assistants',
  'updateScheduleAttendance',
  'updateLevel', 'update_level', 'updateStudentInfo', 'moveToInactive',
  'restoreStudent', 'saveMasterData', 'addTeacher', 'deleteTeacher',
  'initDatabase', 'renumberStudentIds'
]);
const LOGIN_OPTIONS_MUTATION_ACTIONS_ = new Set([
  'addTeacher', 'deleteTeacher', 'initDatabase'
]);

function invalidateApiReadCaches_(action) {
  const invalidateMasterData = MASTER_DATA_MUTATION_ACTIONS_.has(action);
  const invalidateLoginOptions = LOGIN_OPTIONS_MUTATION_ACTIONS_.has(action);
  if (!invalidateMasterData && !invalidateLoginOptions) return;

  try {
    const cache = CacheService.getScriptCache();
    if (invalidateMasterData) cache.remove(MASTER_DATA_CACHE_KEY_);
    if (invalidateLoginOptions) cache.remove(LOGIN_OPTIONS_CACHE_KEY_);
  } catch (error) {
    console.warn(`Không thể xóa cache API sau thao tác "${action}":`, error);
  }
}

function apiQueueSheet_() {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(API_QUEUE_SHEET_NAME_);
  if (!sheet) {
    sheet = ss.insertSheet(API_QUEUE_SHEET_NAME_);
    sheet.getRange(1, 1, 1, API_QUEUE_HEADERS_.length).setValues([API_QUEUE_HEADERS_]);
    sheet.setFrozenRows(1);
    sheet.hideSheet();
    return sheet;
  }

  const headers = sheet.getRange(1, 1, 1, API_QUEUE_HEADERS_.length)
    .getValues()[0]
    .map(value => String(value || '').trim());
  if (API_QUEUE_HEADERS_.some((header, index) => headers[index] !== header)) {
    throw new Error(`Cấu trúc sheet "${API_QUEUE_SHEET_NAME_}" không đúng.`);
  }
  return sheet;
}

function cleanupApiQueue_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  const cutoff = Date.now() - API_QUEUE_RETENTION_MS_;
  const rows = sheet.getRange(2, 1, lastRow - 1, API_QUEUE_HEADERS_.length).getValues();
  const expiredRows = [];
  rows.forEach((row, index) => {
    if (!['DONE', 'FAILED'].includes(String(row[1] || ''))) return;
    const updatedAt = row[3] instanceof Date
      ? row[3].getTime()
      : Date.parse(String(row[3] || ''));
    if (Number.isFinite(updatedAt) && updatedAt < cutoff) expiredRows.push(index + 2);
  });
  expiredRows.reverse().forEach(rowNumber => sheet.deleteRow(rowNumber));
}

function cleanupApiQueueIfDue_(sheet) {
  const properties = PropertiesService.getScriptProperties();
  const lastCleanup = Number(properties.getProperty('API_QUEUE_LAST_CLEANUP') || 0);
  if (Date.now() - lastCleanup < API_QUEUE_CLEANUP_INTERVAL_MS_) return;
  cleanupApiQueue_(sheet);
  properties.setProperty('API_QUEUE_LAST_CLEANUP', String(Date.now()));
}

function deleteApiQueueWorkerTriggers_() {
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === 'processQueuedApiRequests_')
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
}

function ensureApiQueueWorkerTrigger_(delayMs) {
  const triggerExists = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction() === 'processQueuedApiRequests_'
  );
  if (!triggerExists) {
    ScriptApp.newTrigger('processQueuedApiRequests_')
      .timeBased()
      .after(delayMs || 1000)
      .create();
  }
}

function initializeApiQueue() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    apiQueueSheet_();
    ensureApiQueueWorkerTrigger_(1000);
  } finally {
    lock.releaseLock();
  }
  return { status: 'success', message: 'Hàng đợi ghi dữ liệu đã sẵn sàng.' };
}

function queueApiAction_(payload, actor) {
  const requestId = String(payload.queueRequestId || '');
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(requestId)) {
    throw new Error('Mã yêu cầu xử lý nền không hợp lệ.');
  }

  const queuedPayload = { ...payload };
  delete queuedPayload.token;
  delete queuedPayload.queueRequestId;
  const payloadJson = JSON.stringify(queuedPayload);
  if (payloadJson.length > API_QUEUE_MAX_PAYLOAD_LENGTH_) return null;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = apiQueueSheet_();
    cleanupApiQueueIfDue_(sheet);
    const lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      const existingCell = sheet.getRange(2, 1, lastRow - 1, 1)
        .createTextFinder(requestId)
        .matchEntireCell(true)
        .findNext();
      if (existingCell) {
        const existing = sheet.getRange(existingCell.getRow(), 1, 1, API_QUEUE_HEADERS_.length)
          .getValues()[0];
        if (String(existing[4]) !== actor.name
          || String(existing[5]) !== actor.role
          || String(existing[6]) !== payload.action
          || String(existing[7]) !== payloadJson) {
          throw new Error('Mã yêu cầu đã được sử dụng cho thao tác khác.');
        }
        return { status: 'queued', requestId: requestId, duplicate: true };
      }
    }

    const now = new Date();
    sheet.appendRow([
      requestId, 'QUEUED', now, now, actor.name, actor.role,
      payload.action, payloadJson, '', ''
    ]);
    try {
      ensureApiQueueWorkerTrigger_();
    } catch (error) {
      const rowNumber = sheet.getLastRow();
      sheet.getRange(rowNumber, 2, 1, 9).setValues([[
        'FAILED', now, new Date(), actor.name, actor.role, payload.action,
        payloadJson, '', `Không khởi chạy được tiến trình nền: ${error.message || error}`
      ]]);
      throw new Error(`Không thể xếp hàng thao tác: ${error.message || error}`);
    }
    return { status: 'queued', requestId: requestId };
  } finally {
    lock.releaseLock();
  }
}

function apiQueueActor_(name, role) {
  if (role === 'director') {
    return { name: 'Giám Đốc', role: 'director', mustChangePassword: false };
  }

  const teacherName = String(name || '').trim();
  if (!teacherName || !findRowByTeacherName(requireSheet_(TAB.TEACHERS), teacherName)) {
    throw new Error('Tài khoản trợ giảng không còn tồn tại.');
  }
  const configValues = requireSheet_(TAB.CONFIG).getDataRange().getValues();
  const manager = configValues.slice(1).find(row =>
    String(row[0] || '').trim() === 'trackerManager'
    && String(row[1] || '').trim() === teacherName
  );
  return {
    name: teacherName,
    role: manager ? 'manager' : 'teacher',
    mustChangePassword: false
  };
}

function findApiQueueRequestRow_(sheet, requestId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  const cell = sheet.getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(String(requestId))
    .matchEntireCell(true)
    .findNext();
  return cell ? cell.getRow() : null;
}

function processQueuedApiRequests_() {
  const lock = LockService.getScriptLock();
  const properties = PropertiesService.getScriptProperties();
  const workerId = Utilities.getUuid();
  lock.waitLock(30000);
  try {
    deleteApiQueueWorkerTriggers_();

    const activeWorkerJson = properties.getProperty(API_QUEUE_WORKER_PROPERTY_);
    if (activeWorkerJson) {
      let activeWorker;
      try {
        activeWorker = JSON.parse(activeWorkerJson);
      } catch (error) {
        activeWorker = null;
      }
      if (activeWorker && Date.now() - Number(activeWorker.startedAt) < API_QUEUE_WORKER_LEASE_MS_) {
        const remainingLease = API_QUEUE_WORKER_LEASE_MS_
          - (Date.now() - Number(activeWorker.startedAt)) + 1000;
        ensureApiQueueWorkerTrigger_(Math.max(1000, remainingLease));
        return;
      }
      const staleSheet = getSpreadsheet().getSheetByName(API_QUEUE_SHEET_NAME_);
      if (staleSheet && staleSheet.getLastRow() >= 2) {
        const rows = staleSheet.getRange(
          2, 1, staleSheet.getLastRow() - 1, API_QUEUE_HEADERS_.length
        ).getValues();
        rows.forEach((row, index) => {
          if (String(row[1]) !== 'RUNNING') return;
          staleSheet.getRange(index + 2, 2, 1, 9).setValues([[
            'FAILED', row[2], new Date(), row[4], row[5],
            row[6], row[7], '', 'Tiến trình xử lý nền đã dừng trước khi hoàn tất.'
          ]]);
        });
      }
      properties.deleteProperty(API_QUEUE_WORKER_PROPERTY_);
    }
    ensureApiQueueWorkerTrigger_(API_QUEUE_WORKER_LEASE_MS_ + 1000);
    properties.setProperty(API_QUEUE_WORKER_PROPERTY_, JSON.stringify({
      id: workerId,
      startedAt: Date.now()
    }));
  } finally {
    lock.releaseLock();
  }

  const deadline = Date.now() + API_QUEUE_WORKER_BATCH_MS_;
  try {
    while (Date.now() < deadline) {
      let sheet;
      let rowNumber = null;
      let row = null;
      lock.waitLock(30000);
      try {
        const activeWorker = JSON.parse(
          properties.getProperty(API_QUEUE_WORKER_PROPERTY_) || '{}'
        );
        if (activeWorker.id !== workerId) return;

        sheet = apiQueueSheet_();
        const lastRow = sheet.getLastRow();
        if (lastRow >= 2) {
          const rows = sheet.getRange(2, 1, lastRow - 1, API_QUEUE_HEADERS_.length).getValues();
          const queuedIndex = rows.findIndex(item => String(item[1]) === 'QUEUED');
          if (queuedIndex !== -1) {
            rowNumber = queuedIndex + 2;
            row = rows[queuedIndex];
            sheet.getRange(rowNumber, 2, 1, 9).setValues([[
              'RUNNING', row[2], new Date(), row[4], row[5],
              row[6], row[7], row[8], row[9]
            ]]);
          }
        }
        if (rowNumber === null) {
          properties.deleteProperty(API_QUEUE_WORKER_PROPERTY_);
          return;
        }
      } finally {
        lock.releaseLock();
      }

      let resultJson = '';
      let errorMessage = '';
      try {
        const action = String(row[6] || '');
        const payload = JSON.parse(String(row[7] || '{}'));
        const actor = apiQueueActor_(row[4], row[5]);
        payload.token = issueTrackerSession_(actor);
        if (!action.startsWith('tracker')) authorizeLegacyApiAction_(actor, action, payload);
        let result;
        try {
          result = dispatchApiAction_(payload, actor);
        } finally {
          invalidateApiReadCaches_(action);
        }
        if (!result || result.status === 'error') {
          throw new Error(result?.message || 'Apps Script không xác nhận thao tác.');
        }
        resultJson = JSON.stringify(result);
      } catch (error) {
        errorMessage = String(error?.message || error);
      }

      lock.waitLock(30000);
      try {
        const activeWorker = JSON.parse(
          properties.getProperty(API_QUEUE_WORKER_PROPERTY_) || '{}'
        );
        if (activeWorker.id !== workerId) return;
        sheet.getRange(rowNumber, 2, 1, 9).setValues([[
          errorMessage ? 'FAILED' : 'DONE', row[2], new Date(), row[4], row[5],
          row[6], row[7], resultJson, errorMessage
        ]]);
      } finally {
        lock.releaseLock();
      }
    }
  } finally {
    lock.waitLock(30000);
    try {
      const activeWorker = JSON.parse(
        properties.getProperty(API_QUEUE_WORKER_PROPERTY_) || '{}'
      );
      if (activeWorker.id === workerId) {
        properties.deleteProperty(API_QUEUE_WORKER_PROPERTY_);
        deleteApiQueueWorkerTriggers_();
        const sheet = getSpreadsheet().getSheetByName(API_QUEUE_SHEET_NAME_);
        if (sheet && sheet.getLastRow() >= 2) {
          const states = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues();
          if (states.some(state => String(state[0]) === 'QUEUED')) {
            ensureApiQueueWorkerTrigger_();
          }
        }
      }
    } finally {
      lock.releaseLock();
    }
  }
}

function trackerQueueStatus_(token, requestId) {
  const actor = trackerActor_(token);
  const sheet = getSpreadsheet().getSheetByName(API_QUEUE_SHEET_NAME_);
  if (!sheet) return requestId
    ? { status: 'error', message: 'Không tìm thấy yêu cầu xử lý nền.' }
    : { status: 'success', requests: [] };

  const formatRow = row => ({
    requestId: String(row[0] || ''),
    state: String(row[1] || ''),
    action: String(row[6] || ''),
    createdAt: row[2] instanceof Date ? row[2].toISOString() : String(row[2] || ''),
    updatedAt: row[3] instanceof Date ? row[3].toISOString() : String(row[3] || ''),
    error: String(row[9] || '')
  });
  if (requestId) {
    const rowNumber = findApiQueueRequestRow_(sheet, requestId);
    if (!rowNumber) return { status: 'error', message: 'Không tìm thấy yêu cầu xử lý nền.' };
    const row = sheet.getRange(rowNumber, 1, 1, API_QUEUE_HEADERS_.length).getValues()[0];
    const ownerRoleMatches = actor.role === 'director'
      ? String(row[5]) === 'director'
      : ['teacher', 'manager'].includes(String(row[5]));
    if (String(row[4]) !== actor.name || !ownerRoleMatches) {
      return { status: 'error', message: 'Không tìm thấy yêu cầu xử lý nền.' };
    }
    const request = formatRow(row);
    if (request.state === 'DONE') {
      try {
        request.result = JSON.parse(String(row[8] || 'null'));
      } catch (error) {
        throw new Error('Không đọc được kết quả request đã xử lý.');
      }
    }
    return { status: 'success', request: request };
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: 'success', requests: [] };
  const requests = sheet.getRange(2, 1, lastRow - 1, API_QUEUE_HEADERS_.length).getValues()
    .filter(row => String(row[4]) === actor.name
      && (actor.role === 'director'
        ? String(row[5]) === 'director'
        : ['teacher', 'manager'].includes(String(row[5]))))
    .slice(-20)
    .map(formatRow);
  return { status: 'success', requests: requests };
}

function acquireApiWriteLock_() {
  const lock = LockService.getScriptLock();
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    lock.waitLock(30000);
    let keepLock = false;
    try {
      const properties = PropertiesService.getScriptProperties();
      const activeWorker = properties.getProperty(API_QUEUE_WORKER_PROPERTY_);
      const ss = getSpreadsheet();
      const sheet = ss.getSheetByName
        ? ss.getSheetByName(API_QUEUE_SHEET_NAME_)
        : null;
      const hasQueuedRequests = sheet && sheet.getLastRow() >= 2
        && sheet.getRange(2, 2, sheet.getLastRow() - 1, 1)
          .getValues()
          .some(row => String(row[0]) === 'QUEUED' || String(row[0]) === 'RUNNING');
      if (!activeWorker && !hasQueuedRequests) {
        keepLock = true;
        return lock;
      }
    } finally {
      if (!keepLock) lock.releaseLock();
    }
    Utilities.sleep(250);
  }
  throw new Error('Hàng đợi đang bận quá lâu. Vui lòng thử lại sau.');
}

function dispatchApiWriteWithLock_(payload, actor) {
  const lock = acquireApiWriteLock_();
  try {
    return dispatchApiAction_(payload, actor);
  } finally {
    invalidateApiReadCaches_(payload && payload.action);
    lock.releaseLock();
  }
}

function handleApiAction(payload) {
  const action = payload && payload.action;
  if (!action) throw new Error('Thiếu action API.');

  if (action === 'getLoginOptions') {
    return dispatchApiAction_(payload);
  }

  if (action === 'verifyLogin') {
    const lock = acquireApiWriteLock_();
    try {
      return dispatchApiAction_(payload);
    } finally {
      lock.releaseLock();
    }
  }

  if (action === 'logout') {
    revokeTrackerSession_(payload.token);
    return { status: 'success' };
  }
  const actor = trackerActor_(payload.token);

  if (!action.startsWith('tracker')) {
    authorizeLegacyApiAction_(actor, action, payload);
  }

  if (!API_WRITE_ACTIONS_.has(action)) return dispatchApiAction_(payload);

  return dispatchApiWriteWithLock_(payload, actor);
}

function authorizeLegacyApiAction_(actor, action, payload) {
  if (action === 'getData' || action === 'getAllData') return;
  if (action === 'getPayments') {
    if (actor && ['director', 'manager', 'teacher'].includes(actor.role)) return;
    throw new Error('Bạn không có quyền xem lịch sử thanh toán.');
  }
  if (action === 'getPaymentReceipt') {
    if (actor && ['director', 'manager', 'teacher'].includes(actor.role)
      && (trackerActorHasDirectorPermissions_(actor)
        || trackerTeacherCanAccessStudent_(actor, payload.studentId))) return;
    throw new Error('Bạn không có quyền xem biên nhận của học viên này.');
  }
  if (action === 'getNextStudentId') return;
  if (action === 'renumberStudentIds') {
    if (actor.role === 'director') return;
    throw new Error('Chỉ Giám đốc mới được đánh lại mã học viên.');
  }
  if ([
    'getSchedule', 'getScheduleConflict', 'saveSchedule', 'deleteSchedule',
    'updateScheduleAttendance', 'createMakeupSchedule', 'skipScheduleOccurrence',
    'updateScheduleSeries'
  ].includes(action)) {
    return;
  }

  if (action === 'addStudent') {
    if (canAddStudent_(actor)) return;
    throw new Error('Chỉ Giám đốc, Manager hoặc Trợ giảng được thêm học viên.');
  }

  if (action === 'changePassword') {
    const username = String(payload.username || '').trim();
    const isDirector = actor.role === 'director'
      && (username === 'director' || username === 'Giám Đốc');
    if (!isDirector && username !== actor.name) {
      throw new Error('Bạn chỉ được đổi mật khẩu của chính mình.');
    }
    return;
  }

  if (action === 'updateAttendance') {
    if (trackerActorHasDirectorPermissions_(actor) || trackerTeacherCanAccessStudent_(actor, payload.studentId)) return;
    throw new Error('Bạn không có quyền cập nhật điểm danh học viên này.');
  }

  if (action === 'processPayment') {
    if (trackerActorHasDirectorPermissions_(actor) || trackerTeacherCanAccessStudent_(actor, payload.studentId)) return;
    throw new Error('Bạn chỉ có thể gia hạn học viên được phân công cho mình.');
  }
  if (action === 'addLegacyPayment') {
    if (trackerActorHasDirectorPermissions_(actor)) return;
    throw new Error('Chỉ Giám đốc hoặc Quản lý được nhập lịch sử thanh toán cũ.');
  }
  if (action === 'updateLegacyPayment') {
    if (trackerActorHasDirectorPermissions_(actor)) return;
    throw new Error('Chỉ Giám đốc hoặc Quản lý được chỉnh sửa lịch sử thanh toán.');
  }
  if (action === 'deletePayment' || action === 'deletePaymentDate') {
    if (trackerActorHasDirectorPermissions_(actor)) return;
    throw new Error('Chỉ Giám đốc hoặc Quản lý được xóa lịch sử thanh toán.');
  }

  if (action === 'updateStudentInfo' && actor.role === 'teacher') {
    const student = payload.student || {};
    const editableFields = [
      'name', 'dob', 'gender', 'level', 'classType', 'regDate',
      'parentName', 'parentPhone', 'address', 'feeStatus', 'note', 'avatar'
    ];
    const keys = Object.keys(student).filter(key => key !== 'id');
    if (keys.length > 0 && keys.every(key => editableFields.includes(key))
      && trackerTeacherCanAccessStudent_(actor, student.id)) return;
    throw new Error('Bạn chỉ được sửa thông tin học viên được phân công.');
  }

  if (!trackerActorHasDirectorPermissions_(actor)) {
    throw new Error('Chỉ Giám đốc hoặc Manager được thực hiện thao tác này.');
  }
}

function trackerActorHasDirectorPermissions_(actor) {
  return Boolean(actor && ['director', 'manager'].includes(actor.role));
}

function canAddStudent_(actor) {
  return Boolean(actor && ['director', 'teacher', 'manager'].includes(actor.role));
}

function scheduleColumnIndex_(header) {
  const index = SCHEDULE_HEADERS_.indexOf(header);
  if (index === -1) throw new Error(`Không tìm thấy cột lịch "${header}".`);
  return index + 1;
}

function scheduleRecordRow_(recordType, fields) {
  const row = new Array(SCHEDULE_HEADERS_.length).fill('');
  row[0] = recordType;
  Object.keys(fields || {}).forEach(header => {
    row[scheduleColumnIndex_(header) - 1] = fields[header];
  });
  return row;
}

function scheduleAppendRecord_(recordType, fields) {
  requireSheet_(TAB.SCHEDULE).appendRow(scheduleRecordRow_(recordType, fields));
}

function trackerTeacherCanAccessStudent_(actor, studentId) {
  if (!actor || !['teacher', 'manager'].includes(actor.role)) return false;
  const row = findRowById(requireSheet_(TAB.STUDENTS), studentId);
  if (!row) return false;
  const assistants = splitAssistants(requireSheet_(TAB.STUDENTS).getRange(row, 13).getValue());
  return assistants.indexOf(actor.name) !== -1;
}

function dispatchApiAction_(payload, actor) {
  const action = payload.action;

  switch (action) {
    case 'verifyLogin':
      return verifyLogin_(payload.username, payload.password);
    case 'logout':
      revokeTrackerSession_(payload.token);
      return { status: 'success' };
    case 'getLoginOptions':
      return {
        status: 'success',
        teachers: getCachedLoginTeacherNames_()
      };
    case 'trackerBootstrap':
      return trackerBootstrap_(payload.token);
    case 'trackerQueueStatus':
      return trackerQueueStatus_(payload.token, payload.requestId);
    case 'trackerSetManager':
      return trackerSetManager_(payload.token, payload.manager);
    case 'trackerCreateTask':
      return trackerCreateTask_(payload.token, payload.task);
    case 'trackerUpdateTask':
      return trackerUpdateTask_(payload.token, payload.taskId, payload.task);
    case 'trackerAcceptTask':
      return trackerAcceptTask_(payload.token, payload.taskId);
    case 'trackerRequestCompletion':
      return trackerRequestCompletion_(payload.token, payload.taskId, payload.note);
    case 'trackerCompletePersonalTask':
      return trackerCompletePersonalTask_(payload.token, payload.taskId);
    case 'trackerReviewTask':
      return trackerReviewTask_(payload.token, payload.taskId, payload.decision, payload.note);
    case 'trackerDeleteTask':
      return trackerDeleteTask_(payload.token, payload.taskId);
    case 'trackerSaveNote':
      return trackerSaveNote_(payload.token, payload.taskId, payload.note);
    case 'trackerReportProgress':
      return trackerReportProgress_(payload.token, payload.taskId, payload.progress, payload.blocker);
    case 'trackerSubmitSchedule':
      return trackerSubmitSchedule_(payload.token, payload.request);
    case 'trackerReviewSchedule':
      return trackerReviewSchedule_(payload.token, payload.requestId, payload.decision, payload.note);
    case 'trackerExportSchedules':
      return trackerExportSchedules_(payload.token);
    case 'getSchedule':
      return scheduleGet_(payload.token);
    case 'getScheduleConflict':
      return scheduleCheckConflict_(payload.token, payload.schedule);
    case 'saveSchedule':
      return scheduleSave_(payload.token, payload.schedule, payload.previous);
    case 'deleteSchedule':
      return scheduleDelete_(payload.token, payload.schedule);
    case 'updateScheduleAttendance':
      return scheduleUpdateAttendance_(payload.token, payload.eventId, payload.status);
    case 'createMakeupSchedule':
      return scheduleCreateMakeup_(payload.token, payload.makeup);
    case 'skipScheduleOccurrence':
      return scheduleSkipOccurrence_(payload.token, payload.eventId, payload.reason);
    case 'updateScheduleSeries':
      return scheduleUpdateSeries_(payload.token, payload.seriesId, payload.seriesAction, payload.input);
    case 'trackerClearArchivedMonth':
      return trackerClearArchivedMonth_(payload.token, payload.month);
    case 'getData':
    case 'getAllData':
      return getAllData(actor || trackerActor_(payload.token));

    case 'getPayments':
      return getPayments_(actor || trackerActor_(payload.token));

    case 'getPaymentReceipt':
      return getPaymentReceipt_(
        actor || trackerActor_(payload.token),
        payload.studentId,
        payload.receiptUrl,
        payload.imageType
      );

    case 'addLegacyPayment':
      return addLegacyPayment_(payload.studentId, payload.payment, actor || trackerActor_(payload.token));

    case 'updateLegacyPayment':
      return updateLegacyPayment_(payload.rowNumber, payload.studentId, payload.payment, actor || trackerActor_(payload.token));

    case 'deletePayment':
      return deletePayment_(payload.rowNumber, payload.studentId, actor || trackerActor_(payload.token));

    case 'deletePaymentDate':
      return deletePaymentDate_(payload.studentId, payload.paidAt, actor || trackerActor_(payload.token));

    case 'getNextStudentId':
      return {
        status: 'success',
        studentId: generateNextStudentId(
          requireSheet_(TAB.STUDENTS),
          requireSheet_(TAB.INACTIVE),
          requireSheet_(TAB.ATTENDANCE)
        )
      };

    case 'updateFeeStatus': 
      return updateFeeStatus(payload.studentId, payload.feeStatus); 

    case 'processPayment':
      if (!payload.payment) {
        return { status: 'error', message: 'Cần tải ảnh biên nhận và nhập thông tin thanh toán trước khi xác nhận.' };
      }
      return processPayment(
        payload.studentId,
        payload.packageSessions,
        payload.expectedCompletedCount,
        payload.payment,
        actor || trackerActor_(payload.token)
      );

    case 'addLevel':
      return addLevel(payload.level);

    case 'deleteLevel':
      return deleteLevel(payload.level);

    case 'changePassword':
      const passwordResult = changePassword(
        payload.username,
        payload.oldPassword,
        payload.newPassword
      );
      if (passwordResult.status === 'success' && actor && actor.mustChangePassword) {
        actor.mustChangePassword = false;
        CacheService.getScriptCache().put(
          'tracker:' + String(payload.token),
          JSON.stringify(actor),
          21600
        );
      }
      return passwordResult;

    case 'addStudent':
      return addStudent(payload.student, actor);

    case 'updateAttendance':
      return updateAttendance(
        payload.studentId,
        payload.sessionIndex,
        payload.value,
        actor
      );

    case 'updateAssistants':
    case 'update_assistants':
      return updateAssistants(
        payload.studentId,
        payload.assistants
      );

    case 'updateLevel':
    case 'update_level':
      return updateLevel(
        payload.studentId,
        payload.level
      );

    case 'updateStudentInfo':
      return updateStudentInfo(payload.student);

    case 'moveToInactive':
      return moveToInactive(
        payload.studentId,
        payload.reason
      );

    case 'restoreStudent':
      return restoreStudent(payload.student);

    case 'saveMasterData':
      return saveMasterData(payload.students);

    case 'addTeacher':
      return addTeacher(
        payload.teacherName,
        payload.password
      );

    case 'deleteTeacher':
      return deleteTeacher(payload.teacherName);

    case 'initDatabase':
      return initDatabase();
    case 'renumberStudentIds':
      return renumberStudentIdsOnce();

    default:
      return {
        status: 'error',
        message: 'Action không được hỗ trợ: ' + action
      };
  }
}

// =====================================================
// ADVANCED STUDENT SCHEDULE MANAGEMENT
// =====================================================

function scheduleDayKey_(day) {
  const value = String(day || '').toLowerCase();
  if (value.includes('2') || value.includes('mon')) return 'MON';
  if (value.includes('3') || value.includes('tue')) return 'TUE';
  if (value.includes('4') || value.includes('wed')) return 'WED';
  if (value.includes('5') || value.includes('thu')) return 'THU';
  if (value.includes('6') || value.includes('fri')) return 'FRI';
  if (value.includes('7') || value.includes('sat')) return 'SAT';
  if (value.includes('chủ nhật') || value.includes('sun')) return 'SUN';
  return '';
}

function scheduleVietnameseDay_(dayKey) {
  return {
    MON: 'Thứ 2', TUE: 'Thứ 3', WED: 'Thứ 4', THU: 'Thứ 5',
    FRI: 'Thứ 6', SAT: 'Thứ 7', SUN: 'Chủ nhật'
  }[dayKey] || '';
}

function scheduleDayIndex_(dayKey) {
  return { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 0 }[dayKey];
}

function scheduleMinutes_(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(time || '').trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}

function scheduleTimeRange_(value) {
  const match = /(\d{2}:\d{2})\s*(?:-|–|—)\s*(\d{2}:\d{2})/.exec(String(value || ''));
  return match ? { start: match[1], end: match[2] } : null;
}

function scheduleStudentByName_(name) {
  const sheet = requireSheet_(TAB.STUDENTS);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][1] || '').trim() === String(name || '').trim()) {
      return {
        id: String(values[i][0] || '').trim(),
        name: String(values[i][1] || '').trim(),
        level: String(values[i][4] || '').trim(),
        assistants: splitAssistants(values[i][12])
      };
    }
  }
  return null;
}

function scheduleStudentById_(studentId) {
  const sheet = requireSheet_(TAB.STUDENTS);
  const row = findRowById(sheet, studentId);
  if (!row) return null;
  const values = sheet.getRange(row, 1, 1, 13).getValues()[0];
  return {
    id: String(values[0] || '').trim(),
    name: String(values[1] || '').trim(),
    level: String(values[4] || '').trim(),
    assistants: splitAssistants(values[12])
  };
}

function scheduleStudentFromInput_(input) {
  const studentId = String(input && input.studentId || '').trim();
  if (studentId) {
    const student = scheduleStudentById_(studentId);
    if (student) return student;
  }
  return scheduleStudentByName_(input && input.student);
}

function scheduleActorCanManageStudent_(actor, student) {
  if (!actor || !student) return false;
  if (['director', 'manager'].includes(actor.role)) return true;
  return actor.role === 'teacher'
    && splitAssistants(student.assistants || []).indexOf(actor.name) !== -1;
}

function scheduleActorCanManageEvent_(actor, event) {
  const student = event && scheduleStudentById_(event.studentId);
  return Boolean(student && scheduleActorCanManageStudent_(actor, student));
}

function scheduleEventRows_(actor, records) {
  const rows = records
    ? records.map(entry => entry.values)
    : requireSheet_(TAB.SCHEDULE).getDataRange().getValues().slice(1);
  return rows.map((row, index) => ({
      rowNumber: index + 2,
      recordType: String(row[0] || ''),
      id: String(row[1] || ''),
      studentId: String(row[2] || ''),
      taId: String(row[3] || ''),
      seriesId: String(row[4] || ''),
      scheduleType: String(row[5] || 'FIXED'),
      lessonDate: scheduleFormatDateValue_(row[6]),
      startTime: scheduleFormatTimeValue_(row[7]),
      endTime: scheduleFormatTimeValue_(row[8]),
      status: String(row[9] || 'SCHEDULED'),
      notes: String(row[10] || ''),
      createdBy: String(row[11] || ''),
      createdAt: String(row[12] || ''),
      updatedAt: String(row[13] || ''),
      originalEventId: String(row[14] || '')
    }))
    .filter(item => item.recordType === 'EVENT' && item.status !== 'CANCELLED' && item.status !== 'SKIPPED');
}

function scheduleFormatDateValue_(value) {
  if (value instanceof Date) return formatDate(value);
  const text = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  if (text) {
    const parsed = new Date(text);
    if (!isNaN(parsed.getTime())) return formatDate(parsed);
  }
  return text;
}

function scheduleFormatTimeValue_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'HH:mm');
  }
  const text = String(value || '').trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(text);
  return match ? match[0] : text;
}

function scheduleAudit_(eventId, action, oldData, newData, actor) {
  scheduleAppendRecord_('AUDIT', scheduleAuditFields_(eventId, action, oldData, newData, actor));
}

function scheduleAuditFields_(eventId, action, oldData, newData, actor, createdAt) {
  return {
    'ID': Utilities.getUuid(),
    'Original Event ID': String(eventId || ''),
    'Action': action,
    'Old Data': JSON.stringify(oldData || null),
    'New Data': JSON.stringify(newData || null),
    'Created By': actor.name,
    'Created At': createdAt || new Date().toISOString()
  };
}

function scheduleNotify_(recipient, eventId, type, message) {
  scheduleAppendRecord_('NOTIFICATION', scheduleNotifyFields_(recipient, eventId, type, message));
}

function scheduleNotifyFields_(recipient, eventId, type, message, createdAt) {
  return {
    'ID': Utilities.getUuid(),
    'Recipient ID': String(recipient || ''),
    'Original Event ID': String(eventId || ''),
    'Notification Type': type,
    'Message': String(message || '').slice(0, 1000),
    'Is Read': false,
    'Created At': createdAt || new Date().toISOString()
  };
}

function scheduleConflictDetails_(item, newItem) {
  if (scheduleFormatDateValue_(item.lessonDate) !== scheduleFormatDateValue_(newItem.lessonDate)) return null;
  const existingStart = scheduleMinutes_(item.startTime);
  const existingEnd = scheduleMinutes_(item.endTime);
  const newStart = scheduleMinutes_(newItem.startTime);
  const newEnd = scheduleMinutes_(newItem.endTime);
  if (![existingStart, existingEnd, newStart, newEnd].every(Number.isFinite)) return null;
  if (existingStart < newEnd && existingEnd > newStart) return item;
  return null;
}

function scheduleCheckConflict_(token, schedule, excludeEventId) {
  const actor = trackerActor_(token);
  const input = schedule || {};
  const student = scheduleStudentFromInput_(input);
  if (!student) throw new Error('Không tìm thấy học viên.');
  if (!scheduleActorCanManageStudent_(actor, student)) {
    throw new Error('Bạn không có quyền xếp lịch cho học viên này.');
  }
  let lessonDate = String(input.lessonDate || '').trim();
  let startTime = String(input.start || input.startTime || '').trim();
  let endTime = String(input.end || input.endTime || '').trim();

  if (!startTime && input.time) {
    const range = scheduleTimeRange_(input.time);
    if (range) {
      startTime = range.start;
      endTime = range.end;
    }
  }
  if (!endTime && startTime && Number(input.duration) > 0) {
    const minutes = scheduleMinutes_(startTime);
    if (Number.isFinite(minutes)) {
      const endMinutes = minutes + Number(input.duration);
      endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
    }
  }

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) ||
      scheduleMinutes_(endTime) <= scheduleMinutes_(startTime)) {
    throw new Error('Khung giờ lịch học không hợp lệ.');
  }

  const scheduleType = String(input.scheduleType || 'FIXED').toUpperCase();
  if (!['FIXED', 'FLEXIBLE'].includes(scheduleType)) throw new Error('Loại lịch không hợp lệ.');

  let dates = [];
  if (scheduleType === 'FLEXIBLE') {
    if (!trackerValidDate_(lessonDate)) throw new Error('Ngày học linh hoạt không hợp lệ.');
    dates = [lessonDate];
  } else {
    const weekdays = Array.isArray(input.weekdays) && input.weekdays.length
      ? input.weekdays.map(scheduleDayKey_)
      : [scheduleDayKey_(input.day)];
    const effectiveFrom = String(input.effectiveFrom || '').trim();
    const startDate = trackerValidDate_(effectiveFrom) ? effectiveFrom : formatDate(new Date());
    if (!weekdays[0]) throw new Error('Vui lòng chọn thứ cho lịch cố định.');
    const effectiveUntil = String(input.effectiveUntil || '').trim();
    for (let week = 0; week < 8; week++) {
      weekdays.forEach(dayKey => {
        const date = new Date(`${startDate}T12:00:00`);
        const target = scheduleDayIndex_(dayKey);
        if (!Number.isInteger(target)) return;
        const delta = (target - date.getDay() + 7) % 7;
        date.setDate(date.getDate() + delta + week * 7);
        const lessonDate = formatDate(date);
        if (effectiveUntil && lessonDate > effectiveUntil) return;
        dates.push(lessonDate);
      });
    }
  }

  const studentSheet = requireSheet_(TAB.STUDENTS);
  ensureStudentScheduleColumn_(studentSheet);
  const studentValues = studentSheet.getDataRange().getValues();
  const studentsById = new Map(studentValues.slice(1).map(row => [
    String(row[0] || '').trim(),
    String(row[1] || '').trim()
  ]));
  const conflicts = [];
  const events = scheduleEventRows_(actor, scheduleStoreRead_(studentValues));
  dates.forEach(date => {
    const request = { lessonDate: date, startTime, endTime };
    events.forEach(existing => {
      if (excludeEventId && existing.id === String(excludeEventId)) return;
      const conflict = scheduleConflictDetails_(existing, request);
      if (!conflict || conflict.studentId !== student.id) return;
      conflicts.push({
        date,
        type: 'STUDENT_CONFLICT',
        existingStudent: studentsById.get(conflict.studentId) || conflict.studentId,
        existingTA: conflict.taId,
        existingTime: `${conflict.startTime}-${conflict.endTime}`,
        requestedTime: `${startTime}-${endTime}`
      });
    });
  });

  if (conflicts.length) {
    return { status: 'error', code: 'SCHEDULE_CONFLICT', conflicts };
  }
  return { status: 'success', valid: true, dates };
}

function scheduleConflictMessage_(check) {
  const conflict = check && Array.isArray(check.conflicts) ? check.conflicts[0] : null;
  if (!conflict) return 'Lịch học bị trùng. Vui lòng chọn ca khác.';
  return `Học viên ${conflict.existingStudent} đã có lịch ngày ${conflict.date} `
    + `${conflict.existingTime} với trợ giảng ${conflict.existingTA}. Vui lòng chọn giờ khác.`;
}

function scheduleAttendanceDateMatches_(value, lessonDate) {
  const target = String(lessonDate || '').slice(0, 10);
  if (!target) return false;
  if (value instanceof Date) return formatDate(value) === target;
  const text = parseSessionEntry_(value).date;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10) === target;
  const match = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(text);
  if (!match) return false;
  const targetParts = target.split('-');
  return Number(match[2]) === Number(targetParts[1]) && Number(match[1]) === Number(targetParts[2]);
}

function scheduleAttendanceEventId_(value) {
  return String(parseSessionEntry_(value).eventId || '').trim();
}

function scheduleAttendanceMatchesEvent_(value, event) {
  const recordedEventId = scheduleAttendanceEventId_(value);
  if (recordedEventId) return recordedEventId === String(event.id || '');
  if (String(event.scheduleType || '').toUpperCase() === 'MAKEUP') return false;
  return scheduleAttendanceDateMatches_(value, event.lessonDate);
}

function scheduleAbsenceCutoff_(today) {
  const cutoff = new Date(`${today}T12:00:00`);
  cutoff.setDate(cutoff.getDate() - 37);
  return formatDate(cutoff);
}

function scheduleExpireMakeupLinks_(actor, records, cutoff) {
  const events = scheduleEventRows_(actor, records);
  const eventsById = new Map(events.map(event => [event.id, event]));
  events.forEach(event => {
    if (String(event.scheduleType || '').toUpperCase() !== 'MAKEUP'
      || !event.originalEventId
      || ['PRESENT', 'COMPLETED'].includes(String(event.status || '').toUpperCase())) return;
    if (actor.role === 'teacher' && !scheduleActorCanManageEvent_(actor, event)) return;
    const original = eventsById.get(event.originalEventId);
    if (original && original.lessonDate >= cutoff) return;
    scheduleUpdateRecordForStudent_(event.studentId, event.id, {
      'Original Event ID': '',
      'Updated At': new Date().toISOString()
    }, []);
  });
}

function scheduleSyncAttendanceFromMaster_(studentId, value, actor) {
  if (!value) return;
  const events = scheduleEventRows_(actor).filter(item =>
    String(item.studentId) === String(studentId)
    && scheduleAttendanceMatchesEvent_(value, item)
  );
  events.forEach(event => {
    if (!['SCHEDULED', 'ABSENT', 'PRESENT'].includes(String(event.status || '').toUpperCase())) return;
    scheduleUpdateRecordForStudent_(event.studentId, event.id, {
      'Status': 'PRESENT',
      'Updated At': new Date().toISOString()
    }, []);
  });
}

function scheduleGet_(token) {
  const actor = trackerActor_(token);
  migrateLegacyScheduleData_(getSpreadsheet());
  const studentSheet = requireSheet_(TAB.STUDENTS);
  ensureStudentScheduleColumn_(studentSheet);
  const studentValues = studentSheet.getDataRange().getValues();
  const students = studentValues.slice(1).map(row => ({
    id: String(row[0] || '').trim(),
    name: String(row[1] || '').trim(),
    level: String(row[4] || '').trim(),
    assistants: splitAssistants(row[12])
  })).filter(student => scheduleActorCanManageStudent_(actor, student));
  const studentById = new Map(students.map(student => [student.id, student]));
  let scheduleRecords = scheduleStoreRead_(studentValues);
  const today = formatDate(new Date());
  const absenceCutoff = scheduleAbsenceCutoff_(today);
  scheduleExpireMakeupLinks_(actor, scheduleRecords, absenceCutoff);
  scheduleRecords = scheduleStoreRead_();
  const attendanceSheet = getSpreadsheet().getSheetByName(TAB.ATTENDANCE);
  const attendanceValues = attendanceSheet ? attendanceSheet.getDataRange().getValues() : [];
  const attendanceByStudent = new Map();
  attendanceValues.slice(1).forEach(row => {
    const studentId = String(row[0] || '').trim();
    if (!studentId) return;
    attendanceByStudent.set(studentId, row.slice(3, 43).filter(value => String(value || '').trim()));
  });
  const scheduleEvents = scheduleEventRows_(actor, scheduleRecords)
    .filter(item => studentById.has(item.studentId));
  const scheduleEventsById = new Map(scheduleEvents.map(item => [item.id, item]));
  const events = scheduleEvents.map(item => {
    const student = studentById.get(item.studentId);
    const date = item.lessonDate ? new Date(`${item.lessonDate}T12:00:00`) : null;
    const dayKey = date && !isNaN(date.getTime()) ? ['SUN','MON','TUE','WED','THU','FRI','SAT'][date.getDay()] : '';
    const attendanceValuesForStudent = attendanceByStudent.get(String(item.studentId)) || [];
    const hasPresentAttendance = attendanceValuesForStudent.some(value =>
      scheduleAttendanceMatchesEvent_(value, item)
    );
    let effectiveStatus = hasPresentAttendance
      ? 'PRESENT'
      : (String(item.status || 'SCHEDULED').toUpperCase() === 'SCHEDULED'
        && item.lessonDate < today
        ? (item.lessonDate >= absenceCutoff ? 'ABSENT' : 'EXPIRED')
        : item.status);
    if (!hasPresentAttendance
      && String(item.scheduleType || '').toUpperCase() === 'MAKEUP'
      && String(item.status || '').toUpperCase() === 'MAKEUP'
      && item.lessonDate < today) {
      effectiveStatus = item.lessonDate >= absenceCutoff ? 'ABSENT' : 'EXPIRED';
    }
    if (!hasPresentAttendance
      && String(item.status || '').toUpperCase() === 'ABSENT'
      && item.lessonDate < absenceCutoff) {
      effectiveStatus = 'EXPIRED';
    }
    let originalEventId = item.originalEventId;
    if (String(item.scheduleType || '').toUpperCase() === 'MAKEUP'
      && !['PRESENT', 'COMPLETED'].includes(String(item.status || '').toUpperCase())) {
      const originalEvent = scheduleEventsById.get(item.originalEventId);
      if (originalEvent && originalEvent.studentId !== item.studentId) originalEventId = '';
      if (!originalEvent || originalEvent.lessonDate < absenceCutoff) originalEventId = '';
    }
    return {
      id: item.id,
      seriesId: item.seriesId,
      scheduleType: item.scheduleType,
      student: student ? student.name : item.studentId,
      studentId: item.studentId,
      teacher: item.taId,
      day: scheduleVietnameseDay_(dayKey),
      date: item.lessonDate,
      time: `${item.startTime}-${item.endTime}`,
      startTime: item.startTime,
      endTime: item.endTime,
      status: effectiveStatus,
      notes: item.notes,
      originalEventId
    };
  });

  const timeSlots = [];
  for (let minutes = 7 * 60; minutes <= 21 * 60; minutes += 30) {
    const start = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    const endMinutes = minutes + 90;
    const end = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
    timeSlots.push(`${start}-${end}`);
  }

  const notifications = scheduleRecords
    .map(entry => entry.values)
    .filter(row => row[0] === 'NOTIFICATION' && String(row[21] || '') === actor.name)
    .map(row => ({ id: row[1], eventId: row[14], type: row[22], message: row[23], isRead: row[24], createdAt: row[12] }));

  return {
    status: 'success',
    role: actor.role,
    schedule: events,
    classes: scheduleGroupEvents_(events),
    students,
    days: ['Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7','Chủ nhật'],
    timeSlots,
    notifications
  };
}

function scheduleGroupEvents_(events) {
  const classes = new Map();
  (Array.isArray(events) ? events : []).forEach(event => {
    const date = String(event.date || '');
    const startTime = String(event.startTime || '');
    const endTime = String(event.endTime || '');
    const teacher = String(event.teacher || '');
    const key = JSON.stringify([date, startTime, endTime, teacher]);
    let group = classes.get(key);
    if (!group) {
      group = { date, startTime, endTime, teacher, students: [] };
      classes.set(key, group);
    }
    group.students.push({
      eventId: String(event.id || ''),
      studentId: String(event.studentId || ''),
      name: String(event.student || event.studentId || ''),
      status: String(event.status || 'SCHEDULED'),
      scheduleType: String(event.scheduleType || '').toUpperCase()
    });
  });
  return Array.from(classes.values()).map(group => ({
    ...group,
    students: group.students.sort((left, right) =>
      scheduleAttendancePriority_(left.status) - scheduleAttendancePriority_(right.status)
      || left.name.localeCompare(right.name, 'vi')
    )
  }));
}

function scheduleAttendancePriority_(status) {
  const value = String(status || '').toUpperCase();
  if (value === 'ABSENT') return 0;
  if (value === 'PRESENT' || value === 'COMPLETED') return 1;
  return 2;
}

function scheduleSave_(token, schedule, previous) {
  const actor = trackerActor_(token);
  const input = schedule || {};
  const student = scheduleStudentFromInput_(input);
  if (!student) throw new Error('Không tìm thấy học viên.');
  if (!scheduleActorCanManageStudent_(actor, student)) {
    throw new Error('Bạn không có quyền xếp lịch cho học viên này.');
  }

  const scheduleType = String(input.scheduleType || 'FIXED').toUpperCase();
  let startTime = String(input.startTime || '').trim();
  let endTime = String(input.endTime || '').trim();
  if (!startTime && input.time) {
    const range = scheduleTimeRange_(input.time);
    if (range) {
      startTime = range.start;
      endTime = range.end;
    }
  }
  if (!endTime && startTime && Number(input.duration) > 0) {
    const endMinutes = scheduleMinutes_(startTime) + Number(input.duration);
    endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) ||
      scheduleMinutes_(endTime) <= scheduleMinutes_(startTime)) {
    throw new Error('Khung giờ lịch học không hợp lệ.');
  }

  if (previous && previous.id) {
    const row = scheduleEventRows_(actor).find(item => item.id === String(previous.id));
    if (!row) throw new Error('Không tìm thấy buổi học cần chỉnh sửa.');
    if (row.studentId !== student.id || !scheduleActorCanManageEvent_(actor, row)) {
      throw new Error('Bạn không có quyền chỉnh sửa buổi học này.');
    }
    const targetTA = String(input.teacher || row.taId || '').trim();
    const validTeachers = readTeachers(requireSheet_(TAB.TEACHERS)).map(teacher => teacher.name);
    if (!targetTA || (targetTA !== actor.name && !validTeachers.includes(targetTA))) {
      throw new Error('Trợ giảng được chọn không hợp lệ.');
    }
    const oldData = {
      studentId: row.studentId, taId: row.taId, lessonDate: row.lessonDate,
      startTime: row.startTime, endTime: row.endTime, status: row.status
    };
    let lessonDate = row.lessonDate;
    if (scheduleType === 'FLEXIBLE' || scheduleType === 'MAKEUP') {
      lessonDate = String(input.lessonDate || row.lessonDate);
    } else if (input.day) {
      const dayKey = scheduleDayKey_(input.day);
      const target = scheduleDayIndex_(dayKey);
      const original = new Date(`${row.lessonDate}T12:00:00`);
      if (Number.isInteger(target) && !isNaN(original.getTime())) {
        const delta = (target - original.getDay() + 7) % 7;
        original.setDate(original.getDate() + delta);
        lessonDate = formatDate(original);
      }
    }
    if ((scheduleType === 'FLEXIBLE' || scheduleType === 'MAKEUP') && !trackerValidDate_(lessonDate)) {
      throw new Error(scheduleType === 'MAKEUP' ? 'Ngày học bù không hợp lệ.' : 'Ngày học linh hoạt không hợp lệ.');
    }
    const request = {
      studentId: student.id, scheduleType: 'FLEXIBLE',
      lessonDate, startTime, endTime
    };
    const check = scheduleCheckConflict_(token, {
      ...request,
      teacher: targetTA,
      taName: targetTA
    }, row.id);
    if (check.status !== 'success') throw new Error(scheduleConflictMessage_(check));
    const now = new Date().toISOString();
    const note = String(input.notes || row.notes).slice(0, 2000);
    const newData = { studentId: student.id, taId: targetTA, lessonDate, startTime, endTime, status: row.status };
    scheduleUpdateRecordForStudent_(row.studentId, row.id, {
      'Student ID': student.id,
      'TA ID': targetTA,
      'Lesson Date': lessonDate,
      'Start Time': startTime,
      'End Time': endTime,
      'Notes': note,
      'Schedule Type': scheduleType === 'MAKEUP' ? 'MAKEUP' : row.scheduleType,
      'Status': scheduleType === 'MAKEUP' ? 'MAKEUP' : row.status,
      'Updated At': now
    }, [
      scheduleRecordRow_('AUDIT', scheduleAuditFields_(row.id, 'UPDATE', oldData, newData, actor, now)),
      scheduleRecordRow_('NOTIFICATION', scheduleNotifyFields_(
        actor.role === 'teacher' ? 'Giám đốc' : actor.name,
        row.id,
        'UPDATED',
        `Lịch học ${student.name} đã được cập nhật.`,
        now
      ))
    ]);
    return { status: 'success', message: 'Đã cập nhật lịch học.' };
  }

  const targetTA = String(input.teacher || input.taName || actor.name || '').trim();
  const validTeachers = readTeachers(requireSheet_(TAB.TEACHERS)).map(teacher => teacher.name);
  if (!targetTA || (targetTA !== actor.name && !validTeachers.includes(targetTA))) {
    throw new Error('Trợ giảng được chọn không hợp lệ.');
  }

  if (scheduleType === 'FLEXIBLE') {
    const lessonDate = String(input.lessonDate || '').trim();
    if (!trackerValidDate_(lessonDate)) throw new Error('Ngày học linh hoạt không hợp lệ.');
    const check = scheduleCheckConflict_(token, {
      studentId: student.id, scheduleType: 'FLEXIBLE',
      lessonDate, startTime, endTime, teacher: targetTA
    });
    if (check.status !== 'success') {
      throw new Error(scheduleConflictMessage_(check));
    }
    const eventId = Utilities.getUuid();
    const now = new Date().toISOString();
    const newData = {
      studentId: student.id, taId: targetTA, lessonDate, startTime, endTime,
      scheduleType: 'FLEXIBLE'
    };
    scheduleAppendRecordsForStudent_(student.id, [
      scheduleRecordRow_('EVENT', {
        'ID': eventId, 'Student ID': student.id, 'TA ID': targetTA,
        'Schedule Type': 'FLEXIBLE', 'Lesson Date': lessonDate,
        'Start Time': startTime, 'End Time': endTime, 'Status': 'SCHEDULED',
        'Notes': String(input.notes || '').slice(0, 2000),
        'Created By': actor.name, 'Created At': now, 'Updated At': now
      }),
      scheduleRecordRow_('AUDIT', scheduleAuditFields_(eventId, 'CREATE', null, newData, actor, now)),
      scheduleRecordRow_('NOTIFICATION', scheduleNotifyFields_(
        actor.role === 'teacher' ? 'Giám đốc' : actor.name,
        eventId,
        'CREATED',
        `Lịch linh hoạt mới cho ${student.name}: ${lessonDate} ${startTime}-${endTime}.`,
        now
      ))
    ]);
    return { status: 'success', message: 'Đã lưu lịch linh hoạt.', eventId };
  }

  const weekdays = Array.from(new Set(Array.isArray(input.weekdays) && input.weekdays.length
    ? input.weekdays.map(scheduleDayKey_)
    : [scheduleDayKey_(input.day)]));
  const effectiveFrom = trackerValidDate_(String(input.effectiveFrom || '').trim())
    ? String(input.effectiveFrom).trim()
    : formatDate(new Date());
  const effectiveUntil = trackerValidDate_(String(input.effectiveUntil || '').trim())
    ? String(input.effectiveUntil).trim()
    : '';
  if (!weekdays[0] || weekdays.some(day => !day)) throw new Error('Vui lòng chọn thứ cho lịch cố định.');

  const check = scheduleCheckConflict_(token, {
    studentId: student.id, scheduleType: 'FIXED', weekdays,
    effectiveFrom, effectiveUntil, startTime, endTime, teacher: targetTA
  });
  if (check.status !== 'success') {
    throw new Error(scheduleConflictMessage_(check));
  }

  const seriesId = Utilities.getUuid();
  const now = new Date().toISOString();
  const records = [scheduleRecordRow_('SERIES', {
    'ID': seriesId, 'Student ID': student.id, 'TA ID': targetTA,
    'Series ID': seriesId, 'Schedule Type': 'FIXED',
    'Start Time': startTime, 'End Time': endTime,
    'Weekdays JSON': JSON.stringify(weekdays),
    'Effective From': effectiveFrom, 'Effective Until': effectiveUntil,
    'Status': 'ACTIVE', 'Created By': actor.name, 'Created At': now, 'Updated At': now
  })];

  let generated = 0;
  const generatedDates = new Set();
  for (let week = 0; week < 8; week++) {
    weekdays.forEach(dayKey => {
      const date = new Date(`${effectiveFrom}T12:00:00`);
      const target = scheduleDayIndex_(dayKey);
      const delta = (target - date.getDay() + 7) % 7;
      date.setDate(date.getDate() + delta + week * 7);
      const lessonDate = formatDate(date);
      if (effectiveUntil && lessonDate > effectiveUntil) return;
      if (generatedDates.has(lessonDate)) return;
      generatedDates.add(lessonDate);
      const eventId = Utilities.getUuid();
      const newData = {
        seriesId, studentId: student.id, taId: targetTA,
        lessonDate, startTime, endTime, scheduleType: 'FIXED'
      };
      records.push(scheduleRecordRow_('EVENT', {
        'ID': eventId, 'Student ID': student.id, 'TA ID': targetTA,
        'Series ID': seriesId, 'Schedule Type': 'FIXED',
        'Lesson Date': lessonDate, 'Start Time': startTime, 'End Time': endTime,
        'Status': 'SCHEDULED', 'Notes': String(input.notes || '').slice(0, 2000),
        'Created By': actor.name, 'Created At': now, 'Updated At': now
      }));
      records.push(scheduleRecordRow_('AUDIT', scheduleAuditFields_(
        eventId, 'CREATE', null, newData, actor, now
      )));
      generated++;
    });
  }
  records.push(scheduleRecordRow_('NOTIFICATION', scheduleNotifyFields_(
    actor.role === 'teacher' ? 'Giám đốc' : actor.name,
    seriesId,
    'CREATED',
    `Lịch cố định mới cho ${student.name}: ${weekdays.map(scheduleVietnameseDay_).join(', ')} ${startTime}-${endTime}.`,
    now
  )));
  scheduleAppendRecordsForStudent_(student.id, records);
  return { status: 'success', message: `Đã lưu lịch cố định (${generated} buổi).`, seriesId, generated };
}

function scheduleDelete_(token, schedule) {
  const actor = trackerActor_(token);
  const item = schedule || {};
  const eventRows = scheduleEventRows_(actor);
  const event = eventRows.find(row => row.id === String(item.id || ''));
  if (!event) throw new Error('Không tìm thấy buổi học cần hủy.');
  if (!scheduleActorCanManageEvent_(actor, event)) {
    throw new Error('Bạn không có quyền hủy buổi học này.');
  }
  const sheet = requireSheet_(TAB.SCHEDULE);
  const oldData = { status: event.status };
  sheet.getRange(event.rowNumber, scheduleColumnIndex_('Status')).setValue('CANCELLED');
  sheet.getRange(event.rowNumber, scheduleColumnIndex_('Updated At')).setValue(new Date().toISOString());
  scheduleAudit_(event.id, 'CANCEL', oldData, { status: 'CANCELLED' }, actor);
  scheduleNotify_(actor.role === 'teacher' ? 'Giám đốc' : actor.name, event.id, 'CANCELLED',
    `Lịch học ${item.student || event.studentId} ngày ${event.lessonDate} đã được hủy.`);
  return { status: 'success', message: 'Đã hủy lịch học.' };
}

function scheduleUpdateAttendance_(token, eventId, status) {
  const actor = trackerActor_(token);
  const event = scheduleEventRows_(actor).find(item => item.id === String(eventId || ''));
  if (!event) throw new Error('Không tìm thấy buổi học.');
  if (!scheduleActorCanManageEvent_(actor, event)) {
    throw new Error('Bạn không có quyền điểm danh buổi học này.');
  }
  const allowed = ['SCHEDULED','PRESENT','ABSENT','CANCELLED','MAKEUP','COMPLETED'];
  const nextStatus = String(status || '').toUpperCase();
  if (!allowed.includes(nextStatus)) throw new Error('Trạng thái điểm danh không hợp lệ.');
  if (nextStatus === 'PRESENT') {
    if (String(event.scheduleType || '').toUpperCase() === 'MAKEUP' && event.originalEventId) {
      const alreadyCompletedMakeup = scheduleEventRows_(actor).some(item =>
        item.id !== event.id
        && item.originalEventId === event.originalEventId
        && String(item.scheduleType || '').toUpperCase() === 'MAKEUP'
        && ['PRESENT', 'COMPLETED'].includes(String(item.status || '').toUpperCase())
      );
      if (alreadyCompletedMakeup) {
        throw new Error('Buổi vắng gốc đã được học bù và tính hoàn tất trước đó.');
      }
    }
    const spreadsheet = getSpreadsheet();
    const attendanceSheet = spreadsheet.getSheetByName(TAB.ATTENDANCE);
    if (!attendanceSheet) throw new Error('Không tìm thấy bảng điểm danh để ghi nhận buổi học.');
    const values = attendanceSheet.getDataRange().getValues();
    const rowIndex = values.findIndex(row => String(row[0] || '').trim() === String(event.studentId).trim());
    if (rowIndex < 1) throw new Error('Không tìm thấy học viên trong bảng điểm danh.');
    const sessions = values[rowIndex].slice(3, 43);
    const isMakeup = String(event.scheduleType || '').toUpperCase() === 'MAKEUP';
    const alreadyRecorded = sessions.some(value => {
      if (scheduleAttendanceEventId_(value) === event.id) return true;
      return !isMakeup
        && !scheduleAttendanceEventId_(value)
        && scheduleAttendanceDateMatches_(value, event.lessonDate);
    });
    if (!alreadyRecorded) {
      const firstEmptyIndex = sessions.findIndex(value => !String(value || '').trim());
      if (firstEmptyIndex < 0) throw new Error('Học viên đã đủ 40 buổi, không thể ghi nhận thêm buổi học.');
      const dateParts = String(event.lessonDate).split('-');
      const displayDate = dateParts.length === 3
        ? `${dateParts[2]}/${dateParts[1]}`
        : event.lessonDate;
      const note = [
        isMakeup ? '★ Học bù' : '',
        `[SCHEDULE_EVENT_ID:${event.id}]`
      ].filter(Boolean).join('\n');
      const attendanceResult = updateAttendance(
        event.studentId,
        firstEmptyIndex + 1,
        serializeSessionEntry_(displayDate, note),
        actor
      );
      if (attendanceResult.status !== 'success') {
        throw new Error(attendanceResult.message || 'Không thể lưu điểm danh buổi học.');
      }
    }
  }
  const oldData = { status: event.status };
  const now = new Date().toISOString();
  scheduleUpdateRecordForStudent_(event.studentId, event.id, {
    'Status': nextStatus,
    'Updated At': now
  }, [
    scheduleRecordRow_('AUDIT', scheduleAuditFields_(
      event.id, 'UPDATE', oldData, { status: nextStatus }, actor, now
    ))
  ]);
  return { status: 'success', message: 'Đã cập nhật trạng thái buổi học.' };
}

function scheduleCreateMakeup_(token, makeup) {
  const actor = trackerActor_(token);
  const input = makeup || {};
  const student = scheduleStudentById_(input.studentId);
  if (!student) throw new Error('Không tìm thấy học viên.');
  if (!scheduleActorCanManageStudent_(actor, student)) {
    throw new Error('Bạn không có quyền tạo buổi học bù cho học viên này.');
  }
  const allEvents = scheduleEventRows_(actor);
  const original = allEvents.find(item =>
    item.id === String(input.originalEventId || '') && item.studentId === student.id
  );
  if (!original) throw new Error('Không tìm thấy buổi học gốc.');
  if (String(original.scheduleType || '').toUpperCase() === 'MAKEUP') {
    throw new Error('Không thể dùng một buổi học bù làm buổi gốc.');
  }
  const today = formatDate(new Date());
  if (original.lessonDate < scheduleAbsenceCutoff_(today)
    || original.lessonDate > today) {
    throw new Error('Buổi vắng đã hết hạn 37 ngày hoặc chưa đến ngày học.');
  }
  const originalStatus = String(original.status || '').toUpperCase();
  const attendanceSheet = getSpreadsheet().getSheetByName(TAB.ATTENDANCE);
  const attendanceValues = attendanceSheet ? attendanceSheet.getDataRange().getValues() : [];
  const attendanceRow = attendanceValues.find(row =>
    String(row[0] || '').trim() === String(student.id)
  );
  const hasAttendance = Boolean(attendanceRow && attendanceRow.slice(3, 43).some(value =>
    scheduleAttendanceMatchesEvent_(value, original)
  ));
  if (originalStatus !== 'ABSENT'
    && !(originalStatus === 'SCHEDULED' && original.lessonDate < today && !hasAttendance)) {
    throw new Error('Chỉ có thể xếp bù cho buổi đã được ghi nhận vắng.');
  }
  const existingMakeups = allEvents.filter(item =>
    item.studentId === student.id
    && String(item.scheduleType || '').toUpperCase() === 'MAKEUP'
    && item.originalEventId === original.id
  );
  if (existingMakeups.some(item => {
    const status = String(item.status || '').toUpperCase();
    return ['PRESENT', 'COMPLETED'].includes(status)
      || (['MAKEUP', 'SCHEDULED'].includes(status) && item.lessonDate >= today);
  })) {
    throw new Error('Buổi vắng này đã có ca bù đang xếp hoặc đã được hoàn tất.');
  }
  const lessonDate = String(input.lessonDate || '').trim();
  const startTime = String(input.startTime || '').trim();
  const targetTA = String(input.teacher || actor.name || '').trim();
  const validTeachers = readTeachers(requireSheet_(TAB.TEACHERS)).map(teacher => teacher.name);
  if (!targetTA || (targetTA !== actor.name && !validTeachers.includes(targetTA))) {
    throw new Error('Trợ giảng được chọn không hợp lệ.');
  }
  let endTime = String(input.endTime || '').trim();
  if (!endTime && startTime && Number(input.duration) > 0) {
    const endMinutes = scheduleMinutes_(startTime) + Number(input.duration);
    endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
  }
  const check = scheduleCheckConflict_(token, {
    studentId: student.id, scheduleType: 'FLEXIBLE',
    lessonDate, startTime, endTime
  });
  if (check.status !== 'success') throw new Error('Schedule Conflict Detected');
  const eventId = Utilities.getUuid();
  const now = new Date().toISOString();
  scheduleAppendRecord_('EVENT', {
    'ID': eventId, 'Student ID': student.id, 'TA ID': targetTA,
    'Schedule Type': 'MAKEUP', 'Lesson Date': lessonDate,
    'Start Time': startTime, 'End Time': endTime, 'Status': 'MAKEUP',
    'Notes': String(input.reason || '').slice(0, 2000),
    'Created By': actor.name, 'Created At': now, 'Updated At': now,
    'Original Event ID': original.id
  });
  scheduleAudit_(eventId, 'CREATE_MAKEUP', { originalEventId: original.id }, {
    studentId: student.id, lessonDate, startTime, endTime
  }, actor);
  scheduleNotify_(actor.role === 'teacher' ? 'Giám đốc' : actor.name, eventId, 'CREATED',
    `Buổi học bù mới cho ${student.name}: ${lessonDate} ${startTime}-${endTime}.`);
  return { status: 'success', message: 'Đã tạo buổi học bù.', eventId };
}

function scheduleSkipOccurrence_(token, eventId, reason) {
  const actor = trackerActor_(token);
  const event = scheduleEventRows_(actor).find(item => item.id === String(eventId || ''));
  if (!event) throw new Error('Không tìm thấy buổi học.');
  if (!scheduleActorCanManageEvent_(actor, event)) {
    throw new Error('Bạn không có quyền bỏ buổi học này.');
  }
  const sheet = requireSheet_(TAB.SCHEDULE);
  sheet.getRange(event.rowNumber, scheduleColumnIndex_('Status')).setValue('SKIPPED');
  sheet.getRange(event.rowNumber, scheduleColumnIndex_('Updated At')).setValue(new Date().toISOString());
  if (event.seriesId) {
    scheduleAppendRecord_('EXCEPTION', {
      'ID': Utilities.getUuid(), 'Series ID': event.seriesId,
      'Original Date': event.lessonDate, 'Action': 'SKIP',
      'Reason': String(reason || '').slice(0, 1000),
      'Created By': actor.name, 'Created At': new Date().toISOString()
    });
  }
  scheduleAudit_(event.id, 'SKIP', { status: event.status }, { status: 'SKIPPED' }, actor);
  return { status: 'success', message: 'Đã bỏ buổi học trong chuỗi lịch.' };
}

function scheduleEditSeries_(actor, seriesId, input) {
  const allEntries = scheduleStoreRead_();
  const seriesEntry = allEntries.find(entry =>
    entry.values[0] === 'SERIES' && String(entry.values[1] || '') === String(seriesId || '')
  );
  if (!seriesEntry) throw new Error('Không tìm thấy chuỗi lịch.');

  const series = seriesEntry.values;
  const studentId = String(series[2] || '').trim();
  const student = scheduleStudentById_(studentId);
  if (!student || !scheduleActorCanManageStudent_(actor, student)) {
    throw new Error('Bạn không có quyền chỉnh sửa lịch của học viên này.');
  }
  if (input && input.studentId && String(input.studentId) !== studentId) {
    throw new Error('Học viên của chuỗi lịch không khớp.');
  }

  const requestedStartDate = String(input && input.effectiveFrom || '').trim();
  if (!trackerValidDate_(requestedStartDate)) throw new Error('Ngày bắt đầu áp dụng không hợp lệ.');
  const today = formatDate(new Date());
  const effectiveFrom = requestedStartDate < today ? today : requestedStartDate;
  const effectiveUntil = scheduleFormatDateValue_(series[17]);
  if (effectiveUntil && effectiveFrom > effectiveUntil) {
    throw new Error('Ngày bắt đầu áp dụng phải trước hoặc bằng ngày kết thúc lịch.');
  }

  const rawWeekdays = Array.isArray(input && input.weekdays) ? input.weekdays : [];
  const normalizedWeekdays = rawWeekdays.map(scheduleDayKey_);
  if (!normalizedWeekdays.length || normalizedWeekdays.some(day => !day)) {
    throw new Error('Vui lòng chọn ít nhất một ngày học trong tuần.');
  }
  const weekdays = Array.from(new Set(normalizedWeekdays));

  const startTime = String(input && input.startTime || '').trim();
  const endTime = String(input && input.endTime || '').trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)
    || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)
    || scheduleMinutes_(endTime) <= scheduleMinutes_(startTime)) {
    throw new Error('Khung giờ lịch học không hợp lệ.');
  }

  const targetTA = String(input && input.teacher || '').trim();
  const validTeachers = readTeachers(requireSheet_(TAB.TEACHERS)).map(teacher => teacher.name);
  if (!targetTA || (targetTA !== actor.name && !validTeachers.includes(targetTA))) {
    throw new Error('Trợ giảng được chọn không hợp lệ.');
  }

  const studentEntries = allEntries.filter(entry => entry.studentId === studentId);
  const affectedEntries = studentEntries.filter(entry => {
    const row = entry.values;
    return row[0] === 'EVENT'
      && String(row[4] || '') === String(seriesId)
      && String(row[9] || '').toUpperCase() === 'SCHEDULED'
      && scheduleFormatDateValue_(row[6]) >= effectiveFrom
      && scheduleFormatDateValue_(row[6]) >= today;
  });
  const affectedEventIds = new Set(affectedEntries.map(entry => String(entry.values[1] || '')));
  const preservedDates = new Set(studentEntries
    .filter(entry => {
      const row = entry.values;
      const status = String(row[9] || '').toUpperCase();
      const date = scheduleFormatDateValue_(row[6]);
      return row[0] === 'EVENT'
        && String(row[4] || '') === String(seriesId)
        && date >= effectiveFrom
        && !['SCHEDULED', 'CANCELLED', 'SKIPPED'].includes(status);
    })
    .map(entry => scheduleFormatDateValue_(entry.values[6])));

  const dates = new Set();
  for (let week = 0; week < 8; week++) {
    weekdays.forEach(dayKey => {
      const date = new Date(`${effectiveFrom}T12:00:00`);
      const target = scheduleDayIndex_(dayKey);
      const delta = (target - date.getDay() + 7) % 7;
      date.setDate(date.getDate() + delta + week * 7);
      const lessonDate = formatDate(date);
      if (lessonDate < today || (effectiveUntil && lessonDate > effectiveUntil)) return;
      if (!preservedDates.has(lessonDate)) dates.add(lessonDate);
    });
  }

  const conflicts = [];
  const existingEvents = scheduleEventRows_(actor, allEntries);
  dates.forEach(lessonDate => {
    existingEvents.forEach(existing => {
      if (affectedEventIds.has(existing.id)) return;
      const conflict = scheduleConflictDetails_(existing, {
        lessonDate, startTime, endTime
      });
      if (!conflict || conflict.studentId !== studentId) return;
      conflicts.push({
        date: lessonDate,
        existingStudent: student.name,
        existingTA: conflict.taId,
        existingTime: `${conflict.startTime}-${conflict.endTime}`,
        requestedTime: `${startTime}-${endTime}`
      });
    });
  });
  if (conflicts.length) throw new Error(scheduleConflictMessage_({ conflicts }));

  const now = new Date().toISOString();
  const oldData = {
    teacher: String(series[3] || ''),
    startTime: String(series[7] || ''),
    endTime: String(series[8] || ''),
    weekdays: String(series[15] || ''),
    effectiveFrom: scheduleFormatDateValue_(series[16])
  };
  series[3] = targetTA;
  series[5] = 'FIXED';
  series[7] = startTime;
  series[8] = endTime;
  series[13] = now;
  series[15] = JSON.stringify(weekdays);
  series[16] = effectiveFrom;

  const appendedRecords = [scheduleRecordRow_('AUDIT', scheduleAuditFields_(
    seriesId, 'SERIES_EDIT', oldData, {
      teacher: targetTA, startTime, endTime, weekdays, effectiveFrom
    }, actor, now
  ))];
  const sortedAffectedEntries = affectedEntries.sort((left, right) =>
    scheduleFormatDateValue_(left.values[6]).localeCompare(scheduleFormatDateValue_(right.values[6]))
  );
  const sortedDates = Array.from(dates).sort();
  const reusedCount = Math.min(sortedAffectedEntries.length, sortedDates.length);
  for (let index = 0; index < reusedCount; index++) {
    const entry = sortedAffectedEntries[index];
    const row = entry.values;
    const oldEventData = {
      taId: String(row[3] || ''),
      lessonDate: scheduleFormatDateValue_(row[6]),
      startTime: scheduleFormatTimeValue_(row[7]),
      endTime: scheduleFormatTimeValue_(row[8])
    };
    const lessonDate = sortedDates[index];
    row[3] = targetTA;
    row[5] = 'FIXED';
    row[6] = lessonDate;
    row[7] = startTime;
    row[8] = endTime;
    row[9] = 'SCHEDULED';
    row[10] = String(input && input.notes || '').slice(0, 2000);
    row[13] = now;
    appendedRecords.push(scheduleRecordRow_('AUDIT', scheduleAuditFields_(
      row[1], 'SERIES_EDIT_UPDATE', oldEventData, {
        taId: targetTA, lessonDate, startTime, endTime, notes: row[10]
      }, actor, now
    )));
  }
  sortedAffectedEntries.slice(reusedCount).forEach(entry => {
    const row = entry.values;
    const oldEventData = {
      lessonDate: scheduleFormatDateValue_(row[6]),
      startTime: scheduleFormatTimeValue_(row[7]),
      endTime: scheduleFormatTimeValue_(row[8]),
      status: row[9]
    };
    row[9] = 'CANCELLED';
    row[13] = now;
    appendedRecords.push(scheduleRecordRow_('AUDIT', scheduleAuditFields_(
      row[1], 'SERIES_EDIT_CANCEL', oldEventData, { status: 'CANCELLED' }, actor, now
    )));
  });

  sortedDates.slice(reusedCount).forEach(lessonDate => {
    const eventId = Utilities.getUuid();
    const newData = {
      seriesId, studentId, taId: targetTA, lessonDate, startTime, endTime,
      scheduleType: 'FIXED'
    };
    appendedRecords.push(scheduleRecordRow_('EVENT', {
      'ID': eventId,
      'Student ID': studentId,
      'TA ID': targetTA,
      'Series ID': seriesId,
      'Schedule Type': 'FIXED',
      'Lesson Date': lessonDate,
      'Start Time': startTime,
      'End Time': endTime,
      'Status': 'SCHEDULED',
      'Notes': String(input && input.notes || '').slice(0, 2000),
      'Created By': actor.name,
      'Created At': now,
      'Updated At': now
    }));
    appendedRecords.push(scheduleRecordRow_('AUDIT', scheduleAuditFields_(
      eventId, 'CREATE', null, newData, actor, now
    )));
  });
  appendedRecords.push(scheduleRecordRow_('NOTIFICATION', scheduleNotifyFields_(
    actor.role === 'teacher' ? 'Giám đốc' : actor.name,
    seriesId,
    'UPDATED',
    `Lịch học hàng tuần của ${student.name} đã được cập nhật từ ${effectiveFrom}.`,
    now
  )));

  const existingKeys = new Set(studentEntries.map(entry =>
    `${String(entry.values[0] || '')}:${String(entry.values[1] || '')}`
  ));
  appendedRecords.forEach(record => {
    const key = `${String(record[0] || '')}:${String(record[1] || '')}`;
    if (existingKeys.has(key)) return;
    studentEntries.push({ studentId, values: record });
    existingKeys.add(key);
  });
  scheduleStoreWriteStudent_(studentId, studentEntries.map(entry => entry.values));

  return {
    status: 'success',
    message: `Đã cập nhật lịch lặp (${sortedDates.length} buổi từ ngày ${effectiveFrom}).`,
    generated: sortedDates.length
  };
}

function scheduleUpdateSeries_(token, seriesId, action, input) {
  const actor = trackerActor_(token);
  const value = String(action || '').toUpperCase();
  if (value === 'EDIT') return scheduleEditSeries_(actor, seriesId, input);
  if (!['PAUSE','RESUME','END'].includes(value)) throw new Error('Thao tác chuỗi lịch không hợp lệ.');
  const sheet = requireSheet_(TAB.SCHEDULE);
  if (sheet.getLastRow() < 2) throw new Error('Không tìm thấy chuỗi lịch.');
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, SCHEDULE_HEADERS_.length).getValues();
  const found = values.findIndex(row => row[0] === 'SERIES' && String(row[1] || '') === String(seriesId || ''));
  if (found === -1) throw new Error('Không tìm thấy chuỗi lịch.');
  const rowNumber = found + 2;
  const row = values[found];
  const oldStatus = String(row[9] || '');
  const nextStatus = value === 'PAUSE' ? 'PAUSED' : value === 'END' ? 'ENDED' : 'ACTIVE';
  sheet.getRange(rowNumber, scheduleColumnIndex_('Status')).setValue(nextStatus);
  sheet.getRange(rowNumber, scheduleColumnIndex_('Updated At')).setValue(new Date().toISOString());
  if (value === 'END') {
    const today = formatDate(new Date());
    sheet.getRange(rowNumber, scheduleColumnIndex_('Effective Until')).setValue(today);
    values.forEach((eventRow, index) => {
      if (eventRow[0] !== 'EVENT'
        || String(eventRow[4] || '') !== String(seriesId || '')
        || scheduleFormatDateValue_(eventRow[6]) <= today
        || String(eventRow[9] || '') !== 'SCHEDULED') return;
      sheet.getRange(index + 2, scheduleColumnIndex_('Status')).setValue('CANCELLED');
      sheet.getRange(index + 2, scheduleColumnIndex_('Updated At')).setValue(new Date().toISOString());
    });
  }
  scheduleAudit_(String(seriesId || ''), `SERIES_${value}`, { status: oldStatus }, {
    status: nextStatus, reason: String(input && input.reason || '').slice(0, 1000)
  }, actor);
  return { status: 'success', message: value === 'PAUSE' ? 'Đã tạm dừng chuỗi lịch.' : value === 'END' ? 'Đã kết thúc chuỗi lịch.' : 'Đã tiếp tục chuỗi lịch.' };
}

// =====================================================
// TRACKER GANTT: AUTH, TASKS, SCHEDULE REQUESTS
// =====================================================

function issueTrackerSession_(identity) {
  const ss = getSpreadsheet();
  if (!ss.getSheetByName(TAB.TRACKER_TASKS) || !ss.getSheetByName(TAB.TRACKER_REQUESTS)) {
    initDatabase();
  }
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const expiresAt = Date.now() + TRACKER_SESSION_TTL_MS_;
  const session = {
    name: identity.name,
    role: identity.role,
    mustChangePassword: identity.mustChangePassword === true,
    expiresAt: expiresAt
  };
  const properties = PropertiesService.getScriptProperties();
  const existing = properties.getProperties();
  Object.keys(existing).forEach(key => {
    if (!key.startsWith('TRACKER_SESSION_')) return;
    try {
      const saved = JSON.parse(existing[key]);
      if (!Number.isFinite(Number(saved.expiresAt)) || Number(saved.expiresAt) <= Date.now()) {
        properties.deleteProperty(key);
      }
    } catch (error) {
      properties.deleteProperty(key);
    }
  });
  properties.setProperty(trackerSessionPropertyKey_(token), JSON.stringify(session));
  CacheService.getScriptCache().put(
    'tracker:' + token,
    JSON.stringify(session),
    TRACKER_SESSION_CACHE_TTL_SECONDS_
  );
  return token;
}

const TRACKER_SESSION_TTL_MS_ = 7 * 24 * 60 * 60 * 1000;
const TRACKER_SESSION_CACHE_TTL_SECONDS_ = 6 * 60 * 60;
const PASSWORD_HASH_PREFIX_ = 'TVG-HMAC-SHA256$10000$';
const PASSWORD_HASH_ITERATIONS_ = 10000;
const LOGIN_ATTEMPT_LIMIT_ = 10;
const LOGIN_ATTEMPT_TTL_SECONDS_ = 600;
const LOGIN_PASSWORD_CACHE_TTL_SECONDS_ = 21600;

function loginAttemptCacheKey_(username) {
  const normalized = String(username || '').trim().toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 40);
  return 'LOGIN_ATTEMPTS_' + (normalized || 'unknown');
}

function recordLoginFailure_(cache, key) {
  const failures = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(failures), LOGIN_ATTEMPT_TTL_SECONDS_);
}

function hashPassword_(password) {
  const salt = Utilities.getUuid().replace(/-/g, '');
  let digest = Utilities.computeHmacSha256Signature(String(password), salt);
  for (let iteration = 1; iteration < PASSWORD_HASH_ITERATIONS_; iteration++) {
    digest = Utilities.computeHmacSha256Signature(Utilities.base64Encode(digest), salt);
  }
  return PASSWORD_HASH_PREFIX_ + salt + '$' + Utilities.base64Encode(digest);
}

function isPasswordHash_(value) {
  return String(value || '').indexOf(PASSWORD_HASH_PREFIX_) === 0;
}

function verifyPassword_(password, storedValue) {
  const stored = String(storedValue || '');
  if (!isPasswordHash_(stored)) return String(password) === stored;

  const parts = stored.slice(PASSWORD_HASH_PREFIX_.length).split('$');
  if (parts.length !== 2 || !/^[a-f0-9]{32}$/i.test(parts[0])) return false;
  let digest = Utilities.computeHmacSha256Signature(String(password), parts[0]);
  for (let iteration = 1; iteration < PASSWORD_HASH_ITERATIONS_; iteration++) {
    digest = Utilities.computeHmacSha256Signature(Utilities.base64Encode(digest), parts[0]);
  }
  const expected = Utilities.base64Encode(digest);
  if (expected.length !== parts[1].length) return false;
  let mismatch = 0;
  for (let index = 0; index < expected.length; index++) {
    mismatch |= expected.charCodeAt(index) ^ parts[1].charCodeAt(index);
  }
  return mismatch === 0;
}

function loginPasswordCacheKey_(username, password, storedValue) {
  const stored = String(storedValue || '');
  if (!isPasswordHash_(stored)) return '';
  const parts = stored.slice(PASSWORD_HASH_PREFIX_.length).split('$');
  if (parts.length !== 2 || !/^[a-f0-9]{32}$/i.test(parts[0])) return '';
  const fingerprint = Utilities.computeHmacSha256Signature(String(password), parts[0])
    .map(byte => (Number(byte) & 255).toString(16).padStart(2, '0'))
    .join('');
  const storedDigest = parts[1].replace(/[^a-zA-Z0-9]/g, '');
  return `LOGIN_OK_${loginAttemptCacheKey_(username)}_${parts[0]}_${storedDigest}_${fingerprint}`;
}

function verifyLoginPassword_(username, password, storedValue, cache) {
  const cacheKey = loginPasswordCacheKey_(username, password, storedValue);
  if (cacheKey && cache.get(cacheKey) === '1') return true;
  if (!verifyPassword_(password, storedValue)) return false;
  if (cacheKey) cache.put(cacheKey, '1', LOGIN_PASSWORD_CACHE_TTL_SECONDS_);
  return true;
}

function cacheVerifiedLoginPassword_(username, password, storedValue, cache) {
  const cacheKey = loginPasswordCacheKey_(username, password, storedValue);
  if (cacheKey) cache.put(cacheKey, '1', LOGIN_PASSWORD_CACHE_TTL_SECONDS_);
}

function verifyLogin_(username, password) {
  const name = String(username || '').trim();
  const secret = String(password ?? '').trim();
  if (!name || secret.length > 256) {
    return { status: 'error', message: 'Tài khoản hoặc mật khẩu không đúng.' };
  }
  const cache = CacheService.getScriptCache();
  const attemptKey = loginAttemptCacheKey_(name);
  if (Number(cache.get(attemptKey) || 0) >= LOGIN_ATTEMPT_LIMIT_) {
    return { status: 'error', message: 'Quá nhiều lần đăng nhập không thành công. Vui lòng thử lại sau 10 phút.' };
  }
  let identity;
  if (name === 'director' || name === 'Giám Đốc') {
    const sheet = requireSheet_(TAB.CONFIG);
    const values = sheet.getDataRange().getValues();
    const passwordRow = values.findIndex((row, index) =>
      index > 0 && String(row[0] || '').trim() === 'directorPassword'
    );
    const configuredValue = passwordRow === -1
      ? ''
      : String(values[passwordRow][1] || '').trim();
    const storedPassword = configuredValue || DEFAULT_DIRECTOR_PASSWORD;
    if (!verifyLoginPassword_(name, secret, storedPassword, cache)) {
      recordLoginFailure_(cache, attemptKey);
      return { status: 'error', message: 'Tài khoản hoặc mật khẩu không đúng.' };
    }
    if (isPasswordHash_(storedPassword)) {
      if (passwordRow === -1) sheet.appendRow(['directorPassword', secret]);
      else sheet.getRange(passwordRow + 1, 2).setValue(secret);
    }
    identity = {
      status: 'success',
      name: 'Giám Đốc',
      role: 'director',
      mustChangePassword: false
    };
  } else {
    const teacherSheet = requireSheet_(TAB.TEACHERS);
    const row = findRowByTeacherName(teacherSheet, name);
    if (!row) {
      recordLoginFailure_(cache, attemptKey);
      return { status: 'error', message: 'Tài khoản hoặc mật khẩu không đúng.' };
    }

    const rawStoredPassword = teacherSheet.getRange(row, 2).getDisplayValue();
    const storedPassword = String(rawStoredPassword ?? '').trim();
    const validPassword = storedPassword || DEFAULT_DIRECTOR_PASSWORD;
    if (!verifyLoginPassword_(name, secret, validPassword, cache)) {
      recordLoginFailure_(cache, attemptKey);
      return { status: 'error', message: 'Tài khoản hoặc mật khẩu không đúng.' };
    }
    if (isPasswordHash_(validPassword)) {
      teacherSheet.getRange(row, 2).setValue(secret);
    }
    identity = {
      status: 'success',
      name: name,
      role: trackerManager_() === name ? 'manager' : 'teacher',
      mustChangePassword: false
    };
  }

  cache.remove(attemptKey);
  identity.token = issueTrackerSession_(identity);
  return identity;
}

function trackerActor_(token) {
  const sessionToken = String(token || '');
  const propertyKey = trackerSessionPropertyKey_(sessionToken);
  if (!propertyKey) throw new Error('Phiên đăng nhập Tracker đã hết hạn. Vui lòng đăng nhập lại.');

  const cache = CacheService.getScriptCache();
  let value = cache.get('tracker:' + sessionToken);
  if (!value) {
    value = PropertiesService.getScriptProperties().getProperty(propertyKey);
    if (!value) throw new Error('Phiên đăng nhập Tracker đã hết hạn. Vui lòng đăng nhập lại.');
    let savedSession;
    try {
      savedSession = JSON.parse(value);
    } catch (error) {
      revokeTrackerSession_(sessionToken);
      throw new Error('Phiên đăng nhập Tracker không hợp lệ. Vui lòng đăng nhập lại.');
    }
    if (!Number.isFinite(Number(savedSession.expiresAt)) || Number(savedSession.expiresAt) <= Date.now()) {
      revokeTrackerSession_(sessionToken);
      throw new Error('Phiên đăng nhập Tracker đã hết hạn. Vui lòng đăng nhập lại.');
    }
    cache.put('tracker:' + sessionToken, value, TRACKER_SESSION_CACHE_TTL_SECONDS_);
  }

  const actor = JSON.parse(value);
  if (actor.expiresAt && Number(actor.expiresAt) <= Date.now()) {
    revokeTrackerSession_(sessionToken);
    throw new Error('Phiên đăng nhập Tracker đã hết hạn. Vui lòng đăng nhập lại.');
  }
  if (!actor.expiresAt) {
    actor.expiresAt = Date.now() + TRACKER_SESSION_TTL_MS_;
    value = JSON.stringify(actor);
    PropertiesService.getScriptProperties().setProperty(propertyKey, value);
    cache.put('tracker:' + sessionToken, value, TRACKER_SESSION_CACHE_TTL_SECONDS_);
  }
  if (actor.role === 'director') return actor;

  const teacherRow = findRowByTeacherName(requireSheet_(TAB.TEACHERS), actor.name);
  if (!teacherRow) throw new Error('Tài khoản trợ giảng không còn tồn tại.');
  const configValues = requireSheet_(TAB.CONFIG).getDataRange().getValues();
  const manager = configValues.slice(1).find(row => String(row[0] || '').trim() === 'trackerManager');
  actor.role = manager && String(manager[1] || '').trim() === actor.name ? 'manager' : 'teacher';
  return actor;
}

function trackerManager_() {
  const values = requireSheet_(TAB.CONFIG).getDataRange().getValues();
  const row = values.slice(1).find(item => String(item[0] || '').trim() === 'trackerManager');
  return row ? String(row[1] || '').trim() : '';
}

function trackerTaskDate_(value, timezone) {
  return value instanceof Date && !isNaN(value.getTime())
    ? Utilities.formatDate(value, timezone, 'yyyy-MM-dd')
    : String(value || '');
}

function trackerTaskTime_(value, timezone) {
  return value instanceof Date && !isNaN(value.getTime())
    ? Utilities.formatDate(value, timezone, 'HH:mm')
    : String(value || '');
}

function trackerEnsureOutputColumn_(sheet) {
  trackerEnsureTaskColumn_(sheet, 16, 'Output');
  trackerEnsureTaskColumn_(sheet, 17, 'Ghi chú hoàn thành');
  trackerEnsureTaskColumn_(sheet, 18, 'Lặp lại hàng tuần');
  trackerEnsureTaskColumn_(sheet, 19, 'Tuần lặp gần nhất');
  trackerEnsureTaskColumn_(sheet, 20, 'Tiến độ đã báo cáo');
  trackerEnsureTaskColumn_(sheet, 21, 'Vấn đề cần hỗ trợ');
  trackerEnsureTaskColumn_(sheet, 22, 'Ngày báo cáo tiến độ');
  trackerEnsureTaskColumn_(sheet, 23, 'Output theo trợ giảng (JSON)');
  trackerEnsureTaskColumn_(sheet, 24, 'Thưởng/phạt theo trợ giảng (JSON)');
  trackerEnsureTaskColumn_(sheet, 25, 'Tháng lưu trữ');
}

function trackerParseTaskObject_(value, description, taskId) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    console.error(`Invalid tracker ${description} JSON for task ${taskId}`, error);
    return { __invalidTrackerTaskJson__: true };
  }
}

function trackerParseCompletionSubmissions_(value, taskId) {
  const parsed = trackerParseTaskObject_(value, 'completion submissions', taskId);
  if (parsed.__invalidTrackerTaskJson__) return { __invalidTrackerCompletionJson__: true };
  return parsed;
}

function trackerEnsureTaskColumn_(sheet, column, label) {
  if (sheet.getMaxColumns() < column) sheet.insertColumnsAfter(sheet.getMaxColumns(), column - sheet.getMaxColumns());
  const header = String(sheet.getRange(1, column).getValue() || '').trim();
  if (header === label) return;
  if (header) throw new Error(`Không thể thêm cột ${label}: cột ${column} của TrackerTasks đã được sử dụng.`);
  const lastRow = sheet.getLastRow();
  const hasExistingData = lastRow > 1
    && sheet.getRange(2, column, lastRow - 1, 1).getValues().some(row => String(row[0] || '').trim());
  if (hasExistingData) throw new Error(`Không thể thêm cột ${label}: cột ${column} của TrackerTasks đã có dữ liệu.`);
  sheet.getRange(1, column).setValue(label);
}

function trackerIsPersonalTask_(task) {
  const priority = Number(task.priority);
  const assignees = Array.isArray(task.assignees) ? task.assignees : [];
  return (priority === 3 || priority === 4)
    && assignees.length === 1
    && assignees[0] === String(task.createdBy || '').trim();
}

function trackerTaskRecords_() {
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  trackerEnsureOutputColumn_(sheet);
  if (sheet.getLastRow() < 2) return [];
  const timezone = getSpreadsheet().getSpreadsheetTimeZone();
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 25).getValues()
    .map((row, index) => ({ row, rowNumber: index + 2 }))
    .filter(record => String(record.row[0] || '').trim())
    .map(({ row, rowNumber }) => {
      let assignees = [];
      try { assignees = JSON.parse(String(row[4] || '[]')); } catch (error) {
        console.error('Invalid tracker assignees JSON for task ' + row[0], error);
      }
      const task = {
        id: String(row[0]),
        title: String(row[1] || ''),
        createdBy: String(row[2] || ''),
        priority: Number(row[3]) || 4,
        assignees: Array.isArray(assignees) ? assignees : [],
        startDate: trackerTaskDate_(row[5], timezone),
        deadline: trackerTaskDate_(row[6], timezone),
        deadlineTime: trackerTaskTime_(row[7], timezone),
        status: String(row[8] || 'NEW'),
        note: String(row[9] || ''),
        punishment: String(row[10] || ''),
        stars: Number(row[11]) || 0,
        reviewNote: String(row[12] || ''),
        createdAt: String(row[13] || ''),
        updatedAt: String(row[14] || ''),
        output: String(row[15] || ''),
        completionNote: String(row[16] || ''),
        repeatWeekly: row[17] === true || String(row[17]).toLowerCase() === 'true',
        repeatWeek: trackerTaskDate_(row[18], timezone),
        progressReport: String(row[19] || ''),
        blocker: String(row[20] || ''),
        progressReportedAt: String(row[21] || ''),
        completionSubmissions: trackerParseCompletionSubmissions_(row[22], row[0]),
        performanceByAssignee: trackerParseTaskObject_(row[23], 'teacher performance', row[0]),
        archiveMonth: String(row[24] || '')
      };
      Object.defineProperty(task, 'rowNumber', { value: rowNumber });
      return task;
    });
}

function trackerRequestRecords_() {
  const sheet = requireSheet_(TAB.TRACKER_REQUESTS);
  if (sheet.getLastRow() < 2) return [];
  const timezone = getSpreadsheet().getSpreadsheetTimeZone();
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues()
    .map((row, index) => ({ row, rowNumber: index + 2 }))
    .filter(record => String(record.row[0] || '').trim())
    .map(({ row, rowNumber }) => {
      const request = {
        id: String(row[0]),
        teacher: String(row[1] || ''),
        type: String(row[2] || ''),
        date: String(row[3] || ''),
        startTime: trackerTaskTime_(row[4], timezone),
        endTime: trackerTaskTime_(row[5], timezone),
        reason: String(row[6] || ''),
        status: String(row[7] || 'PENDING'),
        reviewer: String(row[8] || ''),
        reviewNote: String(row[9] || ''),
        createdAt: String(row[10] || '')
      };
      Object.defineProperty(request, 'rowNumber', { value: rowNumber });
      return request;
    });
}

function trackerBootstrap_(token) {
  const actor = trackerActor_(token);
  const teachers = readTeachers(requireSheet_(TAB.TEACHERS))
    .map(teacher => teacher.name);
  const taskSheet = requireSheet_(TAB.TRACKER_TASKS);
  const lock = acquireApiWriteLock_();
  let allTasks;
  try {
    trackerEnsureOutputColumn_(taskSheet);
    trackerMaintainWeeklyTasks_(taskSheet);
    allTasks = trackerTaskRecords_();
  } finally {
    lock.releaseLock();
  }
  const allRequests = trackerRequestRecords_();
  const manager = trackerManager_();
  const tasks = actor.role === 'teacher'
    ? allTasks.filter(task => task.assignees.indexOf(actor.name) !== -1)
    : allTasks;
  const requests = actor.role === 'teacher'
    ? allRequests.filter(request => request.teacher === actor.name)
    : allRequests;
  return {
    status: 'success',
    actor: actor,
    manager: manager,
    previousArchiveMonth: trackerPreviousArchiveMonth_(),
    teachers: teachers,
    tasks: tasks,
    requests: requests
  };
}

function trackerMaintainWeeklyTasks_(sheet) {
  const properties = PropertiesService.getScriptProperties();
  const currentWeek = trackerCurrentWeekStart_();
  if (properties.getProperty(TRACKER_WEEKLY_MAINTENANCE_PROPERTY_) === currentWeek) return false;

  const tasks = trackerTaskRecords_();
  tasks.forEach(task => {
    if (!trackerIsPersonalTask_(task)
      && (['COMPLETED', 'ARCHIVED'].includes(task.status) || task.archiveMonth)) {
      trackerClearTaskPenalties_(sheet, task);
    }
  });
  trackerApplyWeeklyTaskChanges_(sheet, tasks);
  properties.setProperty(TRACKER_WEEKLY_MAINTENANCE_PROPERTY_, currentWeek);
  return true;
}

function trackerSetManager_(token, manager) {
  const actor = trackerActor_(token);
  if (actor.role !== 'director') throw new Error('Chỉ Giám đốc được ủy quyền Manager.');
  const name = String(manager || '').trim();
  if (name && !findRowByTeacherName(requireSheet_(TAB.TEACHERS), name)) {
    throw new Error('Không tìm thấy tài khoản trợ giảng được chọn.');
  }

  const sheet = requireSheet_(TAB.CONFIG);
  const values = sheet.getDataRange().getValues();
  const index = values.findIndex((row, i) => i > 0 && String(row[0] || '').trim() === 'trackerManager');
  if (!name) {
    if (index > 0) sheet.deleteRow(index + 1);
  } else if (index > 0) {
    sheet.getRange(index + 1, 2).setValue(name);
  } else {
    sheet.appendRow(['trackerManager', name]);
  }
  return { status: 'success', manager: name };
}

function trackerCreateTask_(token, input) {
  const actor = trackerActor_(token);
  const task = input || {};
  const assignees = Array.isArray(task.assignees)
    ? Array.from(new Set(task.assignees.map(name => String(name || '').trim()).filter(Boolean)))
    : [];
  const title = String(task.title || '').trim();
  const startDate = String(task.startDate || '');
  const deadline = String(task.deadline || '');
  const deadlineTime = String(task.deadlineTime || '');
  const output = String(task.output || '').trim();
  const repeatWeekly = task.repeatWeekly === true;
  const personalPriority = Number(task.priority || (actor.role === 'manager' ? 3 : 4));
  if (!title || title.length > 300) throw new Error('Tên nhiệm vụ không hợp lệ.');
  if (!trackerValidDate_(startDate) || !trackerValidDate_(deadline) || deadline < startDate) {
    throw new Error('Ngày bắt đầu hoặc hạn hoàn thành không hợp lệ.');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(deadlineTime)) throw new Error('Vui lòng nhập giờ deadline hợp lệ.');
  if (output.length > 2000) throw new Error('Output không được vượt quá 2000 ký tự.');
  if (repeatWeekly && !['director', 'manager'].includes(actor.role)) {
    throw new Error('Chỉ Giám đốc hoặc Manager được giao task lặp hàng tuần.');
  }

  const teacherSheet = requireSheet_(TAB.TEACHERS);
  const validTeachers = readTeachers(teacherSheet).map(teacher => teacher.name);
  let priority;
  let creator = actor.name;
  if (actor.role === 'director') {
    priority = 1;
    if (!assignees.length) throw new Error('Chọn ít nhất một trợ giảng được giao nhiệm vụ.');
  } else if (actor.role === 'manager') {
    if (assignees.length) {
      priority = 2;
      if (assignees.indexOf(actor.name) !== -1) throw new Error('Manager chỉ giao Priority 2 cho trợ giảng khác.');
    } else {
      if (personalPriority !== 3 && personalPriority !== 4) throw new Error('Task cá nhân chỉ được chọn Priority 3 hoặc 4.');
      priority = personalPriority;
      assignees.push(actor.name);
    }
  } else {
    if (personalPriority !== 3 && personalPriority !== 4) throw new Error('Task cá nhân chỉ được chọn Priority 3 hoặc 4.');
    priority = personalPriority;
    assignees.splice(0, assignees.length, actor.name);
  }
  if (assignees.some(name => validTeachers.indexOf(name) === -1)) {
    throw new Error('Danh sách người được giao có tài khoản không hợp lệ.');
  }
  if (repeatWeekly && priority > 2) throw new Error('Chỉ nhiệm vụ tuần được phép lặp hàng tuần.');

  const id = Utilities.getUuid();
  const now = new Date().toISOString();
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  trackerEnsureOutputColumn_(sheet);
  const weekStart = trackerCurrentWeekStart_();
  const row = [
    id, title, creator, priority, JSON.stringify(assignees), startDate, deadline,
    deadlineTime, 'NEW', String(task.note || '').slice(0, 2000),
    String(task.punishment || '').slice(0, 300), 0, '', now, now, output, '',
    repeatWeekly, repeatWeekly ? weekStart : '', '', '', ''
  ];
  sheet.appendRow(row);
  return { status: 'success', taskId: id };
}

function trackerUpdateTask_(token, taskId, input) {
  const actor = trackerActor_(token);
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const task = trackerTaskRecords_().find(item => item.id === String(taskId || ''));
  if (!task) throw new Error('Không tìm thấy nhiệm vụ cần chỉnh sửa.');
  const updates = input || {};
  const title = String(updates.title || '').trim();
  const startDate = String(updates.startDate || '');
  const deadline = String(updates.deadline || '');
  const deadlineTime = String(updates.deadlineTime || '');
  const output = String(updates.output || '').trim();
  const repeatWeekly = updates.repeatWeekly === true;
  const priority = Number(task.priority);
  const isPersonalTask = trackerIsPersonalTask_(task);
  const assignedToActor = task.assignees.indexOf(actor.name) !== -1;
  const canEdit = actor.role === 'director'
    || (actor.role === 'manager' && task.createdBy === actor.name)
    || (actor.role === 'teacher' && isPersonalTask && task.createdBy === actor.name && assignedToActor);
  if (!canEdit) {
    throw new Error(actor.role === 'teacher'
      ? 'Trợ giảng chỉ được chỉnh sửa việc cá nhân ưu tiên do mình tạo.'
      : 'Chỉ Giám đốc hoặc Manager tạo task mới được chỉnh sửa task này.');
  }

  const assignees = actor.role === 'teacher' && isPersonalTask
    ? [actor.name]
    : Array.isArray(updates.assignees)
    ? Array.from(new Set(updates.assignees.map(name => String(name || '').trim()).filter(Boolean)))
    : [];
  if (!title || title.length > 300) throw new Error('Tên nhiệm vụ không hợp lệ.');
  if (!trackerValidDate_(startDate) || !trackerValidDate_(deadline) || deadline < startDate) {
    throw new Error('Ngày bắt đầu hoặc hạn hoàn thành không hợp lệ.');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(deadlineTime)) throw new Error('Vui lòng nhập giờ deadline hợp lệ.');
  if (output.length > 2000) throw new Error('Output không được vượt quá 2000 ký tự.');
  if (repeatWeekly && !['director', 'manager'].includes(actor.role)) {
    throw new Error('Chỉ Giám đốc hoặc Manager được giao task lặp hàng tuần.');
  }
  if (repeatWeekly && isPersonalTask) throw new Error('Chỉ nhiệm vụ tuần được phép lặp hàng tuần.');
  if (priority === 1 && actor.role !== 'director') throw new Error('Chỉ Giám đốc được chỉnh sửa nhiệm vụ tuần.');
  if (isPersonalTask && (assignees.length !== 1 || assignees[0] !== task.createdBy)) {
    throw new Error('Việc cá nhân phải tiếp tục được giao cho chính người tạo.');
  }
  if (priority === 2 && (!assignees.length || (actor.role === 'manager' && assignees.includes(actor.name)))) {
    throw new Error('Nhiệm vụ của Manager phải được giao cho ít nhất một trợ giảng khác.');
  }
  const assigneesChanged = task.assignees.length !== assignees.length
    || task.assignees.some(name => !assignees.includes(name));
  if (task.status === 'PENDING' && assigneesChanged) {
    throw new Error('Không thể thay đổi người được giao khi nhiệm vụ đang chờ duyệt.');
  }
  const validTeachers = readTeachers(requireSheet_(TAB.TEACHERS)).map(teacher => teacher.name);
  if (assignees.some(name => validTeachers.indexOf(name) === -1)) {
    throw new Error('Danh sách người được giao có tài khoản không hợp lệ.');
  }

  const row = task.rowNumber;
  if (!row) throw new Error('Không tìm thấy dòng nhiệm vụ trong bảng dữ liệu.');
  sheet.getRange(row, 2).setValue(title);
  sheet.getRange(row, 5).setValue(JSON.stringify(assignees));
  if (assigneesChanged) sheet.getRange(row, 23).clearContent();
  sheet.getRange(row, 6, 1, 3).setValues([[startDate, deadline, deadlineTime]]);
  sheet.getRange(row, 10, 1, 2).setValues([
    [String(updates.note || '').slice(0, 2000), String(updates.punishment || '').slice(0, 300)]
  ]);
  sheet.getRange(row, 15).setValue(new Date().toISOString());
  trackerEnsureOutputColumn_(sheet);
  sheet.getRange(row, 16).setValue(output);
  sheet.getRange(row, 18).setValue(repeatWeekly);
  if (repeatWeekly && !task.repeatWeekly) {
    sheet.getRange(row, 19).setValue(trackerCurrentWeekStart_());
  } else if (!repeatWeekly) {
    sheet.getRange(row, 19).clearContent();
  }
  return { status: 'success' };
}

function trackerCurrentWeekStart_() {
  const timezone = getSpreadsheet().getSpreadsheetTimeZone();
  const today = Utilities.formatDate(new Date(), timezone, 'yyyy-MM-dd');
  const parts = today.split('-').map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return Utilities.formatDate(date, 'GMT', 'yyyy-MM-dd');
}

function trackerPreviousArchiveMonth_() {
  const timezone = getSpreadsheet().getSpreadsheetTimeZone();
  const today = Utilities.formatDate(new Date(), timezone, 'yyyy-MM-dd').split('-').map(Number);
  const previousMonth = new Date(Date.UTC(today[0], today[1] - 2, 1));
  return Utilities.formatDate(previousMonth, 'GMT', 'yyyy-MM');
}

function trackerClearArchivedMonth_(token, month) {
  const actor = trackerActor_(token);
  if (actor.role === 'teacher') throw new Error('Chỉ Giám đốc hoặc Manager được xóa lưu trữ.');

  const selectedMonth = String(month || '').trim();
  const previousMonth = trackerPreviousArchiveMonth_();
  if (!/^\d{4}-\d{2}$/.test(selectedMonth) || selectedMonth !== previousMonth) {
    throw new Error('Chỉ có thể xóa lưu trữ của tháng trước.');
  }

  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const tasks = trackerTaskRecords_()
    .filter(task => task.archiveMonth === selectedMonth)
    .sort((left, right) => right.rowNumber - left.rowNumber);
  tasks.forEach(task => sheet.deleteRow(task.rowNumber));
  return { status: 'success', month: selectedMonth, deletedCount: tasks.length };
}

function trackerApplyWeeklyTaskChanges_(sheet, tasks) {
  const currentWeek = trackerCurrentWeekStart_();
  const currentWeekStart = new Date(`${currentWeek}T00:00:00Z`);
  const now = new Date().toISOString();
  tasks.forEach(task => {
    if (trackerIsPersonalTask_(task)) return;
    if (task.repeatWeekly) {
      if (!task.repeatWeek) {
        sheet.getRange(task.rowNumber, 19).setValue(currentWeek);
        return;
      }
      if (task.repeatWeek >= currentWeek) return;
      const previousWeekStart = new Date(`${task.repeatWeek}T00:00:00Z`);
      const elapsedWeeks = Math.max(1, Math.floor((currentWeekStart - previousWeekStart) / (7 * 86400000)));
      const dateOffset = elapsedWeeks * 7;
      const shiftedDate = value => {
        const parts = String(value || '').split('-').map(Number);
        if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return String(value || '');
        const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
        date.setUTCDate(date.getUTCDate() + dateOffset);
        return Utilities.formatDate(date, 'GMT', 'yyyy-MM-dd');
      };
      sheet.getRange(task.rowNumber, 6, 1, 4).setValues([[
        shiftedDate(task.startDate),
        shiftedDate(task.deadline),
        task.deadlineTime,
        'NEW'
      ]]);
      sheet.getRange(task.rowNumber, 12, 1, 2).setValues([[0, '']]);
      sheet.getRange(task.rowNumber, 15).setValue(now);
      sheet.getRange(task.rowNumber, 17).clearContent();
      sheet.getRange(task.rowNumber, 20, 1, 3).clearContent();
      sheet.getRange(task.rowNumber, 19).setValue(currentWeek);
      sheet.getRange(task.rowNumber, 23).clearContent();
      sheet.getRange(task.rowNumber, 25).clearContent();
      return;
    }

    if (task.status === 'COMPLETED' && task.deadline && task.deadline < currentWeek) {
      sheet.getRange(task.rowNumber, 9).setValue('ARCHIVED');
      sheet.getRange(task.rowNumber, 25).setValue(task.deadline.slice(0, 7));
      sheet.getRange(task.rowNumber, 15).setValue(now);
    } else if (task.status === 'ARCHIVED' && !task.archiveMonth && /^\d{4}-\d{2}-\d{2}$/.test(task.deadline)) {
      sheet.getRange(task.rowNumber, 25).setValue(task.deadline.slice(0, 7));
    }
  });
}

function trackerUpdateTaskStatus_(token, taskId, nextAction, note) {
  const actor = trackerActor_(token);
  if (nextAction === 'complete') return trackerSubmitAssigneeCompletion_(actor, taskId, note);
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const tasks = trackerTaskRecords_();
  const task = tasks.find(item => item.id === String(taskId || ''));
  if (!task) throw new Error('Không tìm thấy nhiệm vụ.');
  if (!['manager', 'teacher'].includes(actor.role) || !task.assignees.includes(actor.name)) {
    throw new Error('Bạn không được giao nhiệm vụ này.');
  }

  const row = task.rowNumber;
  if (nextAction === 'accept') {
    if (actor.role === 'director' || task.status !== 'NEW') throw new Error('Nhiệm vụ không còn ở trạng thái mới giao.');
    sheet.getRange(row, 9).setValue('IN_PROGRESS');
  }
  sheet.getRange(row, 15).setValue(new Date().toISOString());
  return { status: 'success' };
}

function trackerSubmitAssigneeCompletion_(actor, taskId, note) {
  if (actor.role === 'director') throw new Error('Giám đốc không thể gửi output thay trợ giảng.');
  const output = String(note || '').trim();
  if (!output) throw new Error('Vui lòng ghi rõ output đã hoàn thành.');
  if (output.length > 2000) throw new Error('Output không được vượt quá 2000 ký tự.');

  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  trackerEnsureOutputColumn_(sheet);
  const task = trackerTaskRecords_().find(item => item.id === String(taskId || ''));
  if (!task) throw new Error('Không tìm thấy nhiệm vụ.');
  if (!task.assignees.includes(actor.name)) throw new Error('Bạn không được giao nhiệm vụ này.');
  if (trackerIsPersonalTask_(task)) throw new Error('Chỉ task được giao cho nhóm mới cần output theo từng trợ giảng.');
  if (task.status !== 'IN_PROGRESS') throw new Error('Task không ở trạng thái nhận output.');
  if (!task.assignees.length) throw new Error('Task chưa có trợ giảng được giao.');

  const submissions = task.completionSubmissions || {};
  const now = new Date().toISOString();
  submissions[actor.name] = { note: output, submitted: true, submittedAt: now };
  const submittedCount = task.assignees.filter(name => (
    submissions[name] && submissions[name].submitted && String(submissions[name].note || '').trim()
  )).length;
  const allSubmitted = submittedCount === task.assignees.length;
  sheet.getRange(task.rowNumber, 23).setValue(JSON.stringify(submissions));
  sheet.getRange(task.rowNumber, 15).setValue(now);
  if (allSubmitted) sheet.getRange(task.rowNumber, 9).setValue('PENDING');
  return {
    status: 'success',
    taskStatus: allSubmitted ? 'PENDING' : 'IN_PROGRESS',
    submittedCount: submittedCount,
    requiredCount: task.assignees.length,
    completionSubmissions: submissions
  };
}

function trackerAcceptTask_(token, taskId) {
  return trackerUpdateTaskStatus_(token, taskId, 'accept');
}

function trackerRequestCompletion_(token, taskId, note) {
  return trackerUpdateTaskStatus_(token, taskId, 'complete', note);
}

function trackerCompletePersonalTask_(token, taskId) {
  const actor = trackerActor_(token);
  if (actor.role === 'director') throw new Error('Task cá nhân chỉ có thể được hoàn thành bởi người tạo task.');
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const task = trackerTaskRecords_().find(item => item.id === String(taskId || ''));
  if (!task || !trackerIsPersonalTask_(task) || task.assignees.indexOf(actor.name) === -1) {
    throw new Error('Bạn không có quyền cập nhật task cá nhân này.');
  }
  if (task.status === 'COMPLETED') throw new Error('Task cá nhân này đã hoàn thành.');
  const row = task.rowNumber;
  const now = new Date();
  const deadline = trackerTaskDeadline_(task);
  if (deadline && now > deadline) {
    trackerRecordTaskPenalty_(sheet, task, actor.name, now.toISOString());
  }
  sheet.getRange(row, 9).setValue('COMPLETED');
  sheet.getRange(row, 12).setValue(0);
  sheet.getRange(row, 15).setValue(now.toISOString());
  return { status: 'success' };
}

function trackerTaskDeadline_(task) {
  if (!task || !trackerValidDate_(task.deadline)) return null;
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(task.deadlineTime)
    ? task.deadlineTime
    : '23:59';
  return Utilities.parseDate(
    `${task.deadline} ${time}`,
    getSpreadsheet().getSpreadsheetTimeZone(),
    'yyyy-MM-dd HH:mm'
  );
}

function trackerRecordTaskPenalty_(sheet, task, teacherName, penalizedAt) {
  const performance = task.performanceByAssignee || {};
  const teacherPerformance = performance[teacherName] || { rewards: [], penalties: [] };
  const penalties = Array.isArray(teacherPerformance.penalties) ? teacherPerformance.penalties : [];
  const cycleKey = task.repeatWeekly ? task.repeatWeek : task.id;
  if (penalties.some(penalty => penalty.cycleKey === cycleKey)) return;
  performance[teacherName] = {
    ...teacherPerformance,
    rewards: Array.isArray(teacherPerformance.rewards) ? teacherPerformance.rewards : [],
    penalties: [...penalties, { cycleKey, penalizedAt }]
  };
  sheet.getRange(task.rowNumber, 24).setValue(JSON.stringify(performance));
}

function trackerClearTaskPenalties_(sheet, task) {
  const performance = task.performanceByAssignee || {};
  const cycleKey = task.repeatWeekly ? task.repeatWeek : task.id;
  let changed = false;
  Object.keys(performance).forEach(name => {
    const teacherPerformance = performance[name] || {};
    const penalties = Array.isArray(teacherPerformance.penalties) ? teacherPerformance.penalties : [];
    const remainingPenalties = penalties.filter(penalty => penalty.cycleKey !== cycleKey);
    if (remainingPenalties.length === penalties.length) return;
    performance[name] = { ...teacherPerformance, penalties: remainingPenalties };
    changed = true;
  });
  if (changed) sheet.getRange(task.rowNumber, 24).setValue(JSON.stringify(performance));
}

function trackerReviewTask_(token, taskId, decision, note) {
  const actor = trackerActor_(token);
  if (actor.role === 'teacher') throw new Error('Chỉ Giám đốc hoặc Manager được duyệt nhiệm vụ.');
  if (decision !== 'approve' && decision !== 'reject') throw new Error('Lựa chọn duyệt không hợp lệ.');
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const task = trackerTaskRecords_().find(item => item.id === String(taskId || ''));
  if (!task || task.status !== 'PENDING') throw new Error('Nhiệm vụ không ở trạng thái chờ duyệt.');
  const submissions = task.completionSubmissions || {};
  if (Object.keys(submissions).length) {
    const submittedCount = task.assignees.filter(name => (
      submissions[name] && submissions[name].submitted && String(submissions[name].note || '').trim()
    )).length;
    if (submittedCount !== task.assignees.length) {
      throw new Error(`Chưa đủ output của tất cả trợ giảng (${submittedCount}/${task.assignees.length}).`);
    }
  }
  const manager = trackerManager_();
  if (actor.role === 'manager' && task.createdBy !== actor.name
    && task.assignees.indexOf(actor.name) === -1 && manager !== actor.name) {
    throw new Error('Bạn không có quyền duyệt nhiệm vụ này.');
  }
  const row = task.rowNumber;
  const completedStatus = decision === 'approve' ? 'COMPLETED' : 'IN_PROGRESS';
  const currentWeek = trackerCurrentWeekStart_();
  const archiveMonth = completedStatus === 'COMPLETED'
    && !task.repeatWeekly
    && task.deadline
    && task.deadline < currentWeek
    ? task.deadline.slice(0, 7)
    : '';
  if (decision === 'approve') {
    if (!trackerIsPersonalTask_(task)) trackerClearTaskPenalties_(sheet, task);
    const performance = task.performanceByAssignee || {};
    const rewardedAt = Utilities.formatDate(
      new Date(),
      getSpreadsheet().getSpreadsheetTimeZone(),
      'yyyy-MM-dd'
    );
    task.assignees.forEach(name => {
      const submission = submissions[name];
      if (!submission || !submission.submitted || !String(submission.note || '').trim()) return;
      const teacherPerformance = performance[name] || { rewards: [], penalties: [] };
      const rewards = Array.isArray(teacherPerformance.rewards) ? teacherPerformance.rewards : [];
      const cycleKey = task.repeatWeekly ? task.repeatWeek : task.id;
      if (rewards.some(reward => reward.cycleKey === cycleKey)) return;
      performance[name] = {
        ...teacherPerformance,
        rewards: [...rewards, { cycleKey, stars: 1, rewardedAt }],
        penalties: Array.isArray(teacherPerformance.penalties) ? teacherPerformance.penalties : []
      };
    });
    sheet.getRange(row, 24).setValue(JSON.stringify(performance));
  }
  sheet.getRange(row, 9).setValue(archiveMonth ? 'ARCHIVED' : completedStatus);
  if (archiveMonth) sheet.getRange(row, 25).setValue(archiveMonth);
  sheet.getRange(row, 12).setValue(0);
  sheet.getRange(row, 13).setValue(String(note || '').slice(0, 1000));
  sheet.getRange(row, 15).setValue(new Date().toISOString());
  if (decision === 'reject') {
    const deadline = trackerTaskDeadline_(task);
    task.assignees.forEach(name => {
      const submission = submissions[name];
      if (!submission) return;
      const submittedAt = submission.submittedAt ? new Date(submission.submittedAt) : null;
      if (deadline && submittedAt && !isNaN(submittedAt.getTime()) && submittedAt > deadline) {
        trackerRecordTaskPenalty_(sheet, task, name, submission.submittedAt);
      }
      submission.submitted = false;
    });
    sheet.getRange(row, 23).setValue(JSON.stringify(submissions));
  }
  return { status: 'success' };
}

function trackerDeleteTask_(token, taskId) {
  const actor = trackerActor_(token);
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const task = trackerTaskRecords_().find(item => item.id === String(taskId || ''));
  if (!task) throw new Error('Không tìm thấy nhiệm vụ cần xóa.');
  const isPersonalTask = trackerIsPersonalTask_(task);
  const assignedToActor = task.assignees.indexOf(actor.name) !== -1;
  const canDelete = actor.role === 'director'
    || (actor.role === 'manager' && task.createdBy === actor.name && Number(task.priority) >= 2)
    || (actor.role === 'teacher' && isPersonalTask && assignedToActor && task.createdBy === actor.name);
  if (!canDelete) {
    throw new Error(actor.role === 'teacher'
      ? 'Trợ giảng chỉ được xóa việc cá nhân ưu tiên do mình tạo.'
      : 'Manager chỉ được xóa nhiệm vụ do mình tạo.');
  }
  const row = task.rowNumber;
  if (!row) throw new Error('Không tìm thấy dòng nhiệm vụ trong bảng dữ liệu.');
  sheet.deleteRow(row);
  return { status: 'success' };
}

function trackerSaveNote_(token, taskId, note) {
  const actor = trackerActor_(token);
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const task = trackerTaskRecords_().find(item => item.id === String(taskId || ''));
  if (!task || task.assignees.indexOf(actor.name) === -1) throw new Error('Bạn không được cập nhật nhiệm vụ này.');
  const row = task.rowNumber;
  sheet.getRange(row, 10).setValue(String(note || '').slice(0, 2000));
  sheet.getRange(row, 15).setValue(new Date().toISOString());
  return { status: 'success' };
}

function trackerReportProgress_(token, taskId, progress, blocker) {
  const actor = trackerActor_(token);
  if (actor.role === 'director') throw new Error('Chỉ trợ giảng được gửi báo cáo tiến độ.');
  const task = trackerTaskRecords_().find(item => item.id === String(taskId || ''));
  if (!task || task.assignees.indexOf(actor.name) === -1) {
    throw new Error('Bạn không được báo cáo tiến độ cho nhiệm vụ này.');
  }
  if (task.status !== 'IN_PROGRESS') {
    throw new Error('Chỉ có thể báo cáo task đang thực hiện.');
  }
  const report = String(progress || '').trim();
  const issue = String(blocker || '').trim();
  if (!report) throw new Error('Vui lòng ghi nội dung đã thực hiện.');
  if (report.length > 2000 || issue.length > 2000) {
    throw new Error('Mỗi nội dung báo cáo không được vượt quá 2000 ký tự.');
  }
  const sheet = requireSheet_(TAB.TRACKER_TASKS);
  const row = task.rowNumber;
  const now = new Date().toISOString();
  sheet.getRange(row, 20, 1, 3).setValues([[report, issue, now]]);
  sheet.getRange(row, 15).setValue(now);
  return { status: 'success', reportedAt: now };
}

function trackerSubmitSchedule_(token, input) {
  const actor = trackerActor_(token);
  if (actor.role === 'director') throw new Error('Giám đốc không thể gửi đơn lịch cá nhân.');
  const request = input || {};
  const type = String(request.type || '');
  const date = String(request.date || '');
  const startTime = String(request.startTime || '');
  const endTime = String(request.endTime || '');
  const reason = String(request.reason || '').trim();
  if (type !== 'LEAVE' && type !== 'OVERTIME') throw new Error('Loại đăng ký không hợp lệ.');
  if (!trackerValidDate_(date)) throw new Error('Ngày đăng ký không hợp lệ.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || endTime <= startTime) {
    throw new Error('Khung giờ đăng ký không hợp lệ.');
  }
  if (!reason || reason.length > 1000) throw new Error('Vui lòng nhập lý do/nội dung (tối đa 1000 ký tự).');
  const id = Utilities.getUuid();
  requireSheet_(TAB.TRACKER_REQUESTS).appendRow([
    id, actor.name, type, date, startTime, endTime, reason, 'PENDING', '', '', new Date().toISOString()
  ]);
  return { status: 'success', requestId: id };
}

function trackerReviewSchedule_(token, requestId, decision, note) {
  const actor = trackerActor_(token);
  if (actor.role !== 'director') throw new Error('Chỉ Giám đốc được duyệt đơn nghỉ/tăng ca.');
  if (decision !== 'approve' && decision !== 'reject') throw new Error('Lựa chọn duyệt không hợp lệ.');
  const sheet = requireSheet_(TAB.TRACKER_REQUESTS);
  const request = trackerRequestRecords_().find(item => item.id === String(requestId || ''));
  if (!request || request.status !== 'PENDING') throw new Error('Đơn không còn ở trạng thái chờ duyệt.');
  const row = request.rowNumber;
  sheet.getRange(row, 8).setValue(decision === 'approve' ? 'APPROVED' : 'REJECTED');
  sheet.getRange(row, 9).setValue(actor.name);
  sheet.getRange(row, 10).setValue(String(note || '').slice(0, 1000));
  return { status: 'success' };
}

function trackerExportSchedules_(token) {
  const actor = trackerActor_(token);
  if (actor.role === 'teacher') throw new Error('Chỉ Giám đốc hoặc Manager được xuất lịch.');
  return { status: 'success', requests: trackerRequestRecords_() };
}

function trackerValidDate_(value) {
  const text = String(value || '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1])
    && date.getMonth() === Number(match[2]) - 1
    && date.getDate() === Number(match[3]);
}


// =====================================================
// ĐỌC TOÀN BỘ DỮ LIỆU
// =====================================================

function getCompressedCachedValue_(key) {
  try {
    const compressed = CacheService.getScriptCache().get(key);
    if (!compressed) return null;
    const bytes = Utilities.base64Decode(compressed);
    const json = Utilities.ungzip(Utilities.newBlob(bytes)).getDataAsString('UTF-8');
    return JSON.parse(json);
  } catch (error) {
    console.warn(`Không thể đọc cache API "${key}":`, error);
    return null;
  }
}

function putCompressedCachedValue_(key, value, ttlSeconds) {
  try {
    const json = JSON.stringify(value);
    const compressed = Utilities.gzip(Utilities.newBlob(json, 'application/json'));
    const encoded = Utilities.base64Encode(compressed.getBytes());
    if (encoded.length <= MASTER_DATA_CACHE_MAX_LENGTH_) {
      CacheService.getScriptCache().put(key, encoded, ttlSeconds);
    }
  } catch (error) {
    console.warn(`Không thể ghi cache API "${key}":`, error);
  }
}

function getCachedLoginTeacherNames_() {
  const cachedNames = getCompressedCachedValue_(LOGIN_OPTIONS_CACHE_KEY_);
  if (Array.isArray(cachedNames)) return cachedNames;

  const names = readTeachers(requireSheet_(TAB.TEACHERS))
    .map(teacher => teacher.name);
  putCompressedCachedValue_(
    LOGIN_OPTIONS_CACHE_KEY_,
    names,
    LOGIN_OPTIONS_CACHE_TTL_SECONDS_
  );
  return names;
}

function getAllData(actor) {
  let masterData = getCompressedCachedValue_(MASTER_DATA_CACHE_KEY_);
  if (!masterData || !Array.isArray(masterData.data)
    || !Array.isArray(masterData.inactive) || !Array.isArray(masterData.teachers)
    || !masterData.config) {
    const config = readConfig(requireSheet_(TAB.CONFIG));
    masterData = {
      data: readStudents(
        requireSheet_(TAB.STUDENTS),
        requireSheet_(TAB.ATTENDANCE)
      ),
      inactive: readInactive(requireSheet_(TAB.INACTIVE)),
      teachers: readTeachers(requireSheet_(TAB.TEACHERS))
        .map(teacher => ({ name: teacher.name })),
      config: {
        customLevels: config.customLevels,
        trackerManager: config.trackerManager
      }
    };
    putCompressedCachedValue_(
      MASTER_DATA_CACHE_KEY_,
      masterData,
      MASTER_DATA_CACHE_TTL_SECONDS_
    );
  }

  const isTeacher = actor && actor.role === 'teacher';

  return {
    status: 'success',
    data: isTeacher
      ? masterData.data.filter(student => student.assistants.indexOf(actor.name) !== -1)
      : masterData.data,
    inactive: isTeacher
      ? masterData.inactive.filter(student => student.assistants.indexOf(actor.name) !== -1)
      : masterData.inactive,
    teachers: masterData.teachers,
    config: masterData.config
  };
}

const STUDENT_CLASS_TYPES_ = ['Combo', 'Thường', 'Full'];

function normalizeStudentClassType_(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return STUDENT_CLASS_TYPES_.find(type => type.toLowerCase() === normalized) || '';
}

function getStudentClassFields_(levelValue, classTypeValue) {
  let level = String(levelValue || '').trim();
  let classType = normalizeStudentClassType_(classTypeValue);
  if (!classType) {
    classType = normalizeStudentClassType_(level);
    if (classType) level = '';
  }
  return { level, classType };
}

function findStudentClassTypeColumn_(sheet, minimumColumn = 14) {
  const lastColumn = Math.max(Number(sheet.getLastColumn()) || 0, 1);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
  const existingColumn = headers.findIndex(value =>
    String(value || '').trim().toLowerCase() === 'loại lớp'
  );
  if (existingColumn === -1) return 0;
  if (existingColumn + 1 < minimumColumn) {
    throw new Error('Cột Loại lớp đang nằm trong các cột dữ liệu hiện có; cần kiểm tra tiêu đề Sheet.');
  }
  return existingColumn + 1;
}

function ensureStudentClassTypeColumn_(sheet, minimumColumn = 14) {
  const existingColumn = findStudentClassTypeColumn_(sheet, minimumColumn);
  if (existingColumn) return existingColumn;

  const lastColumn = Math.max(Number(sheet.getLastColumn()) || 0, 1);

  const newColumn = Math.max(lastColumn + 1, minimumColumn);
  const maxColumns = sheet.getMaxColumns();
  if (maxColumns < newColumn) {
    sheet.insertColumnsAfter(maxColumns, newColumn - maxColumns);
  }
  sheet.getRange(1, newColumn).setValue('Loại lớp');
  return newColumn;
}

function readStudents(studentSheet, attendanceSheet) {
  if (!studentSheet || studentSheet.getLastRow() < 2) {
    return [];
  }

  const classTypeColumn = findStudentClassTypeColumn_(studentSheet, 14) || 14;
  const values = studentSheet.getDataRange().getValues();
  const attendanceMap = {};

  if (attendanceSheet && attendanceSheet.getLastRow() >= 2) {
    const attendanceValues = attendanceSheet.getDataRange().getValues();

    for (let i = 1; i < attendanceValues.length; i++) {
      const row = attendanceValues[i];
      const id = String(row[0] || '').trim();

      if (!id) continue;

      attendanceMap[id] = row.slice(3, 43).map(value =>
        value instanceof Date
          ? formatDate(value)
          : String(value || '')
      );
    }
  }

  return values.slice(1)
    .filter(row => String(row[0] || '').trim() !== '')
    .map(row => {
      const id = String(row[0] || '').trim();
      const sessions = attendanceMap[id] || Array(40).fill('');
      const classFields = getStudentClassFields_(row[4], row[classTypeColumn - 1]);

      return {
        id: id,
        name: String(row[1] || ''),
        dob: formatCell(row[2]),
        gender: String(row[3] || ''),
        level: classFields.level,
        classType: classFields.classType,
        regDate: formatCell(row[5]),
        parentName: String(row[6] || ''),
        parentPhone: String(row[7] || ''),
        address: String(row[8] || ''),
        feeStatus: String(row[9] || ''),
        note: String(row[10] || ''),
        avatar: String(row[11] || ''),
        assistants: splitAssistants(row[12]),
        sessions: sessions,
        completedSessions: sessions.filter(Boolean).length
      };
    });
}

function readInactive(sheet) {
  if (!sheet || sheet.getLastRow() < 2) {
    return [];
  }

  const classTypeColumn = findStudentClassTypeColumn_(sheet, 15) || 15;
  const values = sheet.getDataRange().getValues();

  return values.slice(1)
    .filter(row => String(row[0] || '').trim() !== '')
    .map(row => {
      const classFields = getStudentClassFields_(row[4], row[classTypeColumn - 1]);
      return {
        id: String(row[0] || ''),
        name: String(row[1] || ''),
        dob: formatCell(row[2]),
        gender: String(row[3] || ''),
        level: classFields.level,
        classType: classFields.classType,
        regDate: formatCell(row[5]),
        parentName: String(row[6] || ''),
        parentPhone: String(row[7] || ''),
        feeStatus: String(row[8] || ''),
        address: String(row[9] || ''),
        note: String(row[10] || ''),
        avatar: String(row[11] || ''),
        assistants: splitAssistants(row[12]),
        inactiveReason: String(row[13] || '')
      };
    });
}

function readTeachers(sheet) {
  if (!sheet || sheet.getLastRow() < 2) {
    return [];
  }

  const values = sheet.getDataRange().getValues();

  return values.slice(1)
    .filter(row => String(row[0] || '').trim() !== '')
    .map(row => ({
      name: String(row[0] || '').trim(),
      password: String(row[1] || DEFAULT_DIRECTOR_PASSWORD)
    }));
}

function readConfig(sheet) {
  const result = {
    customLevels: [],
    trackerManager: '',
    directorPassword: DEFAULT_DIRECTOR_PASSWORD
  };

  if (!sheet || sheet.getLastRow() < 2) {
    return result;
  }

  const values = sheet.getDataRange().getValues();

  values.slice(1).forEach(row => {
    const type = String(row[0] || '').trim();
    const value = String(row[1] || '').trim();

    if (type === 'directorPassword' && value) {
      result.directorPassword = value;
    }

    if (type === 'level' && value) {
      result.customLevels.push(value);
    }

    if (type === 'trackerManager' && value) {
      result.trackerManager = value;
    }
  });

  return result;
}

function addLevel(level) {
  const value = String(level || '').trim();
  if (!value) return { status: 'error', message: 'Tên cấp độ không được để trống' };
  if (normalizeStudentClassType_(value)) {
    return { status: 'error', message: 'Combo, Thường và Full là loại lớp, không phải cấp độ.' };
  }

  const sheet = requireSheet_(TAB.CONFIG);
  const values = sheet.getDataRange().getValues();
  const exists = values.slice(1).some(row =>
    String(row[0] || '').trim() === 'level' &&
    String(row[1] || '').trim().toLowerCase() === value.toLowerCase()
  );

  if (exists) return { status: 'error', message: 'Cấp độ đã tồn tại trên Sheet' };

  sheet.appendRow(['level', value]);
  return { status: 'success', message: 'Đã lưu cấp độ lên Sheet' };
}

function deleteLevel(level) {
  const value = String(level || '').trim().toLowerCase();
  const sheet = requireSheet_(TAB.CONFIG);
  const values = sheet.getDataRange().getValues();

  for (let i = values.length - 1; i >= 1; i--) {
    if (
      String(values[i][0] || '').trim() === 'level' &&
      String(values[i][1] || '').trim().toLowerCase() === value
    ) {
      sheet.deleteRow(i + 1);
    }
  }

  return { status: 'success', message: 'Đã xóa cấp độ khỏi Sheet' };
}

function changePassword(username, oldPassword, newPassword) {
  const user = String(username || '').trim();
  const oldValue = String(oldPassword || '').trim();
  const newValue = String(newPassword || '').trim();

  if (newValue.length < 4 || newValue.length > 128) {
    return { status: 'error', message: 'Mật khẩu mới phải có từ 4 đến 128 ký tự' };
  }

  const ss = getSpreadsheet();
  if (user === 'director' || user === 'Giám Đốc') {
    const sheet = requireSheet_(TAB.CONFIG);
    const values = sheet.getDataRange().getValues();
    let rowNumber = null;
    let currentValue = DEFAULT_DIRECTOR_PASSWORD;

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0] || '').trim() === 'directorPassword') {
        rowNumber = i + 1;
        currentValue = String(values[i][1] || DEFAULT_DIRECTOR_PASSWORD);
        break;
      }
    }

    if (!verifyPassword_(oldValue, currentValue)) {
      return { status: 'error', message: 'Mật khẩu hiện tại không đúng' };
    }

    if (rowNumber) sheet.getRange(rowNumber, 2).setValue(newValue);
    else sheet.appendRow(['directorPassword', newValue]);
  } else {
    const sheet = requireSheet_(TAB.TEACHERS);
    const row = findRowByTeacherName(sheet, user);
    if (!row) return { status: 'error', message: 'Không tìm thấy tài khoản trợ giảng' };

    const currentValue = String(sheet.getRange(row, 2).getValue() || DEFAULT_DIRECTOR_PASSWORD);
    if (!verifyPassword_(oldValue, currentValue)) {
      return { status: 'error', message: 'Mật khẩu hiện tại không đúng' };
    }

    sheet.getRange(row, 2).setValue(newValue);
  }

  return { status: 'success', message: 'Đã cập nhật mật khẩu lên Sheet' };
}


// =====================================================
// THÊM HỌC VIÊN
// =====================================================

function addStudent(student, actor) {
  const ss = getSpreadsheet();
  const studentSheet = requireSheet_(TAB.STUDENTS);
  const attendanceSheet = requireSheet_(TAB.ATTENDANCE);
  const inactiveSheet = requireSheet_(TAB.INACTIVE);

  const id = generateNextStudentId(studentSheet, inactiveSheet, attendanceSheet);

  const existing = [studentSheet, inactiveSheet, attendanceSheet]
    .flatMap(sheet => sheet.getDataRange().getValues().slice(1))
    .map(row => String(row[0] || '').trim());

  if (existing.includes(id)) {
    return {
      status: 'error',
      message: `Mã học viên ${id} đã tồn tại. Vui lòng kiểm tra bộ đếm mã học viên.`
    };
  }

  const assistants = splitAssistants(
    actor && actor.role === 'teacher' ? [actor.name] : student.assistants
  ).join(', ');
  const feeStatus = normalizeFeeStatus(student.feeStatus);
  const classType = normalizeStudentClassType_(student.classType);
  if (student.classType && !classType) {
    return { status: 'error', message: 'Loại lớp không hợp lệ.' };
  }

  const studentRow = [
    id,
    student.name || '',
    parseStudentDateForSheet_(student.dob, 'Ngày sinh'),
    student.gender || '',
    student.level || '',
    parseStudentDateForSheet_(student.regDate, 'Ngày đăng ký'),
    student.parentName || '',
    student.parentPhone || '',
    student.address || '',
    feeStatus,
    student.note || '',
    student.avatar || '',
    assistants
  ];
  studentRow[ensureStudentClassTypeColumn_(studentSheet) - 1] = classType;
  studentSheet.appendRow(studentRow);

  const attendanceData = attendanceSheet.getDataRange().getValues();
  const attendanceHasStudent = attendanceData.slice(1).some(row =>
    String(row[0] || '').trim() === id
  );

  if (!attendanceHasStudent) {
    attendanceSheet.appendRow([
      id,
      student.name || '',
      student.regDate || '',
      ...Array(40).fill('')
    ]);
  }

  return {
    status: 'success',
    studentId: id
  };
}


// =====================================================
// CẬP NHẬT ĐIỂM DANH
// =====================================================

const SESSION_NOTE_SEPARATOR_ = '\n[GHI CHÚ]\n';

function parseSessionEntry_(value) {
  const text = String(value || '');
  const noteIndex = text.indexOf(SESSION_NOTE_SEPARATOR_);
  const rawNote = noteIndex === -1
    ? ''
    : text.slice(noteIndex + SESSION_NOTE_SEPARATOR_.length).trim();
  const eventMatch = /(?:^|\n)\[SCHEDULE_EVENT_ID:([^\]\n]+)\]/.exec(rawNote);
  return {
    date: (noteIndex === -1 ? text : text.slice(0, noteIndex)).trim(),
    note: rawNote.replace(/(?:^|\n)\[SCHEDULE_EVENT_ID:[^\]\n]+\]/g, '').trim(),
    eventId: eventMatch ? eventMatch[1].trim() : ''
  };
}

function serializeSessionEntry_(date, note, eventId) {
  const cleanDate = String(date || '').trim();
  const cleanNote = [
    String(note || '').trim(),
    eventId ? `[SCHEDULE_EVENT_ID:${String(eventId).trim()}]` : ''
  ].filter(Boolean).join('\n');
  return cleanNote ? cleanDate + SESSION_NOTE_SEPARATOR_ + cleanNote : cleanDate;
}

function updateAttendance(studentId, sessionIndex, value, actor) {
  const spreadsheet = getSpreadsheet();
  const sheet = spreadsheet.getSheetByName(TAB.ATTENDANCE);
  const studentSheet = spreadsheet.getSheetByName(TAB.STUDENTS);

  if (!sheet) {
    return {
      status: 'error',
      message: 'Không tìm thấy sheet DiemDanh'
    };
  }
  if (!studentSheet) {
    return {
      status: 'error',
      message: 'Không tìm thấy sheet ThongTinHocSinh để đồng bộ trạng thái học phí.'
    };
  }

  const index = Number(sessionIndex);

  if (!Number.isInteger(index) || index < 1 || index > 40) {
    return {
      status: 'error',
      message: 'Số buổi học không hợp lệ'
    };
  }

  const studentRow = findRowById(studentSheet, studentId);
  if (!studentRow) {
    return {
      status: 'error',
      message: 'Không tìm thấy học viên trong ThongTinHocSinh.'
    };
  }
  const student = scheduleStudentById_(studentId);
  if (!scheduleActorCanManageStudent_(actor, student)) {
    throw new Error('Bạn không có quyền cập nhật điểm danh cho học viên này.');
  }

  const values = sheet.getDataRange().getValues();

  for (let row = 1; row < values.length; row++) {
    if (String(values[row][0]).trim() === String(studentId).trim()) {
      // Cột A là ID, B là tên, C là ngày đăng ký.
      // Buổi 1 bắt đầu từ cột D.
      let nextValue = value || '';
      if (actor && actor.role === 'manager') {
        const existingEntry = parseSessionEntry_(values[row][index + 2]);
        const submittedEntry = parseSessionEntry_(nextValue);
        nextValue = serializeSessionEntry_(
          existingEntry.date || submittedEntry.date,
          submittedEntry.note,
          submittedEntry.eventId || existingEntry.eventId
        );
      }
      values[row][index + 2] = nextValue;
      sheet.getRange(row + 1, index + 3).setValue(nextValue);
      const feeStatus = updateFeeStatusFromAttendance_(studentSheet, studentRow, values[row]);
      scheduleSyncAttendanceFromMaster_(studentId, nextValue, actor);

      return {
        status: 'success',
        message: 'Đã cập nhật điểm danh',
        feeStatus
      };
    }
  }

  return {
    status: 'error',
    message: 'Không tìm thấy học viên'
  };
}


// =====================================================
// CẬP NHẬT HỌC VIÊN
// =====================================================

function updateLevel(studentId, level) {
  const sheet = requireSheet_(TAB.STUDENTS);
  const row = findRowById(sheet, studentId);

  if (!row) {
    return {
      status: 'error',
      message: 'Không tìm thấy học viên'
    };
  }

  const classTypeColumn = ensureStudentClassTypeColumn_(sheet);
  const currentLevel = sheet.getRange(row, 5).getValue();
  const legacyClassType = normalizeStudentClassType_(currentLevel);
  if (legacyClassType && !normalizeStudentClassType_(sheet.getRange(row, classTypeColumn).getValue())) {
    sheet.getRange(row, classTypeColumn).setValue(legacyClassType);
  }
  sheet.getRange(row, 5).setValue(level || '');

  return {
    status: 'success',
    message: 'Đã cập nhật cấp độ'
  };
}

function updateAssistants(studentId, assistants) {
  const sheet = requireSheet_(TAB.STUDENTS);
  const row = findRowById(sheet, studentId);

  if (!row) {
    return {
      status: 'error',
      message: 'Không tìm thấy học viên'
    };
  }

  const assistantsText = splitAssistants(assistants).join(', ');

  sheet.getRange(row, 13).setValue(assistantsText);

  return {
    status: 'success',
    message: 'Đã cập nhật trợ giảng'
  };
}

function parseStudentDateForSheet_(value, fieldLabel) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error(`${fieldLabel} không hợp lệ.`);
    }
    return value;
  }

  const text = String(value || '').trim();
  if (!text) return '';

  let year;
  let month;
  let day;
  let match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    day = Number(match[1]);
    month = Number(match[2]);
    year = Number(match[3]);
  } else {
    match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) throw new Error(`${fieldLabel} không hợp lệ.`);
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
  }

  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error(`${fieldLabel} không hợp lệ.`);
  }
  return date;
}

function updateStudentInfo(student) {
  if (!student || !student.id) {
    return {
      status: 'error',
      message: 'Thiếu thông tin học viên'
    };
  }

  let sheet = requireSheet_(TAB.STUDENTS);
  let row = findRowById(sheet, student.id);
  let inactiveMode = false;

  if (!row) {
    const inactiveSheet = requireSheet_(TAB.INACTIVE);
    const inactiveRow = findRowById(inactiveSheet, student.id);
    if (!inactiveRow) {
      return {
        status: 'error',
        message: 'Không tìm thấy học viên'
      };
    }
    sheet = inactiveSheet;
    inactiveMode = true;
    row = inactiveRow;
  }

  const values = sheet.getRange(row, 1, 1, 13).getValues()[0];
  const fields = inactiveMode
    ? [
        ['name', 1], ['dob', 2], ['gender', 3], ['level', 4], ['regDate', 5],
        ['parentName', 6], ['parentPhone', 7], ['feeStatus', 8], ['address', 9],
        ['note', 10], ['avatar', 11], ['assistants', 12]
      ]
    : [
        ['name', 1], ['dob', 2], ['gender', 3], ['level', 4], ['regDate', 5],
        ['parentName', 6], ['parentPhone', 7], ['address', 8], ['feeStatus', 9],
        ['note', 10], ['avatar', 11], ['assistants', 12]
      ];
  fields.forEach(([key, index]) => {
    if (!Object.prototype.hasOwnProperty.call(student, key)) return;
    if (key === 'feeStatus') values[index] = normalizeFeeStatus(student[key]);
    else if (key === 'assistants') values[index] = splitAssistants(student[key]).join(', ');
    else if (key === 'dob' || key === 'regDate') {
      values[index] = parseStudentDateForSheet_(student[key], key === 'dob' ? 'Ngày sinh' : 'Ngày đăng ký');
    }
    else values[index] = student[key] || '';
  });
  if (Object.prototype.hasOwnProperty.call(student, 'classType')) {
    const classType = normalizeStudentClassType_(student.classType);
    if (student.classType && !classType) {
      return { status: 'error', message: 'Loại lớp không hợp lệ.' };
    }
    if (!Object.prototype.hasOwnProperty.call(student, 'level') && normalizeStudentClassType_(values[4])) {
      values[4] = '';
    }
    const classTypeColumn = inactiveMode
      ? ensureStudentClassTypeColumn_(sheet, 15)
      : ensureStudentClassTypeColumn_(sheet);
    sheet.getRange(row, classTypeColumn).setValue(classType);
  }
  sheet.getRange(row, 1, 1, 13).setValues([values]);

  return {
    status: 'success',
    message: 'Đã cập nhật thông tin học viên'
  };
}

/**
 * 7. Chuyển sang Tab Học Viên Nghỉ Học
 */
function moveToInactive(studentId, reason) {
  const sheetStudents = requireSheet_(TAB.STUDENTS);
  const sheetInactive = requireSheet_(TAB.INACTIVE);
  const id = String(studentId || '').trim();
  if (!id) {
    return { status: 'error', message: 'Thiếu mã học viên cần chuyển sang nghỉ học.' };
  }

  const studentsData = sheetStudents.getDataRange().getValues();
  const studentClassTypeColumn = ensureStudentClassTypeColumn_(sheetStudents);
  const inactiveData = sheetInactive.getDataRange().getValues();
  const inactiveClassTypeColumn = ensureStudentClassTypeColumn_(sheetInactive, 15);
  let studentInfo = null;
  let targetRowIndex = -1;

  for (let i = 1; i < studentsData.length; i++) {
    if (String(studentsData[i][0]).trim() === String(studentId).trim()) {
      studentInfo = studentsData[i];
      targetRowIndex = i + 1;
      break;
    }
  }

  if (!studentInfo) return { status: 'error', message: 'Không tìm thấy học viên' };
  if (inactiveData.slice(1).some(row => String(row[0] || '').trim() === id)) {
    return { status: 'error', message: 'Học viên đã tồn tại trong danh sách nghỉ học' };
  }

  const classFields = getStudentClassFields_(
    studentInfo[4],
    studentInfo[studentClassTypeColumn - 1]
  );
  const inactiveStudentRow = [
    studentInfo[0],
    studentInfo[1],
    studentInfo[2],
    studentInfo[3],
    classFields.level,
    studentInfo[5],
    studentInfo[6],
    studentInfo[7],
    normalizeFeeStatus(studentInfo[9]),
    studentInfo[8],
    studentInfo[10],
    studentInfo[11],
    studentInfo[12],
    reason || 'Đã dừng học'
  ];
  inactiveStudentRow[inactiveClassTypeColumn - 1] = classFields.classType;
  let inactiveRow = null;
  try {
    sheetInactive.appendRow(inactiveStudentRow);
    inactiveRow = sheetInactive.getLastRow();
    sheetStudents.deleteRow(targetRowIndex);
  } catch (error) {
    const rollbackErrors = [];
    if (!findRowById(sheetStudents, id)) {
      try {
        sheetStudents.appendRow(studentInfo);
      } catch (rollbackError) {
        rollbackErrors.push('Không khôi phục được hồ sơ học viên.');
      }
    }
    if (inactiveRow) {
      const currentInactive = sheetInactive.getDataRange().getValues();
      if (String((currentInactive[inactiveRow - 1] || [])[0] || '').trim() === id) {
        try {
          sheetInactive.deleteRow(inactiveRow);
        } catch (rollbackError) {
          rollbackErrors.push('Không xóa được bản ghi nghỉ học mới tạo.');
        }
      }
    }
    if (rollbackErrors.length) {
      throw new Error(`${error.message} ${rollbackErrors.join(' ')} Vui lòng kiểm tra các sheet liên quan.`);
    }
    throw error;
  }

  return { status: 'success' };
}

function restoreStudent(student) {
  if (!student || !String(student.id || '').trim()) {
    return {
      status: 'error',
      message: 'Thiếu mã học viên để khôi phục'
    };
  }

  const studentSheet = requireSheet_(TAB.STUDENTS);
  const attendanceSheet = requireSheet_(TAB.ATTENDANCE);
  const inactiveSheet = requireSheet_(TAB.INACTIVE);
  const studentId = String(student.id).trim();

  if (findRowById(studentSheet, studentId)) {
    return {
      status: 'error',
      message: 'Học viên đã tồn tại trong danh sách đang học'
    };
  }
  const inactiveValues = inactiveSheet.getDataRange().getValues();
  const inactiveClassTypeColumn = ensureStudentClassTypeColumn_(inactiveSheet, 15);
  let inactiveRow = -1;
  for (let i = inactiveValues.length - 1; i >= 1; i--) {
    if (String(inactiveValues[i][0] || '').trim() === studentId) {
      inactiveRow = i + 1;
      break;
    }
  }
  if (inactiveRow === -1) {
    return { status: 'error', message: 'Không tìm thấy học viên trong danh sách nghỉ học' };
  }

  const inactiveRowValues = inactiveValues[inactiveRow - 1] || [];
  const valueOr = (columnIndex, fallback) => {
    const value = inactiveRowValues[columnIndex];
    return value == null || String(value).trim() === ''
      ? fallback
      : value;
  };
  const classFields = getStudentClassFields_(
    valueOr(4, student.level),
    valueOr(inactiveClassTypeColumn - 1, student.classType)
  );
  const restoredStudent = {
    name: String(valueOr(1, student.name) || ''),
    dob: parseStudentDateForSheet_(formatCell(valueOr(2, student.dob)), 'Ngày sinh'),
    gender: String(valueOr(3, student.gender) || ''),
    level: classFields.level,
    classType: classFields.classType,
    regDate: parseStudentDateForSheet_(formatCell(valueOr(5, student.regDate)), 'Ngày đăng ký'),
    parentName: String(valueOr(6, student.parentName) || ''),
    parentPhone: String(valueOr(7, student.parentPhone || student.phone) || ''),
    address: String(valueOr(9, student.address) || ''),
    feeStatus: normalizeFeeStatus(valueOr(8, student.feeStatus)),
    note: String(valueOr(10, student.note) || ''),
    avatar: String(valueOr(11, student.avatar) || ''),
    assistants: splitAssistants(valueOr(12, student.assistants))
  };
  const assistants = restoredStudent.assistants.join(', ');

  const attendanceValues = attendanceSheet.getDataRange().getValues();
  const existsInAttendance = attendanceValues.slice(1).some(row =>
    String(row[0] || '').trim() === studentId
  );
  let activeRowAdded = false;
  let attendanceAdded = false;
  try {
    const activeClassTypeColumn = ensureStudentClassTypeColumn_(studentSheet);
    const activeStudentRow = [
      studentId,
      restoredStudent.name,
      restoredStudent.dob,
      restoredStudent.gender,
      restoredStudent.level,
      restoredStudent.regDate,
      restoredStudent.parentName,
      restoredStudent.parentPhone,
      restoredStudent.address,
      restoredStudent.feeStatus,
      restoredStudent.note,
      restoredStudent.avatar,
      assistants
    ];
    activeStudentRow[activeClassTypeColumn - 1] = restoredStudent.classType;
    studentSheet.appendRow(activeStudentRow);
    activeRowAdded = true;

    if (!existsInAttendance) {
      attendanceSheet.appendRow([
        studentId,
        restoredStudent.name,
        restoredStudent.regDate,
        ...Array(40).fill('')
      ]);
      attendanceAdded = true;
    }

    inactiveSheet.deleteRow(inactiveRow);
  } catch (error) {
    const rollbackErrors = [];
    if (attendanceAdded) {
      const currentAttendance = attendanceSheet.getDataRange().getValues();
      const rowIndex = currentAttendance.findIndex((row, index) =>
        index > 0 && String(row[0] || '').trim() === studentId
      );
      if (rowIndex !== -1) {
        try {
          attendanceSheet.deleteRow(rowIndex + 1);
        } catch (rollbackError) {
          rollbackErrors.push('Không xóa được dòng điểm danh mới tạo.');
        }
      }
    }
    if (activeRowAdded) {
      const activeRow = findRowById(studentSheet, studentId);
      if (activeRow) {
        try {
          studentSheet.deleteRow(activeRow);
        } catch (rollbackError) {
          rollbackErrors.push('Không xóa được hồ sơ đang học mới tạo.');
        }
      }
    }
    if (rollbackErrors.length) {
      throw new Error(`${error.message} ${rollbackErrors.join(' ')} Vui lòng kiểm tra các sheet liên quan.`);
    }
    throw error;
  }

  return {
    status: 'success',
    message: 'Đã khôi phục học viên lên Google Sheet'
  };
}

// =====================================================
// LƯU DỮ LIỆU MASTER
// =====================================================

function saveMasterData(students) {
  if (!Array.isArray(students)) {
    return {
      status: 'error',
      message: 'Dữ liệu học viên không hợp lệ'
    };
  }

  const ss = getSpreadsheet();
  const studentSheet = requireSheet_(TAB.STUDENTS);

  students.forEach(student => {
    const row = findRowById(studentSheet, student.id);

    if (!row) return;

    studentSheet
      .getRange(row, 5)
      .setValue(student.level || '');

    studentSheet
      .getRange(row, 13)
      .setValue(splitAssistants(student.assistants).join(', '));
    if (Object.prototype.hasOwnProperty.call(student, 'classType')) {
      const classTypeColumn = ensureStudentClassTypeColumn_(studentSheet);
      studentSheet.getRange(row, classTypeColumn).setValue(
        normalizeStudentClassType_(student.classType)
      );
    }
  });

  return {
    status: 'success',
    message: 'Đã lưu dữ liệu'
  };
}


// =====================================================
// QUẢN LÝ TRỢ GIẢNG
// =====================================================

function addTeacher(teacherName, password) {
  const name = String(teacherName || '').trim();
  const pwd = String(password || '').trim();

  if (!name || !pwd) {
    return {
      status: 'error',
      message: 'Tên và mật khẩu không được để trống'
    };
  }
  if (pwd.length < 4 || pwd.length > 128) {
    return { status: 'error', message: 'Mật khẩu trợ giảng phải có từ 4 đến 128 ký tự' };
  }

  const sheet = requireSheet_(TAB.TEACHERS);
  const teachers = readTeachers(sheet);

  if (teachers.some(t => t.name === name)) {
    return {
      status: 'error',
      message: 'Trợ Giảng đã tồn tại'
    };
  }

  sheet.appendRow([name, pwd]);

  return {
    status: 'success',
    message: 'Đã thêm trợ giảng'
  };
}

function deleteTeacher(teacherName) {
  const name = String(teacherName || '').trim();
  const sheet = requireSheet_(TAB.TEACHERS);
  const row = findRowByTeacherName(sheet, name);

  if (!row) {
    return {
      status: 'error',
      message: 'Không tìm thấy trợ giảng'
    };
  }

  [TAB.STUDENTS, TAB.INACTIVE].forEach(sheetName => {
    const studentSheet = requireSheet_(sheetName);
    const students = studentSheet.getDataRange().getValues();
    students.slice(1).forEach((student, index) => {
      const assistants = splitAssistants(student[12]);
      if (!assistants.includes(name)) return;
      studentSheet.getRange(index + 2, 13)
        .setValue(assistants.filter(assistant => assistant !== name).join(', '));
    });
  });

  sheet.deleteRow(row);

  return {
    status: 'success',
    message: 'Đã xóa trợ giảng'
  };
}

// =====================================================
// HÀM PHỤ TRỢ
// =====================================================

function parseStudentIdNumber_(value) {
  const match = String(value || '').trim().match(/^HV(\d+)$/i);
  return match ? Number(match[1]) : 0;
}

function generateNextStudentId(studentSheet, inactiveSheet, attendanceSheet) {
  const sheets = [studentSheet, inactiveSheet, attendanceSheet].filter(Boolean);
  const sheetValues = new Map(
    sheets.map(sheet => [sheet, sheet.getDataRange().getValues()])
  );
  const activeRows = studentSheet ? (sheetValues.get(studentSheet) || []).slice(1) : [];
  const activeStudentCount = activeRows.filter(row => String(row[0] || '').trim()).length;
  const usedNumbers = new Set();
  sheetValues.forEach(values => {
    values.slice(1).forEach(row => {
      const number = parseStudentIdNumber_(row[0]);
      if (Number.isSafeInteger(number) && number > 0) usedNumbers.add(number);
    });
  });

  let nextValue = activeStudentCount + 1;
  while (usedNumbers.has(nextValue)) nextValue++;
  return 'HV' + String(nextValue).padStart(3, '0');
}

function createStudentIdBackup_(spreadsheet, sheet, label, timestamp) {
  const baseName = `BK_ID_${label}_${timestamp}`;
  let name = baseName;
  let suffix = 2;
  while (spreadsheet.getSheetByName(name)) {
    name = `${baseName}_${suffix++}`;
  }
  sheet.copyTo(spreadsheet).setName(name);
  return name;
}

function renumberStudentIdsOnce() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const properties = PropertiesService.getScriptProperties();
    if (properties.getProperty(STUDENT_ID_RENUMBERED_PROPERTY_)) {
      throw new Error('Đã chạy đánh lại mã học viên trước đó; thao tác này chỉ được chạy một lần.');
    }

    const spreadsheet = getSpreadsheet();
    const studentSheet = requireSheet_(TAB.STUDENTS);
    const inactiveSheet = requireSheet_(TAB.INACTIVE);
    const attendanceSheet = requireSheet_(TAB.ATTENDANCE);
    const studentValues = studentSheet.getDataRange().getValues();
    const inactiveValues = inactiveSheet.getDataRange().getValues();
    const attendanceValues = attendanceSheet.getDataRange().getValues();
    const records = [];
    const oldIds = new Set();

    const collectRecords = (values, sheetName) => {
      values.slice(1).forEach((row, index) => {
        const oldId = String(row[0] || '').trim();
        if (!oldId) {
          if (row.slice(1).some(value => String(value || '').trim())) {
            throw new Error(`${sheetName}, dòng ${index + 2}: có thông tin học viên nhưng thiếu Mã HV.`);
          }
          return;
        }
        if (oldIds.has(oldId)) {
          throw new Error(`Mã HV "${oldId}" bị trùng giữa danh sách đang học/nghỉ học.`);
        }
        oldIds.add(oldId);
        records.push({ oldId });
      });
    };
    collectRecords(studentValues, TAB.STUDENTS);
    collectRecords(inactiveValues, TAB.INACTIVE);

    const attendanceById = new Map();
    attendanceValues.slice(1).forEach((row, index) => {
      const id = String(row[0] || '').trim();
      if (!id) return;
      if (attendanceById.has(id)) {
        throw new Error(`Mã HV "${id}" bị trùng trong sheet ${TAB.ATTENDANCE}.`);
      }
      attendanceById.set(id, index + 2);
    });

    const missingAttendance = records
      .filter(record => !attendanceById.has(record.oldId))
      .map(record => record.oldId);
    const orphanAttendance = Array.from(attendanceById.keys())
      .filter(id => !oldIds.has(id));
    if (missingAttendance.length || orphanAttendance.length) {
      const details = [];
      if (missingAttendance.length) details.push(`thiếu điểm danh: ${missingAttendance.slice(0, 5).join(', ')}`);
      if (orphanAttendance.length) details.push(`mã điểm danh không có hồ sơ: ${orphanAttendance.slice(0, 5).join(', ')}`);
      throw new Error(`Không thể đánh lại mã an toàn (${details.join('; ')}). Vui lòng đối chiếu dữ liệu trước.`);
    }

    const newIdByOldId = new Map();
    records.forEach((record, index) => {
      newIdByOldId.set(record.oldId, 'HV' + String(index + 1).padStart(3, '0'));
    });

    const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const backupNames = [
      createStudentIdBackup_(spreadsheet, studentSheet, 'Active', timestamp),
      createStudentIdBackup_(spreadsheet, inactiveSheet, 'Inactive', timestamp),
      createStudentIdBackup_(spreadsheet, attendanceSheet, 'Attendance', timestamp)
    ];
    let columnsUpdated = false;
    try {
      const updateIdColumn = (sheet, values) => {
        if (values.length < 2) return;
        const updatedIds = values.slice(1).map(row => {
          const oldId = String(row[0] || '').trim();
          return [newIdByOldId.get(oldId) || row[0]];
        });
        sheet.getRange(2, 1, updatedIds.length, 1).setValues(updatedIds);
      };
      columnsUpdated = true;
      updateIdColumn(studentSheet, studentValues);
      updateIdColumn(inactiveSheet, inactiveValues);
      updateIdColumn(attendanceSheet, attendanceValues);
      properties.setProperty(
        STUDENT_ID_RENUMBERED_PROPERTY_,
        JSON.stringify({ completedAt: new Date().toISOString(), count: records.length, backups: backupNames })
      );
    } catch (error) {
      const rollbackErrors = [];
      if (columnsUpdated) {
        [
          [studentSheet, studentValues],
          [inactiveSheet, inactiveValues],
          [attendanceSheet, attendanceValues]
        ].forEach(([sheet, values]) => {
          if (values.length < 2) return;
          try {
            sheet.getRange(2, 1, values.length - 1, 1)
              .setValues(values.slice(1).map(row => [row[0]]));
          } catch (rollbackError) {
            rollbackErrors.push(sheet.getName ? sheet.getName() : 'sheet dữ liệu');
          }
        });
      }
      properties.deleteProperty(STUDENT_ID_RENUMBERED_PROPERTY_);
      if (rollbackErrors.length) {
        throw new Error(`${error.message} Không hoàn tác được mã trên: ${rollbackErrors.join(', ')}. Bản sao lưu: ${backupNames.join(', ')}.`);
      }
      throw error;
    }

    const result = {
      status: 'success',
      count: records.length,
      firstId: records.length ? 'HV001' : '',
      lastId: records.length ? 'HV' + String(records.length).padStart(3, '0') : '',
      backups: backupNames
    };
    console.log(`Đã đánh lại ${result.count} mã học viên. Bản sao lưu: ${backupNames.join(', ')}`);
    return result;
  } finally {
    lock.releaseLock();
  }
}

function findRowById(sheet, studentId) {
  if (!sheet || sheet.getLastRow() < 2) return null;

  const ids = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .getValues()
    .flat();

  const index = ids.findIndex(
    id => String(id).trim() === String(studentId).trim()
  );

  return index === -1 ? null : index + 2;
}

function findRowByTeacherName(sheet, teacherName) {
  if (!sheet || sheet.getLastRow() < 2) return null;

  const names = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .getValues()
    .flat();

  const index = names.findIndex(
    name => String(name).trim() === String(teacherName).trim()
  );

  return index === -1 ? null : index + 2;
}

function splitAssistants(value) {
  const values = Array.isArray(value)
    ? value
    : String(value || '').split(',');

  return values
    .map(item => String(item).trim())
    .filter(item => item && !/^https?:\/\//i.test(item));
}

function formatCell(value) {
  if (value instanceof Date) {
    return formatDate(value);
  }

  return value == null ? '' : String(value);
}

function formatDate(date) {
  return Utilities.formatDate(
    new Date(date),
    Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh',
    'yyyy-MM-dd'
  );
}

function normalizeFeeStatus(value) {
  return String(value || '').trim() === 'Đã đóng'
    ? 'Đã đóng'
    : 'Chưa đóng';
}

function getFeeStatusFromWarning_(completedSessions, classType) {
  const count = Math.max(0, Number(completedSessions) || 0);
  const type = normalizeStudentClassType_(classType) || 'Thường';
  let priority = 0;

  if (type === 'Combo') {
    if (count >= 30) priority = 3;
    else if (count >= 24) priority = 2;
    else if (count >= 12) priority = 1;
  } else if (type === 'Full') {
    if (count >= 22) priority = 3;
    else if (count >= 12) priority = 2;
  } else {
    if (count >= 10) priority = 3;
    else if (count >= 6) priority = 2;
  }

  return priority >= 2 ? 'Chưa đóng' : 'Đã đóng';
}

function updateFeeStatusFromAttendance_(studentSheet, studentRow, attendanceValues) {
  const classTypeColumn = findStudentClassTypeColumn_(studentSheet);
  const studentValues = studentSheet
    .getRange(studentRow, 1, 1, Math.max(13, classTypeColumn))
    .getValues()[0];
  const classType = getStudentClassFields_(
    studentValues[4],
    classTypeColumn ? studentValues[classTypeColumn - 1] : ''
  ).classType;
  const completedSessions = attendanceValues
    .slice(3, 43)
    .filter(value => parseSessionEntry_(value).date)
    .length;
  const feeStatus = getFeeStatusFromWarning_(completedSessions, classType);

  if (String(studentValues[9] || '').trim() !== feeStatus) {
    studentSheet.getRange(studentRow, 10).setValue(feeStatus);
  }
  return feeStatus;
}

// ================= CẬP NHẬT TRẠNG THÁI HỌC PHÍ =================
function updateFeeStatus(studentId, feeStatus) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(TAB.STUDENTS);
  if (!sheet) return { status: 'error', message: 'Không tìm thấy sheet ThongTinHocSinh' };

  const normalizedFeeStatus = normalizeFeeStatus(feeStatus);

  const data = sheet.getDataRange().getValues();
  const searchId = String(studentId).trim();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === searchId) {
      // Cột J là cột thứ 10 trong Google Sheets
      sheet.getRange(i + 1, 10).setValue(normalizedFeeStatus);
      return { status: 'success', message: 'Cập nhật cột J thành công' };
    }
  }

  return { status: 'error', message: 'Không tìm thấy học viên có ID: ' + studentId };
}

function paymentSessionStatePropertyKey_(studentId) {
  const safeStudentId = String(studentId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  return `TVG_PAYMENT_SESSION_STATE_${safeStudentId}`;
}

function paymentSessionStateFingerprint_(sessions) {
  const serializedSessions = JSON.stringify(
    sessions.map(value => parseSessionEntry_(value).date)
  );
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    serializedSessions
  );
  return Utilities.base64Encode(digest);
}

function paymentReceiptFileId_(receiptUrl) {
  const value = String(receiptUrl || '').trim();
  const match = value.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)\/view(?:\?.*)?$/);
  return match ? match[1] : '';
}

function getPaymentReceiptFile_(receiptUrl) {
  const fileId = paymentReceiptFileId_(receiptUrl);
  if (!fileId) throw new Error('Liên kết biên nhận không hợp lệ.');
  const file = DriveApp.getFileById(fileId);
  const parents = file.getParents();
  const folderId = getPaymentReceiptFolder_().getId();
  let isPaymentReceipt = false;
  while (parents.hasNext()) {
    if (parents.next().getId() === folderId) {
      isPaymentReceipt = true;
      break;
    }
  }
  if (!isPaymentReceipt) throw new Error('Biên nhận không thuộc thư mục thanh toán.');
  return file;
}

function paymentDateIso_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const text = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const legacy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return legacy
    ? `${legacy[3]}-${String(legacy[2]).padStart(2, '0')}-${String(legacy[1]).padStart(2, '0')}`
    : '';
}

function paymentCoveredMonths_(value, paidAt) {
  const storedMonths = String(value || '')
    .split(',')
    .map(month => month.trim())
    .filter(month => /^\d{4}-(0[1-9]|1[0-2])$/.test(month));
  if (storedMonths.length) return Array.from(new Set(storedMonths));
  const paidMonth = paymentDateIso_(paidAt).slice(0, 7);
  return paidMonth ? [paidMonth] : [];
}

function paymentMonthRange_(firstMonth, monthCount) {
  const match = String(firstMonth || '').trim().match(/^(\d{4})-(\d{2})$/);
  const count = Number(monthCount);
  if (!match || ![1, 3].includes(count)) {
    throw new Error('Tháng bắt đầu hoặc số tháng được đóng không hợp lệ.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new Error('Tháng bắt đầu không hợp lệ.');
  return Array.from({ length: count }, (_value, index) => {
    const date = new Date(year, month - 1 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  });
}

function validatePaymentDetails_(studentId, studentSheet, studentRow, details, actor) {
  if (!details || typeof details !== 'object') {
    throw new Error('Thiếu thông tin thanh toán.');
  }

  const paidAt = String(details.paidAt || '').trim();
  const dateMatch = paidAt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) throw new Error('Ngày thanh toán không hợp lệ.');
  const dateParts = dateMatch.slice(1).map(Number);
  const paidDate = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
  if (paidDate.getFullYear() !== dateParts[0]
    || paidDate.getMonth() !== dateParts[1] - 1
    || paidDate.getDate() !== dateParts[2]) {
    throw new Error('Ngày thanh toán không hợp lệ.');
  }

  const paymentMethod = String(details.paymentMethod || '').trim();
  if (!['Tiền mặt', 'Chuyển khoản', 'Khác'].includes(paymentMethod)) {
    throw new Error('Hình thức thanh toán không hợp lệ.');
  }
  const receiptUrl = String(details.receiptUrl || '').trim();
  const fileId = paymentReceiptFileId_(receiptUrl);
  if (!fileId) throw new Error('Ảnh biên nhận chưa được tải lên Google Drive.');
  const file = getPaymentReceiptFile_(receiptUrl);
  if (!ALLOWED_AVATAR_TYPES.includes(file.getMimeType())) {
    throw new Error('Ảnh biên nhận không hợp lệ hoặc không thuộc thư mục thanh toán.');
  }
  const receiptThumbnailUrl = String(details.receiptThumbnailUrl || '').trim();
  if (receiptThumbnailUrl) {
    const thumbnailFile = getPaymentReceiptFile_(receiptThumbnailUrl);
    if (!ALLOWED_AVATAR_TYPES.includes(thumbnailFile.getMimeType())
      || thumbnailFile.getDescription() !== `TVG_PAYMENT_RECEIPT_THUMBNAIL:${fileId}`) {
      throw new Error('Ảnh xem trước không khớp với biên nhận gốc.');
    }
  }

  const note = String(details.note || '').trim();
  if (note.length > 1000) throw new Error('Ghi chú không được vượt quá 1000 ký tự.');
  const studentValues = studentSheet
    .getRange(studentRow, 1, 1, studentSheet.getLastColumn())
    .getValues()[0];
  const classTypeColumn = findStudentClassTypeColumn_(studentSheet, 14);
  const classFields = getStudentClassFields_(
    studentValues[4],
    classTypeColumn ? studentValues[classTypeColumn - 1] : ''
  );
  const assistants = splitAssistants(studentValues[12] || '');

  return {
    paidDate,
    studentId: String(studentId),
    studentName: String(studentValues[1] || ''),
    assistantName: assistants.join(', '),
    academicLevel: classFields.level,
    classType: classFields.classType,
    paymentMethod,
    receiptUrl,
    receiptThumbnailUrl,
    recordedBy: String(actor && actor.name || ''),
    note
  };
}

function addLegacyPayment_(studentId, details, actor) {
  if (!trackerActorHasDirectorPermissions_(actor)) {
    throw new Error('Chỉ Giám đốc hoặc Quản lý được nhập lịch sử thanh toán cũ.');
  }

  function updateLegacyPayment_(rowNumber, studentId, details, actor) {
    if (!trackerActorHasDirectorPermissions_(actor)) {
      throw new Error('Chỉ Giám đốc hoặc Quản lý được chỉnh sửa lịch sử thanh toán.');
    }
    const row = Number(rowNumber);
    if (!Number.isInteger(row) || row < 2) throw new Error('Dòng thanh toán không hợp lệ.');
    if (!details || typeof details !== 'object') throw new Error('Thiếu dữ liệu thanh toán.');
    const ownerId = String(studentId || '').trim();
    if (!ownerId) throw new Error('Thiếu học viên.');

    const paidAt = String(details.paidAt || '').trim();
    const dateMatch = paidAt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!dateMatch) throw new Error('Ngày thanh toán không hợp lệ.');
    const dateParts = dateMatch.slice(1).map(Number);
    const paidDate = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
    if (paidDate.getFullYear() !== dateParts[0]
      || paidDate.getMonth() !== dateParts[1] - 1
      || paidDate.getDate() !== dateParts[2]) {
      throw new Error('Ngày thanh toán không hợp lệ.');
    }

    const paymentMethod = String(details.paymentMethod || '').trim();
    if (paymentMethod && !['Tiền mặt', 'Chuyển khoản', 'Khác'].includes(paymentMethod)) {
      throw new Error('Hình thức thanh toán không hợp lệ.');
    }
    const coveredMonths = paymentMonthRange_(details.periodStart, details.monthCount);
    const note = String(details.note || '').trim();
    if (note.length > 1000) throw new Error('Ghi chú không được vượt quá 1000 ký tự.');

    const sheet = requireSheet_(TAB.PAYMENTS);
    if (row > sheet.getLastRow()) throw new Error('Giao dịch thanh toán không còn tồn tại.');
    const current = sheet.getRange(row, 1, 1, PAYMENT_HEADERS_.length).getValues()[0];
    if (String(current[1] || '').trim() !== ownerId) {
      throw new Error('Giao dịch không thuộc học viên này.');
    }
    sheet.getRange(row, 1).setValue(paidDate);
    sheet.getRange(row, 7).setValue(paymentMethod);
    sheet.getRange(row, 10).setValue(note);
    sheet.getRange(row, 11).setValue(coveredMonths.join(','));
    sheet.getRange(row, 12).setValue(true);
    sheet.getRange(row, 1).setNumberFormat('dd/MM');
    return {
      status: 'success',
      message: 'Đã cập nhật lịch sử thanh toán.',
      coveredMonths
    };
  }

  const ownerId = String(studentId || '').trim();
  if (!ownerId || !details || typeof details !== 'object') {
    throw new Error('Thiếu thông tin học viên hoặc lịch sử thanh toán.');
  }
  const studentSheet = requireSheet_(TAB.STUDENTS);
  const studentRow = findRowById(studentSheet, ownerId);
  if (!studentRow) throw new Error('Chỉ có thể nhập lịch sử cho học viên đang theo học.');

  const paidAt = String(details.paidAt || '').trim();
  const dateMatch = paidAt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) throw new Error('Ngày thanh toán không hợp lệ.');
  const dateParts = dateMatch.slice(1).map(Number);
  const paidDate = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
  if (paidDate.getFullYear() !== dateParts[0]
    || paidDate.getMonth() !== dateParts[1] - 1
    || paidDate.getDate() !== dateParts[2]) {
    throw new Error('Ngày thanh toán không hợp lệ.');
  }

  const paymentMethod = String(details.paymentMethod || '').trim();
  if (paymentMethod && !['Tiền mặt', 'Chuyển khoản', 'Khác'].includes(paymentMethod)) {
    throw new Error('Hình thức thanh toán không hợp lệ.');
  }
  const coveredMonths = paymentMonthRange_(details.periodStart, details.monthCount);
  const note = String(details.note || '').trim();
  if (note.length > 1000) throw new Error('Ghi chú không được vượt quá 1000 ký tự.');
  const studentValues = studentSheet
    .getRange(studentRow, 1, 1, studentSheet.getLastColumn())
    .getValues()[0];
  const classTypeColumn = findStudentClassTypeColumn_(studentSheet, 14);
  const classFields = getStudentClassFields_(
    studentValues[4],
    classTypeColumn ? studentValues[classTypeColumn - 1] : ''
  );
  const paymentSheet = requireSheet_(TAB.PAYMENTS);
  const row = paymentSheet.getLastRow() + 1;
  paymentSheet.getRange(row, 1, 1, PAYMENT_HEADERS_.length).setValues([[
    paidDate,
    ownerId,
    String(studentValues[1] || ''),
    splitAssistants(studentValues[12] || '').join(', '),
    classFields.level,
    classFields.classType,
    paymentMethod,
    '',
    String(actor.name || ''),
    note,
    coveredMonths.join(','),
    true,
    ''
  ]]);
  paymentSheet.getRange(row, 1).setNumberFormat('dd/MM');
  return {
    status: 'success',
    message: `Đã nhập lịch sử thanh toán cho ${coveredMonths.length} tháng.`,
    coveredMonths
  };
}

function updateLegacyPayment_(rowNumber, studentId, details, actor) {
  if (!trackerActorHasDirectorPermissions_(actor)) {
    throw new Error('Chỉ Giám đốc hoặc Quản lý được chỉnh sửa lịch sử thanh toán.');
  }
  const row = Number(rowNumber);
  if (!Number.isInteger(row) || row < 2) throw new Error('Dòng thanh toán không hợp lệ.');
  if (!details || typeof details !== 'object') throw new Error('Thiếu dữ liệu thanh toán.');
  const ownerId = String(studentId || '').trim();
  if (!ownerId) throw new Error('Thiếu học viên.');

  const paidAt = String(details.paidAt || '').trim();
  const dateMatch = paidAt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) throw new Error('Ngày thanh toán không hợp lệ.');
  const dateParts = dateMatch.slice(1).map(Number);
  const paidDate = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
  if (paidDate.getFullYear() !== dateParts[0]
    || paidDate.getMonth() !== dateParts[1] - 1
    || paidDate.getDate() !== dateParts[2]) {
    throw new Error('Ngày thanh toán không hợp lệ.');
  }

  const paymentMethod = String(details.paymentMethod || '').trim();
  if (paymentMethod && !['Tiền mặt', 'Chuyển khoản', 'Khác'].includes(paymentMethod)) {
    throw new Error('Hình thức thanh toán không hợp lệ.');
  }
  const coveredMonths = paymentMonthRange_(details.periodStart, details.monthCount);
  const note = String(details.note || '').trim();
  if (note.length > 1000) throw new Error('Ghi chú không được vượt quá 1000 ký tự.');

  const sheet = requireSheet_(TAB.PAYMENTS);
  if (row > sheet.getLastRow()) throw new Error('Giao dịch thanh toán không còn tồn tại.');
  const current = sheet.getRange(row, 1, 1, PAYMENT_HEADERS_.length).getValues()[0];
  if (String(current[1] || '').trim() !== ownerId) {
    throw new Error('Giao dịch không thuộc học viên này.');
  }
  sheet.getRange(row, 1).setValue(paidDate);
  sheet.getRange(row, 7).setValue(paymentMethod);
  sheet.getRange(row, 10).setValue(note);
  sheet.getRange(row, 11).setValue(coveredMonths.join(','));
  sheet.getRange(row, 12).setValue(true);
  sheet.getRange(row, 1).setNumberFormat('dd/MM');
  return {
    status: 'success',
    message: 'Đã cập nhật lịch sử thanh toán.',
    coveredMonths
  };
}

function trashPaymentReceiptFiles_(receiptUrl, thumbnailUrl) {
  const warnings = [];
  [receiptUrl, thumbnailUrl].filter(Boolean).forEach(url => {
    try {
      const file = getPaymentReceiptFile_(url);
      file.setTrashed(true);
    } catch (error) {
      warnings.push(error.message || String(error));
    }
  });
  return warnings;
}

function deletePayment_(rowNumber, studentId, actor) {
  if (!trackerActorHasDirectorPermissions_(actor)) {
    throw new Error('Chỉ Giám đốc hoặc Quản lý được xóa lịch sử thanh toán.');
  }
  const row = Number(rowNumber);
  if (!Number.isInteger(row) || row < 2) throw new Error('Dòng giao dịch thanh toán không hợp lệ.');
  const sheet = requireSheet_(TAB.PAYMENTS);
  if (row > sheet.getLastRow()) throw new Error('Giao dịch thanh toán không còn tồn tại.');
  const values = sheet.getRange(row, 1, 1, PAYMENT_HEADERS_.length).getValues()[0];
  if (String(values[1] || '').trim() !== String(studentId || '').trim()) {
    throw new Error('Giao dịch không thuộc học viên này.');
  }
  const warnings = trashPaymentReceiptFiles_(values[7], values[12]);
  sheet.deleteRow(row);
  return {
    status: 'success',
    warning: warnings.length ? `Đã xóa giao dịch nhưng không đưa được ảnh vào thùng rác: ${warnings.join('; ')}` : ''
  };
}

function deletePaymentDate_(studentId, paidAt, actor) {
  if (!trackerActorHasDirectorPermissions_(actor)) {
    throw new Error('Chỉ Giám đốc hoặc Quản lý được xóa lịch sử thanh toán.');
  }
  const ownerId = String(studentId || '').trim();
  const dateIso = paymentDateIso_(paidAt);
  if (!ownerId || !dateIso) throw new Error('Học viên hoặc ngày thanh toán không hợp lệ.');
  const sheet = requireSheet_(TAB.PAYMENTS);
  const values = sheet.getDataRange().getValues();
  const rows = [];
  for (let index = 1; index < values.length; index++) {
    if (String(values[index][1] || '').trim() === ownerId
      && paymentDateIso_(values[index][0]) === dateIso) rows.push(index + 1);
  }
  if (!rows.length) throw new Error('Không có lịch sử thanh toán tại ngày này.');
  const warnings = [];
  rows.sort((a, b) => b - a).forEach(row => {
    const rowValues = sheet.getRange(row, 1, 1, PAYMENT_HEADERS_.length).getValues()[0];
    warnings.push(...trashPaymentReceiptFiles_(rowValues[7], rowValues[12]));
    sheet.deleteRow(row);
  });
  return {
    status: 'success',
    deletedCount: rows.length,
    warning: warnings.length ? `Đã xóa lịch sử nhưng không đưa được ảnh vào thùng rác: ${warnings.join('; ')}` : ''
  };
}

function getPaymentStudents_(actor, includeInactive = false) {
  const studentsById = new Map();
  const sources = [{ name: TAB.STUDENTS, classTypeColumn: 14, active: true }];
  if (includeInactive) {
    sources.push({ name: TAB.INACTIVE, classTypeColumn: 15, active: false });
  }
  sources.forEach(source => {
    const sheet = requireSheet_(source.name);
    if (sheet.getLastRow() < 2) return;

    const classTypeColumn = findStudentClassTypeColumn_(sheet, source.classTypeColumn) || source.classTypeColumn;
    sheet.getDataRange().getValues().slice(1).forEach(row => {
      const id = String(row[0] || '').trim();
      if (!id) return;
      const assistants = splitAssistants(row[12] || '');
      if (actor.role === 'teacher' && assistants.indexOf(actor.name) === -1) return;
      const classFields = getStudentClassFields_(row[4], row[classTypeColumn - 1]);
      const existing = studentsById.get(id);
      if (existing && !source.active) return;
      studentsById.set(id, {
        id,
        name: String(row[1] || ''),
        level: classFields.level,
        classType: classFields.classType,
        avatar: String(row[11] || ''),
        assistants
      });
    });
  });
  return Array.from(studentsById.values());
}

function getPayments_(actor) {
  if (!actor || !['director', 'manager', 'teacher'].includes(actor.role)) {
    throw new Error('Bạn không có quyền xem lịch sử thanh toán.');
  }
  const students = getPaymentStudents_(actor);
  const studentsById = new Map(students.map(student => [student.id, student]));
  const sheet = requireSheet_(TAB.PAYMENTS);
  const values = sheet.getLastRow() < 2
    ? []
    : sheet.getRange(2, 1, sheet.getLastRow() - 1, PAYMENT_HEADERS_.length).getValues();
  const payments = [];

  values.forEach((row, index) => {
    const studentId = String(row[1] || '').trim();
    const student = studentsById.get(studentId);
    if (!student) return;
    payments.push({
      rowNumber: index + 2,
      paidAt: paymentDateIso_(row[0]),
      studentId,
      studentName: String(row[2] || student.name),
      assistantName: student.assistants.join(', '),
      academicLevel: String(row[4] || ''),
      classType: String(row[5] || ''),
      paymentMethod: String(row[6] || ''),
      receiptUrl: String(row[7] || ''),
      recordedBy: String(row[8] || ''),
      note: String(row[9] || ''),
      coveredMonths: paymentCoveredMonths_(row[10], row[0]),
      isLegacy: String(row[11] || '').toLowerCase() === 'true'
    });
  });
  return { status: 'success', students, payments };
}

function getPaymentReceipt_(actor, studentId, receiptUrl, imageType) {
  const ownerId = String(studentId || '').trim();
  const receiptLink = String(receiptUrl || '').trim();
  const requestedImageType = String(imageType || 'original');
  if (!['original', 'thumbnail'].includes(requestedImageType)) {
    throw new Error('Loại ảnh biên nhận không hợp lệ.');
  }
  if (!actor || !['director', 'manager', 'teacher'].includes(actor.role)
    || !getPaymentStudents_(actor, true).some(student => student.id === ownerId)) {
    throw new Error('Bạn không có quyền xem biên nhận của học viên này.');
  }
  const sheet = requireSheet_(TAB.PAYMENTS);
  if (sheet.getLastRow() < 2) throw new Error('Không tìm thấy giao dịch thanh toán.');
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, PAYMENT_HEADERS_.length).getValues();
  const paymentRecord = values.find(row =>
    String(row[1] || '').trim() === ownerId && String(row[7] || '').trim() === receiptLink
  );
  const fileId = paymentReceiptFileId_(receiptLink);
  if (!paymentRecord || !fileId) throw new Error('Không tìm thấy biên nhận thanh toán.');

  let file = getPaymentReceiptFile_(receiptLink);
  let isThumbnail = false;
  if (requestedImageType === 'thumbnail' && String(paymentRecord[12] || '').trim()) {
    const thumbnailUrl = String(paymentRecord[12] || '').trim();
    const thumbnailFile = getPaymentReceiptFile_(thumbnailUrl);
    if (thumbnailFile.getDescription() !== `TVG_PAYMENT_RECEIPT_THUMBNAIL:${fileId}`
      || !ALLOWED_AVATAR_TYPES.includes(thumbnailFile.getMimeType())) {
      throw new Error('Ảnh xem trước không hợp lệ.');
    }
    file = thumbnailFile;
    isThumbnail = true;
  }
  if (!ALLOWED_AVATAR_TYPES.includes(file.getMimeType())) {
    throw new Error('Biên nhận không hợp lệ.');
  }
  const base64 = Utilities.base64Encode(file.getBlob().getBytes());
  return {
    status: 'success',
    dataUrl: `data:${file.getMimeType()};base64,${base64}`,
    isThumbnail
  };
}

function processPayment(studentId, packageSessions, expectedCompletedCount, paymentDetails, actor) {
  const shiftCount = Number(packageSessions);
  if (![12, 24, 36].includes(shiftCount)) {
    return { status: 'error', message: 'Gói học không hợp lệ' };
  }

  const ss = getSpreadsheet();
  const studentSheet = requireSheet_(TAB.STUDENTS);
  const attendanceSheet = requireSheet_(TAB.ATTENDANCE);
  const studentRow = findRowById(studentSheet, studentId);

  if (!studentRow) {
    return { status: 'error', message: 'Không tìm thấy học viên' };
  }
  let paymentRecord = null;
  let paymentSheet = null;
  if (paymentDetails) {
    try {
      paymentRecord = validatePaymentDetails_(studentId, studentSheet, studentRow, paymentDetails, actor);
      paymentSheet = requireSheet_(TAB.PAYMENTS);
    } catch (error) {
      return { status: 'error', message: error.message || String(error) };
    }
  }

  const attendanceValues = attendanceSheet.getDataRange().getValues();
  let attendanceRow = null;
  for (let i = 1; i < attendanceValues.length; i++) {
    if (String(attendanceValues[i][0]).trim() === String(studentId).trim()) {
      attendanceRow = i + 1;
      break;
    }
  }

  if (!attendanceRow) {
    return { status: 'error', message: 'Không tìm thấy dữ liệu điểm danh của học viên' };
  }

  const currentSessionValues = attendanceSheet
    .getRange(attendanceRow, 4, 1, 40)
    .getValues()[0];
  const currentSessions = currentSessionValues.map(value =>
    value instanceof Date ? formatDate(value) : String(value || '')
  );
  const properties = PropertiesService.getScriptProperties();
  const propertyKey = paymentSessionStatePropertyKey_(studentId);
  const previousPaymentStateValue = properties.getProperty(propertyKey);
  let previousPaymentState = null;
  if (previousPaymentStateValue) {
    try {
      previousPaymentState = JSON.parse(previousPaymentStateValue);
    } catch (error) {
      previousPaymentState = { fingerprint: previousPaymentStateValue };
    }
  }
  const currentFingerprint = paymentSessionStateFingerprint_(currentSessions);
  const currentCompletedCount = currentSessions
    .filter(value => parseSessionEntry_(value).date)
    .length;
  if (expectedCompletedCount !== undefined && expectedCompletedCount !== null) {
    const expectedCount = Number(expectedCompletedCount);
    if (!Number.isInteger(expectedCount) || expectedCount < 0) {
      return { status: 'error', message: 'Số buổi hiện tại không hợp lệ.' };
    }
    if (expectedCount !== currentCompletedCount) {
      return {
        status: 'error',
        code: 'PAYMENT_DATA_STALE',
        message: 'Dữ liệu học viên đã thay đổi trên thiết bị khác.'
      };
    }
  }
  if (previousPaymentState && (
    previousPaymentState.fingerprint === currentFingerprint
    || (Number.isInteger(Number(previousPaymentState.completedCount))
      && currentCompletedCount <= Number(previousPaymentState.completedCount))
  )) {
    return {
      status: 'error',
      code: 'PAYMENT_ALREADY_APPLIED',
      message: 'Gói học đã được gia hạn với dữ liệu này. Đang tải lại dữ liệu mới nhất.'
    };
  }

  const newSessions = currentSessions.slice(shiftCount)
    .concat(Array(shiftCount).fill(''));
  const previousFeeStatus = studentSheet.getRange(studentRow, 10).getValue();
  const previousPaymentRow = paymentSheet ? paymentSheet.getLastRow() + 1 : 0;
  const nextPaymentState = JSON.stringify({
    fingerprint: paymentSessionStateFingerprint_(newSessions),
    completedCount: newSessions.filter(value => parseSessionEntry_(value).date).length
  });
  try {
    attendanceSheet.getRange(attendanceRow, 4, 1, 40).setValues([newSessions]);
    studentSheet.getRange(studentRow, 10).setValue('Đã đóng');
    properties.setProperty(propertyKey, nextPaymentState);
    if (paymentRecord) {
      paymentSheet.getRange(previousPaymentRow, 1, 1, PAYMENT_HEADERS_.length).setValues([[
        paymentRecord.paidDate,
        paymentRecord.studentId,
        paymentRecord.studentName,
        paymentRecord.assistantName,
        paymentRecord.academicLevel,
        paymentRecord.classType,
        paymentRecord.paymentMethod,
        paymentRecord.receiptUrl,
        paymentRecord.recordedBy,
        paymentRecord.note,
        paymentCoveredMonths_('', paymentRecord.paidDate).join(','),
        false,
        paymentRecord.receiptThumbnailUrl || ''
      ]]);
      paymentSheet.getRange(previousPaymentRow, 1).setNumberFormat('dd/MM');
    }
  } catch (error) {
    const rollbackErrors = [];
    if (paymentSheet) {
      try {
        const row = paymentSheet.getRange(previousPaymentRow, 1, 1, PAYMENT_HEADERS_.length).getValues()[0];
        if (String(row[1] || '') === String(studentId)
          && String(row[7] || '') === String(paymentRecord.receiptUrl)) {
          paymentSheet.deleteRow(previousPaymentRow);
        }
      } catch (rollbackError) {
        rollbackErrors.push(`lịch sử thanh toán: ${rollbackError.message || rollbackError}`);
      }
    }
    try {
      attendanceSheet.getRange(attendanceRow, 4, 1, 40).setValues([currentSessionValues]);
    } catch (rollbackError) {
      rollbackErrors.push(`điểm danh: ${rollbackError.message || rollbackError}`);
    }
    try {
      studentSheet.getRange(studentRow, 10).setValue(previousFeeStatus);
    } catch (rollbackError) {
      rollbackErrors.push(`học phí: ${rollbackError.message || rollbackError}`);
    }
    try {
      if (previousPaymentStateValue) {
        properties.setProperty(propertyKey, previousPaymentStateValue);
      }
      else properties.deleteProperty(propertyKey);
    } catch (rollbackError) {
      rollbackErrors.push(`dấu gia hạn: ${rollbackError.message || rollbackError}`);
    }
    if (rollbackErrors.length) {
      throw new Error(
        `Không thể hoàn tất gia hạn (${error.message || error}) và có lỗi khi khôi phục ${rollbackErrors.join('; ')}.`
      );
    }
    throw error;
  }

  return {
    status: 'success',
    message: 'Đã thanh toán và gia hạn học viên',
    sessions: newSessions,
    feeStatus: 'Đã đóng'
  };
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
