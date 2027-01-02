// ================= CONFIG & GLOBALS =================
    const GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwbOVn_AqN7fD20VQHHrMdv-beylyqk3rTZv4M6Fmn4skJHLyAbSvl941SZb7gpOL1H/exec';
    const OPTIONAL_LIBRARY_URLS = {
      html2canvas: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
      jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
      xlsx: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
    };
    const optionalLibraryPromises = new Map();
    const modalReturnFocus = new WeakMap();
    let openModalStack = [];
    let modalObserver = null;
    let weeklyMakeupStudentGroups = new Map();
    
    let defaultLevelOptions = ['Little Fox L1', 'Little Fox L2', 'Summer', 'Lớp kèm', 'Advance', 'IELTS'];
    const CLASS_TYPE_OPTIONS = ['Combo', 'Thường', 'Full'];
    let customLevelsList = [];

    const STORAGE_KEYS = {
      STUDENTS: 'TV_GLOBAL_STUDENTS_DATA',
      TEACHERS: 'TV_GLOBAL_TEACHERS_DATA',
      INACTIVE: 'TV_GLOBAL_INACTIVE_STUDENTS',
      LEVELS: 'TV_GLOBAL_CUSTOM_LEVELS'
    };
    const DATA_CACHE_DB_NAME = 'thien-vy-global-data';
    const DATA_CACHE_STORE_NAME = 'snapshots';
    const DATA_CACHE_DB_VERSION = 1;
    const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='32' fill='%23f1f5f9'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%2394a3b8'/%3E%3Cpath d='M10 58c2-12 10-18 22-18s20 6 22 18' fill='%2394a3b8'/%3E%3C/svg%3E";

    const UI_ICON_CLASSES = {
      alert: 'triangle-exclamation',
      announcement: 'bullhorn',
      payment: 'credit-card',
      clipboard: 'clipboard-list',
      report: 'calendar-check',
      image: 'image',
      file: 'file-lines',
      add: 'plus',
      edit: 'pen-to-square',
      key: 'key',
      chart: 'chart-line',
      folder: 'folder-open',
      check: 'check',
      calendar: 'calendar-days',
      door: 'right-from-bracket',
      users: 'users',
      siren: 'bell',
      search: 'magnifying-glass',
      refresh: 'arrows-rotate',
      note: 'note-sticky',
      camera: 'camera',
      user: 'user',
      book: 'book-open',
      warning: 'triangle-exclamation',
      spinner: 'spinner',
      error: 'circle-xmark',
      lightning: 'bolt',
      gear: 'gear',
      trash: 'trash',
      restore: 'arrow-rotate-left',
      home: 'house',
      graduation: 'graduation-cap',
      student: 'user-graduate',
      attendance: 'clipboard-user',
      deadline: 'hourglass-half',
      star: 'star',
      download: 'download',
      filter: 'sliders',
      close: 'xmark',
      back: 'arrow-left',
      forward: 'arrow-right',
      save: 'floppy-disk',
      send: 'paper-plane',
      shield: 'shield-halved',
      sparkle: 'wand-magic-sparkles',
      info: 'circle-info',
      phone: 'phone',
      mail: 'envelope',
      lock: 'lock',
      unlock: 'lock-open',
      clock: 'clock',
      history: 'clock-rotate-left',
      external: 'arrow-up-right-from-square',
      login: 'right-to-bracket',
      upload: 'cloud-arrow-up',
      calendarCheck: 'calendar-check',
      calendarPlus: 'calendar-plus',
      clipboardCheck: 'clipboard-check',
      downloadFile: 'file-arrow-down'
    };
    const UI_EMOJI_ICONS = {
      '⚠️': 'alert', '📢': 'announcement', '💰': 'payment', '📋': 'clipboard',
      '🎴': 'report', '🖼️': 'image', '📄': 'file', '➕': 'add', '✏️': 'edit',
      '🔑': 'key', '📊': 'chart', '📁': 'folder', '✅': 'check', '📅': 'calendar',
      '🚪': 'door', '👥': 'users', '🚨': 'siren', '🔍': 'search', '🔄': 'refresh',
      '📝': 'note', '📷': 'camera', '👤': 'user', '📚': 'book', '📈': 'chart',
      '📌': 'clipboard', '➔': 'restore', '⚙': 'gear',
      '⚡': 'lightning', '⏳': 'spinner', '❌': 'error', '🟢': 'check', '🔴': 'alert',
      '🎓': 'graduation', '🎒': 'student', '🧑‍🎓': 'student', '🗓️': 'calendar',
      '🕒': 'clock', '⏰': 'deadline', '⭐': 'star', '⬇️': 'download',
      '🏠': 'home', '🔒': 'lock', '🔓': 'unlock', '📨': 'send', '📩': 'mail',
      '☎️': 'phone', '📞': 'phone', '🛡️': 'shield', '✨': 'sparkle',
      'ℹ️': 'info', '↩️': 'back', '➡️': 'forward', '❎': 'close',
      '☑️': 'check', '✔️': 'check', '✓': 'check', '×': 'close'
    };

    function renderUiIcon(name, extraClass = '') {
      const iconClass = UI_ICON_CLASSES[name];
      if (!iconClass) return '';
      return `<i class="ui-icon ui-icon--${name} fa-solid fa-${iconClass} ${extraClass}" aria-hidden="true"></i>`;
    }

    function loadOptionalLibrary(name) {
      const url = OPTIONAL_LIBRARY_URLS[name];
      if (!url) return Promise.reject(new Error(`Thư viện không được hỗ trợ: ${name}`));

      const isLoaded = name === 'html2canvas'
        ? typeof window.html2canvas === 'function'
        : name === 'jspdf'
          ? typeof window.jspdf?.jsPDF === 'function'
          : typeof window.XLSX?.utils?.json_to_sheet === 'function';
      if (isLoaded) return Promise.resolve();

      if (!optionalLibraryPromises.has(name)) {
        const promise = new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = url;
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => {
            script.remove();
            optionalLibraryPromises.delete(name);
            reject(new Error(`Không tải được thư viện ${name}. Kiểm tra kết nối mạng rồi thử lại.`));
          };
          document.head.appendChild(script);
        });
        optionalLibraryPromises.set(name, promise);
      }

      return optionalLibraryPromises.get(name);
    }

    function labelFormControls(root = document) {
      const controls = [];
      if (root.matches?.('input, select, textarea')) controls.push(root);
      controls.push(...root.querySelectorAll('input, select, textarea'));

      controls.forEach(control => {
        if (control.type === 'hidden' || control.labels?.length || control.hasAttribute('aria-label') || control.hasAttribute('aria-labelledby')) return;

        let label = control.closest('label');
        if (!label) {
          let ancestor = control.parentElement;
          for (let depth = 0; ancestor && depth < 4; depth++, ancestor = ancestor.parentElement) {
            const labels = ancestor.querySelectorAll('label');
            if (labels.length === 1 && labels[0].control !== control) {
              label = labels[0];
              break;
            }
          }
        }

        if (label) {
          if (!control.id) control.id = `accessible-control-${Math.random().toString(36).slice(2, 10)}`;
          if (!label.id) label.id = `${control.id}-label`;
          label.htmlFor = control.id;
          return;
        }

        const descriptiveText = control.getAttribute('placeholder')
          || control.getAttribute('title')
          || control.getAttribute('name')
          || control.id.replace(/[_-]+/g, ' ').trim();
        if (descriptiveText) control.setAttribute('aria-label', descriptiveText);
      });
    }

    function labelIconOnlyButtons(root = document) {
      const buttons = [];
      if (root.matches?.('button')) buttons.push(root);
      buttons.push(...root.querySelectorAll('button'));
      buttons.forEach(button => {
        if (button.hasAttribute('aria-label') || button.hasAttribute('aria-labelledby') || button.title.trim()) return;
        if (['×', '✕', '✖'].includes(button.textContent.trim())) {
          button.setAttribute('aria-label', 'Đóng');
        }
      });
    }

    function configureAccessibleDialog(dialog) {
      if (!dialog.id.startsWith('modal-')) return;
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-hidden', dialog.classList.contains('hidden') ? 'true' : 'false');

      const title = dialog.querySelector('h1, h2, h3, h4, [data-dialog-title]');
      if (title) {
        if (!title.id) title.id = `${dialog.id}-dialog-heading`;
        dialog.setAttribute('aria-labelledby', title.id);
      } else if (!dialog.hasAttribute('aria-label')) {
        dialog.setAttribute('aria-label', 'Hộp thoại');
      }

      const panel = dialog.firstElementChild;
      if (panel && !panel.hasAttribute('tabindex')) panel.tabIndex = -1;
    }

    function getDialogFocusableElements(dialog) {
      return [...dialog.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )].filter(element => element.getAttribute('aria-hidden') !== 'true' && element.getClientRects().length > 0);
    }

    function syncAccessibleDialogStack() {
      openModalStack = openModalStack.filter(dialog => dialog.isConnected && !dialog.classList.contains('hidden'));
      const topDialog = openModalStack[openModalStack.length - 1];
      document.querySelectorAll('div[id^="modal-"]').forEach(dialog => {
        dialog.setAttribute('aria-hidden', dialog === topDialog ? 'false' : 'true');
      });
    }

    function handleDialogVisibility(dialog) {
      configureAccessibleDialog(dialog);
      if (dialog.classList.contains('hidden')) {
        const wasOpen = openModalStack.includes(dialog);
        openModalStack = openModalStack.filter(item => item !== dialog);
        syncAccessibleDialogStack();
        if (!wasOpen) return;

        const topDialog = openModalStack[openModalStack.length - 1];
        const returnTarget = modalReturnFocus.get(dialog);
        const target = topDialog && returnTarget?.isConnected && topDialog.contains(returnTarget)
          ? returnTarget
          : topDialog
            ? getDialogFocusableElements(topDialog)[0] || topDialog.firstElementChild
            : returnTarget;
        if (target && !target.closest('[aria-hidden="true"]')) target.focus({ preventScroll: true });
        return;
      }

      if (openModalStack.includes(dialog)) return;
      modalReturnFocus.set(dialog, document.activeElement instanceof HTMLElement ? document.activeElement : null);
      openModalStack.push(dialog);
      syncAccessibleDialogStack();
      const firstFocusable = getDialogFocusableElements(dialog)[0] || dialog.firstElementChild;
      firstFocusable?.focus({ preventScroll: true });
    }

    function handleAccessibleDialogKeydown(event) {
      const dialog = openModalStack[openModalStack.length - 1];
      if (!dialog) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal(dialog.id);
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getDialogFocusableElements(dialog);
      if (!focusable.length) {
        event.preventDefault();
        dialog.firstElementChild?.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    function initializeAccessibility() {
      document.querySelectorAll('div[id^="modal-"]').forEach(configureAccessibleDialog);
      labelFormControls();
      labelIconOnlyButtons();
      document.addEventListener('keydown', handleAccessibleDialogKeydown);

      modalObserver = new MutationObserver(mutations => {
        mutations.forEach(mutation => {
          if (mutation.type === 'attributes') {
            handleDialogVisibility(mutation.target);
            return;
          }
          mutation.addedNodes.forEach(node => {
            if (!(node instanceof Element)) return;
            if (node.matches('div[id^="modal-"]')) configureAccessibleDialog(node);
            node.querySelectorAll?.('div[id^="modal-"]').forEach(configureAccessibleDialog);
            labelFormControls(node);
            labelIconOnlyButtons(node);
          });
        });
      });
      modalObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true,
        subtree: true
      });
    }

    function upgradeUiEmojis(root = document) {
      if (!root?.querySelectorAll) return;
      const emojiKeys = Object.keys(UI_EMOJI_ICONS).sort((a, b) => b.length - a.length);
      const targets = [];
      const uiTextSelectors = 'button, a, h1, h2, h3, h4, h5, h6, label, span, p, #login-error-msg, #user-info-text, [role="alert"], div.text-3xl, div.text-lg.font-bold';
      if (root.matches?.(uiTextSelectors)) targets.push(root);
      targets.push(...root.querySelectorAll(uiTextSelectors));

      targets.forEach(element => {
        [...element.childNodes].forEach(node => {
          if (node.nodeType !== Node.TEXT_NODE) return;
          const value = node.nodeValue || '';
          const leadingWhitespace = value.match(/^\s*/)?.[0] || '';
          const remainingText = value.slice(leadingWhitespace.length);
          const emoji = emojiKeys.find(key => remainingText.startsWith(key));
          if (!emoji) return;

          const icon = document.createElement('span');
          icon.className = `ui-icon-wrap ui-icon-wrap--${UI_EMOJI_ICONS[emoji]}`;
          icon.setAttribute('aria-hidden', 'true');
          icon.innerHTML = renderUiIcon(UI_EMOJI_ICONS[emoji]);
          element.insertBefore(icon, node);
          node.nodeValue = `${leadingWhitespace}${remainingText.slice(emoji.length).replace(/^\s+/, '')}`;
        });
      });

      [...root.querySelectorAll('span')].forEach(element => {
        if (element.closest('table, script, style, .ui-icon-wrap')) return;
        const emoji = emojiKeys.find(key => element.textContent.trim() === key);
        if (!emoji) return;
        element.replaceChildren();
        element.insertAdjacentHTML('afterbegin', renderUiIcon(UI_EMOJI_ICONS[emoji], 'ui-icon--large'));
      });

      const iconById = {
        'btn-confirm-payment': 'payment',
        'btn-save-student': 'save',
        'btn-save-teacher': 'add',
        'direct-avatar-input': 'upload'
      };
      root.querySelectorAll('button, a.button, a.action-button').forEach(element => {
        if (element.querySelector('.ui-icon, .ui-icon-wrap')) return;
        const label = element.textContent.trim().toLocaleLowerCase('vi');
        const action = element.getAttribute('onclick') || '';
        let icon = iconById[element.id] || '';
        if (!icon && /handleLoginSubmit/.test(action)) icon = 'login';
        if (!icon && /fetchDataFromGoogleSheet|loadTeacherTrackerTasks/.test(action)) icon = 'refresh';
        if (!icon && /export|downloadReportCard/.test(action)) icon = 'download';
        if (!icon && /openAdd|addTeacher|addStudent/.test(action)) icon = 'add';
        if (!icon && /openEdit|handleEdit/.test(action)) icon = 'edit';
        if (!icon && /delete|remove|dừng|xóa/.test(action)) icon = 'trash';
        if (!icon && /markTeacherAttendance/.test(action)) icon = 'attendance';
        if (!icon && /showPage/.test(action)) icon = 'forward';
        if (!icon && /đăng nhập/.test(label)) icon = 'login';
        if (!icon && /tải lên|chọn ảnh|đổi ảnh/.test(label)) icon = 'upload';
        if (!icon && /làm mới|tải lại|thử lại/.test(label)) icon = 'refresh';
        if (!icon && /xuất|tải ảnh|tải file|excel|pdf/.test(label)) icon = 'download';
        if (!icon && /thêm|tạo mới|giao nhiệm vụ/.test(label)) icon = 'add';
        if (!icon && /chỉnh sửa|cập nhật thông tin|sửa/.test(label)) icon = 'edit';
        if (!icon && /xóa|dừng học|xóa ảnh/.test(label)) icon = 'trash';
        if (!icon && /thanh toán|gia hạn|học phí/.test(label)) icon = 'payment';
        if (!icon && /điểm danh/.test(label)) icon = /đã|hoàn thành|hôm nay/.test(label) ? 'check' : 'calendarCheck';
        if (!icon && /báo cáo|thống kê/.test(label)) icon = 'chart';
        if (!icon && /chi tiết|phân công/.test(label)) icon = 'clipboard';
        if (!icon && /đổi mật khẩu/.test(label)) icon = 'key';
        if (!icon && /hồ sơ/.test(label)) icon = 'folder';
        if (!icon && /thông báo/.test(label)) icon = 'announcement';
        if (!icon && /lưu|xác nhận|đã hiểu|hoàn thành/.test(label)) icon = /lưu/.test(label) ? 'save' : 'check';
        if (!icon && /đóng|hủy|×/.test(label)) icon = 'close';
        if (!icon && /quay lại|về trang/.test(label)) icon = 'back';
        if (!icon) return;
        element.classList.add('ui-icon-button');
        element.insertAdjacentHTML('afterbegin', `<span class="ui-button-icon">${renderUiIcon(icon)}</span>`);
      });
    }

    function getAvatarDisplayUrl(value) {
      const avatarUrl = String(value || '').trim();
      if (!avatarUrl) return DEFAULT_AVATAR;

      try {
        const parsedUrl = new URL(avatarUrl, window.location.href);
        if (parsedUrl.hostname === 'drive.google.com') {
          const fileId = parsedUrl.pathname.match(/\/file\/d\/([^/]+)/)?.[1]
            || parsedUrl.searchParams.get('id');
          if (fileId) {
            return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w256`;
          }
        }
      } catch (error) {
        console.warn('URL avatar không hợp lệ:', error);
        return DEFAULT_AVATAR;
      }

      return avatarUrl;
    }

    function setAvatarImage(image, value) {
      image.onerror = () => handleAvatarImageError(image);
      image.src = getAvatarDisplayUrl(value);
    }

    function handleAvatarImageError(image) {
      image.onerror = null;
      image.src = DEFAULT_AVATAR;
    }

    let assistantTeachers = [], currentUserRole = null, currentUserName = '', trackerManagerName = '', trackerManagerLoaded = false;
    let loginTeacherOptionsLoading = false;
    let loginTeacherOptionsError = '';
    let teacherTrackerTasks = [];
    let teacherProgressReportTaskId = '';
    let studentsData = [], inactiveStudentsData = [];
    let editingInactiveStudentIndex = -1;
    let currentReportStudent = null;
    let activeSessionEditor = null;
    let birthdayNotificationShown = false;
    let studentDataLoadComplete = false;
    let studentDataLoadSucceeded = false;
    let teacherLoginSummaryPending = false;
    let teacherLoginSummaryTrackerReady = false;
    let teacherTrackerLoadSucceeded = false;
    let scheduleCache = null;
    let scheduleCachePromise = null;
    let scheduleCacheRequestId = 0;
    let activePaymentStudentId = '';
    let activePaymentReceiptUrl = '';
    let activePaymentReceiptThumbnailUrl = '';
    let activePaymentObjectUrl = '';
    let activePaymentUploadSequence = 0;
    let paymentDetailsRequestSequence = 0;
    let paymentHistoryData = [], paymentStudentsData = [];
    let selectedPaymentYear = '';
    const PAYMENT_RECEIPT_THUMBNAIL_CACHE_LIMIT = 24;
    const paymentReceiptThumbnailCache = new Map();
    const SCHEDULE_CACHE_STORAGE_KEY = 'TV_GLOBAL_SCHEDULE_CACHE';
    const SCHEDULE_CACHE_TTL_MS = 60 * 1000;
    let activeScheduleStudent = null;
    let activeScheduleEvent = null;
    let activeScheduleSeries = null;
    let activeWeeklyScheduleClassKey = '';
    let weeklyScheduleClassTrigger = null;
    let directorWeekStart = new Date();
    let weeklyScheduleSelectedDayOffset = null;
    const NOTIFICATION_HISTORY_KEY = 'TV_GLOBAL_NOTIFICATION_HISTORY';
    const NOTIFICATION_HISTORY_READ_KEY = 'TV_GLOBAL_NOTIFICATION_HISTORY_READ';
    const NOTIFICATION_HISTORY_DAY_KEY = 'TV_GLOBAL_NOTIFICATION_HISTORY_DAY';
    const NOTIFICATION_HISTORY_LIMIT = 30;
    const attendanceSavingStudentIds = new Set();
    const levelSavingStudentIds = new Set();
    const assistantSavingStudentIds = new Set();
    const classTypeSavingStudentIds = new Set();
    let activeStudentViewRefreshScheduled = false;
    let pendingStudentMutationCount = 0;
    let pendingStudentMutationWaiters = [];
    const inFlightApiCalls = new Map();
    let localProxyUnavailableUntil = 0;
    const DATA_REFRESH_DEBOUNCE_MS = 1000;
    const DATA_REFRESH_MIN_INTERVAL_MS = 15000;
    let dataRefreshTimer = null;
    let dataRefreshVersion = 0;
    let dataFetchedMutationVersion = 0;
    let lastDataRefreshAt = 0;
    let dataFetchPromise = null;
    let dataFetchToken = null;

    let profileCurrentPage = 1, masterCurrentPage = 1;
    let masterFilterTimer = null;
    const PAGE_SIZE = 12;
    const MASTER_PAGE_SIZE = 50;
    const MASTER_MOBILE_PAGE_SIZE = 10;
    let masterMobileLayout = window.matchMedia('(max-width: 1100px)').matches;

    window.addEventListener('resize', () => {
      const nextMobileLayout = window.matchMedia('(max-width: 1100px)').matches;
      if (nextMobileLayout === masterMobileLayout) return;
      masterMobileLayout = nextMobileLayout;
      masterCurrentPage = 1;
      renderMasterPage();
    });

    // Toast thông báo Auto-sync
    function currentLocalDayKey() {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    function resetNotificationHistoryForToday() {
      const today = currentLocalDayKey();
      if (localStorage.getItem(NOTIFICATION_HISTORY_DAY_KEY) === today) return;
      localStorage.setItem(NOTIFICATION_HISTORY_DAY_KEY, today);
      localStorage.removeItem(NOTIFICATION_HISTORY_KEY);
      localStorage.removeItem(NOTIFICATION_HISTORY_READ_KEY);
    }

    function getNotificationHistory() {
      try {
        resetNotificationHistoryForToday();
        const history = JSON.parse(localStorage.getItem(NOTIFICATION_HISTORY_KEY) || '[]');
        return Array.isArray(history) ? history : [];
      } catch (error) {
        console.error('Không đọc được lịch sử thông báo:', error);
        return [];
      }
    }

    function updateNotificationButton() {
      const button = document.getElementById('notification-center-button');
      const badge = document.getElementById('notification-center-count');
      if (!button || !badge) return;

      try {
        const history = getNotificationHistory();
        const readAt = Number(localStorage.getItem(NOTIFICATION_HISTORY_READ_KEY) || 0);
        const unreadCount = history.filter(item => item.createdAt > readAt).length;
        badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
        badge.hidden = unreadCount === 0;
        badge.style.display = unreadCount === 0 ? 'none' : 'inline-flex';
        button.setAttribute('aria-label', unreadCount
          ? `Thông báo, ${unreadCount} mục chưa xem`
          : 'Thông báo');
      } catch (error) {
        console.error('Không cập nhật được huy hiệu thông báo:', error);
      }
    }

    function recordAppNotification(title, message, type = 'success') {
      const cleanMessage = String(message || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 500);
      if (!cleanMessage) return;

      try {
        const history = getNotificationHistory().filter(item => (
          item && Number.isFinite(item.createdAt)
        ));
        history.unshift({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          title: String(title || 'Thông báo').slice(0, 80),
          message: cleanMessage,
          type,
          createdAt: Date.now()
        });
        localStorage.setItem(
          NOTIFICATION_HISTORY_KEY,
          JSON.stringify(history.slice(0, NOTIFICATION_HISTORY_LIMIT))
        );
        updateNotificationButton();
      } catch (error) {
        console.error('Không lưu được lịch sử thông báo:', error);
      }
    }

    function renderNotificationHistory() {
      const list = document.getElementById('notification-center-list');
      if (!list) return;
      list.replaceChildren();

      const history = getNotificationHistory();
      if (!history.length) {
        const emptyState = document.createElement('li');
        emptyState.className = 'notification-center-empty';
        emptyState.textContent = 'Chưa có thông báo nào.';
        list.append(emptyState);
        return;
      }

      history.forEach(item => {
        const entry = document.createElement('li');
        entry.className = 'notification-center-item';

        const heading = document.createElement('div');
        heading.className = 'notification-center-item-heading';
        const title = document.createElement('strong');
        title.textContent = item.title || 'Thông báo';
        const timestamp = document.createElement('time');
        const date = new Date(item.createdAt);
        timestamp.dateTime = date.toISOString();
        timestamp.textContent = `${formatDisplayDate(date)} ${date.toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit'
        })}`;
        heading.append(title, timestamp);

        const message = document.createElement('p');
        message.textContent = item.message || '';
        entry.append(heading, message);
        list.append(entry);
      });
    }

    function initializeNotificationCenter() {
      const headerContent = document.querySelector('#app-container header > div > div:first-child');
      if (!headerContent || document.getElementById('notification-center-button')) return;

      const button = document.createElement('button');
      button.id = 'notification-center-button';
      button.type = 'button';
      button.className = 'notification-center-button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
      button.innerHTML = `${renderUiIcon('announcement')}<span>Thông báo</span><span id="notification-center-count" class="notification-center-count" hidden></span>`;

      const dialog = document.createElement('dialog');
      dialog.id = 'notification-center-dialog';
      dialog.className = 'notification-center-dialog';
      dialog.setAttribute('aria-labelledby', 'notification-center-title');
      dialog.innerHTML = `
        <div class="notification-center-header">
          <div>
            <p class="notification-center-eyebrow">HÔM NAY</p>
            <h2 id="notification-center-title">Thông báo trong ngày</h2>
          </div>
          <button type="button" class="notification-center-close" aria-label="Đóng">&times;</button>
        </div>
        <ul id="notification-center-list" class="notification-center-list"></ul>
      `;

      const closeButton = dialog.querySelector('.notification-center-close');
      closeButton.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
      });
      dialog.addEventListener('close', () => button.setAttribute('aria-expanded', 'false'));
      button.addEventListener('click', () => {
        renderNotificationHistory();
        try {
          localStorage.setItem(NOTIFICATION_HISTORY_READ_KEY, String(Date.now()));
        } catch (error) {
          console.error('Không cập nhật được trạng thái đã xem thông báo:', error);
        }
        updateNotificationButton();
        button.setAttribute('aria-expanded', 'true');
        dialog.showModal();
      });

      const mobileActions = headerContent.querySelector('.sm\\:hidden');
      const desktopActions = headerContent.nextElementSibling;
      const notificationActionMedia = window.matchMedia('(min-width: 640px)');
      const placeNotificationButton = () => {
        const target = notificationActionMedia.matches ? desktopActions : mobileActions;
        if (target && button.parentElement !== target) target.append(button);
      };
      placeNotificationButton();
      notificationActionMedia.addEventListener('change', placeNotificationButton);
      document.body.append(dialog);
      updateNotificationButton();
    }

    function showToast(message, type = 'success', notificationTitle) {
      const container = document.getElementById('toast-container');
      if (!container) return;

      recordAppNotification(notificationTitle || (type === 'success' ? 'Thông báo' : 'Có lỗi xảy ra'), message, type);
      
      const toast = document.createElement('div');
      const bgClass = type === 'success' ? 'bg-slate-900 border-emerald-500 text-white' : 'bg-red-900 border-red-500 text-white';
      const icon = type === 'success' ? renderUiIcon('lightning') : renderUiIcon('alert');
      
      toast.className = `toast-anim flex items-center gap-2 px-4 py-2.5 rounded-xl border-l-4 shadow-xl text-xs font-semibold ${bgClass}`;
      const iconElement = document.createElement('span');
      iconElement.className = 'ui-icon-wrap';
      iconElement.innerHTML = icon;
      const messageElement = document.createElement('span');
      messageElement.textContent = message;
      toast.append(iconElement, messageElement);
      
      container.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s ease';
        setTimeout(() => toast.remove(), 300);
      }, 2500);
    }

    // Call GAS Backend
    function apiCall(action, payload = {}) {
      const request = { ...payload, action };
      const sessionToken = action === 'verifyLogin' || action === 'getLoginOptions'
        ? ''
        : payload.token || sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') || '';
      const key = JSON.stringify([request, sessionToken]);
      if (inFlightApiCalls.has(key)) return inFlightApiCalls.get(key);

      const pending = performApiRequest(request).finally(() => {
        if (inFlightApiCalls.get(key) === pending) inFlightApiCalls.delete(key);
      });
      inFlightApiCalls.set(key, pending);
      return pending;
    }

    async function performApiRequest(request) {
      const action = request.action;
      const token = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');
      if (action !== 'verifyLogin' && action !== 'getLoginOptions') {
        request = { ...request, token: request.token || token || '' };
      }
      if (!window.google?.script?.run) {
        const requestApi = async (url, isLocalProxy = false) => {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 30000);
          try {
            const response = await fetch(url, {
              method: 'POST',
              headers: {
                'Content-Type': isLocalProxy
                  ? 'application/json'
                  : 'text/plain;charset=utf-8'
              },
              body: JSON.stringify(request),
              signal: controller.signal,
              cache: 'no-store'
            });
            let result;
            try {
              result = await response.json();
            } catch {
              throw new Error(`Apps Script trả phản hồi không hợp lệ khi thực hiện "${action}".`);
            }
            if (!response.ok || result?.status === 'error') {
              throw new Error(result?.message || `Google Apps Script bị lỗi khi thực hiện "${action}".`);
            }
            return result;
          } catch (error) {
            if (error?.name === 'AbortError') {
              throw new Error(`Kết nối quá chậm khi thực hiện "${action}". Vui lòng thử lại.`);
            }
            throw error;
          } finally {
            clearTimeout(timeoutId);
          }
        };

        const proxyBase = window.location.protocol === 'http:' && Date.now() >= localProxyUnavailableUntil
          ? 'http://127.0.0.1:3002'
          : '';
        if (proxyBase) {
          try {
            return await requestApi(`${proxyBase}/api/google-script`, true);
          } catch (error) {
            if (!(error instanceof TypeError)) throw error;
            localProxyUnavailableUntil = Date.now() + 15000;
          }
        }

        try {
          return await requestApi(GOOGLE_APPS_SCRIPT_URL);
        } catch (error) {
          if (error instanceof TypeError) {
            throw new Error(
              `Không kết nối được Apps Script từ trang này khi thực hiện "${action}". `
              + 'Kiểm tra quyền deployment và kết nối mạng.'
            );
          }
          throw error;
        }
      }

      return new Promise((resolve, reject) => {
        google.script.run
          .withSuccessHandler(result => {
            try {
              const parsed = typeof result === 'string' ? JSON.parse(result) : result;
              if (parsed?.status === 'error') reject(new Error(parsed.message || 'Google Apps Script bị lỗi.'));
              else resolve(parsed);
            } catch {
              reject(new Error('Phản hồi từ Apps Script không hợp lệ.'));
            }
          })
          .withFailureHandler(error => reject(new Error(error?.message || 'Google Apps Script bị lỗi.')))
          .handleApiAction(request);
      });
    }

    // Tải dữ liệu từ Google Sheet
    async function fetchDataFromGoogleSheet(isManual = false) {
      const requestToken = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');
      if (!currentUserRole || !requestToken) return false;
      const loading = document.getElementById('loading-state');
      const refreshButton = document.getElementById('refresh-data-button');

      if (dataFetchPromise) {
        const pendingToken = dataFetchToken;
        const refreshed = await dataFetchPromise;
        if (pendingToken !== requestToken) return fetchDataFromGoogleSheet(isManual);
        if (isManual) {
          showToast(refreshed
            ? `Đã tải ${studentsData.length} học viên từ Google Sheet`
            : 'Không tải được dữ liệu mới nhất. Vui lòng thử lại.', refreshed ? 'success' : 'error');
        }
        return refreshed;
      }

      const showInitialLoading = !studentDataLoadSucceeded;
      if (loading && showInitialLoading) loading.classList.remove('hidden');
      setDataSyncStatus(
        showInitialLoading
          ? 'Đang tải dữ liệu mới từ Google Sheet...'
          : 'Đang cập nhật dữ liệu từ Google Sheet...'
      );
      if (refreshButton) {
        refreshButton.disabled = true;
        refreshButton.setAttribute('aria-busy', 'true');
      }

      dataFetchToken = requestToken;
      const requestMutationVersion = dataRefreshVersion;
      dataFetchPromise = (async () => {
        try {
          if (!studentDataLoadSucceeded) {
            const cachedSnapshot = await readDataCacheForCurrentUser();
            if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') !== requestToken || !currentUserRole) {
              return false;
            }
            if (cachedSnapshot && !studentDataLoadSucceeded) {
              applyDataSnapshot(cachedSnapshot.data);
              studentDataLoadSucceeded = true;
              if (loading) loading.classList.add('hidden');
              setDataSyncStatus(
                `Đang hiển thị dữ liệu đã lưu lúc ${new Date(cachedSnapshot.savedAt).toLocaleString('vi-VN')}; đang đồng bộ...`
              );
              refreshActiveStudentView();
            }
          }

          let responseMutationVersion = requestMutationVersion;
          let res = await apiCall('getData');
          if (pendingStudentMutationCount > 0 || dataRefreshVersion > requestMutationVersion) {
            if (pendingStudentMutationCount > 0) await waitForStudentMutations();
            if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') !== requestToken || !currentUserRole) {
              return false;
            }
            responseMutationVersion = dataRefreshVersion;
            res = await apiCall('getData');
          }

          if (!res || res.status !== 'success') {
            throw new Error(res?.message || 'Google Apps Script không trả về success');
          }
          if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') !== requestToken || !currentUserRole) {
            return false;
          }

          lastDataRefreshAt = Date.now();
          dataFetchedMutationVersion = responseMutationVersion;
          applyDataSnapshot(res);
          studentDataLoadSucceeded = true;
          saveAllDataToLocalStorage();
          setDataSyncStatus(`Đã đồng bộ dữ liệu lúc ${new Date().toLocaleTimeString('vi-VN')}.`);

          return true;
        } catch (err) {
          if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') !== requestToken) return false;
          console.error('Lỗi tải dữ liệu từ Google Sheet:', err);
          setDataSyncStatus(
            studentDataLoadSucceeded
              ? 'Đang dùng dữ liệu đã lưu trên thiết bị; chưa cập nhật được từ Google Sheet.'
              : 'Không thể tải dữ liệu từ Google Sheet.',
            true
          );

          if (isManual) {
            showToast(`Không tải được dữ liệu: ${err.message}`, 'error');
          }
          return false;
        } finally {
          if (loading && showInitialLoading) loading.classList.add('hidden');
          if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.removeAttribute('aria-busy');
          }
          if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') === requestToken) {
            studentDataLoadComplete = true;
            maybeShowTeacherLoginSummary();
            if (!isManual && currentUserRole) showUpcomingBirthdays();
          }
          if (dataFetchToken === requestToken) {
            dataFetchPromise = null;
            dataFetchToken = null;
          }
        }
      })();

      const refreshed = await dataFetchPromise;
      if (isManual && refreshed) {
        showToast(`Đã tải ${studentsData.length} học viên từ Google Sheet`);
      }
      return refreshed;
    }

    function setDataSyncStatus(message, isError = false) {
      const status = document.getElementById('data-sync-status');
      if (!status) return;
      status.textContent = message;
      status.className = `w-full text-right text-[10px] ${isError ? 'text-red-700' : 'text-slate-500'}`;
    }

    function applyDataSnapshot(snapshot) {
      const previousData = JSON.stringify([
        studentsData,
        inactiveStudentsData,
        assistantTeachers,
        customLevelsList,
        trackerManagerName
      ]);
      const students = Array.isArray(snapshot.students)
        ? snapshot.students
        : Array.isArray(snapshot.data)
          ? snapshot.data
          : [];

      studentsData = students;
      recalculateCompletedSessions();
      inactiveStudentsData = Array.isArray(snapshot.inactive) ? snapshot.inactive : [];

      if (Array.isArray(snapshot.teachers)) {
        assistantTeachers = snapshot.teachers
          .map(teacher => typeof teacher === 'string' ? teacher : teacher?.name || '')
          .filter(Boolean);
      }

      if (Array.isArray(snapshot.levels)) {
        customLevelsList = snapshot.levels.filter(level => !getStudentClassTypeValue(level));
      } else if (Array.isArray(snapshot.config?.customLevels)) {
        customLevelsList = snapshot.config.customLevels.filter(level => !getStudentClassTypeValue(level));
      }
      trackerManagerName = String(snapshot.config?.trackerManager || '').trim();
      trackerManagerLoaded = true;
      if (currentUserRole !== 'director') {
        const resolvedRole = trackerManagerName === currentUserName ? 'manager' : 'teacher';
        if (currentUserRole !== resolvedRole) loginAs(resolvedRole, currentUserName, true);
      }

      const hasChanged = previousData !== JSON.stringify([
        studentsData,
        inactiveStudentsData,
        assistantTeachers,
        customLevelsList,
        trackerManagerName
      ]);
      if (hasChanged) refreshActiveStudentView();
      updateTrackerNavigation();
    }

    function dataCacheAccountKey() {
      const accountName = String(currentUserName || '').trim().toLocaleLowerCase('vi');
      return accountName ? `account:${accountName}` : '';
    }

    function openDataCacheDatabase() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
          return;
        }
        const request = indexedDB.open(DATA_CACHE_DB_NAME, DATA_CACHE_DB_VERSION);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(DATA_CACHE_STORE_NAME)) {
            request.result.createObjectStore(DATA_CACHE_STORE_NAME, { keyPath: 'accountKey' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Không mở được bộ nhớ đệm dữ liệu.'));
        request.onblocked = () => reject(new Error('Bộ nhớ đệm dữ liệu đang bị chặn bởi một tab khác.'));
      });
    }

    async function readDataCacheForCurrentUser() {
      const accountKey = dataCacheAccountKey();
      if (!accountKey) return null;
      let database;
      try {
        database = await openDataCacheDatabase();
        const snapshot = await new Promise((resolve, reject) => {
          const transaction = database.transaction(DATA_CACHE_STORE_NAME, 'readonly');
          const request = transaction.objectStore(DATA_CACHE_STORE_NAME).get(accountKey);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error || new Error('Không đọc được dữ liệu lưu trên thiết bị.'));
        });
        if (!snapshot || !Number.isFinite(snapshot.savedAt) || !snapshot.data
          || !Array.isArray(snapshot.data.students)) return null;
        return snapshot;
      } catch (error) {
        console.warn('Không thể đọc bộ nhớ đệm dữ liệu trên thiết bị:', error);
        return null;
      } finally {
        database?.close();
      }
    }

    async function writeDataCacheForCurrentUser() {
      const accountKey = dataCacheAccountKey();
      if (!accountKey || !studentDataLoadSucceeded || pendingStudentMutationCount > 0) return;
      let database;
      try {
        database = await openDataCacheDatabase();
        await new Promise((resolve, reject) => {
          const transaction = database.transaction(DATA_CACHE_STORE_NAME, 'readwrite');
          transaction.objectStore(DATA_CACHE_STORE_NAME).put({
            accountKey,
            savedAt: Date.now(),
            data: {
              students: studentsData,
              inactive: inactiveStudentsData,
              teachers: assistantTeachers,
              levels: customLevelsList,
              config: { trackerManager: trackerManagerName }
            }
          });
          transaction.oncomplete = resolve;
          transaction.onerror = () => reject(transaction.error || new Error('Không lưu được dữ liệu trên thiết bị.'));
          transaction.onabort = () => reject(transaction.error || new Error('Đã hủy lưu dữ liệu trên thiết bị.'));
        });
      } catch (error) {
        console.warn('Không thể lưu bộ nhớ đệm dữ liệu trên thiết bị:', error);
      } finally {
        database?.close();
      }
    }

    function refreshDataAfterMutation(delayMs = 0) {
      dataRefreshVersion++;
      if (dataRefreshTimer) clearTimeout(dataRefreshTimer);
      const cooldown = Math.max(
        0,
        DATA_REFRESH_MIN_INTERVAL_MS - (Date.now() - lastDataRefreshAt)
      );
      dataRefreshTimer = setTimeout(async () => {
        dataRefreshTimer = null;
        try {
          if (dataFetchPromise) await dataFetchPromise;
          if (dataFetchedMutationVersion >= dataRefreshVersion) return;
          const refreshed = await fetchDataFromGoogleSheet();
          if (!refreshed && currentUserRole) {
            showToast('Đã lưu thao tác nhưng chưa tải được dữ liệu mới nhất. Vui lòng thử tải lại Sheet.', 'error');
          }
        } catch (error) {
          console.error('Lỗi đồng bộ lại dữ liệu Google Sheet:', error);
          if (currentUserRole) {
            showToast(`Đã lưu thao tác nhưng không thể tải lại dữ liệu: ${error.message}`, 'error');
          }
        }
      }, Math.max(delayMs, DATA_REFRESH_DEBOUNCE_MS, cooldown));
    }

    function fetchAvatarUploadStatus(requestId) {
      return new Promise((resolve, reject) => {
        const callbackName = `tvgAvatarStatus_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const script = document.createElement('script');
        const cleanup = () => {
          clearTimeout(timeoutId);
          delete window[callbackName];
          script.remove();
        };
        const timeoutId = setTimeout(() => {
          cleanup();
          reject(new Error('Không nhận được trạng thái tải ảnh lên từ Apps Script.'));
        }, 10000);

        window[callbackName] = result => {
          cleanup();
          resolve(result);
        };
        script.onerror = () => {
          cleanup();
          reject(new Error('Không truy vấn được trạng thái tải ảnh đại diện lên.'));
        };
        const query = new URLSearchParams({
          callback: callbackName,
          avatarRequestId: requestId,
          _: String(Date.now())
        });
        script.async = true;
        script.src = `${GOOGLE_APPS_SCRIPT_URL}?${query.toString()}`;
        document.head.appendChild(script);
      });
    }

    function loadPaymentReceiptImageUrl(url) {
      return new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Không thể đọc ảnh biên nhận để tối ưu.'));
        element.src = url;
      });
    }

    function isPaymentReceiptHeic(file) {
      return ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence']
        .includes(String(file.type || '').toLowerCase())
        || /\.(heic|heif)$/i.test(file.name || '');
    }

    function isPaymentReceiptTiff(file) {
      return String(file.type || '').toLowerCase() === 'image/tiff'
        || /\.(tif|tiff)$/i.test(file.name || '');
    }

    async function convertPaymentReceiptHeic(file) {
      if (typeof window.heic2any !== 'function') {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Không tải được bộ đọc HEIC/HEIF.'));
          document.head.appendChild(script);
        });
      }
      if (typeof window.heic2any !== 'function') {
        throw new Error('Trình duyệt chưa hỗ trợ đọc HEIC/HEIF.');
      }
      const result = await window.heic2any({
        blob: file,
        toType: 'image/jpeg',
        quality: 0.9
      });
      const blob = Array.isArray(result) ? result[0] : result;
      if (!blob) throw new Error('Không chuyển được HEIC/HEIF sang JPEG.');
      const baseName = (file.name || 'payment-receipt').replace(/\.[^.]+$/, '') || 'payment-receipt';
      return new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: file.lastModified
      });
    }

    async function loadPaymentReceiptTiff(file) {
      if (typeof window.UTIF?.decode !== 'function') {
        throw new Error('Trình duyệt chưa hỗ trợ đọc TIFF.');
      }
      const buffer = await file.arrayBuffer();
      const ifds = window.UTIF.decode(buffer);
      if (!ifds || !ifds.length) throw new Error('Không đọc được TIFF.');
      window.UTIF.decodeImage(buffer, ifds[0]);
      const rgba = window.UTIF.toRGBA8(ifds[0]);
      const canvas = document.createElement('canvas');
      canvas.width = ifds[0].width;
      canvas.height = ifds[0].height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Trình duyệt không thể đọc TIFF.');
      context.putImageData(new ImageData(new Uint8ClampedArray(rgba), canvas.width, canvas.height), 0, 0);
      return {
        element: canvas,
        width: canvas.width,
        height: canvas.height,
        file,
        close: () => {}
      };
    }

    async function loadPaymentReceiptImage(file) {
      const objectUrl = URL.createObjectURL(file);
      try {
        const image = await loadPaymentReceiptImageUrl(objectUrl);
        return {
          element: image,
          width: image.naturalWidth,
          height: image.naturalHeight,
          file,
          close: () => {}
        };
      } catch (_objectUrlError) {
        try {
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Không thể đọc ảnh biên nhận để tối ưu.'));
            reader.readAsDataURL(file);
          });
          try {
            const image = await loadPaymentReceiptImageUrl(dataUrl);
            return {
              element: image,
              width: image.naturalWidth,
              height: image.naturalHeight,
              file,
              close: () => {}
            };
          } catch (_dataUrlError) {
            if (typeof createImageBitmap !== 'function') {
              throw new Error('Không thể đọc ảnh biên nhận để tối ưu.');
            }
            const bitmap = await createImageBitmap(file);
            return {
              element: bitmap,
              width: bitmap.width,
              height: bitmap.height,
              file,
              close: () => bitmap.close()
            };
          }
        } catch (_bitmapError) {
          if (isPaymentReceiptHeic(file)) {
            const convertedFile = await convertPaymentReceiptHeic(file);
            const convertedImage = await loadPaymentReceiptImage(convertedFile);
            return { ...convertedImage, file: convertedFile };
          }
          if (isPaymentReceiptTiff(file)) return loadPaymentReceiptTiff(file);
          throw new Error('Không thể đọc ảnh biên nhận để tối ưu.');
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }

    async function createPaymentReceiptImageVariant(file, maxDimension, targetBytes, qualities) {
      const loadedImage = await loadPaymentReceiptImage(file);
      try {
        const { element: image, width, height, file: sourceFile } = loadedImage;
        const source = sourceFile || file;
        const longestSide = Math.max(width, height);
        if (!longestSide) throw new Error('Ảnh biên nhận không hợp lệ.');
        if (longestSide <= maxDimension
          && source.size <= targetBytes
          && ['image/png', 'image/jpeg', 'image/webp'].includes(source.type)) return source;

        const scale = Math.min(1, maxDimension / longestSide);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Trình duyệt không thể tối ưu ảnh biên nhận.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        let compressedBlob;
        for (const quality of qualities) {
          compressedBlob = await new Promise(resolve => {
            canvas.toBlob(resolve, 'image/jpeg', quality);
          });
          if (!compressedBlob) throw new Error('Không thể nén ảnh biên nhận.');
          if (compressedBlob.size <= targetBytes) break;
        }

        const baseName = (file.name || 'payment-receipt').replace(/\.[^.]+$/, '') || 'payment-receipt';
        return new File([compressedBlob], `${baseName}.jpg`, {
          type: 'image/jpeg',
          lastModified: file.lastModified
        });
      } finally {
        loadedImage.close();
      }
    }

    function optimizePaymentReceiptImage(file) {
      return createPaymentReceiptImageVariant(
        file,
        2000,
        1.5 * 1024 * 1024,
        [0.88, 0.8, 0.72]
      );
    }

    function createPaymentReceiptThumbnail(file) {
      return createPaymentReceiptImageVariant(
        file,
        800,
        180 * 1024,
        [0.72, 0.62, 0.52]
      );
    }

    function getPaymentReceiptThumbnailCache(receiptUrl) {
      if (!paymentReceiptThumbnailCache.has(receiptUrl)) return '';
      const dataUrl = paymentReceiptThumbnailCache.get(receiptUrl);
      paymentReceiptThumbnailCache.delete(receiptUrl);
      paymentReceiptThumbnailCache.set(receiptUrl, dataUrl);
      return dataUrl;
    }

    function setPaymentReceiptThumbnailCache(receiptUrl, dataUrl) {
      paymentReceiptThumbnailCache.delete(receiptUrl);
      paymentReceiptThumbnailCache.set(receiptUrl, dataUrl);
      while (paymentReceiptThumbnailCache.size > PAYMENT_RECEIPT_THUMBNAIL_CACHE_LIMIT) {
        paymentReceiptThumbnailCache.delete(paymentReceiptThumbnailCache.keys().next().value);
      }
    }

    function clearPaymentReceiptThumbnailCache() {
      paymentReceiptThumbnailCache.clear();
      const image = document.getElementById('payment-details-image');
      if (image) {
        image.removeAttribute('src');
        image.classList.add('hidden');
      }
    }

    async function paymentReceiptDataUrlToFile(dataUrl) {
      const response = await fetch(dataUrl);
      if (!response.ok) throw new Error('Không đọc được ảnh biên nhận cũ.');
      const blob = await response.blob();
      return new File([blob], 'payment-receipt.jpg', {
        type: blob.type || 'image/jpeg'
      });
    }

    // Upload ảnh qua Google Apps Script để lưu vào Google Drive.
    async function uploadAvatarFile(
      file,
      studentId,
      newStudent = false,
      uploadType = 'avatar',
      relatedReceiptUrl = '',
      isOptimizedPaymentImage = false,
      thumbnailFile = null,
      forceBase64 = false
    ) {
      const uploadFile = uploadType === 'payment' && !isOptimizedPaymentImage
        ? await optimizePaymentReceiptImage(file)
        : file;
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(uploadFile.type)) {
        throw new Error('Ảnh sau khi xử lý không đúng định dạng JPEG/PNG/WebP.');
      }
      if (uploadFile.size > 5 * 1024 * 1024) {
        throw new Error('Ảnh không được vượt quá 5 MB.');
      }

      let useMultipartPair = Boolean(
        thumbnailFile && typeof DataTransfer === 'function' && !forceBase64
      );
      let dataUrl = '';
      if (!useMultipartPair) {
        dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
          reader.readAsDataURL(uploadFile);
        });
      }
      let thumbnailDataUrl = '';
      if (thumbnailFile && !useMultipartPair) {
        thumbnailDataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Không đọc được ảnh xem trước.'));
          reader.readAsDataURL(thumbnailFile);
        });
      }
      const requestId = `${uploadType}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const frameName = `drive-upload-${requestId}`;
      const iframe = document.createElement('iframe');
      iframe.name = frameName;
      iframe.title = 'Tải ảnh đại diện lên Google Drive';
      iframe.hidden = true;

      const form = document.createElement('form');
      form.method = 'POST';
      form.action = GOOGLE_APPS_SCRIPT_URL;
      form.target = frameName;
      form.hidden = true;
      if (useMultipartPair) form.enctype = 'multipart/form-data';
      let originalInput = null;
      let thumbnailInput = null;
      if (useMultipartPair) {
        try {
          const originalTransfer = new DataTransfer();
          originalTransfer.items.add(uploadFile);
          originalInput = document.createElement('input');
          originalInput.type = 'file';
          originalInput.name = 'originalFile';
          originalInput.files = originalTransfer.files;

          const thumbnailTransfer = new DataTransfer();
          thumbnailTransfer.items.add(thumbnailFile);
          thumbnailInput = document.createElement('input');
          thumbnailInput.type = 'file';
          thumbnailInput.name = 'thumbnailFile';
          thumbnailInput.files = thumbnailTransfer.files;
        } catch (_mobileDataTransferError) {
          useMultipartPair = false;
          form.removeAttribute('enctype');
          originalInput = null;
          thumbnailInput = null;
          dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
            reader.readAsDataURL(uploadFile);
          });
          thumbnailDataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Không đọc được ảnh xem trước.'));
            reader.readAsDataURL(thumbnailFile);
          });
        }
      }
      const fields = {
        requestId,
        token: sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') || '',
        studentId: String(studentId || ''),
        newStudent: String(newStudent),
        uploadType,
        relatedReceiptUrl,
        fileName: uploadFile.name,
        mimeType: uploadFile.type,
        dataUrl: useMultipartPair ? '' : dataUrl,
        thumbnailFileName: thumbnailFile?.name || '',
        thumbnailMimeType: thumbnailFile?.type || '',
        thumbnailDataUrl: useMultipartPair ? '' : thumbnailDataUrl
      };
      Object.entries(fields).forEach(([name, value]) => {
        const field = document.createElement('input');
        field.type = 'hidden';
        field.name = name;
        field.value = value;
        form.appendChild(field);
      });
      if (useMultipartPair) {
        form.appendChild(originalInput);
        form.appendChild(thumbnailInput);
      }

      document.body.append(iframe, form);
      try {
        return await new Promise((resolve, reject) => {
          let pollTimer;
          let timeoutId;
          let lastPollError = '';
          let finished = false;
          const finish = (error, url = '', thumbnailUrl = '') => {
            if (finished) return;
            finished = true;
            clearTimeout(timeoutId);
            clearTimeout(pollTimer);
            window.removeEventListener('message', onMessage);
            iframe.remove();
            form.remove();
            if (error) reject(error);
            else resolve(thumbnailFile ? { url, thumbnailUrl } : url);
          };
          const onMessage = (event) => {
            if (event.source !== iframe.contentWindow || event.data?.requestId !== requestId) return;
            if (event.data.success && event.data.url) {
              finish(null, event.data.url, event.data.thumbnailUrl || '');
            }
            else finish(new Error(event.data.error || 'Google Drive không lưu được ảnh.'));
          };
          const pollStatus = async () => {
            try {
              const result = await fetchAvatarUploadStatus(requestId);
              if (result?.requestId === requestId && result.pending !== true) {
                if (result.success && result.url) {
                  finish(null, result.url, result.thumbnailUrl || '');
                }
                else finish(new Error(result.error || 'Google Drive không lưu được ảnh.'));
                return;
              }
            } catch (error) {
              lastPollError = error?.message || String(error);
              console.warn('Chưa truy vấn được trạng thái tải ảnh đại diện lên:', error);
            }
            if (!finished) pollTimer = setTimeout(pollStatus, 250);
          };

          timeoutId = setTimeout(() => {
            const detail = lastPollError ? ` ${lastPollError}` : '';
            finish(new Error(`Apps Script không hoàn tất tải ảnh đại diện lên sau 60 giây.${detail}`));
          }, 60000);
          window.addEventListener('message', onMessage);
          try {
            form.submit();
            pollTimer = setTimeout(pollStatus, 250);
          } catch (error) {
            finish(error);
          }
        });
      } catch (error) {
        if (useMultipartPair
          && String(error?.message || '').includes('File không phải ảnh PNG, JPEG hoặc WebP hợp lệ')) {
          return uploadAvatarFile(
            file,
            studentId,
            newStudent,
            uploadType,
            relatedReceiptUrl,
            isOptimizedPaymentImage,
            thumbnailFile,
            true
          );
        }
        iframe.remove();
        form.remove();
        throw error;
      }
    }

    async function uploadAvatarToDrive(input, target = 'add') {
      const file = input.files[0];
      if (!file) return;

      const targetIds = target === 'edit'
        ? { status: 'edit-upload-status', value: 'edit_avatar', preview: 'edit-avatar-preview' }
        : { status: 'upload-status', value: 'add_avatar', preview: 'avatar-preview' };
      const statusEl = document.getElementById(targetIds.status);
      if (statusEl) statusEl.innerText = "Đang tải ảnh lên Google Drive...";

      try {
        const studentId = target === 'edit' ? document.getElementById('edit_id').value : '';
        const avatarUrl = await uploadAvatarFile(file, studentId, target === 'add');
        document.getElementById(targetIds.value).value = avatarUrl;
        setAvatarImage(document.getElementById(targetIds.preview), avatarUrl);
        if (statusEl) statusEl.innerText = "Tải ảnh lên thành công.";
      } catch (err) {
        console.error("Google Drive Upload Error:", err);
        const errorText = err?.message || err?.error_description || String(err);
        if (statusEl) statusEl.innerText = `Tải ảnh lên thất bại: ${errorText}`;
      }
    }

    function openDirectAvatarUpload(studentIdx) {
      const input = document.getElementById('direct-avatar-input');
      input.dataset.studentIndex = String(studentIdx);
      input.value = '';
      input.click();
    }

    function openDirectAvatarOptions(studentIdx) {
      const student = studentsData[studentIdx];
      if (!student) {
        showToast('Không tìm thấy học viên cần cập nhật ảnh đại diện.', 'error');
        return;
      }

      let modal = document.getElementById('modal-direct-avatar-options');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-direct-avatar-options';
        modal.className = 'hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm';
        modal.innerHTML = `
          <div class="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div class="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 class="text-sm font-bold text-slate-800">Ảnh đại diện học viên</h3>
              <button type="button" data-avatar-action="close" aria-label="Đóng" class="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-500 hover:bg-slate-100">&times;</button>
            </div>
            <div class="space-y-2 p-4">
              <button type="button" data-avatar-action="change" class="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 px-4 text-left text-sm font-semibold text-slate-700 hover:border-amber-300 hover:bg-amber-50">
                <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-800">${renderUiIcon('image')}</span>
                Đổi ảnh đại diện
              </button>
              <button type="button" data-avatar-action="remove" class="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 px-4 text-left text-sm font-semibold text-red-700 hover:border-red-200 hover:bg-red-50">
                <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700">${renderUiIcon('trash')}</span>
                Xóa ảnh đại diện
              </button>
            </div>
          </div>`;
        modal.addEventListener('click', event => {
          if (event.target === modal) closeModal(modal.id);
        });
        modal.querySelector('[data-avatar-action="close"]').addEventListener('click', () => closeModal(modal.id));
        document.body.appendChild(modal);
        configureAccessibleDialog(modal);
      }

      const hasCustomAvatar = Boolean(student.avatar && student.avatar !== DEFAULT_AVATAR);
      const removeButton = modal.querySelector('[data-avatar-action="remove"]');
      removeButton.disabled = !hasCustomAvatar;
      removeButton.title = hasCustomAvatar ? '' : 'Học viên chưa có ảnh đại diện tùy chỉnh';
      removeButton.classList.toggle('opacity-50', !hasCustomAvatar);
      modal.querySelector('[data-avatar-action="change"]').onclick = () => {
        closeModal(modal.id);
        openDirectAvatarUpload(studentIdx);
      };
      removeButton.onclick = () => {
        closeModal(modal.id);
        removeDirectAvatar(studentIdx);
      };
      modal.classList.remove('hidden');
    }

    async function removeDirectAvatar(studentIdx) {
      const student = studentsData[studentIdx];
      if (!student || !student.avatar || student.avatar === DEFAULT_AVATAR) return;
      const confirmed = await showConfirmModal(`Xóa ảnh đại diện của học viên "${student.name}"?`);
      if (!confirmed) return;

      const previousAvatar = student.avatar;
      try {
        const result = await apiCall('updateStudentInfo', {
          student: { id: student.id, avatar: DEFAULT_AVATAR }
        });
        if (!result || result.status !== 'success') {
          throw new Error(result?.message || 'Google Sheet không xác nhận xóa ảnh đại diện.');
        }
        student.avatar = DEFAULT_AVATAR;
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã xóa ảnh đại diện của ${student.name}`);
      } catch (error) {
        student.avatar = previousAvatar;
        refreshActiveStudentView();
        console.error('Lỗi xóa ảnh đại diện học viên:', error);
        showToast(`Không xóa được ảnh đại diện: ${error.message}`, 'error');
      }
    }

    async function handleDirectAvatarUpload(input) {
      const student = studentsData[Number(input.dataset.studentIndex)];
      const file = input.files[0];
      if (!file) return;
      if (!student) {
        showToast("Không tìm thấy học viên cần cập nhật avatar.", "error");
        input.value = '';
        return;
      }

      input.disabled = true;
      let uploadedAvatar = '';
      showToast(`Đang tải avatar cho ${student.name} lên Google Drive...`);
      try {
        uploadedAvatar = await uploadAvatarFile(file, student.id);
        const result = await apiCall('updateStudentInfo', {
          student: { id: student.id, avatar: uploadedAvatar }
        });
        if (!result || result.status !== 'success') {
          throw new Error(result?.message || 'Google Sheet không xác nhận cập nhật ảnh đại diện.');
        }
        student.avatar = uploadedAvatar;
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã cập nhật avatar học viên ${student.name}`);
      } catch (err) {
        console.error("Google Drive Upload Error:", err);
        const errorText = err?.message || err?.error_description || String(err);
        showToast(
          uploadedAvatar
            ? `Đã tải ảnh lên Drive nhưng chưa lưu được vào Sheet: ${errorText}`
            : `Tải ảnh đại diện lên thất bại: ${errorText}`,
          "error"
        );
      } finally {
        input.disabled = false;
        input.value = '';
      }
    }

    function getStudentClassTypeValue(student) {
      const value = typeof student === 'object' && student
        ? student.classType || student.level
        : student;
      const normalized = String(value || '').trim().toLowerCase();
      return CLASS_TYPE_OPTIONS.find(type => type.toLowerCase() === normalized) || '';
    }

    function getStudentClassType(student) {
      return getStudentClassTypeValue(student) || 'Thường';
    }

    function getStudentClassLabel(student) {
      const level = String(student?.level || '').trim();
      const classType = getStudentClassTypeValue(student);
      return [level || 'Chưa xếp cấp độ', classType || 'Chưa chọn loại lớp'].join(' · ');
    }

    function isFeePaid(student) {
      return String(student?.feeStatus || '').trim() === 'Đã đóng';
    }

    function getWarningConfig(count, classType = '') {
      const classTypeName = getStudentClassType(classType);
      const isCombo = classTypeName === 'Combo';
      const isFull = classTypeName === 'Full';

      if (isCombo) {
        if (count >= 30) return { bg: 'bg-red-100', text: 'text-red-900', badge: `<span class="text-[9px] font-bold px-1.5 py-0.5 bg-red-600 text-white rounded">Combo ≥30b (Đỏ)</span>`, tBadge: `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">${renderUiIcon('alert')} ${count}b (Đỏ)</span>`, tBg: 'bg-red-50 border-red-500' };
        if (count >= 24) return { bg: 'bg-amber-100', text: 'text-amber-900', badge: `<span class="text-[9px] font-bold px-1.5 py-0.5 bg-amber-500 text-white rounded">Combo ≥24b (Vàng)</span>`, tBadge: `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500 text-white">${count}b (Vàng)</span>`, tBg: 'bg-amber-50 border-amber-400' };
        if (count >= 12) return { bg: 'bg-emerald-100', text: 'text-emerald-900', badge: `<span class="text-[9px] font-bold px-1.5 py-0.5 bg-emerald-600 text-white rounded">Combo ≥12b (Xanh)</span>`, tBadge: `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-600 text-white">${count}b (Xanh)</span>`, tBg: 'bg-emerald-50 border-emerald-400' };
      } else if (isFull) {
        if (count >= 22) return { bg: 'bg-red-100', text: 'text-red-900', badge: `<span class="text-[9px] font-bold px-1.5 py-0.5 bg-red-600 text-white rounded">Full ≥22b (Đỏ)</span>`, tBadge: `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">${renderUiIcon('alert')} ${count}b (Đỏ)</span>`, tBg: 'bg-red-50 border-red-500' };
        if (count >= 12) return { bg: 'bg-amber-100', text: 'text-amber-900', badge: `<span class="text-[9px] font-bold px-1.5 py-0.5 bg-amber-500 text-white rounded">Full ≥12b (Vàng)</span>`, tBadge: `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500 text-white">${count}b (Vàng)</span>`, tBg: 'bg-amber-50 border-amber-400' };
      } else {
        if (count >= 10) return { bg: 'bg-red-100', text: 'text-red-900', badge: `<span class="text-[9px] font-bold px-1.5 py-0.5 bg-red-600 text-white rounded">Thường ≥10b (Đỏ)</span>`, tBadge: `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">${renderUiIcon('alert')} ${count}b (Đỏ)</span>`, tBg: 'bg-red-50 border-red-500' };
        if (count >= 6) return { bg: 'bg-amber-100', text: 'text-amber-900', badge: `<span class="text-[9px] font-bold px-1.5 py-0.5 bg-amber-500 text-white rounded">Thường ≥6b (Vàng)</span>`, tBadge: `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500 text-white">${count}b (Vàng)</span>`, tBg: 'bg-amber-50 border-amber-400' };
      }
      return { bg: 'bg-white', text: 'text-slate-800', badge: '', tBadge: '', tBg: 'bg-white border-slate-200' };
    }    

    function getProgressWarningPriority(count, classType = '') {
      const classTypeName = getStudentClassType(classType);
      if (classTypeName === 'Combo') {
        if (count >= 30) return 3;
        if (count >= 24) return 2;
        if (count >= 12) return 1;
        return 0;
      }
      if (classTypeName === 'Full') {
        if (count >= 22) return 3;
        if (count >= 12) return 2;
        return 0;
      }
      if (count >= 10) return 3;
      if (count >= 6) return 2;
      return 0;
    }

    function isStudentOverdue(s) {
      const count = s.completedSessions || 0;
      const classType = getStudentClassType(s);
      if (classType === 'Combo') return count >= 30;
      if (classType === 'Full') return count >= 22;
      return count >= 10;
    }

    function formatDisplayDate(value) {
      if (!value) return '';

      if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return `${String(value.getDate()).padStart(2, '0')}/${String(value.getMonth() + 1).padStart(2, '0')}/${value.getFullYear()}`;
      }

      const text = String(value).trim();

      let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[T\s].*)/);
      if (match) {
        const [, year, month, day] = match;
        return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
      }

      match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:$|[T\s].*)/);
      if (match) {
        const [, day, month, year] = match;
        return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
      }

      return text;
    }

    function formatDateForInput(value) {
      return formatDisplayDate(value);
    }
    function formatDateInputValue(value, includeYear = true) {
      const digits = String(value || '').replace(/\D/g, '').slice(0, includeYear ? 8 : 4);
      if (digits.length < 2) return digits;

      const day = digits.slice(0, 2);
      if (digits.length < 4) return `${day}/${digits.slice(2)}`;

      const month = digits.slice(2, 4);
      return includeYear
        ? `${day}/${month}/${digits.slice(4)}`
        : `${day}/${month}`;
    }

    function setupDateInput(id, includeYear = true) {
      const input = document.getElementById(id);
      if (!input) return;

      input.addEventListener('input', () => {
        input.value = formatDateInputValue(input.value, includeYear);
      });
    }

    function setStudentDateInputValue(id, value) {
      const input = document.getElementById(id);
      if (!input) return;

      const formatted = formatDateForInput(value);
      const match = formatted.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      const dayInput = document.getElementById(`${id}-day`);
      const monthInput = document.getElementById(`${id}-month`);
      const yearInput = document.getElementById(`${id}-year`);

      input.value = formatted;
      if (!dayInput || !monthInput || !yearInput) return;

      dayInput.value = match ? match[1] : '';
      monthInput.value = match ? match[2] : '';
      yearInput.value = match ? match[3] : '';
    }

    function getStudentDateInputValue(id) {
      const input = document.getElementById(id);
      if (!input) return '';

      const parts = ['day', 'month', 'year']
       .map(part => document.getElementById(`${id}-${part}`));
      if (parts.some(Boolean)) {
       const values = parts.map((part, index) =>
         String(part?.value || '').replace(/\D/g, '').slice(0, index === 2 ? 4 : 2)
       );
       input.value = values.some(Boolean) ? values.join('/') : '';
      }
      return input.value.trim();
    }

    function setupStudentDateInput(id) {
      const input = document.getElementById(id);
      const parts = ['day', 'month', 'year']
        .map(part => document.getElementById(`${id}-${part}`));
      if (!input || parts.some(part => !part)) {
        setupDateInput(id);
        return;
      }

      const syncValue = () => {
        parts.forEach((part, index) => {
          part.value = part.value.replace(/\D/g, '').slice(0, index === 2 ? 4 : 2);
        });
        input.value = parts.some(part => part.value)
          ? `${parts[0].value}/${parts[1].value}/${parts[2].value}`
          : '';
      };

      parts.forEach((part, index) => {
        part.addEventListener('input', () => {
          syncValue();
          if (part.value.length === part.maxLength && parts[index + 1]) {
            parts[index + 1].focus();
          }
        });
        part.addEventListener('keydown', event => {
          if (event.key === 'Backspace' && !part.value && parts[index - 1]) {
            parts[index - 1].focus();
          }
        });
        part.addEventListener('paste', event => {
          const pasted = event.clipboardData?.getData('text') || '';
          const digits = pasted.replace(/\D/g, '');
          const match = pasted.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
          if (match || digits.length === 8) {
            event.preventDefault();
            const dateValue = match
              ? `${match[1]}/${match[2]}/${match[3]}`
              : `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
            setStudentDateInputValue(id, dateValue);
            parts[2].focus();
          }
        });
      });
    }

    function setSessionEditorDateInput(value) {
      const dayInput = document.getElementById('session-editor-day');
      const monthInput = document.getElementById('session-editor-month');
      const dateInput = document.getElementById('session-editor-date');
      if (!dayInput || !monthInput || !dateInput) return;

      const normalized = normalizeAttendanceDate(value);
      const match = normalized.match(/^(\d{2})\/(\d{2})$/);
      dayInput.value = match ? match[1] : '';
      monthInput.value = match ? match[2] : '';
      dateInput.value = normalized || String(value || '').trim();
    }

    function setupSessionEditorDateInput() {
      const dayInput = document.getElementById('session-editor-day');
      const monthInput = document.getElementById('session-editor-month');
      const dateInput = document.getElementById('session-editor-date');
      if (!dayInput || !monthInput || !dateInput) return;

      const syncValue = () => {
        dayInput.value = dayInput.value.replace(/\D/g, '').slice(0, 2);
        monthInput.value = monthInput.value.replace(/\D/g, '').slice(0, 2);
        dateInput.value = dayInput.value || monthInput.value
          ? `${dayInput.value}/${monthInput.value}`
          : '';
      };

      dayInput.addEventListener('input', () => {
        syncValue();
        if (dayInput.value.length === 2) monthInput.focus();
      });
      monthInput.addEventListener('input', syncValue);
      monthInput.addEventListener('keydown', event => {
        if (event.key === 'Backspace' && !monthInput.value) dayInput.focus();
      });
    }

    function isValidDateDMY(value) {
      const match = String(value || '').match(
        /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/(\d{4})$/
      );

      if (!match) return false;

      const day = Number(match[1]);
      const month = Number(match[2]);
      const year = Number(match[3]);
      const date = new Date(year, month - 1, day);

      return (
        date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day
      );
    }

    function areStudentDatesValid(dob, regDate) {
      if (dob && !isValidDateDMY(dob)) {
        alert('Ngày sinh không hợp lệ. Vui lòng nhập theo định dạng dd/mm/yyyy.');
        return false;
      }
      if (!isValidDateDMY(regDate)) {
        alert('Ngày đăng ký không hợp lệ. Vui lòng nhập theo định dạng dd/mm/yyyy.');
        return false;
      }
      return true;
    }

    function setupAllDateInputs() {
      ['add_dob', 'add_regDate', 'edit_dob', 'edit_regDate']
        .forEach(setupStudentDateInput);
      setupDateInput('director-attendance-date', false);
      setupSessionEditorDateInput();
    }
    function formatShortDate(value) {
      return formatDisplayDate(value);
    }

    function getUpcomingBirthdayDays(value, today = new Date()) {
      const birthday = formatDisplayDate(value);
      const match = birthday.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!match || !isValidDateDMY(birthday)) return null;

      const day = Number(match[1]);
      const month = Number(match[2]);
      const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
      let birthdayYear = today.getFullYear();
      let birthdayUtc = Date.UTC(birthdayYear, month - 1, day);

      if (birthdayUtc < todayUtc) {
        birthdayYear += 1;
        birthdayUtc = Date.UTC(birthdayYear, month - 1, day);
      }

      const daysUntil = Math.round((birthdayUtc - todayUtc) / 86400000);
      return daysUntil <= 3 ? daysUntil : null;
    }

    function showUpcomingBirthdays() {
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      if (!currentUserRole || birthdayNotificationShown || localStorage.getItem('TV_GLOBAL_BIRTHDAY_NOTICE_DATE') === todayKey) return;

      const upcomingBirthdays = studentsData
        .map(student => ({ student, daysUntil: getUpcomingBirthdayDays(student.dob) }))
        .filter(item => item.daysUntil !== null)
        .sort((a, b) => a.daysUntil - b.daysUntil || String(a.student.name || '').localeCompare(String(b.student.name || ''), 'vi'));

      if (!upcomingBirthdays.length) return;

      recordAppNotification(
        'Sinh nhật học viên',
        upcomingBirthdays.map(({ student, daysUntil }) => (
          `${student.name || student.id || 'Học viên'}: ${daysUntil === 0 ? 'hôm nay' : `còn ${daysUntil} ngày`}`
        )).join(' · '),
        'birthday'
      );

      const list = document.getElementById('birthday-notice-list');
      list.replaceChildren();
      upcomingBirthdays.forEach(({ student, daysUntil }) => {
        const item = document.createElement('li');
        item.className = 'flex items-center justify-between gap-3 py-3';

        const details = document.createElement('div');
        details.className = 'min-w-0';
        const name = document.createElement('p');
        name.className = 'truncate text-sm font-bold text-slate-800';
        name.textContent = student.name || student.id || 'Học viên';
        const birthday = document.createElement('p');
        birthday.className = 'text-xs text-slate-500';
        birthday.textContent = `${formatDisplayDate(student.dob)}${student.level || getStudentClassTypeValue(student) ? ` · ${getStudentClassLabel(student)}` : ''}`;
        details.append(name, birthday);

        const countdown = document.createElement('span');
        countdown.className = 'shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900';
        countdown.textContent = daysUntil === 0 ? 'Hôm nay' : `Còn ${daysUntil} ngày`;
        item.append(details, countdown);
        list.append(item);
      });

      birthdayNotificationShown = true;
      localStorage.setItem('TV_GLOBAL_BIRTHDAY_NOTICE_DATE', todayKey);
      document.getElementById('modal-birthday-notice').classList.remove('hidden');
    }

    function getLocalDateInputValue(date = new Date()) {
      return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
    }

    function normalizeAttendanceDate(value) {
      if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return `${String(value.getDate()).padStart(2, '0')}/${String(value.getMonth() + 1).padStart(2, '0')}`;
      }

      const text = String(value || '').trim();
      let match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (match) {
        const [, year, month, day] = match;
        const date = `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
        return isValidDateDMY(date) ? date.slice(0, 5) : '';
      }

      match = text.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{4}))?(?:$|[T\s].*)/);
      if (!match) return '';

      const [, day, month, year = '2000'] = match;
      const date = `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
      return isValidDateDMY(date) ? date.slice(0, 5) : '';
    }

    const SESSION_NOTE_SEPARATOR = '\n[GHI CHÚ]\n';

    function parseSessionEntry(value) {
      if (value instanceof Date) {
        return { date: normalizeAttendanceDate(value), note: '' };
      }

      const text = String(value || '');
      const noteIndex = text.indexOf(SESSION_NOTE_SEPARATOR);
      const date = (noteIndex === -1 ? text : text.slice(0, noteIndex)).trim();
      const rawNote = noteIndex === -1 ? '' : text.slice(noteIndex + SESSION_NOTE_SEPARATOR.length).trim();
      const eventMatch = /(?:^|\n)\[SCHEDULE_EVENT_ID:([^\]\n]+)\]/.exec(rawNote);
      const note = rawNote.replace(/(?:^|\n)\[SCHEDULE_EVENT_ID:[^\]\n]+\]/g, '').trim();
      return { date, note, eventId: eventMatch ? eventMatch[1].trim() : '' };
    }

    function serializeSessionEntry(date, note, eventId = '') {
      const cleanDate = String(date || '').trim();
      const cleanNote = [
        String(note || '').trim(),
        eventId ? `[SCHEDULE_EVENT_ID:${String(eventId).trim()}]` : ''
      ].filter(Boolean).join('\n');
      if (!cleanNote) return cleanDate;
      return `${cleanDate}${SESSION_NOTE_SEPARATOR}${cleanNote}`;
    }

    function hasRecordedAttendance(value) {
      return Boolean(parseSessionEntry(value).date);
    }

    function getSessionDisplayDate(value) {
      const { date } = parseSessionEntry(value);
      return normalizeAttendanceDate(date) || date;
    }

    function escapeHtml(value) {
      return String(value || '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);
    }

    function formatAttendanceDate(inputValue) {
      return normalizeAttendanceDate(inputValue);
    }

    const getFormattedToday = () => {
      const today = new Date();
      return `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}`;
    };

    function hasAttendanceDate(sessions, dateValue) {
      if (!Array.isArray(sessions)) return false;
      const target = normalizeAttendanceDate(dateValue);
      if (!target) return false;
      return sessions.some(value => normalizeAttendanceDate(parseSessionEntry(value).date) === target);
    }

    let confirmResolver = null;
    function showConfirmModal(message) {
      return new Promise((resolve) => {
        if (confirmResolver) closeModal('modal-confirm');
        confirmResolver = resolve;
        document.getElementById('confirm-modal-text').innerText = message;
        document.getElementById('modal-confirm').classList.remove('hidden');
        document.getElementById('confirm-modal-action-btn').onclick = () => {
          const resolveConfirm = confirmResolver;
          confirmResolver = null;
          closeModal('modal-confirm');
          if (resolveConfirm) resolveConfirm(true);
        };
      });
    }

    function closeModal(modalId) {
      const modal = document.getElementById(modalId);
      if (modal) modal.classList.add('hidden');
      if (modalId === 'modal-confirm' && confirmResolver) {
        const resolveConfirm = confirmResolver;
        confirmResolver = null;
        resolveConfirm(false);
      }
      if (modalId === 'modal-session-editor') activeSessionEditor = null;
      if (modalId === 'modal-payment') {
        activePaymentStudentId = '';
        activePaymentReceiptUrl = '';
        activePaymentReceiptThumbnailUrl = '';
        activePaymentUploadSequence++;
        if (activePaymentObjectUrl) URL.revokeObjectURL(activePaymentObjectUrl);
        activePaymentObjectUrl = '';
      }
      if (modalId === 'modal-payment-details') paymentDetailsRequestSequence++;
    }

    function getLocalDateInputValue() {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    function ensurePaymentControls() {
      const modal = document.getElementById('modal-payment');
      const packageSelect = document.getElementById('payment-package');
      if (!modal || !packageSelect || document.getElementById('payment-date')) return;

      const controls = document.createElement('div');
      controls.id = 'payment-receipt-controls';
      controls.className = 'space-y-3';
      controls.innerHTML = `
        <label class="block text-xs font-bold text-slate-700 uppercase">Ngày thanh toán
          <input id="payment-date" type="date" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        </label>
        <label class="block text-xs font-bold text-slate-700 uppercase">Hình thức thanh toán
          <select id="payment-method" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <option value="">-- Chọn hình thức --</option>
            <option value="Tiền mặt">Tiền mặt</option>
            <option value="Chuyển khoản">Chuyển khoản</option>
            <option value="Khác">Khác</option>
          </select>
        </label>
        <div class="block text-xs font-bold text-slate-700 uppercase">Ảnh biên nhận <span class="text-red-600">*</span>
          <input id="payment-receipt-file" type="file" accept="image/*" onchange="handlePaymentReceiptChange(this)" class="absolute h-px w-px overflow-hidden opacity-0">
          <input id="payment-receipt-camera-file" type="file" accept="image/*" capture="environment" onchange="handlePaymentReceiptChange(this)" class="absolute h-px w-px overflow-hidden opacity-0">
          <div class="mt-1 grid grid-cols-2 gap-2">
            <label for="payment-receipt-file" class="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-center text-xs font-bold text-emerald-800 hover:bg-emerald-100">🖼️ Chọn từ thư viện</label>
            <label for="payment-receipt-camera-file" class="cursor-pointer rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-center text-xs font-bold text-blue-800 hover:bg-blue-100">📷 Chụp ảnh</label>
          </div>
        </div>
        <p id="payment-receipt-status" class="text-xs text-slate-500" role="status">Ảnh biên nhận sẽ tự động được nén và tạo bản xem trước trước khi lưu.</p>
        <img id="payment-receipt-preview" alt="Ảnh biên nhận xem trước" class="hidden max-h-40 max-w-full rounded-lg border border-slate-200 object-contain">
        <label class="block text-xs font-bold text-slate-700 uppercase">Ghi chú
          <textarea id="payment-note" maxlength="1000" rows="2" class="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" placeholder="Ghi chú nếu cần..."></textarea>
        </label>`;
      packageSelect.closest('div').insertAdjacentElement('afterend', controls);
    }

    function clearPaymentReceiptState(resetFileInputs = true) {
      activePaymentReceiptUrl = '';
      activePaymentReceiptThumbnailUrl = '';
      if (activePaymentObjectUrl) URL.revokeObjectURL(activePaymentObjectUrl);
      activePaymentObjectUrl = '';
      const fileInput = document.getElementById('payment-receipt-file');
      const cameraFileInput = document.getElementById('payment-receipt-camera-file');
      const status = document.getElementById('payment-receipt-status');
      const preview = document.getElementById('payment-receipt-preview');
      if (resetFileInputs) {
        if (fileInput) fileInput.value = '';
        if (cameraFileInput) cameraFileInput.value = '';
      }
      if (status) {
        status.textContent = 'Ảnh biên nhận sẽ tự động được nén và tạo bản xem trước trước khi lưu.';
        status.className = 'text-xs text-slate-500';
      }
      if (preview) {
        preview.removeAttribute('src');
        preview.classList.add('hidden');
      }
    }

    async function handlePaymentReceiptChange(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      const studentId = activePaymentStudentId;
      const status = document.getElementById('payment-receipt-status');
      const preview = document.getElementById('payment-receipt-preview');
      const confirmButton = document.getElementById('btn-confirm-payment');
      const uploadSequence = ++activePaymentUploadSequence;
      clearPaymentReceiptState(false);
      const fileInput = document.getElementById('payment-receipt-file');
      const cameraFileInput = document.getElementById('payment-receipt-camera-file');
      if (input.id === 'payment-receipt-file' && cameraFileInput) cameraFileInput.value = '';
      if (input.id === 'payment-receipt-camera-file' && fileInput) fileInput.value = '';
      activePaymentObjectUrl = URL.createObjectURL(file);
      if (preview) {
        preview.src = activePaymentObjectUrl;
        preview.classList.remove('hidden');
      }
      if (status) {
        status.textContent = 'Đang tối ưu và tải ảnh biên nhận lên Google Drive...';
        status.className = 'text-xs font-semibold text-amber-700';
      }
      if (confirmButton) confirmButton.disabled = true;

      try {
        if (!studentId) throw new Error('Không xác định được học viên cần thanh toán.');
        const optimizedFile = await optimizePaymentReceiptImage(file);
        const optimizedObjectUrl = URL.createObjectURL(optimizedFile);
        if (activePaymentObjectUrl) URL.revokeObjectURL(activePaymentObjectUrl);
        activePaymentObjectUrl = optimizedObjectUrl;
        if (preview) {
          preview.src = optimizedObjectUrl;
          preview.classList.remove('hidden');
        }
        const thumbnailFile = await createPaymentReceiptThumbnail(optimizedFile);
        const pairResult = await uploadAvatarFile(
          optimizedFile,
          studentId,
          false,
          'payment',
          '',
          true,
          thumbnailFile
        );
        if (studentId !== activePaymentStudentId || uploadSequence !== activePaymentUploadSequence) return;
        if (typeof pairResult === 'string') {
          activePaymentReceiptUrl = pairResult;
          if (status) status.textContent = 'Đã lưu ảnh gốc, đang tạo ảnh xem trước...';
          const receiptThumbnailUrl = await uploadAvatarFile(
            thumbnailFile,
            studentId,
            false,
            'payment-thumbnail',
            pairResult
          );
          if (studentId !== activePaymentStudentId || uploadSequence !== activePaymentUploadSequence) return;
          activePaymentReceiptThumbnailUrl = receiptThumbnailUrl;
        } else {
          activePaymentReceiptUrl = pairResult.url;
          activePaymentReceiptThumbnailUrl = pairResult.thumbnailUrl;
        }
        if (status) {
          status.textContent = 'Đã lưu biên nhận và ảnh xem trước lên Google Drive.';
          status.className = 'text-xs font-semibold text-emerald-700';
        }
      } catch (error) {
        if (status && uploadSequence === activePaymentUploadSequence) {
          status.textContent = `Tải ảnh thất bại: ${error.message}`;
          status.className = 'text-xs font-semibold text-red-700';
        }
      } finally {
        if (confirmButton && studentId === activePaymentStudentId
          && uploadSequence === activePaymentUploadSequence) confirmButton.disabled = false;
      }
    }

    function openPaymentPopup(studentId) {
      if (!['director', 'teacher', 'manager'].includes(currentUserRole)) {
        showToast('Bạn không có quyền xử lý thanh toán.', 'error');
        return;
      }

      const student = studentsData.find(s => s.id === studentId);
      if (!student) return;
      if (currentUserRole === 'teacher' && !normalizeAssistants(student.assistants).includes(currentUserName)) {
        showToast('Bạn chỉ có thể gia hạn học viên được phân công cho mình.', 'error');
        return;
      }
      ensurePaymentControls();
      activePaymentUploadSequence++;
      activePaymentStudentId = studentId;
      clearPaymentReceiptState();

      const studentName = document.getElementById('payment-student-name');
      const classType = document.getElementById('payment-class-type');
      const academicLevel = document.getElementById('payment-academic-level');
      const packageSelect = document.getElementById('payment-package');
      const confirmButton = document.getElementById('btn-confirm-payment');
      const errorMessage = document.getElementById('payment-error-message');
      const paymentModal = document.getElementById('modal-payment');
      if (!studentName || !classType || !packageSelect || !confirmButton || !errorMessage || !paymentModal) {
        showToast('Không thể mở hộp thanh toán: giao diện chưa tải đầy đủ.', 'error');
        return;
      }

      let currentPackageLabel = document.getElementById('payment-current-package');
      if (!currentPackageLabel) {
        const packageRow = document.createElement('p');
        packageRow.className = 'text-sm text-slate-700';
        packageRow.append('Hình thức hiện tại: ');
        currentPackageLabel = document.createElement('strong');
        currentPackageLabel.id = 'payment-current-package';
        currentPackageLabel.className = 'inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800';
        packageRow.appendChild(currentPackageLabel);
        const classTypeRow = classType.closest('p');
        if (classTypeRow) classTypeRow.insertAdjacentElement('afterend', packageRow);
        else packageSelect.parentElement.insertAdjacentElement('beforebegin', packageRow);
      }

      studentName.innerText = student.name;
      const selectedClassType = getStudentClassTypeValue(student);
      if (academicLevel) academicLevel.innerText = student.level || 'Chưa xếp cấp độ';
      classType.innerText = selectedClassType || 'Chưa chọn (tạm tính Thường)';
      const currentPackage = selectedClassType || 'Thường (tạm tính)';
      currentPackageLabel.innerText = currentPackage;
      packageSelect.value = getStudentClassType(student) === 'Combo'
        ? '36'
        : getStudentClassType(student) === 'Full'
          ? '24'
          : '12';
      const paymentDate = document.getElementById('payment-date');
      const paymentMethod = document.getElementById('payment-method');
      const paymentNote = document.getElementById('payment-note');
      if (paymentDate) paymentDate.value = getLocalDateInputValue();
      if (paymentMethod) paymentMethod.value = '';
      if (paymentNote) paymentNote.value = '';

      confirmButton.disabled = false;
      confirmButton.innerText = 'Xác nhận thanh toán';
      errorMessage.classList.add('hidden');
      errorMessage.innerText = '';
      confirmButton.onclick = () => processStudentPayment(studentId);
      paymentModal.classList.remove('hidden');
    }

    function openFeeStatusPopup(studentId) {
      const student = studentsData.find(s => s.id === studentId);
      if (!student) return;

      document.getElementById('fee-status-student-name').innerText = student.name;
      document.getElementById('fee-status-value').innerText = isFeePaid(student) ? 'Đã đóng' : 'Chưa đóng';
      document.getElementById('fee-status-level').innerText = student.level || 'Chưa xếp lớp';
      const classTypeLabel = document.getElementById('fee-status-class-type');
      if (classTypeLabel) classTypeLabel.innerText = getStudentClassTypeValue(student) || 'Chưa chọn';
      document.getElementById('fee-status-sessions').innerText = `${student.completedSessions || 0} / 40`;
      document.getElementById('fee-status-birthday').innerText = formatDisplayDate(student.dob) || 'Chưa cập nhật';
      document.getElementById('fee-status-reg-date').innerText = formatDisplayDate(student.regDate) || 'Chưa cập nhật';
      document.getElementById('modal-fee-status').classList.remove('hidden');
    }

    async function processStudentPayment(studentId) {
      if (!['director', 'teacher', 'manager'].includes(currentUserRole)) {
        showToast('Bạn không có quyền xử lý thanh toán.', 'error');
        return;
      }

      const student = studentsData.find(s => s.id === studentId);
      const confirmButton = document.getElementById('btn-confirm-payment');
      const errorMessage = document.getElementById('payment-error-message');
      if (!student || !confirmButton) return;
      if (currentUserRole === 'teacher' && !normalizeAssistants(student.assistants).includes(currentUserName)) {
        showToast('Bạn chỉ có thể gia hạn học viên được phân công cho mình.', 'error');
        return;
      }

      const paidAt = String(document.getElementById('payment-date')?.value || '').trim();
      const paymentMethod = String(document.getElementById('payment-method')?.value || '').trim();
      if (!paidAt) {
        errorMessage.textContent = 'Vui lòng chọn ngày thanh toán.';
        errorMessage.classList.remove('hidden');
        return;
      }
      if (!paymentMethod) {
        errorMessage.textContent = 'Vui lòng chọn hình thức thanh toán.';
        errorMessage.classList.remove('hidden');
        return;
      }
      if (!activePaymentReceiptUrl || !activePaymentReceiptThumbnailUrl) {
        errorMessage.textContent = 'Vui lòng tải ảnh biên nhận và ảnh xem trước lên Google Drive trước khi xác nhận.';
        errorMessage.classList.remove('hidden');
        return;
      }

      const packageSessions = Number(document.getElementById('payment-package').value);
      confirmButton.disabled = true;
      confirmButton.innerText = 'Đang xử lý...';

      try {
        const result = await apiCall('processPayment', {
          studentId,
          packageSessions,
          expectedCompletedCount: Number(student.completedSessions) || 0,
          payment: {
            paidAt,
            paymentMethod,
            receiptUrl: activePaymentReceiptUrl,
            receiptThumbnailUrl: activePaymentReceiptThumbnailUrl,
            note: String(document.getElementById('payment-note')?.value || '').trim()
          }
        });
        if (['PAYMENT_ALREADY_APPLIED', 'PAYMENT_DATA_STALE'].includes(result?.code)) {
          closeModal('modal-payment');
          const refreshed = await fetchDataFromGoogleSheet();
          showToast(
            result.code === 'PAYMENT_ALREADY_APPLIED'
              ? refreshed
                ? 'Lần gia hạn trước đã được ghi nhận; dữ liệu đã được cập nhật.'
                : 'Lần gia hạn trước đã được ghi nhận. Chưa tải được dữ liệu mới; vui lòng bấm Làm mới.'
              : refreshed
                ? 'Dữ liệu học viên vừa được thay đổi; đã tải lại. Vui lòng kiểm tra trước khi gia hạn.'
                : 'Dữ liệu học viên vừa được thay đổi nhưng chưa tải lại được; vui lòng bấm Làm mới.',
            refreshed ? 'success' : 'error'
          );
          return;
        }
        if (result?.status !== 'success') throw new Error(result?.message || 'Thanh toán thất bại');

        student.sessions = Array.isArray(result.sessions) ? result.sessions : Array(40).fill('');
        student.feeStatus = result.feeStatus || 'Đã đóng';
        recalculateCompletedSessions();
        closeModal('modal-payment');
        refreshActiveStudentView();
        refreshDataAfterMutation(30000);
        showToast(`Đã thanh toán cho ${student.name}`);
      } catch (error) {
        confirmButton.disabled = false;
        confirmButton.innerText = 'Xác nhận thanh toán';
        errorMessage.innerText = `Thanh toán thất bại: ${error.message}`;
        errorMessage.classList.remove('hidden');
        document.getElementById('modal-payment').classList.remove('hidden');
      }
    }

    function getFilteredPaymentHistory() {
      const studentQuery = String(document.getElementById('payment-filter-student')?.value || '')
        .trim()
        .toLocaleLowerCase('vi');
      const assistantFilter = String(document.getElementById('payment-filter-assistant')?.value || '');
      const fromDateInput = String(document.getElementById('payment-filter-from')?.value || '');
      const toDateInput = String(document.getElementById('payment-filter-to')?.value || '');
      const fromDate = parsePaymentFilterDate(fromDateInput);
      const toDate = parsePaymentFilterDate(toDateInput);
      if (fromDate === null) {
        return { error: 'Ngày bắt đầu không hợp lệ. Hãy nhập theo định dạng dd/mm/yyyy.', payments: [], students: [] };
      }
      if (toDate === null) {
        return { error: 'Ngày kết thúc không hợp lệ. Hãy nhập theo định dạng dd/mm/yyyy.', payments: [], students: [] };
      }
      if (fromDate && toDate && fromDate > toDate) {
        return { error: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.', payments: [], students: [] };
      }

      const students = paymentStudentsData.filter(student => {
        const searchableText = `${student.name || ''} ${student.id || ''}`.toLocaleLowerCase('vi');
        const assistants = normalizeAssistants(student.assistants);
        if (studentQuery && !searchableText.includes(studentQuery)) return false;
        if (assistantFilter === '__UNASSIGNED__' && assistants.length) return false;
        if (assistantFilter && assistantFilter !== '__UNASSIGNED__' && !assistants.includes(assistantFilter)) return false;
        return true;
      });
      const visibleStudentIds = new Set(students.map(student => String(student.id)));
      const payments = paymentHistoryData
        .filter(payment => {
          if (!visibleStudentIds.has(String(payment.studentId || ''))) return false;
          if (fromDate && String(payment.paidAt || '') < fromDate) return false;
          if (toDate && String(payment.paidAt || '') > toDate) return false;
          return true;
        })
        .sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || '')));
      return { payments, students, error: '' };
    }

    function parsePaymentFilterDate(value) {
      const input = String(value || '').trim();
      if (!input) return '';
      const match = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!match) return null;
      const day = Number(match[1]);
      const month = Number(match[2]);
      const year = Number(match[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        return null;
      }
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }

    function formatPaymentFilterDate(value) {
      const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
    }

    function syncPaymentFilterDatePicker(boundary) {
      const textInput = document.getElementById(`payment-filter-${boundary}`);
      const datePicker = document.getElementById(`payment-filter-${boundary}-picker`);
      if (!textInput || !datePicker) return;
      const parsedDate = parsePaymentFilterDate(textInput.value);
      datePicker.value = parsedDate || '';
      if (parsedDate) textInput.value = formatPaymentFilterDate(parsedDate);
    }

    function openPaymentFilterDatePicker(boundary) {
      const datePicker = document.getElementById(`payment-filter-${boundary}-picker`);
      if (!datePicker) return;
      if (typeof datePicker.showPicker === 'function') {
        datePicker.showPicker();
      } else {
        datePicker.focus();
        datePicker.click();
      }
    }

    function setPaymentFilterDateFromPicker(boundary) {
      const textInput = document.getElementById(`payment-filter-${boundary}`);
      const datePicker = document.getElementById(`payment-filter-${boundary}-picker`);
      if (!textInput || !datePicker) return;
      textInput.value = formatPaymentFilterDate(datePicker.value);
      renderPaymentHistory();
    }

    function updatePaymentAssistantFilter() {
      const select = document.getElementById('payment-filter-assistant');
      if (!select) return;
      const selectedAssistant = select.value;
      const assistants = [...new Set(paymentStudentsData.flatMap(student =>
        normalizeAssistants(student.assistants)
      ))].sort((left, right) => left.localeCompare(right, 'vi'));
      const hasUnassignedStudents = paymentStudentsData.some(student =>
        normalizeAssistants(student.assistants).length === 0
      );

      select.innerHTML = `<option value="">Tất cả trợ giảng</option>${hasUnassignedStudents
        ? '<option value="__UNASSIGNED__">Chưa phân công</option>'
        : ''}${assistants.map(name =>
          `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
        ).join('')}`;
      select.value = selectedAssistant;
    }

    function paymentDisplayDate(value) {
      const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return match ? `${match[3]}/${match[2]}` : '';
    }

    function getPaymentsForStudentMonth(payments, studentId, year, month) {
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;
      return payments.filter(payment =>
        String(payment.studentId || '') === String(studentId || '')
        && (
          (Array.isArray(payment.coveredMonths) && payment.coveredMonths.includes(monthKey))
          || (!Array.isArray(payment.coveredMonths) && String(payment.paidAt || '').slice(0, 7) === monthKey)
        )
      );
    }

    function updatePaymentHistoryActions() {
      const importButton = document.getElementById('payment-import-legacy-button');
      if (importButton) importButton.classList.toggle('hidden', !['director', 'manager'].includes(currentUserRole));
    }

    function resetPaymentHistoryFilters() {
      [
        'payment-filter-student', 'payment-filter-assistant',
        'payment-filter-from', 'payment-filter-to',
        'payment-filter-from-picker', 'payment-filter-to-picker'
      ]
        .forEach(id => {
          const filter = document.getElementById(id);
          if (filter) filter.value = '';
        });
      renderPaymentHistory();
    }

    function getPaymentCoverageMonths(periodStart, monthCount) {
      const match = String(periodStart || '').match(/^(\d{4})-(\d{2})$/);
      const count = Number(monthCount);
      if (!match || ![1, 3, 12, 24, 36].includes(count)) return [];
      const year = Number(match[1]);
      const month = Number(match[2]);
      if (month < 1 || month > 12) return [];
      return Array.from({ length: count }, (_value, index) => {
        const date = new Date(year, month - 1 + index, 1);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      });
    }

    function ensureLegacyPaymentModal() {
      let modal = document.getElementById('modal-legacy-payment');
      if (modal) return modal;
      modal = document.createElement('div');
      modal.id = 'modal-legacy-payment';
      modal.className = 'hidden fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/70 p-3 backdrop-blur-sm';
      modal.innerHTML = `
        <section role="dialog" aria-modal="true" aria-labelledby="legacy-payment-title" class="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div class="flex items-start justify-between gap-3 bg-emerald-800 p-4 text-white sm:p-5">
            <div>
              <h3 id="legacy-payment-title" class="text-base font-extrabold">Nhập lịch sử thanh toán cũ</h3>
              <p class="mt-1 text-xs text-emerald-100">Chỉ bổ sung lịch sử, không thay đổi điểm danh hay số buổi học.</p>
            </div>
            <button type="button" onclick="closeModal('modal-legacy-payment')" aria-label="Đóng" class="rounded-lg px-2 text-2xl leading-none text-white/80 hover:bg-white/10 hover:text-white">&times;</button>
          </div>
          <form id="legacy-payment-form" class="space-y-4 p-4 sm:p-5">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label class="block text-xs font-bold text-slate-700">Lọc theo trợ giảng
                <select id="legacy-payment-assistant-filter" onchange="updateLegacyPaymentStudentOptions()" class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100"></select>
              </label>
              <label class="block text-xs font-bold text-slate-700">Học viên đang theo học
                <select id="legacy-payment-student" required class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100"></select>
              </label>
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label id="legacy-payment-date-label" class="block text-xs font-bold text-slate-700">Ngày thanh toán</label>
                <div role="group" aria-labelledby="legacy-payment-date-label" class="mt-1.5 flex w-full items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-100">
                  <input id="legacy-payment-date-day" type="text" inputmode="numeric" maxlength="2" placeholder="dd" aria-label="Ngày thanh toán - ngày" autocomplete="off" class="w-8 bg-transparent text-center outline-none">
                  <span aria-hidden="true" class="text-slate-500">/</span>
                  <input id="legacy-payment-date-month" type="text" inputmode="numeric" maxlength="2" placeholder="mm" aria-label="Ngày thanh toán - tháng" autocomplete="off" class="w-8 bg-transparent text-center outline-none">
                  <span aria-hidden="true" class="text-slate-500">/</span>
                  <input id="legacy-payment-date-year" type="text" inputmode="numeric" maxlength="4" placeholder="yyyy" aria-label="Ngày thanh toán - năm" autocomplete="off" class="w-12 bg-transparent text-center outline-none">
                </div>
                <input id="legacy-payment-date" type="hidden">
              </div>
              <label class="block text-xs font-bold text-slate-700">Hình thức
                <select id="legacy-payment-method" class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100">
                  <option value="">Chưa rõ</option>
                  <option value="Tiền mặt">Tiền mặt</option>
                  <option value="Chuyển khoản">Chuyển khoản</option>
                  <option value="Khác">Khác</option>
                </select>
              </label>
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label class="block text-xs font-bold text-slate-700">Tháng bắt đầu được đóng
                <input id="legacy-payment-period-start" type="month" required class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100">
              </label>
              <label class="block text-xs font-bold text-slate-700">Số tháng
                <select id="legacy-payment-month-count" class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100">
                  <option value="1">1 tháng</option>
                  <option value="3">Combo · 3 tháng</option>
                </select>
              </label>
            </div>
            <p id="legacy-payment-coverage-preview" class="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800" role="status"></p>
            <label class="block text-xs font-bold text-slate-700">Ghi chú <span class="font-normal text-slate-400">(không bắt buộc)</span>
              <textarea id="legacy-payment-note" maxlength="1000" rows="2" class="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100" placeholder="Thông tin bổ sung nếu cần..."></textarea>
            </label>
            <p class="text-[11px] leading-relaxed text-slate-500">Các tháng không được chọn sẽ để trống. Bản ghi nhập cũ không có ảnh biên nhận.</p>
            <p id="legacy-payment-error" class="hidden rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-700" role="alert"></p>
            <div class="flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:justify-end">
              <button id="legacy-payment-delete" type="button" class="hidden rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100">Xóa thanh toán này</button>
              <button type="button" onclick="closeModal('modal-legacy-payment')" class="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50">Hủy</button>
              <button id="legacy-payment-submit" type="button" onclick="saveLegacyPayment()" class="rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800">Lưu lịch sử</button>
            </div>
          </form>
        </section>`;
      document.body.appendChild(modal);
      setupStudentDateInput('legacy-payment-date');
      const updateCoveragePreview = () => {
        const preview = document.getElementById('legacy-payment-coverage-preview');
        const periodStart = document.getElementById('legacy-payment-period-start')?.value;
        const monthCount = document.getElementById('legacy-payment-month-count')?.value;
        const months = getPaymentCoverageMonths(periodStart, monthCount)
          .map(value => {
            const [year, month] = value.split('-');
            return `${month}/${year}`;
          });
        if (preview) {
          preview.textContent = months.length
            ? `Sẽ ghi nhận: ${months.join(' · ')}`
            : 'Chọn tháng bắt đầu để xem các tháng sẽ được ghi nhận.';
        }
      };
      document.getElementById('legacy-payment-period-start').addEventListener('change', updateCoveragePreview);
      document.getElementById('legacy-payment-month-count').addEventListener('change', updateCoveragePreview);
      return modal;
    }

    function updateLegacyPaymentStudentOptions() {
      const assistantFilter = document.getElementById('legacy-payment-assistant-filter');
      const studentSelect = document.getElementById('legacy-payment-student');
      if (!assistantFilter || !studentSelect) return;
      const selectedAssistant = assistantFilter.value;
      const selectedStudentId = studentSelect.value;
      const students = [...paymentStudentsData]
        .filter(student => {
          const assistants = normalizeAssistants(student.assistants);
          if (selectedAssistant === '__UNASSIGNED__') return assistants.length === 0;
          return !selectedAssistant || assistants.includes(selectedAssistant);
        })
        .sort((left, right) => String(left.name || '').localeCompare(String(right.name || ''), 'vi'));
      studentSelect.innerHTML = students.length
        ? students.map(student => {
          const assistants = normalizeAssistants(student.assistants);
          const assignmentLabel = assistants.length ? assistants.join(', ') : 'Chưa phân công';
          return `<option value="${escapeHtml(String(student.id || ''))}">${escapeHtml(student.name || 'Chưa có tên')} · ${escapeHtml(String(student.id || ''))} — ${escapeHtml(assignmentLabel)}</option>`;
        }).join('')
        : '<option value="">Không có học viên trong nhóm trợ giảng này</option>';
      studentSelect.value = students.some(student => String(student.id || '') === selectedStudentId)
        ? selectedStudentId
        : String(students[0]?.id || '');
    }

    let legacyPaymentEditRowNumber = 0;

    function showLegacyPaymentImport() {
      const options = arguments[0] || {};
      if (!['director', 'manager'].includes(currentUserRole)) {
        showToast('Chỉ Giám đốc hoặc Quản lý được nhập lịch sử thanh toán cũ.', 'error');
        return;
      }
      if (!paymentStudentsData.length) {
        showToast('Chưa có danh sách học viên đang theo học để nhập lịch sử.', 'error');
        return;
      }
      const modal = ensureLegacyPaymentModal();
      const studentSelect = document.getElementById('legacy-payment-student');
      const assistantFilter = document.getElementById('legacy-payment-assistant-filter');
      const periodStart = document.getElementById('legacy-payment-period-start');
      const monthCount = document.getElementById('legacy-payment-month-count');
      const method = document.getElementById('legacy-payment-method');
      const note = document.getElementById('legacy-payment-note');
      const error = document.getElementById('legacy-payment-error');
      const today = getLocalDateInputValue();
      const fixedStudentId = String(options.studentId || '');
      const fixedStudent = paymentStudentsData.find(student => String(student.id || '') === fixedStudentId);
      const assistants = [...new Set(paymentStudentsData.flatMap(student =>
        normalizeAssistants(student.assistants)
      ))].sort((left, right) => left.localeCompare(right, 'vi'));
      const hasUnassignedStudents = paymentStudentsData.some(student =>
        normalizeAssistants(student.assistants).length === 0
      );
      assistantFilter.innerHTML = `<option value="">Tất cả trợ giảng</option>${hasUnassignedStudents
        ? '<option value="__UNASSIGNED__">Chưa phân công</option>'
        : ''}${assistants.map(name =>
          `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
        ).join('')}`;
      assistantFilter.value = '';
      studentSelect.innerHTML = '';
      updateLegacyPaymentStudentOptions();
      assistantFilter.parentElement.classList.toggle('hidden', Boolean(fixedStudent));
      studentSelect.disabled = Boolean(fixedStudent);
      if (fixedStudent) {
        studentSelect.innerHTML = `<option value="${escapeHtml(fixedStudentId)}">${escapeHtml(fixedStudent.name || 'Chưa có tên')} · ${escapeHtml(fixedStudentId)}</option>`;
        studentSelect.value = fixedStudentId;
      }
      setStudentDateInputValue('legacy-payment-date', formatPaymentFilterDate(today));
      periodStart.value = String(options.periodStart || today.slice(0, 7));
      monthCount.value = '1';
      method.value = '';
      note.value = '';
      error.textContent = '';
      error.classList.add('hidden');
      document.getElementById('legacy-payment-submit').disabled = false;
      document.getElementById('legacy-payment-submit').textContent = 'Lưu lịch sử';
      document.getElementById('legacy-payment-delete').classList.add('hidden');
      document.getElementById('legacy-payment-title').textContent = 'Nhập lịch sử thanh toán cũ';
      legacyPaymentEditRowNumber = 0;
      periodStart.dispatchEvent(new Event('change'));
      modal.classList.remove('hidden');
    }

    function showLegacyPaymentEdit(index) {
      if (!['director', 'manager'].includes(currentUserRole)) {
        showToast('Chỉ Giám đốc hoặc Quản lý được chỉnh sửa thanh toán.', 'error');
        return;
      }
      const payment = paymentHistoryData[index];
      if (!payment) return;
      const modal = ensureLegacyPaymentModal();
      const fixedStudent = paymentStudentsData.find(student => String(student.id || '') === String(payment.studentId || ''));
      const studentSelect = document.getElementById('legacy-payment-student');
      const assistantFilter = document.getElementById('legacy-payment-assistant-filter');
      const periodStart = document.getElementById('legacy-payment-period-start');
      const monthCount = document.getElementById('legacy-payment-month-count');
      const method = document.getElementById('legacy-payment-method');
      const note = document.getElementById('legacy-payment-note');
      const error = document.getElementById('legacy-payment-error');
      assistantFilter.parentElement.classList.add('hidden');
      studentSelect.disabled = true;
      studentSelect.innerHTML = `<option value="${escapeHtml(String(payment.studentId || ''))}">${escapeHtml(payment.studentName || fixedStudent?.name || 'Chưa có tên')} · ${escapeHtml(String(payment.studentId || ''))}</option>`;
      studentSelect.value = String(payment.studentId || '');
      setStudentDateInputValue('legacy-payment-date', formatPaymentFilterDate(payment.paidAt));
      periodStart.value = String(payment.coveredMonths?.[0] || String(payment.paidAt || '').slice(0, 7));
      const existingCount = Number(payment.coveredMonths?.length || 1);
      [12, 24, 36].forEach(count => {
        if (![...monthCount.options].some(option => Number(option.value) === count)) {
          monthCount.add(new Option(`${count} tháng`, String(count)));
        }
      });
      monthCount.value = String(existingCount);
      method.value = String(payment.paymentMethod || '');
      note.value = String(payment.note || '');
      error.textContent = '';
      error.classList.add('hidden');
      document.getElementById('legacy-payment-title').textContent = 'Chỉnh sửa thanh toán';
      document.getElementById('legacy-payment-submit').disabled = false;
      document.getElementById('legacy-payment-submit').textContent = 'Lưu thay đổi';
      const deleteButton = document.getElementById('legacy-payment-delete');
      deleteButton.classList.remove('hidden');
      deleteButton.onclick = () => {
        closeModal('modal-legacy-payment');
        showDeletePaymentConfirmation(index);
      };
      legacyPaymentEditRowNumber = Number(payment.rowNumber || 0);
      periodStart.dispatchEvent(new Event('change'));
      modal.classList.remove('hidden');
    }

    async function saveLegacyPayment() {
      const studentId = String(document.getElementById('legacy-payment-student')?.value || '');
      const paidAtInput = getStudentDateInputValue('legacy-payment-date');
      const paidAt = parsePaymentFilterDate(paidAtInput);
      const periodStart = String(document.getElementById('legacy-payment-period-start')?.value || '');
      const monthCount = Number(document.getElementById('legacy-payment-month-count')?.value);
      const button = document.getElementById('legacy-payment-submit');
      const error = document.getElementById('legacy-payment-error');
      if (!studentId || !paidAt || !getPaymentCoverageMonths(periodStart, monthCount).length) {
        error.textContent = 'Vui lòng chọn học viên, ngày thanh toán và tháng được đóng hợp lệ.';
        error.classList.remove('hidden');
        return;
      }
      button.disabled = true;
      button.textContent = 'Đang lưu...';
      error.textContent = '';
      error.classList.add('hidden');
      try {
        const payment = {
          paidAt,
          periodStart,
          monthCount,
          paymentMethod: String(document.getElementById('legacy-payment-method')?.value || ''),
          note: String(document.getElementById('legacy-payment-note')?.value || '').trim()
        };
        const result = legacyPaymentEditRowNumber
          ? await apiCall('updateLegacyPayment', { rowNumber: legacyPaymentEditRowNumber, studentId, payment })
          : await apiCall('addLegacyPayment', { studentId, payment });
        if (result?.status !== 'success') throw new Error(result?.message || 'Không lưu được lịch sử thanh toán.');
        closeModal('modal-legacy-payment');
        await loadPaymentHistory();
        showToast(result.message || 'Đã lưu lịch sử thanh toán cũ.', 'success');
      } catch (saveError) {
        error.textContent = `Không lưu được lịch sử: ${saveError.message}`;
        error.classList.remove('hidden');
        button.disabled = false;
        button.textContent = 'Lưu lịch sử';
      }
    }

    function renderPaymentHistory(direction = 0) {
      const body = document.getElementById('payment-history-body');
      const status = document.getElementById('payment-history-status');
      if (!body) return;
      const result = getFilteredPaymentHistory();
      if (result.error) {
        body.innerHTML = `<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-center font-semibold text-red-700">${escapeHtml(result.error)}</div>`;
        if (status) status.textContent = result.error;
        return;
      }
      const years = [...new Set(paymentHistoryData
        .flatMap(payment => {
          const coveredYears = (Array.isArray(payment.coveredMonths) ? payment.coveredMonths : [])
            .map(month => month.match(/^(\d{4})-\d{2}$/)?.[1])
            .filter(Boolean);
          const paidYear = String(payment.paidAt || '').match(/^(\d{4})-\d{2}-\d{2}$/)?.[1];
          return coveredYears.concat(paidYear || []);
        })
        .filter(Boolean))]
        .sort((a, b) => Number(b) - Number(a));
      if (!years.length) {
        const rangeDate = parsePaymentFilterDate(document.getElementById('payment-filter-to')?.value)
          || parsePaymentFilterDate(document.getElementById('payment-filter-from')?.value)
          || getLocalDateInputValue();
        years.push(rangeDate.slice(0, 4));
      }
      if (!selectedPaymentYear || !years.includes(selectedPaymentYear)) {
        selectedPaymentYear = years[0] || '';
      }
      const activeYear = selectedPaymentYear;
      const activeYearIndex = years.indexOf(activeYear);
      const renderYearCard = (year, animationDirection = 0) => {
        const paymentDateButtons = (student, monthPayments, mobile = false) => monthPayments.map(payment => {
          const paymentIndex = paymentHistoryData.indexOf(payment);
          return `<div class="payment-history-date-wrap inline-flex ${mobile ? 'w-full' : ''}">
            <button type="button" data-payment-detail="${paymentIndex}" aria-label="Xem chi tiết thanh toán ${escapeHtml(student.name || '')} ngày ${escapeHtml(paymentDisplayDate(payment.paidAt))}" title="Xem chi tiết thanh toán" class="payment-history-date-button inline-flex min-h-10 ${mobile ? 'flex-1' : 'min-w-[58px]'} items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono font-extrabold text-emerald-800 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-100 hover:shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">${escapeHtml(paymentDisplayDate(payment.paidAt))}</button>
            <button type="button" data-payment-menu="${paymentIndex}" aria-label="Mở thao tác chỉnh sửa giao dịch thanh toán ${escapeHtml(student.name || '')} ngày ${escapeHtml(paymentDisplayDate(payment.paidAt))}" title="Chỉnh sửa giao dịch" class="payment-history-menu-button inline-flex h-10 w-8 shrink-0 items-center justify-center rounded-lg p-0 text-base font-black leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-700">⋮</button>
          </div>`;
        }).join(' ');
        const renderDesktopRow = student => {
          const monthCells = Array.from({ length: 12 }, (_value, monthIndex) => {
            const monthPayments = getPaymentsForStudentMonth(result.payments, student.id, year, monthIndex + 1);
            const paymentButtons = paymentDateButtons(student, monthPayments) || '<span class="payment-empty-plus">＋</span>';
            const cellEditIndex = monthPayments.length ? paymentHistoryData.indexOf(monthPayments[0]) : -1;
            const cellData = cellEditIndex >= 0
              ? `data-payment-edit="${cellEditIndex}"`
              : `data-payment-empty="${escapeHtml(student.id)}|${year}-${String(monthIndex + 1).padStart(2, '0')}"`;
            return `<td ${cellData} class="payment-history-month-cell ${monthPayments.length ? 'is-paid' : ''} cursor-pointer"><div class="payment-history-month-inner">${paymentButtons}</div></td>`;
          }).join('');
          const initials = String(student.name || 'H').trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
          return `<tr class="payment-history-row">
            <td class="payment-history-student-cell">
              <div class="payment-history-student-inner">
                <div class="payment-history-student-avatar">${escapeHtml(initials || 'H')}</div>
                <div class="payment-history-student-copy"><strong>${escapeHtml(student.name || 'Chưa có tên')}</strong><span>${escapeHtml(student.id || '—')}</span></div>
              </div>
            </td>
            ${monthCells}
          </tr>`;
        };
        const renderMobileCard = student => {
          const monthCards = Array.from({ length: 12 }, (_value, monthIndex) => {
            const monthPayments = getPaymentsForStudentMonth(result.payments, student.id, year, monthIndex + 1);
            const paymentButtons = paymentDateButtons(student, monthPayments, true);
            const cellEditIndex = monthPayments.length ? paymentHistoryData.indexOf(monthPayments[0]) : -1;
            const cellData = cellEditIndex >= 0
              ? `data-payment-edit="${cellEditIndex}"`
              : `data-payment-empty="${escapeHtml(student.id)}|${year}-${String(monthIndex + 1).padStart(2, '0')}"`;
            return `<div ${cellData} class="payment-history-mobile-month ${monthPayments.length ? 'is-paid' : ''}">
              <span class="payment-history-mobile-month-label">Tháng ${monthIndex + 1}</span>
              <div class="payment-history-mobile-month-dates">${paymentButtons}</div>
            </div>`;
          }).join('');
          const initials = String(student.name || 'H').trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
          return `<article class="payment-history-mobile-student">
            <div class="payment-history-mobile-student-head">
              <div class="payment-history-student-avatar">${escapeHtml(initials || 'H')}</div>
              <div><h4>${escapeHtml(student.name || 'Chưa có tên')}</h4><span>${escapeHtml(student.id || '—')}</span></div>
            </div>
            <div class="payment-history-mobile-months">${monthCards}</div>
          </article>`;
        };
        const emptyState = '<div class="flex flex-col items-center gap-2 px-4 py-10 text-center text-slate-500"><span aria-hidden="true" class="text-3xl">🔎</span><span class="font-bold text-slate-700">Không tìm thấy học viên phù hợp</span><span class="text-xs">Thử đổi từ khóa hoặc xóa bộ lọc để xem lại danh sách.</span></div>';
        const animationClass = animationDirection > 0
          ? 'payment-year-card--next'
          : animationDirection < 0 ? 'payment-year-card--prev' : '';
        return `
          <section class="payment-year-card ${animationClass}" aria-label="Lịch sử học phí năm ${escapeHtml(year)}">
            <h3 class="payment-year-heading">
              <span aria-hidden="true" class="payment-year-icon">📅</span>
              <span><small>Năm học phí</small><strong>${escapeHtml(year)}</strong></span>
              <em>${result.students.length} học viên</em>
            </h3>
            <div class="payment-history-desktop hidden md:block">
              <div class="payment-history-scroll">
                <table class="w-full min-w-[1120px] border-collapse text-left text-xs">
                  <thead class="bg-slate-50 text-slate-600">
                    <tr>
                      <th class="payment-history-student-heading">Học viên</th>
                      ${Array.from({ length: 12 }, (_value, index) => `<th class="payment-history-month-heading" aria-label="Tháng ${index + 1}"><span>THÁNG</span>${index + 1}</th>`).join('')}
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 bg-white">
                    ${result.students.length ? result.students.map(renderDesktopRow).join('') : `<tr><td colspan="13">${emptyState}</td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>
            <div class="payment-history-mobile md:hidden">
              ${result.students.length ? result.students.map(renderMobileCard).join('') : emptyState}
            </div>
          </section>`;
      };
      const yearOptions = years.map(year =>
        `<option value="${escapeHtml(year)}" ${year === activeYear ? 'selected' : ''}>${escapeHtml(year)}</option>`
      ).join('');
      const switcher = `
        <div class="payment-year-switcher" aria-label="Chuyển năm học phí">
          <button type="button" data-year-prev aria-label="Năm trước" title="Năm trước" ${activeYearIndex >= years.length - 1 ? 'disabled' : ''}>‹</button>
          <div>
            <span>Năm học phí</span>
            <select data-year-select aria-label="Chọn năm học phí">${yearOptions}</select>
          </div>
          <button type="button" data-year-next aria-label="Năm sau" title="Năm sau" ${activeYearIndex <= 0 ? 'disabled' : ''}>›</button>
        </div>`;
      body.innerHTML = switcher + renderYearCard(activeYear, direction);
      body.querySelectorAll('[data-payment-edit]').forEach(element => {
        element.addEventListener('click', event => {
          if (element.tagName === 'BUTTON') event.stopPropagation();
          showLegacyPaymentEdit(Number(element.dataset.paymentEdit));
        });
      });
      body.querySelectorAll('[data-payment-detail]').forEach(button => {
        button.addEventListener('click', event => {
          event.stopPropagation();
          openPaymentHistoryDetails(Number(button.dataset.paymentDetail));
        });
      });
      body.querySelectorAll('[data-payment-delete]').forEach(button => {
        button.addEventListener('click', event => {
          event.stopPropagation();
          showDeletePaymentConfirmation(Number(button.dataset.paymentDelete));
        });
      });
      body.querySelectorAll('[data-payment-menu]').forEach(button => {
        button.addEventListener('click', event => {
          event.stopPropagation();
          openPaymentActionMenu(Number(button.dataset.paymentMenu), button);
        });
      });
      const changeYear = (year, animationDirection) => {
        if (!year || year === selectedPaymentYear || !years.includes(year)) return;
        selectedPaymentYear = year;
        renderPaymentHistory(animationDirection);
      };
      body.querySelector('[data-year-prev]')?.addEventListener('click', () => {
        const nextYear = years[activeYearIndex + 1];
        changeYear(nextYear, -1);
      });
      body.querySelector('[data-year-next]')?.addEventListener('click', () => {
        const nextYear = years[activeYearIndex - 1];
        changeYear(nextYear, 1);
      });
      body.querySelector('[data-year-select]')?.addEventListener('change', event => {
        const nextYear = String(event.target.value || '');
        const nextIndex = years.indexOf(nextYear);
        changeYear(nextYear, nextIndex < activeYearIndex ? 1 : -1);
      });
      body.querySelectorAll('[data-payment-empty]').forEach(cell => {
        cell.addEventListener('click', event => {
          if (event.target.closest('[data-payment-edit]')) return;
          const [studentId, periodStart] = String(cell.dataset.paymentEmpty || '').split('|');
          showLegacyPaymentImport({ studentId, periodStart });
        });
      });
      if (status) status.textContent = '';
    }

    function openPaymentActionMenu(index, anchor) {
      const payment = paymentHistoryData[index];
      if (!payment) return;
      let menu = document.getElementById('payment-action-menu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'payment-action-menu';
        menu.className = 'payment-action-menu';
        menu.setAttribute('role', 'menu');
        document.body.appendChild(menu);
        document.addEventListener('pointerdown', event => {
          if (!menu.contains(event.target) && !event.target.closest('[data-payment-menu]')) menu.classList.remove('is-open');
        });
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape') menu.classList.remove('is-open');
        });
        window.addEventListener('resize', () => menu.classList.remove('is-open'));
        window.addEventListener('scroll', () => menu.classList.remove('is-open'), true);
      }
      menu.innerHTML = `
        <button type="button" role="menuitem" data-payment-menu-edit="${index}" class="payment-action-menu-item">
          <span aria-hidden="true">✎</span><span>Chỉnh sửa ngày</span>
        </button>
        <button type="button" role="menuitem" data-payment-menu-date-delete="${index}" class="payment-action-menu-item payment-action-menu-item--danger">
          <span aria-hidden="true">⌫</span><span>Xóa lịch sử ngày ${escapeHtml(paymentDisplayDate(payment.paidAt))}</span>
        </button>
        <button type="button" role="menuitem" data-payment-menu-delete="${index}" class="payment-action-menu-item payment-action-menu-item--danger">
          <span aria-hidden="true">×</span><span>Xóa giao dịch</span>
        </button>`;
      menu.querySelector('[data-payment-menu-edit]').addEventListener('click', () => {
        menu.classList.remove('is-open');
        showLegacyPaymentEdit(index);
      });
      menu.querySelector('[data-payment-menu-date-delete]').addEventListener('click', () => {
        menu.classList.remove('is-open');
        showDeletePaymentDateConfirmation(index);
      });
      menu.querySelector('[data-payment-menu-delete]').addEventListener('click', () => {
        menu.classList.remove('is-open');
        showDeletePaymentConfirmation(index);
      });
      const rect = anchor.getBoundingClientRect();
      menu.classList.add('is-open');
      const menuRect = menu.getBoundingClientRect();
      let left = rect.right - menuRect.width;
      let top = rect.bottom + 6;
      left = Math.max(8, Math.min(left, window.innerWidth - menuRect.width - 8));
      if (top + menuRect.height > window.innerHeight - 8) top = rect.top - menuRect.height - 6;
      top = Math.max(8, top);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }

    function ensureDeletePaymentModal() {
      let modal = document.getElementById('modal-delete-payment');
      if (modal) return modal;
      modal = document.createElement('div');
      modal.id = 'modal-delete-payment';
      modal.className = 'delete-payment-modal-overlay hidden fixed inset-0 z-[75] flex items-center justify-center p-3';
      modal.innerHTML = `
        <section role="dialog" aria-modal="true" aria-labelledby="delete-payment-title" class="delete-payment-modal w-full">
          <div class="delete-payment-modal-header">
            <div class="delete-payment-modal-header-content">
              <div class="delete-payment-modal-icon">🗑️</div>
              <div class="delete-payment-modal-heading">
                <p>Xác nhận thao tác</p>
                <h3 id="delete-payment-title">Xóa giao dịch thanh toán</h3>
                <span id="delete-payment-summary"></span>
              </div>
              <button type="button" onclick="closeModal('modal-delete-payment')" aria-label="Đóng" class="delete-payment-modal-close">&times;</button>
            </div>
          </div>
          <div class="delete-payment-modal-body">
            <div class="delete-payment-info">
              <p id="delete-payment-info-text">Giao dịch sẽ bị xóa khỏi lịch sử thanh toán. Ảnh biên nhận hoặc ảnh xem trước, nếu có, sẽ được đưa vào thùng rác.</p>
            </div>
            <div class="delete-payment-warning">
              <span aria-hidden="true">⚠️</span>
              <div>
                <strong>Điểm danh/buổi học không được tự hoàn tác</strong>
                <p>Sau khi xóa, bạn phải sửa điểm danh hoặc buổi học thủ công nếu cần hoàn tác.</p>
              </div>
            </div>
            <button id="delete-payment-confirm" type="button" class="delete-payment-option-button delete-payment-option-button--danger hidden">Xóa giao dịch</button>
            <button id="delete-payment-date-all" type="button" class="delete-payment-option-button delete-payment-option-button--danger hidden">Xóa toàn bộ lịch sử ngày này</button>
            <button type="button" onclick="closeModal('modal-delete-payment')" class="delete-payment-cancel">Hủy, giữ giao dịch</button>
          </div>
        </section>`;
      document.body.appendChild(modal);
      return modal;
    }

    function showDeletePaymentConfirmation(index) {
      if (!['director', 'manager'].includes(currentUserRole)) {
        showToast('Chỉ Giám đốc hoặc Quản lý được xóa thanh toán.', 'error');
        return;
      }
      const payment = paymentHistoryData[index];
      if (!payment) return;
      const modal = ensureDeletePaymentModal();
      document.getElementById('delete-payment-title').textContent = 'Xóa giao dịch thanh toán';
      document.getElementById('delete-payment-info-text').textContent =
        'Giao dịch sẽ bị xóa khỏi lịch sử thanh toán. Ảnh biên nhận hoặc ảnh xem trước, nếu có, sẽ được đưa vào thùng rác.';
      const confirmButton = document.getElementById('delete-payment-confirm');
      confirmButton.classList.remove('hidden');
      confirmButton.disabled = false;
      confirmButton.textContent = 'Xóa giao dịch';
      document.getElementById('delete-payment-date-all').classList.add('hidden');
      document.getElementById('delete-payment-summary').textContent =
        `${payment.studentName || payment.studentId || 'Học viên'} · ${paymentDisplayDate(payment.paidAt)}`;
      confirmButton.onclick = () => void deletePaymentRecord(payment);
      modal.classList.remove('hidden');
    }

    function showDeletePaymentDateConfirmation(index) {
      if (!['director', 'manager'].includes(currentUserRole)) {
        showToast('Chỉ Giám đốc hoặc Quản lý được xóa lịch sử thanh toán.', 'error');
        return;
      }
      const payment = paymentHistoryData[index];
      if (!payment) return;
      const modal = ensureDeletePaymentModal();
      document.getElementById('delete-payment-title').textContent = 'Xóa lịch sử thanh toán ngày này';
      document.getElementById('delete-payment-info-text').textContent =
        'Tất cả giao dịch của học viên này tại ngày đang chọn sẽ bị xóa khỏi lịch sử thanh toán.';
      document.getElementById('delete-payment-confirm').classList.add('hidden');
      document.getElementById('delete-payment-summary').textContent =
        `${payment.studentName || payment.studentId || 'Học viên'} · ${paymentDisplayDate(payment.paidAt)}`;
      const dateButton = document.getElementById('delete-payment-date-all');
      dateButton.classList.remove('hidden');
      dateButton.onclick = () => void deletePaymentDateRecord(payment);
      modal.classList.remove('hidden');
    }

    async function deletePaymentDateRecord(payment) {
      const button = document.getElementById('delete-payment-date-all');
      button.disabled = true;
      button.textContent = 'Đang xóa...';
      try {
        const result = await apiCall('deletePaymentDate', {
          studentId: payment.studentId,
          paidAt: payment.paidAt
        });
        if (result?.status !== 'success') throw new Error(result?.message || 'Không xóa được lịch sử thanh toán.');
        closeModal('modal-delete-payment');
        await loadPaymentHistory();
        showToast(
          result.warning || `Đã xóa ${result.deletedCount || 0} giao dịch tại ngày ${paymentDisplayDate(payment.paidAt)}.`,
          result.warning ? 'error' : 'success'
        );
      } catch (error) {
        showToast(`Không xóa được lịch sử: ${error.message}`, 'error');
        button.disabled = false;
        button.textContent = 'Xóa toàn bộ lịch sử ngày này';
      }
    }

    async function deletePaymentRecord(payment) {
      const button = document.getElementById('delete-payment-confirm');
      button.disabled = true;
      button.textContent = 'Đang xóa...';
      try {
        const result = await apiCall('deletePayment', {
          rowNumber: payment.rowNumber,
          studentId: payment.studentId
        });
        if (result?.status !== 'success') throw new Error(result?.message || 'Không xóa được giao dịch.');
        closeModal('modal-delete-payment');
        await loadPaymentHistory();
        showToast(result.warning || 'Đã xóa giao dịch khỏi lịch sử.', result.warning ? 'error' : 'success');
      } catch (error) {
        showToast(`Không xóa được giao dịch: ${error.message}`, 'error');
        button.disabled = false;
        button.textContent = 'Xóa giao dịch';
      }
    }

    function beginPaymentDateEdit(button, index) {
      const payment = paymentHistoryData[index];
      if (!payment || !['director', 'manager'].includes(currentUserRole)) {
        if (payment) showToast('Chỉ Giám đốc hoặc Quản lý được chỉnh ngày thanh toán.', 'error');
        return;
      }
      const input = document.createElement('input');
      input.type = 'date';
      input.value = String(payment.paidAt || '');
      input.className = 'payment-history-date-edit min-h-10 w-full rounded-lg border-2 border-amber-400 bg-white px-2 py-1 text-center font-mono text-xs font-bold text-slate-800 outline-none focus:border-amber-600';
      input.setAttribute('aria-label', `Chỉnh ngày thanh toán ${payment.studentName || ''}`);
      button.replaceWith(input);
      input.focus();
      input.select();

      let finished = false;
      const cancelEdit = () => {
        if (finished) return;
        finished = true;
        renderPaymentHistory();
      };
      const saveEdit = async () => {
        if (finished) return;
        finished = true;
        const paidAt = String(input.value || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(paidAt)) {
          showToast('Ngày thanh toán không hợp lệ.', 'error');
          renderPaymentHistory();
          return;
        }
        input.disabled = true;
        try {
          const result = await apiCall('updatePaymentDate', {
            rowNumber: payment.rowNumber,
            paidAt
          });
          if (result?.status !== 'success') throw new Error(result?.message || 'Không lưu được ngày thanh toán.');
          payment.paidAt = paidAt;
          renderPaymentHistory();
          showToast(result.message || 'Đã cập nhật ngày thanh toán.', 'success');
        } catch (error) {
          showToast(`Không lưu được ngày thanh toán: ${error.message}`, 'error');
          renderPaymentHistory();
        }
      };
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          void saveEdit();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          cancelEdit();
        }
      });
      input.addEventListener('blur', () => void saveEdit());
    }

    async function loadPaymentHistory(showMessage = false) {
      const status = document.getElementById('payment-history-status');
      if (!status) return;
      status.textContent = 'Đang tải lịch sử thanh toán...';
      try {
        const result = await apiCall('getPayments');
        if (result?.status !== 'success'
          || !Array.isArray(result.payments)
          || !Array.isArray(result.students)) {
          throw new Error(result?.message || 'Dữ liệu lịch sử thanh toán không hợp lệ.');
        }
        paymentHistoryData = result.payments;
        paymentStudentsData = result.students;
        updatePaymentAssistantFilter();
        updatePaymentHistoryActions();
        renderPaymentHistory();
        if (showMessage) showToast('Đã làm mới lịch sử thanh toán.', 'success');
      } catch (error) {
        paymentHistoryData = [];
        paymentStudentsData = [];
        updatePaymentAssistantFilter();
        renderPaymentHistory();
        status.textContent = `Không tải được lịch sử thanh toán: ${error.message}`;
        showToast(status.textContent, 'error');
      }
    }

    function ensurePaymentDetailsModal() {
      let modal = document.getElementById('modal-payment-details');
      if (modal) return modal;
      modal = document.createElement('div');
      modal.id = 'modal-payment-details';
      modal.className = 'hidden fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/80 p-3 backdrop-blur-sm';
      modal.innerHTML = `
        <section role="dialog" aria-modal="true" aria-labelledby="payment-details-title" class="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div class="flex items-center justify-between bg-emerald-800 p-4 text-white">
            <h3 id="payment-details-title" class="text-sm font-bold uppercase">Chi tiết thanh toán</h3>
            <button type="button" onclick="closeModal('modal-payment-details')" aria-label="Đóng" class="p-1 text-2xl leading-none">&times;</button>
          </div>
          <div class="space-y-3 overflow-y-auto p-4">
            <div id="payment-details-summary" class="grid grid-cols-2 gap-2 text-xs"></div>
            <p id="payment-details-status" class="text-xs text-slate-500" role="status"></p>
            <img id="payment-details-image" alt="Ảnh xem trước biên nhận thanh toán" class="hidden max-h-[60vh] w-full rounded-lg border border-slate-200 object-contain">
            <a id="payment-details-drive-link" class="hidden text-xs font-bold text-emerald-800 underline" target="_blank" rel="noopener noreferrer">Mở ảnh gốc trên Google Drive</a>
          </div>
        </section>`;
      document.body.appendChild(modal);
      return modal;
    }

    async function openPaymentHistoryDetails(index) {
      const payment = paymentHistoryData[index];
      if (!payment) return;
      const requestSequence = ++paymentDetailsRequestSequence;
      const modal = ensurePaymentDetailsModal();
      const summary = document.getElementById('payment-details-summary');
      const status = document.getElementById('payment-details-status');
      const image = document.getElementById('payment-details-image');
      const driveLink = document.getElementById('payment-details-drive-link');
      const fields = [
        ['Ngày thanh toán', paymentDisplayDate(payment.paidAt)],
        ['Mã học viên', payment.studentId],
        ['Học viên', payment.studentName],
        ['Trợ giảng phân công', payment.assistantName || 'Chưa phân công'],
        ['Cấp độ / lớp', [payment.academicLevel, payment.classType].filter(Boolean).join(' / ') || '—'],
        ['Hình thức', payment.paymentMethod],
        ['Tháng được ghi nhận', (payment.coveredMonths || []).map(month => {
          const [year, monthNumber] = month.split('-');
          return `${monthNumber}/${year}`;
        }).join(', ') || '—'],
        ['Loại dữ liệu', payment.isLegacy ? 'Lịch sử nhập bổ sung' : 'Thanh toán mới'],
        ['Người ghi nhận', payment.recordedBy || '—'],
        ['Ghi chú', payment.note || '—']
      ];
      summary.innerHTML = fields.map(([label, value]) =>
        `<div class="rounded-lg bg-slate-50 p-2"><span class="block text-slate-500">${escapeHtml(label)}</span><strong class="mt-1 block text-slate-800">${escapeHtml(value || '—')}</strong></div>`
      ).join('');
      image.classList.add('hidden');
      image.removeAttribute('src');
      driveLink.classList.add('hidden');
      status.className = 'text-xs text-slate-500';
      modal.classList.remove('hidden');
      if (!payment.receiptUrl) {
        status.textContent = payment.isLegacy
          ? 'Đây là dữ liệu lịch sử nhập bổ sung; không có ảnh biên nhận.'
          : 'Giao dịch này chưa có ảnh biên nhận.';
        return;
      }
      driveLink.href = payment.receiptUrl;
      driveLink.classList.remove('hidden');
      const cachedThumbnail = getPaymentReceiptThumbnailCache(payment.receiptUrl);
      if (cachedThumbnail) {
        image.src = cachedThumbnail;
        image.classList.remove('hidden');
        status.textContent = 'Đang hiển thị ảnh xem trước đã lưu trong phiên. Mở ảnh gốc trên Drive để xem đầy đủ.';
        return;
      }

      status.textContent = 'Đang tải ảnh xem trước...';
      try {
        const result = await apiCall('getPaymentReceipt', {
          studentId: payment.studentId,
          receiptUrl: payment.receiptUrl,
          imageType: 'thumbnail'
        });
        if (requestSequence !== paymentDetailsRequestSequence) return;
        if (result?.status !== 'success' || !result.dataUrl) {
          throw new Error(result?.message || 'Không tải được ảnh biên nhận.');
        }

        let previewDataUrl = result.dataUrl;
        let previewWasGenerated = false;
        if (result.isThumbnail !== true) {
          try {
            const originalFile = await paymentReceiptDataUrlToFile(result.dataUrl);
            const thumbnailFile = await createPaymentReceiptThumbnail(originalFile);
            previewDataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(new Error('Không đọc được ảnh xem trước.'));
              reader.readAsDataURL(thumbnailFile);
            });
            previewWasGenerated = true;
          } catch (thumbnailError) {
            console.warn('Không tạo được ảnh xem trước cho biên nhận cũ:', thumbnailError);
          }
        }
        if (requestSequence !== paymentDetailsRequestSequence) return;
        image.src = previewDataUrl;
        image.classList.remove('hidden');
        if (result.isThumbnail === true || previewWasGenerated) {
          setPaymentReceiptThumbnailCache(payment.receiptUrl, previewDataUrl);
          status.textContent = previewWasGenerated
            ? 'Đã tạo ảnh xem trước cho biên nhận cũ trong phiên. Mở ảnh gốc trên Drive để xem đầy đủ.'
            : 'Ảnh xem trước đã tải. Mở ảnh gốc trên Drive để xem đầy đủ.';
        } else {
          status.textContent = 'Không tạo được ảnh xem trước; đang hiển thị ảnh gốc. Mở ảnh gốc trên Drive để xem đầy đủ.';
        }
      } catch (error) {
        if (requestSequence !== paymentDetailsRequestSequence) return;
        status.textContent = `Không tải được ảnh biên nhận: ${error.message}`;
        status.className = 'text-xs font-semibold text-red-700';
      }
    }

    async function exportPaymentHistoryExcel() {
      const fromDateInput = String(document.getElementById('payment-filter-from')?.value || '');
      const toDateInput = String(document.getElementById('payment-filter-to')?.value || '');
      if (!fromDateInput || !toDateInput) {
        showToast('Hãy chọn cả ngày bắt đầu và ngày kết thúc để xuất Excel.', 'error');
        return;
      }
      const filtered = getFilteredPaymentHistory();
      if (filtered.error) {
        showToast(filtered.error, 'error');
        return;
      }
      const fromDate = parsePaymentFilterDate(fromDateInput);
      const toDate = parsePaymentFilterDate(toDateInput);
      try {
        await loadOptionalLibrary('xlsx');
        const rows = filtered.payments.map(payment => ({
          'Ngày thanh toán': paymentDisplayDate(payment.paidAt),
          'Tháng được ghi nhận': (payment.coveredMonths || []).join(', '),
          'Loại dữ liệu': payment.isLegacy ? 'Lịch sử nhập bổ sung' : 'Thanh toán mới',
          'Mã học viên': payment.studentId || '',
          'Tên học viên': payment.studentName || '',
          'Trợ giảng phân công': payment.assistantName || '',
          'Cấp độ': payment.academicLevel || '',
          'Loại lớp': payment.classType || '',
          'Hình thức thanh toán': payment.paymentMethod || '',
          'Ảnh biên nhận (Google Drive)': payment.receiptUrl || '',
          'Người ghi nhận': payment.recordedBy || '',
          'Ghi chú': payment.note || ''
        }));
        const worksheet = XLSX.utils.json_to_sheet(rows, {
          header: [
            'Ngày thanh toán', 'Tháng được ghi nhận', 'Loại dữ liệu', 'Mã học viên', 'Tên học viên', 'Trợ giảng phân công',
            'Cấp độ', 'Loại lớp', 'Hình thức thanh toán', 'Ảnh biên nhận (Google Drive)',
            'Người ghi nhận', 'Ghi chú'
          ]
        });
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'ThanhToan');
        XLSX.writeFile(workbook, `ThienVyGlobal_ThanhToan_${fromDate}_${toDate}.xlsx`);
      } catch (error) {
        showToast(`Không xuất được Excel: ${error.message}`, 'error');
      }
    }

    const APP_PAGE_ROUTES = {
      'page-admin-master': 'index.html',
      'page-student-profiles': 'profiles.html',
      'page-director-list': 'assignments.html',
      'page-director-attendance': 'attendance.html',
      'page-daily-summary': 'daily-summary.html',
      'page-inactive-students': 'inactive-students.html',
      'page-manage-teachers': 'teachers.html',
      'page-manage-levels': 'levels.html',
      'page-teacher-attendance': 'teacher-attendance.html',
      'page-change-password': 'change-password.html',
      'page-director-weekly-schedule': 'weekly-schedule.html',
      'page-payment-history': 'payment-history.html'
    };

    function showPage(pageId) {
      if (pageId === 'page-schedule') pageId = 'page-director-list';
      const hasDirectorPermissions = ['director', 'manager'].includes(currentUserRole);
      if (pageId === 'page-director-attendance' && !hasDirectorPermissions) {
        showToast('Chức năng điểm danh riêng chỉ dành cho giám đốc.', 'error');
        pageId = 'page-teacher-attendance';
      }
      if (!hasDirectorPermissions
        && !(currentUserRole === 'teacher'
          && ['page-director-list', 'page-director-weekly-schedule'].includes(pageId))
        && pageId !== 'page-teacher-attendance'
        && pageId !== 'page-payment-history'
        && pageId !== 'page-change-password') {
        showToast('Trang này chỉ dành cho giám đốc.', 'error');
        pageId = 'page-teacher-attendance';
      }
      const route = APP_PAGE_ROUTES[pageId];
      if (!route) return;
      if (window.location.pathname.split('/').pop() !== route) {
        sessionStorage.setItem('TV_GLOBAL_PAGE', pageId);
        window.location.assign(route);
        return;
      }
      const target = document.getElementById(pageId);
      if (target) target.classList.remove('hidden');
      if (pageId === 'page-director-list') {
        const isTeacherScheduleView = currentUserRole === 'teacher';
        ['director-assignment-admin-actions', 'director-assignment-admin-filters', 'director-assignment-admin-table']
          .forEach(id => document.getElementById(id)?.classList.toggle('hidden', isTeacherScheduleView));
        document.getElementById('schedule-student-browser')?.classList.toggle('hidden', !isTeacherScheduleView);
        if (isTeacherScheduleView) {
          void loadScheduleDirectory().catch(error => {
            showToast(`Không tải được lịch học: ${error.message}`, 'error');
          });
        } else {
          void fetchScheduleData().catch(error => {
            console.warn('Không thể tải trước dữ liệu lịch học:', error);
          });
        }
      }
      if (pageId === 'page-director-weekly-schedule') void loadDirectorWeeklySchedule();
      document.querySelectorAll('#admin-nav-buttons button[onclick]').forEach(button => {
        const isCurrentPage = button.getAttribute('onclick') === `showPage('${pageId}')`;
        if (isCurrentPage) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      });
      sessionStorage.setItem('TV_GLOBAL_PAGE', pageId);
      document.body.dataset.appPage = pageId;
      renderStudentPage(pageId);
      if (pageId === 'page-payment-history') void loadPaymentHistory();
    }

    function handleHomeBrandClick(event) {
      event.preventDefault();
      showPage('page-admin-master');
    }

    document.querySelectorAll('.home-brand').forEach(link => {
      link.addEventListener('click', handleHomeBrandClick);
    });

    function updateTrackerNavigation() {
      const teacherLink = document.getElementById('teacher-tracker-link');
      const managerLink = document.getElementById('manager-tracker-link');
      const nav = document.getElementById('teacher-tracker-nav');
      const assignmentLink = document.getElementById('teacher-manager-assignment-link');
      const dailySummaryLink = document.getElementById('manager-daily-summary-link');
      const isAssistant = ['teacher', 'manager'].includes(currentUserRole);
      const isManager = currentUserRole === 'manager';
      if (nav) nav.classList.toggle('hidden', !isAssistant || !trackerManagerLoaded);
      if (teacherLink) teacherLink.classList.toggle('hidden', !isAssistant);
      if (managerLink) managerLink.classList.toggle('hidden', !isManager);
      if (assignmentLink) assignmentLink.classList.toggle('hidden', !isManager);
      if (dailySummaryLink) dailySummaryLink.classList.toggle('hidden', !isManager);
      const taskPanel = document.getElementById('teacher-task-panel');
      if (taskPanel) taskPanel.classList.toggle('hidden', !isAssistant);
    }

    function openTeacherTasks() {
      const panel = document.getElementById('teacher-task-panel');
      if (!panel) return;
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      loadTeacherTrackerTasks();
    }

    function teacherTaskStatus(task) {
      if (task.status === 'COMPLETED') return 'Hoàn thành';
      if (task.status === 'PENDING') return 'Chờ duyệt';
      if (task.status === 'IN_PROGRESS') return 'Đang làm';
      if (task.status === 'NEW') return 'Mới giao';
      return task.status || 'Chưa rõ';
    }

    function isTeacherPersonalTask(task) {
      const assignees = Array.isArray(task.assignees) ? task.assignees : [];
      return [3, 4].includes(Number(task.priority))
        && assignees.length === 1
        && assignees[0] === task.createdBy
        && task.createdBy === currentUserName;
    }

    function trackerDateValue(value) {
      if (value instanceof Date && Number.isFinite(value.getTime())) {
        return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
      }
      const raw = String(value || '').trim();
      let match = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (match) return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
      match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
      if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
      const parsed = new Date(raw);
      return Number.isFinite(parsed.getTime())
        ? `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`
        : '';
    }

    function trackerTimeValue(value) {
      if (value instanceof Date && Number.isFinite(value.getTime())) {
        return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
      }
      const raw = String(value || '').trim();
      const match = raw.match(/(?:^|[\sT])(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?=\s|Z|[+-]|$)/);
      return match ? `${match[1].padStart(2, '0')}:${match[2]}` : '';
    }

    function trackerTaskGantt(task, status) {
      const startDate = trackerDateValue(task.startDate || task.deadline);
      const endDate = trackerDateValue(task.deadline);
      if (!startDate || !endDate) return '<div class="mt-2 text-xs text-slate-500">Chưa đặt hạn</div>';
      const startParts = startDate.split('-').map(Number);
      const endParts = endDate.split('-').map(Number);
      const startOrdinal = Date.UTC(startParts[0], startParts[1] - 1, startParts[2]) / 86400000;
      const endOrdinal = Date.UTC(endParts[0], endParts[1] - 1, endParts[2]) / 86400000;
      const duration = Math.max(1, endOrdinal - startOrdinal + 1);
      const firstWeekday = (new Date(startOrdinal * 86400000).getUTCDay() + 6) % 7;
      const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
      const activeClass = status === 'COMPLETED' ? 'bg-emerald-600'
        : status === 'PENDING' ? 'bg-amber-500'
          : status === 'OVERDUE' ? 'bg-red-500' : 'bg-[#8B1515]';
      const days = labels.map((_, index) => {
        const offset = (index - firstWeekday + 7) % 7;
        const active = offset < Math.min(duration, 7);
        return `<span class="tracker-gantt-day ${active ? activeClass : 'bg-slate-200'}"></span>`;
      }).join('');
      const [startYear, startMonth, startDay] = startDate.split('-');
      const [endYear, endMonth, endDay] = endDate.split('-');
      const deadlineTime = trackerTimeValue(task.deadlineTime);
      const startLabel = `${startDay}/${startMonth}/${startYear}`;
      const endLabel = `${endDay}/${endMonth}/${endYear}${deadlineTime ? ` · ${deadlineTime}` : ''}`;
      return `<div class="tracker-gantt mt-2" aria-label="Thời gian thực hiện: ${startLabel} đến ${endLabel}">
        <div class="flex justify-between gap-2 text-[10px] text-slate-500"><span>Bắt đầu ${startLabel}</span><span>Hạn ${endLabel}</span></div>
        <div class="tracker-gantt-labels" aria-hidden="true">${labels.map(day => `<span>${day}</span>`).join('')}</div>
        <div class="tracker-gantt-days" aria-hidden="true">${days}</div>
      </div>`;
    }

    function teacherTaskIsOverdue(task) {
      if (!task.deadline || ['COMPLETED', 'PENDING'].includes(task.status)) return false;
      if (teacherTaskHasSubmittedOutput(task, currentUserName)) return false;
      const date = trackerDateValue(task.deadline);
      if (!date) return false;
      const time = trackerTimeValue(task.deadlineTime) || '23:59';
      const deadline = new Date(`${date}T${time}:00`);
      return !Number.isNaN(deadline.getTime()) && deadline < new Date();
    }

    function teacherTaskHasSubmittedOutput(task, teacherName) {
      const submission = task.completionSubmissions?.[teacherName];
      return Boolean(submission?.submitted && String(submission.note || '').trim());
    }

    function teacherTaskWasSubmittedLate(task, teacherName) {
      if (!isTeacherPersonalTask(task) && ['COMPLETED', 'ARCHIVED'].includes(task.status)) return false;
      const submission = task.completionSubmissions?.[teacherName];
      if (!teacherTaskHasSubmittedOutput(task, teacherName) || !submission.submittedAt) return false;
      const deadline = trackerTaskDeadline(task);
      const submittedAt = new Date(submission.submittedAt);
      return Boolean(deadline && Number.isFinite(submittedAt.getTime()) && submittedAt > deadline);
    }

    function trackerMonthKey(value) {
      const date = trackerDateValue(value);
      return date ? date.slice(0, 7) : '';
    }

    function trackerTaskDeadline(task) {
      const date = trackerDateValue(task.deadline);
      if (!date) return null;
      const time = trackerTimeValue(task.deadlineTime) || '23:59';
      const deadline = new Date(`${date}T${time}:00`);
      return Number.isNaN(deadline.getTime()) ? null : deadline;
    }

    function renderTeacherTrackerTasks() {
      const list = document.getElementById('teacher-task-list');
      const status = document.getElementById('teacher-task-status');
      if (!list || !status) return;
      const personalTasks = teacherTrackerTasks
        .filter(task => task.status !== 'ARCHIVED'
          && Array.isArray(task.assignees)
          && task.assignees.includes(currentUserName))
        .sort((a, b) => Number(a.priority) - Number(b.priority)
          || String(a.deadline || '').localeCompare(String(b.deadline || '')));

      status.textContent = personalTasks.length
        ? `${personalTasks.length} nhiệm vụ được giao cho ${currentUserName}.`
        : 'Hiện chưa có nhiệm vụ nào được giao cho bạn.';
      list.innerHTML = personalTasks.map(task => {
        const overdue = teacherTaskIsOverdue(task);
        const hasSubmittedOutput = teacherTaskHasSubmittedOutput(task, currentUserName);
        const submittedLate = teacherTaskWasSubmittedLate(task, currentUserName);
        const statusText = overdue ? 'Quá hạn · cần hoàn thành'
          : submittedLate ? 'Đã trễ hạn · bị phạt'
          : hasSubmittedOutput && task.status === 'IN_PROGRESS' ? 'Đã gửi kết quả · chờ nhóm'
            : teacherTaskStatus(task);
        const priority = Number(task.priority);
        const personal = isTeacherPersonalTask(task);
        const canDelete = personal;
        const taskTypeLabel = personal
          ? `Việc cá nhân · ưu tiên ${priority === 3 ? 'trước' : 'sau'}`
          : `Nhiệm vụ được giao${task.repeatWeekly ? ' · lặp hàng tuần' : ''}`;
        const gantt = trackerTaskGantt(task, overdue || submittedLate ? 'OVERDUE' : hasSubmittedOutput ? 'COMPLETED' : task.status);
        const actions = [];
        if (task.syncing) {
          actions.push('<span class="px-3 py-2 text-xs font-semibold text-slate-500">Đang đồng bộ...</span>');
        } else if (task.status === 'NEW') {
          actions.push(`<button type="button" data-teacher-task-action="accept" data-task-id="${escapeHtml(task.id)}" class="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Nhận việc</button>`);
        } else if (task.status === 'IN_PROGRESS') {
          if (personal) {
            actions.push(`<button type="button" data-teacher-task-action="complete-personal" data-task-id="${escapeHtml(task.id)}" class="px-3 py-2 rounded-lg bg-[#8B1515] hover:bg-red-900 text-white text-xs font-bold">Đánh dấu hoàn thành</button>`);
          } else {
            const submission = task.completionSubmissions?.[currentUserName];
            actions.push(`<button type="button" data-teacher-task-action="complete" data-task-id="${escapeHtml(task.id)}" class="px-3 py-2 rounded-lg bg-[#8B1515] hover:bg-red-900 text-white text-xs font-bold">${submission?.submitted ? 'Cập nhật kết quả' : 'Gửi kết quả hoàn thành'}</button>`);
          }
          actions.push(`<button type="button" data-teacher-task-action="report-progress" data-task-id="${escapeHtml(task.id)}" class="px-3 py-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-900 text-xs font-bold">Báo cáo tiến độ</button>`);
        }
        if (!task.syncing && ['NEW', 'IN_PROGRESS'].includes(task.status)) {
          actions.push(`<button type="button" data-teacher-task-action="save-note" data-task-id="${escapeHtml(task.id)}" class="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">Lưu ghi chú</button>`);
        }
        if (!task.syncing && canDelete) {
          actions.push(`<button type="button" data-teacher-task-action="delete" data-task-id="${escapeHtml(task.id)}" class="px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold">Xóa việc cá nhân</button>`);
        }
        const statusClass = overdue || submittedLate ? 'bg-red-100 text-red-700' : task.status === 'COMPLETED' || hasSubmittedOutput
          ? 'bg-emerald-100 text-emerald-700'
          : task.status === 'PENDING' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700';
        return `<article class="teacher-task-card rounded-xl border border-slate-200 bg-white">
          <div class="teacher-task-card-header">
            <h3 class="teacher-task-card-title">${escapeHtml(task.title)}</h3>
            <div class="teacher-task-card-badges">
              <span class="teacher-task-type-badge">${taskTypeLabel}</span>
              <span class="teacher-task-status-badge ${statusClass}">${statusText}</span>
            </div>
          </div>
          ${gantt}
          <p class="teacher-task-card-meta">Người giao: ${escapeHtml(task.createdBy || '—')}</p>
          ${task.output ? `<p class="teacher-task-card-copy"><strong>Kết quả cần đạt:</strong> ${escapeHtml(task.output)}</p>` : ''}
          ${!personal && Array.isArray(task.assignees) && task.assignees.length ? `<div class="teacher-task-card-copy"><strong>Kết quả theo trợ giảng:</strong>${task.assignees.map(name => { const submission = task.completionSubmissions?.[name]; const output = String(submission?.note || '').trim(); return `<p class="teacher-task-submission"><strong>${escapeHtml(name)}:</strong> ${submission?.submitted ? escapeHtml(output) : output ? `<span class="text-amber-700">Cần gửi lại:</span> ${escapeHtml(output)}` : 'Chưa gửi kết quả'}</p>`; }).join('')}</div>` : task.completionNote ? `<p class="teacher-task-card-copy"><strong>Đã hoàn thành:</strong> ${escapeHtml(task.completionNote)}</p>` : ''}
          ${task.progressReport ? `<p class="teacher-task-card-copy whitespace-pre-wrap"><strong>Tiến độ đã báo cáo:</strong> ${escapeHtml(task.progressReport)}</p>` : ''}
          ${task.blocker ? `<p class="teacher-task-card-copy teacher-task-card-copy--warning whitespace-pre-wrap"><strong>Vấn đề cần hỗ trợ:</strong> ${escapeHtml(task.blocker)}</p>` : ''}
          ${task.reviewNote ? `<p class="teacher-task-card-copy"><strong>Phản hồi:</strong> ${escapeHtml(task.reviewNote)}</p>` : ''}
          ${['NEW', 'IN_PROGRESS'].includes(task.status) ? `<div class="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="${task.status === 'NEW' ? 'sm:col-span-2' : ''}"><label class="teacher-task-field-label" for="teacher-task-note-${escapeHtml(task.id)}">Ghi chú tiến độ</label><textarea id="teacher-task-note-${escapeHtml(task.id)}" data-teacher-task-note="${escapeHtml(task.id)}" maxlength="2000" class="teacher-task-field mt-1 w-full rounded-lg border border-slate-200 p-2">${escapeHtml(task.note || '')}</textarea></div>
            ${task.status === 'IN_PROGRESS' && !personal ? `<div><label class="teacher-task-field-label" for="teacher-task-completion-note-${escapeHtml(task.id)}">Kết quả hoàn thành <span class="text-red-600">*</span></label><textarea id="teacher-task-completion-note-${escapeHtml(task.id)}" data-teacher-task-completion-note="${escapeHtml(task.id)}" maxlength="2000" required placeholder="Ghi rõ kết quả bạn đã hoàn thành..." class="teacher-task-field mt-1 w-full rounded-lg border border-slate-200 p-2">${escapeHtml(task.completionSubmissions?.[currentUserName]?.note || '')}</textarea></div>` : ''}
          </div>` : task.note ? `<p class="mt-2 text-xs text-slate-600"><strong>Ghi chú tiến độ:</strong> ${escapeHtml(task.note)}</p>` : ''}
          ${actions.length ? `<div class="teacher-task-card-actions">${actions.join('')}</div>` : ''}
        </article>`;
      }).join('');
    }

    function renderSummaryEntries(containerId, entries, emptyMessage) {
      const container = document.getElementById(containerId);
      if (!container) return;
      container.replaceChildren();
      if (!entries.length) {
        container.textContent = emptyMessage;
        return;
      }
      const list = document.createElement('ul');
      list.className = 'list-disc pl-5 space-y-1';
      entries.forEach(entry => {
        const item = document.createElement('li');
        item.textContent = entry;
        list.append(item);
      });
      container.append(list);
    }

    function maybeShowTeacherLoginSummary() {
      if (!teacherLoginSummaryPending || !studentDataLoadComplete || !teacherLoginSummaryTrackerReady) return;
      teacherLoginSummaryPending = false;

      const assignedStudents = studentsData.filter(student => normalizeAssistants(student.assistants).includes(currentUserName));
      const renewalCount = assignedStudents.filter(student => getProgressWarningPriority(student.completedSessions || 0, student) === 3).length;
      const careCount = assignedStudents.filter(student => getProgressWarningPriority(student.completedSessions || 0, student) === 2).length;
      const studentSummary = document.getElementById('teacher-login-summary-students');
      const careCountElement = document.getElementById('teacher-login-summary-care-count');
      const renewalCountElement = document.getElementById('teacher-login-summary-renewal-count');
      if (careCountElement) careCountElement.textContent = studentDataLoadSucceeded ? String(careCount) : '—';
      if (renewalCountElement) renewalCountElement.textContent = studentDataLoadSucceeded ? String(renewalCount) : '—';
      if (studentSummary) {
        studentSummary.textContent = studentDataLoadSucceeded
          ? 'Số học viên được phân công cho bạn cần ưu tiên xử lý hôm nay.'
          : 'Không tải được dữ liệu học sinh. Vui lòng tải lại Sheet để xem số liệu mới nhất.';
      }

      const currentMonth = currentLocalDayKey().slice(0, 7);
      const rewardEvents = [];
      const overdueItems = new Map();
      if (teacherTrackerLoadSucceeded) {
        teacherTrackerTasks.forEach(task => {
          if (!Array.isArray(task.assignees) || !task.assignees.includes(currentUserName)) return;
          const approvedTeamTask = !isTeacherPersonalTask(task)
            && ['COMPLETED', 'ARCHIVED'].includes(task.status);
          const performance = task.performanceByAssignee?.[currentUserName] || {};
          (Array.isArray(performance.rewards) ? performance.rewards : []).forEach(reward => {
            if (trackerMonthKey(reward.rewardedAt) === currentMonth && Number(reward.stars) > 0) {
              rewardEvents.push({ title: task.title || 'Nhiệm vụ', stars: Number(reward.stars) });
            }
          });
          (Array.isArray(performance.penalties) ? performance.penalties : []).forEach(penalty => {
            if (!approvedTeamTask && trackerMonthKey(penalty.penalizedAt) === currentMonth) {
              overdueItems.set(
                `${task.id}:${penalty.cycleKey || task.repeatWeek || task.id}`,
                `${task.title || 'Nhiệm vụ'} · trễ hạn, đã bị phạt`
              );
            }
          });

          const submission = task.completionSubmissions?.[currentUserName];
          const deadline = trackerTaskDeadline(task);
          const submittedAt = submission?.submitted ? new Date(submission.submittedAt || '') : null;
          const hasValidSubmittedAt = submittedAt && Number.isFinite(submittedAt.getTime());
          if (!approvedTeamTask && deadline && hasValidSubmittedAt && submittedAt > deadline && trackerMonthKey(task.deadline) === currentMonth) {
            overdueItems.set(
              `${task.id}:${task.repeatWeek || task.id}`,
              `${task.title || 'Nhiệm vụ'} · trễ hạn, đã bị phạt`
            );
          } else if (deadline && deadline < new Date()
            && !['COMPLETED', 'ARCHIVED'].includes(task.status)
            && !teacherTaskHasSubmittedOutput(task, currentUserName)) {
            overdueItems.set(
              `${task.id}:${task.repeatWeek || task.id}`,
              `${task.title || 'Nhiệm vụ'} · trễ hạn, cần hoàn thành`
            );
          }
        });
      }

      const rewardCountElement = document.getElementById('teacher-login-summary-reward-count');
      if (rewardCountElement) rewardCountElement.textContent = teacherTrackerLoadSucceeded
        ? String(rewardEvents.reduce((total, reward) => total + reward.stars, 0))
        : '—';
      renderSummaryEntries(
        'teacher-login-summary-rewards',
        rewardEvents.map(reward => `${reward.title} · +${reward.stars} sao`),
        teacherTrackerLoadSucceeded ? 'Chưa có sao thưởng trong tháng này.' : 'Không tải được dữ liệu thưởng.'
      );
      const overdueCountElement = document.getElementById('teacher-login-summary-overdue-count');
      if (overdueCountElement) overdueCountElement.textContent = teacherTrackerLoadSucceeded
        ? String(overdueItems.size)
        : '—';
      renderSummaryEntries(
        'teacher-login-summary-overdue',
        [...overdueItems.values()],
        teacherTrackerLoadSucceeded ? 'Không có nhiệm vụ trễ hạn.' : 'Không tải được dữ liệu nhiệm vụ.'
      );

      const myTasks = teacherTrackerLoadSucceeded ? teacherTrackerTasks.filter(task => (
        Array.isArray(task.assignees)
        && task.assignees.includes(currentUserName)
        && !['COMPLETED', 'ARCHIVED'].includes(task.status)
      )) : [];
      const awaitingAcceptance = myTasks
        .filter(task => task.status === 'NEW')
        .map(task => task.title || 'Nhiệm vụ chưa có tên');
      renderSummaryEntries(
        'teacher-login-summary-accept',
        awaitingAcceptance,
        teacherTrackerLoadSucceeded ? 'Không có nhiệm vụ nào đang chờ bạn nhận.' : 'Không tải được danh sách nhiệm vụ. Vui lòng thử lại trong mục Theo dõi công việc.'
      );

      const now = new Date();
      const deadlines = myTasks
        .filter(task => ['NEW', 'IN_PROGRESS'].includes(task.status)
          && trackerDateValue(task.deadline)
          && !teacherTaskHasSubmittedOutput(task, currentUserName))
        .map(task => {
          const date = trackerDateValue(task.deadline);
          const time = trackerTimeValue(task.deadlineTime) || '23:59';
          const deadline = new Date(`${date}T${time}:00`);
          const remaining = deadline.getTime() - now.getTime();
          let remainingLabel;
          if (remaining <= 0) {
            remainingLabel = 'Đã quá hạn';
          } else if (date === currentLocalDayKey()) {
            remainingLabel = `Còn ${Math.max(1, Math.ceil(remaining / 3600000))} tiếng`;
          } else {
            remainingLabel = `Còn ${Math.ceil(remaining / 86400000)} ngày`;
          }
          return {
            deadline: deadline.getTime(),
            label: `${task.title || 'Nhiệm vụ'} — ${date} ${time}: ${remainingLabel}`
          };
        })
        .sort((a, b) => a.deadline - b.deadline)
        .map(item => item.label);
      renderSummaryEntries(
        'teacher-login-summary-deadlines',
        deadlines,
        teacherTrackerLoadSucceeded ? 'Không có thời hạn nào đang theo dõi.' : 'Không tải được thời hạn. Vui lòng thử lại trong mục Theo dõi công việc.'
      );

      const dateLabel = document.getElementById('teacher-login-summary-date');
      if (dateLabel) dateLabel.textContent = `Xin chào ${currentUserName} · ${formatDisplayDate(new Date())}`;
      document.getElementById('modal-teacher-login-summary')?.classList.remove('hidden');
    }

    function openTeacherProgressReport(task) {
      teacherProgressReportTaskId = task.id;
      document.getElementById('teacher-progress-report-task').textContent = task.title;
      document.getElementById('teacher-progress-report-done').value = task.progressReport || '';
      document.getElementById('teacher-progress-report-blocker').value = task.blocker || '';
      document.getElementById('teacher-progress-report-error').classList.add('hidden');
      document.getElementById('modal-teacher-progress-report').classList.remove('hidden');
    }

    async function submitTeacherProgressReport(event) {
      event.preventDefault();
      const task = teacherTrackerTasks.find(item => item.id === teacherProgressReportTaskId);
      const progress = document.getElementById('teacher-progress-report-done').value.trim();
      const blocker = document.getElementById('teacher-progress-report-blocker').value.trim();
      const errorElement = document.getElementById('teacher-progress-report-error');
      const saveButton = document.getElementById('teacher-progress-report-save');
      errorElement.classList.add('hidden');
      if (!task || !progress) {
        errorElement.textContent = task ? 'Vui lòng ghi nội dung đã thực hiện.' : 'Không tìm thấy nhiệm vụ cần báo cáo.';
        errorElement.classList.remove('hidden');
        return;
      }

      const previousTask = { ...task };
      task.progressReport = progress;
      task.blocker = blocker;
      task.progressReportedAt = new Date().toISOString();
      task.syncing = true;
      renderTeacherTrackerTasks();
      saveButton.disabled = true;
      try {
        const token = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');
        if (!token) throw new Error('Phiên theo dõi đã hết hạn. Vui lòng đăng xuất rồi đăng nhập lại.');
        const result = await apiCall('trackerReportProgress', { token, taskId: task.id, progress, blocker });
        task.progressReportedAt = result.reportedAt || task.progressReportedAt;
        task.syncing = false;
        closeModal('modal-teacher-progress-report');
        renderTeacherTrackerTasks();
        showToast('Đã gửi báo cáo tiến độ cho Giám đốc / Quản lý.');
      } catch (error) {
        Object.assign(task, previousTask);
        renderTeacherTrackerTasks();
        errorElement.textContent = error.message;
        errorElement.classList.remove('hidden');
        showToast(`Không thể gửi báo cáo tiến độ: ${error.message}`, 'error');
      } finally {
        saveButton.disabled = false;
      }
    }

    function collectNewTeacherTaskReviewNotices(tasks, notifiedKeys) {
      const seen = new Set(notifiedKeys);
      return tasks
        .filter(task => task.status === 'IN_PROGRESS' && String(task.reviewNote || '').trim())
        .map(task => ({
          task,
          key: JSON.stringify([String(task.id || ''), String(task.updatedAt || ''), String(task.reviewNote || '').trim()])
        }))
        .filter(notice => !seen.has(notice.key));
    }

    function notifyTeacherTaskReviews(tasks) {
      const storageKey = `TV_GLOBAL_TRACKER_REVIEW_NOTICES_${encodeURIComponent(currentUserName)}`;
      let notifiedKeys = [];
      try {
        const storedKeys = JSON.parse(localStorage.getItem(storageKey) || '[]');
        if (Array.isArray(storedKeys)) notifiedKeys = storedKeys.filter(key => typeof key === 'string');
      } catch (error) {
        console.error('Không đọc được trạng thái thông báo trả lại nhiệm vụ:', error);
      }

      const newNotices = collectNewTeacherTaskReviewNotices(tasks, notifiedKeys);
      if (!newNotices.length) return;

      try {
        const updatedKeys = [...notifiedKeys, ...newNotices.map(notice => notice.key)].slice(-200);
        localStorage.setItem(storageKey, JSON.stringify(updatedKeys));
      } catch (error) {
        console.error('Không lưu được trạng thái thông báo trả lại nhiệm vụ:', error);
      }

      newNotices.forEach(({ task }) => {
        showToast(
          `Nhiệm vụ "${task.title || 'Nhiệm vụ'}" đã bị trả lại. Lý do: ${String(task.reviewNote).trim()}`,
          'error',
          'Nhiệm vụ cần cập nhật'
        );
      });
    }

    async function loadTeacherTrackerTasks() {
      const list = document.getElementById('teacher-task-list');
      const status = document.getElementById('teacher-task-status');
      if (!list || !status || !['teacher', 'manager'].includes(currentUserRole)) return;
      const token = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');
      if (!token) {
        status.textContent = 'Phiên theo dõi chưa sẵn sàng. Vui lòng đăng xuất rồi đăng nhập lại.';
        list.innerHTML = '';
        teacherLoginSummaryTrackerReady = true;
        teacherTrackerLoadSucceeded = false;
        maybeShowTeacherLoginSummary();
        return;
      }

      status.textContent = 'Đang tải nhiệm vụ...';
      try {
        const result = await apiCall('trackerBootstrap', { token });
        if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') !== token) return;
        if (result?.actor?.name !== currentUserName || !['teacher', 'manager'].includes(result?.actor?.role)) {
          throw new Error('Phiên đăng nhập không khớp với tài khoản trợ giảng hiện tại. Vui lòng đăng nhập lại.');
        }
        teacherTrackerTasks = Array.isArray(result.tasks) ? result.tasks : [];
        teacherTrackerLoadSucceeded = true;
        notifyTeacherTaskReviews(teacherTrackerTasks);
        renderTeacherTrackerTasks();
      } catch (error) {
        if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') !== token) return;
        teacherTrackerLoadSucceeded = false;
        status.textContent = `Không tải được nhiệm vụ: ${error.message}`;
        list.innerHTML = '';
      } finally {
        if (sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN') === token) {
          teacherLoginSummaryTrackerReady = true;
          maybeShowTeacherLoginSummary();
        }
      }
    }

    async function handleTeacherTrackerAction(event) {
      const button = event.target.closest('[data-teacher-task-action]');
      if (!button) return;
      const token = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');
      const taskId = button.dataset.taskId;
      const action = button.dataset.teacherTaskAction;
      let previousTask = null;
      let taskIndex = -1;
      button.disabled = true;
      try {
        if (!token) throw new Error('Phiên theo dõi đã hết hạn. Vui lòng đăng xuất rồi đăng nhập lại.');
        const task = teacherTrackerTasks.find(item => item.id === taskId);
        if (!task) throw new Error('Không tìm thấy nhiệm vụ cần cập nhật.');
        if (action === 'report-progress') {
          openTeacherProgressReport(task);
          button.disabled = false;
          return;
        }
        previousTask = {
          ...task,
          completionSubmissions: { ...(task.completionSubmissions || {}) }
        };
        taskIndex = teacherTrackerTasks.indexOf(task);
        if (action === 'accept') {
          task.syncing = true;
          task.status = 'IN_PROGRESS';
          renderTeacherTrackerTasks();
          showToast('Đang đồng bộ trạng thái nhiệm vụ...');
          await apiCall('trackerAcceptTask', { token, taskId });
        } else if (action === 'complete-personal') {
          if (!isTeacherPersonalTask(task)) throw new Error('Chỉ người tạo mới có thể hoàn thành việc cá nhân.');
          const confirmed = await showConfirmModal(`Đánh dấu hoàn thành việc cá nhân "${task.title}"?`);
          if (!confirmed) {
            button.disabled = false;
            return;
          }
          task.syncing = true;
          task.status = 'COMPLETED';
          renderTeacherTrackerTasks();
          showToast('Đang cập nhật trạng thái việc cá nhân...');
          await apiCall('trackerCompletePersonalTask', { token, taskId });
        } else if (action === 'complete') {
          const completionNote = document.getElementById(`teacher-task-completion-note-${taskId}`);
          const note = completionNote?.value.trim() || '';
          if (!note) throw new Error('Vui lòng ghi rõ những việc đã hoàn thành.');
          if (!Array.isArray(task.assignees) || !task.assignees.includes(currentUserName)) {
            throw new Error('Bạn không được giao nhiệm vụ này.');
          }
          task.completionSubmissions = task.completionSubmissions || {};
          task.completionSubmissions[currentUserName] = {
            note,
            submitted: true,
            submittedAt: new Date().toISOString()
          };
          task.syncing = true;
          renderTeacherTrackerTasks();
          showToast('Đang gửi kết quả của bạn...');
          const result = await apiCall('trackerRequestCompletion', { token, taskId, note });
          task.status = result.taskStatus || task.status;
          task.completionSubmissions = result.completionSubmissions || task.completionSubmissions;
        } else if (action === 'delete') {
          if (!task || !canDeleteTeacherPersonalTask(task)) {
            throw new Error('Bạn chỉ có thể xóa việc cá nhân ưu tiên do mình tạo.');
          }
          const confirmed = await showConfirmModal(`Xóa việc cá nhân "${task.title}"? Thao tác này không thể hoàn tác.`);
          if (!confirmed) {
            button.disabled = false;
            return;
          }
          task.syncing = true;
          teacherTrackerTasks = teacherTrackerTasks.filter(item => item.id !== taskId);
          renderTeacherTrackerTasks();
          showToast('Đang xóa việc cá nhân...');
          await apiCall('trackerDeleteTask', { token, taskId });
        } else if (action === 'save-note') {
          const note = document.getElementById(`teacher-task-note-${taskId}`);
          if (!note) throw new Error('Không tìm thấy ô ghi chú của nhiệm vụ.');
          task.syncing = true;
          task.note = note.value;
          renderTeacherTrackerTasks();
          showToast('Đang đồng bộ ghi chú...');
          await apiCall('trackerSaveNote', { token, taskId, note: task.note });
        } else {
          throw new Error('Thao tác nhiệm vụ không hợp lệ.');
        }
        const updatedTask = teacherTrackerTasks.find(item => item.id === taskId);
        if (updatedTask) updatedTask.syncing = false;
        renderTeacherTrackerTasks();
        showToast(action === 'accept' ? 'Đã nhận nhiệm vụ.' : action === 'complete-personal' ? 'Đã hoàn thành việc cá nhân.' : action === 'complete' ? 'Đã gửi kết quả của bạn; trạng thái duyệt được cập nhật.' : action === 'delete' ? 'Đã xóa việc cá nhân.' : 'Đã lưu ghi chú.');
      } catch (error) {
        const task = teacherTrackerTasks.find(item => item.id === taskId);
        if (task) Object.assign(task, previousTask);
        else if (action === 'delete' && previousTask) teacherTrackerTasks.splice(Math.min(taskIndex, teacherTrackerTasks.length), 0, previousTask);
        renderTeacherTrackerTasks();
        showToast(`Không thể cập nhật nhiệm vụ: ${error.message}`, 'error');
        button.disabled = false;
      }
    }

    function canDeleteTeacherPersonalTask(task) {
      return isTeacherPersonalTask(task);
    }

    function getAllLevels() {
      const allSet = new Set([...defaultLevelOptions, ...customLevelsList]
        .filter(level => !getStudentClassTypeValue(level)));
      if (Array.isArray(studentsData)) {
        studentsData.forEach(student => {
          if (student.level?.trim() && !getStudentClassTypeValue(student.level)) allSet.add(student.level.trim());
        });
      }
      if (Array.isArray(inactiveStudentsData)) {
        inactiveStudentsData.forEach(student => {
          if (student.level?.trim() && !getStudentClassTypeValue(student.level)) allSet.add(student.level.trim());
        });
      }
      return Array.from(allSet);
    }

    function saveAllDataToLocalStorage() {
      try {
        Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
        localStorage.removeItem('TV_GLOBAL_PASSWORDS_DATA');
      } catch (error) {
        console.warn('Không thể xóa dữ liệu học viên đã lưu trên thiết bị:', error);
      }
      void writeDataCacheForCurrentUser();
    }

    function beginStudentMutation() {
      pendingStudentMutationCount++;
    }

    function waitForStudentMutations() {
      if (pendingStudentMutationCount === 0) return Promise.resolve();
      return new Promise(resolve => pendingStudentMutationWaiters.push(resolve));
    }

    function finishStudentMutation() {
      pendingStudentMutationCount = Math.max(0, pendingStudentMutationCount - 1);
      if (pendingStudentMutationCount === 0) {
        pendingStudentMutationWaiters.forEach(resolve => resolve());
        pendingStudentMutationWaiters = [];
        void writeDataCacheForCurrentUser();
      }
    }

    function loadDataFromLocalStorage() {
      try {
        Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
        localStorage.removeItem('TV_GLOBAL_PASSWORDS_DATA');
      } catch (error) {
        console.warn('Không thể xóa dữ liệu học viên đã lưu trên thiết bị:', error);
      }
      return false;
    }

    function recalculateCompletedSessions() {
      studentsData.forEach(s => {
        if (!Array.isArray(s.sessions)) s.sessions = Array(40).fill("");
        s.sessions = s.sessions.map(value => {
          const entry = parseSessionEntry(value);
          return serializeSessionEntry(
            normalizeAttendanceDate(entry.date) || entry.date,
            entry.note,
            entry.eventId
          );
        });
        s.assistants = normalizeAssistants(s.assistants);
        s.completedSessions = s.sessions.filter(hasRecordedAttendance).length;
      });
    }

    function normalizeAssistants(value) {
      const values = Array.isArray(value)
        ? value
        : String(value || '').split(',');

      return values
        .map(item => String(item).trim())
        .filter(item => item && !/^https?:\/\//i.test(item));
    }

    function refreshActiveStudentView() {
      if (activeStudentViewRefreshScheduled) return;
      activeStudentViewRefreshScheduled = true;
      requestAnimationFrame(() => {
        activeStudentViewRefreshScheduled = false;
        recalculateCompletedSessions();
        saveAllDataToLocalStorage();
        populateTeacherFilterSelects();
        populateAllLevelDropdowns();
        initLoginTeacherList();
        updateMasterStats();
        renderStudentPage(document.body.dataset.appPage);
      });
    }

    function renderStudentPage(pageId) {
      switch (pageId) {
        case 'page-admin-master':
          renderMasterPage();
          break;
        case 'page-director-list':
          renderDirectorTable();
          break;
        case 'page-director-attendance':
          renderDirectorAttendance();
          break;
        case 'page-daily-summary':
          renderDailySummaryCards();
          break;
        case 'page-inactive-students':
          renderInactiveStudentsTable();
          break;
        case 'page-manage-teachers':
          renderTeacherManagementPage();
          break;
        case 'page-manage-levels':
          renderLevelManagementPage();
          break;
        case 'page-student-profiles':
          renderStudentProfileCards();
          break;
        case 'page-teacher-attendance':
          renderTeacherCards();
          break;
        case 'page-payment-history':
          renderPaymentHistory();
          break;
        case 'page-director-weekly-schedule':
          renderDirectorWeeklySchedule();
          break;
      }
      const activePage = document.getElementById(pageId);
      if (activePage) upgradeUiEmojis(activePage);
    }

    function populateTeacherFilterSelects() {
      ['profile-filter-teacher', 'master-filter-teacher', 'director-filter-teacher'].forEach(id => {
        const select = document.getElementById(id);
        if (!select) return;
        const currentVal = select.value;
        select.innerHTML = `<option value="">-- Tất cả Trợ Giảng --</option><option value="__UNASSIGNED__" ${currentVal === '__UNASSIGNED__' ? 'selected' : ''}>-- Chưa phân công --</option>` + assistantTeachers.map(t => `<option value="${t}" ${currentVal === t ? 'selected' : ''}>${t}</option>`).join('');
      });
    }

    function populateAllLevelDropdowns() {
      const levels = getAllLevels();
      ['add_level', 'edit_level', 'profile-filter-level', 'master-filter-level', 'director-filter-level'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const currentVal = el.value;
        const defaultText = id.includes('filter') ? '-- Tất cả Cấp độ --' : '-- Chọn Cấp độ --';
        el.innerHTML = `<option value="">${defaultText}</option>` + levels.map(l => `<option value="${l}" ${currentVal === l ? 'selected' : ''}>${l}</option>`).join('');
      });
      ['add_class_type', 'edit_class_type'].forEach(id => {
        const select = document.getElementById(id);
        if (!select) return;
        const currentValue = select.value;
        const isAdd = id === 'add_class_type';
        select.innerHTML = `<option value="">${isAdd ? '-- Chọn Loại Lớp --' : '-- Chưa chọn --'}</option>`
          + CLASS_TYPE_OPTIONS.map(type =>
            `<option value="${type}" ${currentValue === type ? 'selected' : ''}>${type}</option>`
          ).join('');
      });
    }

    function renderLevelSelectHtml(currentLevel, onChangeFnString, studentId) {
      const allLevels = getAllLevels();
      let optionsHtml = `<option value="">-- Chọn cấp độ --</option>`
        + allLevels.map(lvl => `<option value="${lvl}" ${currentLevel === lvl ? 'selected' : ''}>${lvl}</option>`).join('');
      const isSaving = levelSavingStudentIds.has(String(studentId));
      return `<select onchange="${onChangeFnString}" ${isSaving ? 'disabled title="Đang đồng bộ..."' : ''} class="text-xs font-semibold bg-white border border-slate-300 rounded px-1.5 py-1 outline-none focus:ring-1 focus:ring-[#8B1515] text-slate-800 cursor-pointer w-full">${optionsHtml}</select>`;
    }

    function renderClassTypeSelectHtml(student, studentIndex) {
      const currentType = getStudentClassTypeValue(student);
      if (!['director', 'manager'].includes(currentUserRole)) {
        return `<span class="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">${escapeHtml(currentType || 'Chưa chọn loại')}</span>`;
      }

      const options = ['<option value="">-- Chưa chọn --</option>']
        .concat(CLASS_TYPE_OPTIONS.map(type =>
          `<option value="${type}" ${currentType === type ? 'selected' : ''}>${type}</option>`
        ))
        .join('');
      const disabled = classTypeSavingStudentIds.has(String(student.id)) ? 'disabled' : '';
      return `<select aria-label="Đổi loại lớp của ${escapeHtml(student.name || student.id)}" onchange="updateStudentClassType(${studentIndex}, this.value)" ${disabled} class="mt-1 w-full rounded border border-slate-300 bg-slate-50 px-1.5 py-1 text-[10px] font-semibold text-slate-700 outline-none focus:ring-1 focus:ring-[#8B1515] disabled:cursor-wait disabled:opacity-60">${options}</select>`;
    }

    function updateMasterStats() {
      const statTotal = document.getElementById('stat-total-students');
      const statUnassigned = document.getElementById('stat-unassigned-assistants');
      const statOverdue = document.getElementById('stat-overdue-students');
      const statInactive = document.getElementById('stat-inactive-students');
      if (statTotal) statTotal.innerText = studentsData.length;
      if (statInactive) statInactive.innerText = inactiveStudentsData.length;
      if (!statUnassigned && !statOverdue) return;

      let unassignedCount = 0;
      let overdueCount = 0;
      studentsData.forEach(student => {
        if (!student.assistants || student.assistants.length === 0) unassignedCount++;
        if (isStudentOverdue(student)) overdueCount++;
      });
      if (statUnassigned) statUnassigned.innerText = unassignedCount;
      if (statOverdue) statOverdue.innerText = overdueCount;
    }

    // Cập nhật Cấp độ Auto-sync lên Sheet
    async function updateStudentLevel(studentIndex, newLevel) {
      const student = studentsData[studentIndex];
      if (!student) return;
      const studentId = String(student.id);
      if (levelSavingStudentIds.has(studentId) || student.level === newLevel) return;
      const previousLevel = student.level;
      student.level = newLevel;
      levelSavingStudentIds.add(studentId);
      beginStudentMutation();

      try {
        refreshActiveStudentView();
        const result = await apiCall('update_level', { studentId: student.id, level: newLevel });
        if (result?.status !== 'success') {
          throw new Error(result?.message || 'Google Sheet không xác nhận đã đổi cấp độ.');
        }
        showToast(`Đã đổi cấp độ cho ${student.name}`);
        void refreshDataAfterMutation();
      } catch (error) {
        student.level = previousLevel;
        refreshActiveStudentView();
        showToast(`Không thể đổi cấp độ: ${error.message}`, 'error');
      } finally {
        finishStudentMutation();
        levelSavingStudentIds.delete(studentId);
        refreshActiveStudentView();
      }
    }

    async function updateStudentClassType(studentIndex, newClassType) {
      const student = studentsData[studentIndex];
      if (!student || !['director', 'manager'].includes(currentUserRole)) return;
      const studentId = String(student.id);
      if (classTypeSavingStudentIds.has(studentId)) {
        refreshActiveStudentView();
        return;
      }
      if (newClassType && !CLASS_TYPE_OPTIONS.includes(newClassType)) {
        showToast('Loại lớp không hợp lệ.', 'error');
        refreshActiveStudentView();
        return;
      }

      const previousClassType = student.classType || '';
      if (previousClassType === newClassType) return;
      student.classType = newClassType;
      classTypeSavingStudentIds.add(studentId);
      beginStudentMutation();

      try {
        refreshActiveStudentView();
        const result = await apiCall('updateStudentInfo', {
          student: { id: student.id, classType: newClassType }
        });
        if (result?.status !== 'success') {
          throw new Error(result?.message || 'Google Sheet không xác nhận đã đổi loại lớp.');
        }
        showToast(`Đã đổi loại lớp của ${student.name} thành ${newClassType || 'chưa chọn'}.`);
        void refreshDataAfterMutation();
      } catch (error) {
        student.classType = previousClassType;
        refreshActiveStudentView();
        showToast(`Không thể đổi loại lớp: ${error.message}`, 'error');
      } finally {
        finishStudentMutation();
        classTypeSavingStudentIds.delete(studentId);
        refreshActiveStudentView();
      }
    }

    async function persistStudentSessionValue(studentIdx, sessionIdx, value) {
      const student = studentsData[studentIdx];
      if (!student) return false;
      if (!Array.isArray(student.sessions)) student.sessions = Array(40).fill("");
      const previousValue = student.sessions[sessionIdx] || '';
      student.sessions[sessionIdx] = value;
      beginStudentMutation();

      try {
        recalculateCompletedSessions();
        refreshActiveStudentView();
        const result = await apiCall('updateAttendance', {
          studentId: student.id,
          sessionIndex: sessionIdx + 1,
          value
        });
        if (result?.status !== 'success') throw new Error(result?.message || 'Google Sheet không xác nhận lưu điểm danh.');
        if (result.feeStatus) {
          student.feeStatus = result.feeStatus;
          refreshActiveStudentView();
        }
        if (document.body.dataset.appPage === 'page-director-weekly-schedule') {
          void fetchScheduleData(true).then(() => {
            renderDirectorWeeklySchedule();
          }).catch(() => {});
        }
        refreshDataAfterMutation(30000);
        showToast(`Đã lưu Buổi ${sessionIdx + 1} cho ${student.name}`);
        return true;
      } catch (error) {
        student.sessions[sessionIdx] = previousValue;
        recalculateCompletedSessions();
        refreshActiveStudentView();
        showToast(`Không lưu được điểm danh: ${error.message}`, 'error');
        return false;
      } finally {
        finishStudentMutation();
      }
    }

    // Master View hiển thị giá trị buổi; thao tác sửa được thực hiện trong hộp chỉnh sửa.
    async function updateMasterSession(studentIdx, sessionIdx, value) {
      const student = studentsData[studentIdx];
      if (!student) return;
      const existing = parseSessionEntry(student.sessions?.[sessionIdx]);
      const nextDate = normalizeAttendanceDate(value) || String(value || '').trim();
      await persistStudentSessionValue(
        studentIdx,
        sessionIdx,
        serializeSessionEntry(nextDate, existing.note, existing.eventId)
      );
    }

    function openSessionEditor(studentIdx, sessionIdx) {
      const student = studentsData[studentIdx];
      if (!student || !Number.isInteger(sessionIdx) || sessionIdx < 0 || sessionIdx >= 40) return;

      const entry = parseSessionEntry(student.sessions?.[sessionIdx]);
      const canEditAttendanceDate = ['director', 'manager'].includes(currentUserRole);
      activeSessionEditor = { studentIdx, sessionIdx };
      document.getElementById('session-editor-student').textContent = student.name || student.id || 'Học viên';
      document.getElementById('session-editor-session').textContent = `Buổi ${sessionIdx + 1} · ${getStudentClassLabel(student)}`;
      setSessionEditorDateInput(entry.date);
      document.getElementById('session-editor-note').value = entry.note;
      ['session-editor-day', 'session-editor-month'].forEach(id => {
        document.getElementById(id).disabled = !canEditAttendanceDate;
      });
      document.getElementById('session-editor-note').disabled = false;
      const editorTitle = document.querySelector('#modal-session-editor h3');
      if (editorTitle) editorTitle.textContent = canEditAttendanceDate
        ? 'Chỉnh sửa buổi học'
        : 'Chỉnh sửa ghi chú buổi học';
      const dateLabel = document.querySelector('label[for="session-editor-day"]');
      if (dateLabel) dateLabel.textContent = canEditAttendanceDate
        ? 'Ngày điểm danh'
        : 'Ngày điểm danh (chỉ xem)';
      const saveButton = document.getElementById('session-editor-save');
      saveButton.hidden = false;
      saveButton.textContent = 'Lưu thay đổi';
      const errorMessage = document.getElementById('session-editor-error');
      errorMessage.textContent = '';
      errorMessage.classList.add('hidden');
      document.getElementById('modal-session-editor').classList.remove('hidden');
    }

    async function saveSessionEditor(event) {
      event.preventDefault();
      if (!activeSessionEditor) return;

      const dateInput = document.getElementById('session-editor-date');
      const errorMessage = document.getElementById('session-editor-error');

      const { studentIdx, sessionIdx } = activeSessionEditor;
      const student = studentsData[studentIdx];
      if (!student) return;
      const existingEntry = parseSessionEntry(student.sessions?.[sessionIdx]);
      const canEditAttendanceDate = ['director', 'manager'].includes(currentUserRole);
      const dateValue = canEditAttendanceDate ? dateInput.value.trim() : existingEntry.date;
      const normalizedDate = canEditAttendanceDate
        ? normalizeAttendanceDate(dateValue)
        : dateValue;
      if (dateValue && !normalizedDate) {
        errorMessage.textContent = 'Ngày không hợp lệ. Nhập theo định dạng dd/mm.';
        errorMessage.classList.remove('hidden');
        document.getElementById('session-editor-day').focus();
        return;
      }
      const note = document.getElementById('session-editor-note').value.trim();
      const saveButton = document.getElementById('session-editor-save');
      saveButton.disabled = true;
      saveButton.textContent = 'Đang lưu...';
      errorMessage.textContent = '';
      errorMessage.classList.add('hidden');

      try {
        const saved = await persistStudentSessionValue(
          studentIdx,
          sessionIdx,
          serializeSessionEntry(normalizedDate, note, existingEntry.eventId)
        );
        if (!saved) {
          errorMessage.textContent = 'Không lưu được thay đổi. Vui lòng kiểm tra kết nối và thử lại.';
          errorMessage.classList.remove('hidden');
          return;
        }

        closeModal('modal-session-editor');
        activeSessionEditor = null;
        if (document.getElementById('modal-teacher-student-details')?.classList.contains('hidden') === false) {
          openTeacherStudentDetails(student.id);
        }
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Lưu thay đổi';
      }
    }

    function updateAttendance(studentId, sessionIndex, value) {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const studentSheet = ss.getSheetByName(TAB.STUDENTS);
      const attendanceSheet = ss.getSheetByName(TAB.ATTENDANCE);

      if (!studentSheet || !attendanceSheet) {
        return {
          status: 'error',
          message: 'Thiếu tab ThongTinHocSinh hoặc DiemDanh'
        };
      }

      const studentData = studentSheet.getDataRange().getValues();
      const studentIdText = String(studentId || '').trim();

      let studentInfo = null;

      for (let i = 1; i < studentData.length; i++) {
        if (String(studentData[i][0]).trim() === studentIdText) {
          studentInfo = studentData[i];
          break;
        }
      }

      if (!studentInfo) {
        return {
          status: 'error',
          message: 'Không tìm thấy học viên trong ThongTinHocSinh'
        };
      }

      const sessionNumber = Number(sessionIndex);

      // sessionIndex phải có giá trị từ 1 đến 40.
      // Buổi 1 nằm ở cột D, buổi 40 nằm ở cột AQ.
      if (
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1 ||
        sessionNumber > 40
      ) {
        return {
          status: 'error',
          message: 'Số buổi học không hợp lệ: ' + sessionIndex
        };
      }

      const attendanceData = attendanceSheet.getDataRange().getValues();
      let attendanceRow = -1;

      for (let i = 1; i < attendanceData.length; i++) {
        if (String(attendanceData[i][0]).trim() === studentIdText) {
          attendanceRow = i + 1;
          break;
        }
      }

      // Nếu học viên chưa có dòng trong DiemDanh thì tạo dòng mới.
      if (attendanceRow === -1) {
        const attendanceRowData = [
          studentInfo[0],  // Mã học viên
          studentInfo[1],  // Họ tên
          studentInfo[5],  // Ngày đăng ký
          ...Array(40).fill('')
        ];

        attendanceSheet.appendRow(attendanceRowData);
        attendanceRow = attendanceSheet.getLastRow();
      } else {
        // Luôn đồng bộ mã học viên, tên và ngày đăng ký.
        attendanceSheet
          .getRange(attendanceRow, 1, 1, 3)
          .setValues([[
            studentInfo[0],
            studentInfo[1],
            studentInfo[5]
          ]]);
      }

      // Cột D là buổi 1 nên cột cần cập nhật = sessionNumber + 3.
      const targetColumn = sessionNumber + 3;

      const sessionEntry = parseSessionEntry(value);
      const attendanceValue = serializeSessionEntry(
        normalizeAttendanceDate(sessionEntry.date) || sessionEntry.date,
        sessionEntry.note,
        sessionEntry.eventId
      );
      attendanceSheet
        .getRange(attendanceRow, targetColumn)
        .setValue(attendanceValue);

      return {
        status: 'success',
        message: 'Đã cập nhật điểm danh và thông tin học viên'
      };
    }
    // Quick Điểm Danh Hôm Nay trên Master View
    async function quickMasterAttendanceToday(studentIdx, sessionIdx) {
      const student = studentsData[studentIdx];
      if (!student) return;
      const today = getFormattedToday();
      if (!['director', 'manager'].includes(currentUserRole) && hasAttendanceDate(student.sessions, today)) {
        showToast(`${student.name} đã được điểm danh hôm nay`, 'error');
        return;
      }
      const currentVal = student.sessions[sessionIdx] || '';
      const newVal = hasAttendanceDate([currentVal], today) ? '' : today;
      await updateMasterSession(studentIdx, sessionIdx, newVal);
      if (!['director', 'manager'].includes(currentUserRole)) renderTeacherCards();
    }

    // RENDER TAB MASTER VIEW
    function renderMasterPage() {
      const tbody = document.getElementById('master-table-body');
      const thead = document.getElementById('tableHeader');
      const mobileCards = document.getElementById('master-mobile-cards');
      if (!tbody || !thead || !mobileCards) return;

      let filtered = getMasterFilteredStudents();

      const getPriorityScore = student => {
        const count = Number.isFinite(student.completedSessions)
          ? student.completedSessions
          : Array.isArray(student.sessions)
            ? student.sessions.filter(hasRecordedAttendance).length
            : 0;
        const classType = getStudentClassType(student);

        if (classType === 'Combo') {
          if (count >= 30) return 4;
          if (count >= 24) return 3;
          if (count >= 12) return 2;
        } else if (classType === 'Full') {
          if (count >= 22) return 4;
          if (count >= 12) return 3;
        } else {
          if (count >= 10) return 4;
          if (count >= 6) return 3;
        }
        return 1;
      };
      filtered = filtered
        .map((student, index) => ({ student, index, score: getPriorityScore(student) }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map(item => item.student);

      let headerHtml = `
        <tr class="text-slate-700 font-bold uppercase text-[10px] sm:text-xs tracking-wider border-b">
          <th class="p-2.5 border-r border-slate-300 w-16 text-center sticky-col-1">Mã</th>
          <th class="p-2.5 border-r border-slate-300 w-80 sticky-col-2">Họ Và Tên Học Viên</th>
          <th class="p-2.5 border-r border-slate-300 w-32 text-center">Cấp Độ / Loại Lớp</th>
          <th class="p-2.5 border-r border-slate-300 w-24 text-center">Đã Học</th>
          <th class="p-2.5 border-r border-slate-300 w-28 text-center">Ngày ĐK</th>`;
      
      for (let i = 1; i <= 40; i++) {
        headerHtml += `<th class="p-2 border-r border-slate-300 w-20 text-center bg-slate-200/80 font-mono text-[11px]">B${i}</th>`;
      }
      headerHtml += `</tr>`;
      thead.innerHTML = headerHtml;

      const pageSize = masterMobileLayout ? MASTER_MOBILE_PAGE_SIZE : MASTER_PAGE_SIZE;
      const totalPages = Math.ceil(filtered.length / pageSize) || 1;
      if (masterCurrentPage > totalPages) masterCurrentPage = totalPages;
      const startIdx = (masterCurrentPage - 1) * pageSize;
      const pagedList = filtered.slice(startIdx, startIdx + pageSize);

      if (!pagedList.length) {
        tbody.innerHTML = `<tr><td colspan="45" class="p-8 text-center text-slate-400 italic font-medium">Không tìm thấy học viên nào phù hợp.</td></tr>`;
        mobileCards.innerHTML = `<div class="master-mobile-empty">Không tìm thấy học viên nào phù hợp.</div>`;
        const controls = document.getElementById('master-pagination-controls');
        if (controls) controls.innerHTML = `<span class="text-slate-500 font-medium">Không có học viên phù hợp.</span>`;
        return;
      }

      mobileCards.innerHTML = masterMobileLayout
        ? pagedList.map(student => renderMasterMobileStudentCard(student)).join('')
        : '';
      tbody.innerHTML = masterMobileLayout ? '' : pagedList.map(s => {
        const globalIdx = studentsData.findIndex(st => st.id === s.id);
        const warn = getWarningConfig(s.completedSessions, s);

        let rowHtml = `
          <tr class="hover:bg-slate-50 border-b border-slate-200 transition-colors">
            <td class="p-2 text-center font-bold text-[#8B1515] font-mono sticky-col-1 border-r border-slate-200">${s.id}</td>
            <td class="p-2 sticky-col-2 border-r border-slate-200">
              <div class="flex items-center gap-2">
                <button type="button" onclick="openDirectAvatarOptions(${globalIdx})" aria-label="Tùy chọn ảnh đại diện ${escapeHtml(s.name)}" title="Tùy chọn ảnh đại diện" class="student-avatar-trigger shrink-0">
                  <img src="${getAvatarDisplayUrl(s.avatar)}" loading="lazy" onerror="handleAvatarImageError(this)" alt="" class="w-12 h-12 rounded-full object-cover border-2 border-amber-300 shadow-sm">
                </button>
                <div class="truncate">
                  <div class="font-bold text-slate-800 text-xs truncate" title="${s.name}">${s.name}</div>
                  ${warn.badge ? `<div class="mt-0.5">${warn.badge}</div>` : ''}
                </div>
              </div>
            </td>
            <td class="p-1.5 border-r border-slate-200 text-center">
              ${renderLevelSelectHtml(s.level, `updateStudentLevel(${globalIdx}, this.value)`, s.id)}
              ${renderClassTypeSelectHtml(s, globalIdx)}
            </td>
            <td class="p-2 text-center border-r border-slate-200 font-bold ${warn.bg} ${warn.text} font-mono">
              ${s.completedSessions || 0} / 40
            </td>
            <td class="p-2 text-center border-r border-slate-200 text-slate-500 font-mono text-[11px]">
              ${escapeHtml(formatDisplayDate(s.regDate) || '---')}
            </td>`;

        for (let b = 0; b < 40; b++) {
          const val = (s.sessions && s.sessions[b]) ? s.sessions[b] : '';
          const entry = parseSessionEntry(val);
          const displayDate = getSessionDisplayDate(val);
          const hasAttendance = hasRecordedAttendance(val);
          const cellBg = hasAttendance ? 'bg-emerald-50 text-emerald-800 font-bold border-emerald-300' : 'bg-white text-slate-400 hover:bg-slate-100';

          rowHtml += `
            <td class="p-1 border-r border-slate-200 text-center">
              <button type="button" onclick="openSessionEditor(${globalIdx}, ${b})"
                title="Chỉnh sửa Buổi ${b + 1}${entry.note ? ' · Có ghi chú' : ''}"
                aria-label="Chỉnh sửa Buổi ${b + 1}"
                class="w-full min-h-7 text-center text-[11px] font-mono py-1 rounded border outline-none transition ${cellBg}">
                ${displayDate ? escapeHtml(displayDate) : '--'}${entry.note ? ` ${renderUiIcon('note')}` : ''}
              </button>
            </td>`;
        }

        rowHtml += `</tr>`;
        return rowHtml;
      }).join('');

      const controls = document.getElementById('master-pagination-controls');
      if (controls) {
        controls.innerHTML = `
          <span class="text-slate-500 font-medium">Hiển thị ${startIdx + 1} - ${Math.min(startIdx + pageSize, filtered.length)} / <strong>${filtered.length}</strong> học viên</span>
          <div class="flex gap-1.5">
            <button onclick="masterCurrentPage--; renderMasterPage();" ${masterCurrentPage === 1 ? 'disabled' : ''} class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg font-bold text-slate-700">Trang trước</button>
            <span class="px-3 py-1.5 bg-slate-200 rounded-lg font-mono font-bold text-slate-800">${masterCurrentPage} / ${totalPages}</span>
            <button onclick="masterCurrentPage++; renderMasterPage();" ${masterCurrentPage === totalPages ? 'disabled' : ''} class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg font-bold text-slate-700">Trang sau</button>
          </div>`;
      }
    }

    function renderMasterMobileStudentCard(student) {
      const globalIdx = studentsData.findIndex(item => item.id === student.id);
      const warning = getWarningConfig(student.completedSessions, student);
      const sessions = Array.from({ length: 40 }, (_, sessionIdx) => {
        const value = student.sessions?.[sessionIdx] || '';
        const entry = parseSessionEntry(value);
        const date = getSessionDisplayDate(value);
        const attended = hasRecordedAttendance(value);
        return `
          <button type="button"
            class="master-mobile-session${attended ? ' is-attended' : ''}${entry.note ? ' has-note' : ''}"
            onclick="openSessionEditor(${globalIdx}, ${sessionIdx})"
            aria-label="Chỉnh sửa Buổi ${sessionIdx + 1}${date ? `, ngày ${escapeHtml(date)}` : ', chưa điểm danh'}${entry.note ? ', có ghi chú' : ''}"
            title="Bấm để chỉnh sửa Buổi ${sessionIdx + 1}${entry.note ? ' · Có ghi chú' : ''}">
            <span class="master-mobile-session-number">B${sessionIdx + 1}</span>
            <span class="master-mobile-session-date">${date ? escapeHtml(date) : '—'}</span>
            ${entry.note ? `<span class="master-mobile-session-note" aria-hidden="true">${renderUiIcon('note')}</span>` : ''}
          </button>`;
      }).join('');

      return `
        <article class="master-mobile-student">
          <div class="master-mobile-student-heading">
            <button type="button" onclick="openDirectAvatarOptions(${globalIdx})" class="master-mobile-avatar" aria-label="Tùy chọn ảnh đại diện ${escapeHtml(student.name)}" title="Tùy chọn ảnh đại diện">
              <img src="${getAvatarDisplayUrl(student.avatar)}" loading="lazy" onerror="handleAvatarImageError(this)" alt="">
            </button>
            <div class="master-mobile-student-identity">
              <div class="master-mobile-student-name">${escapeHtml(student.name || 'Chưa có tên')}</div>
              <div class="master-mobile-student-id">Mã ${escapeHtml(student.id)}</div>
              ${warning.badge ? `<div class="master-mobile-warning">${warning.badge}</div>` : ''}
            </div>
            <div class="master-mobile-progress ${warning.bg} ${warning.text}">${student.completedSessions || 0}<span>/40</span></div>
          </div>
          <div class="master-mobile-student-meta">
            <label>
              <span>Lớp</span>
              ${renderLevelSelectHtml(student.level, `updateStudentLevel(${globalIdx}, this.value)`, student.id)}
              ${renderClassTypeSelectHtml(student, globalIdx)}
            </label>
            <div><span>Ngày đăng ký</span><strong class="master-mobile-meta-value">${escapeHtml(formatDisplayDate(student.regDate) || '---')}</strong></div>
          </div>
          <div class="master-mobile-session-heading">
            <strong>Tiến độ 40 buổi</strong>
            <span>Chạm vào buổi để sửa ngày hoặc ghi chú</span>
          </div>
          <div class="master-mobile-session-grid">${sessions}</div>
        </article>`;
    }

    function filterMasterData(debounce = false) {
      if (masterFilterTimer) clearTimeout(masterFilterTimer);
      const applyFilter = () => {
        masterFilterTimer = null;
        masterCurrentPage = 1;
        renderMasterPage();
      };
      if (debounce) {
        masterFilterTimer = setTimeout(applyFilter, 120);
      } else {
        applyFilter();
      }
    }

    function getMasterFilteredStudents() {
      const searchKey = (document.getElementById('search-input')?.value || '').toLowerCase().trim();
      const levelFilter = document.getElementById('master-filter-level')?.value || '';
      const teacherFilter = document.getElementById('master-filter-teacher')?.value || '';

      return studentsData.filter(s => {
        const searchableText = [
          s.id || '',
          s.name || '',
          s.parentName || '',
          s.parentPhone || s.phone || '',
          normalizeAssistants(s.assistants).join(' ')
        ].join(' ').toLowerCase();
        const matchSearch = !searchKey || searchableText.includes(searchKey);
        const matchLevel = !levelFilter || s.level === levelFilter;
        const assistants = normalizeAssistants(s.assistants);
        const matchTeacher = !teacherFilter
          || (teacherFilter === '__UNASSIGNED__' ? assistants.length === 0 : assistants.includes(teacherFilter));
        return matchSearch && matchLevel && matchTeacher;
      });
    }

    // Xuất Excel 40 buổi
    async function exportAttendanceExcel() {
      const filteredStudents = getMasterFilteredStudents();
      if (!filteredStudents.length) return alert("Không có học viên nào phù hợp với bộ lọc để xuất Excel!");
      try {
        await loadOptionalLibrary('xlsx');
        const exportData = filteredStudents.map((s, idx) => {
          const row = {
            "STT": idx + 1,
            "Mã Học Viên": s.id,
            "Họ Và Tên": s.name,
            "Cấp Độ": s.level || '',
            "Loại Lớp": getStudentClassTypeValue(s),
            "Ngày Đăng Ký": formatDisplayDate(s.regDate),
            "Tổng Buổi Đã Học": s.completedSessions || 0,
            "Phụ Huynh": s.parentName || '',
            "Số Điện Thoại": s.parentPhone || s.phone || '',
            "Trợ Giảng Phụ Trách": (s.assistants || []).join(', ')
          };
          for (let b = 1; b <= 40; b++) {
            row[`Buổi ${b}`] = s.sessions ? (s.sessions[b - 1] || '') : '';
          }
          return row;
        });

        const worksheet = XLSX.utils.json_to_sheet(exportData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "DiemDanh_40Buoi");
        XLSX.writeFile(workbook, `ThienVyGlobal_DiemDanh_${getFormattedToday().replace(/\//g, '-')}.xlsx`);
      } catch (error) {
        showToast(`Không thể xuất Excel: ${error.message}`, 'error');
      }
    }

    // Quản lý HV nghỉ học
    function renderInactiveStudentsTable() {
      const tbody = document.getElementById('inactive-table-body');
      if (!tbody) return;

      if (!inactiveStudentsData.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-slate-400 italic">Chưa có học viên nào nghỉ học.</td></tr>`;
        return;
      }

      tbody.innerHTML = inactiveStudentsData.map((s, idx) => `
        <tr class="hover:bg-slate-50 border-b">
          <td class="p-3 text-center font-bold text-slate-400">${idx + 1}</td>
          <td class="p-3 text-center font-mono font-bold text-[#8B1515]">${s.id}</td>
          <td class="p-3 font-bold text-slate-800">${s.name}</td>
          <td class="p-3 text-slate-600">${s.parentName || '---'}</td>
          <td class="p-3 text-slate-600 font-mono">${s.phone || s.parentPhone || '---'}</td>
          <td class="p-3 text-center text-slate-500 font-mono">${escapeHtml(formatDisplayDate(s.regDate) || '---')}</td>
          <td class="p-3 text-slate-600 italic">${s.note || 'Không có lý do'}</td>
          <td class="p-3 text-center action-cell">
            <button onclick="openEditInactiveStudentModal(${idx})" class="action-button action-button--warning">${renderUiIcon('edit')} Sửa</button>
            <button onclick="restoreInactiveStudent(${idx})" class="action-button action-button--success">${renderUiIcon('restore')} Khôi phục</button>
          </td>
        </tr>`).join('');
    }

    async function restoreInactiveStudent(inactiveIdx) {
      const student = inactiveStudentsData[inactiveIdx];
      if (!student) return;
      const confirmOk = await showConfirmModal(`Khôi phục học viên "${student.name}" trở lại danh sách đang học?`);
      if (!confirmOk) return;

      const restoredStudent = {
        ...student,
        id: String(student.id || '').trim(),
        dob: String(student.dob || ''),
        gender: String(student.gender || ''),
        level: String(student.level || ''),
        classType: String(student.classType || ''),
        regDate: String(student.regDate || ''),
        parentName: String(student.parentName || ''),
        parentPhone: String(student.parentPhone || student.phone || ''),
        address: String(student.address || ''),
        note: String(student.note || ''),
        avatar: String(student.avatar || ''),
        assistants: normalizeAssistants(student.assistants),
        feeStatus: String(student.feeStatus || 'Chưa đóng').trim() || 'Chưa đóng'
      };

      if (!restoredStudent.id) {
        showToast('Không thể khôi phục vì thiếu mã học viên.', 'error');
        return;
      }

      try {
        const result = await apiCall('restoreStudent', { student: restoredStudent });
        if (result?.status !== 'success') throw new Error(result?.message || 'Khôi phục lên Sheet thất bại');
        inactiveStudentsData.splice(inactiveIdx, 1);
        studentsData.push(restoredStudent);
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã khôi phục học viên ${student.name}`);
      } catch (err) {
        showToast(`✕ Lỗi đồng bộ khôi phục lên Sheet: ${err.message}`, 'error');
      }
    }

    async function deleteStudent(studentIdx) {
      const student = studentsData[studentIdx];
      if (!student) return;
      const confirmOk = await showConfirmModal(`Chuyển học viên "${student.name}" sang danh sách Nghỉ Học?`);
      if (!confirmOk) return;

      const inactiveStudent = {
        stt: inactiveStudentsData.length + 1,
        id: student.id,
        name: student.name,
        dob: student.dob,
        gender: student.gender,
        level: student.level,
        classType: student.classType,
        parentName: student.parentName,
        phone: student.parentPhone || student.phone,
        parentPhone: student.parentPhone || student.phone,
        address: student.address,
        regDate: student.regDate,
        feeStatus: student.feeStatus,
        note: student.note || 'Nghỉ học',
        avatar: student.avatar,
        assistants: normalizeAssistants(student.assistants)
      };

      try {
        const result = await apiCall('moveToInactive', {
          studentId: student.id,
          reason: student.note || 'Đã dừng học'
        });
        if (result?.status !== 'success') {
          throw new Error(result?.message || 'Không đồng bộ được sang Sheet nghỉ học.');
        }

        studentsData.splice(studentIdx, 1);
        inactiveStudentsData.push(inactiveStudent);
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã chuyển ${student.name} sang tab Nghỉ Học`);
      } catch (e) {
        console.error('Lỗi đồng bộ chuyển học viên sang nghỉ học:', e);
        showToast(`Lỗi đồng bộ dừng học lên Sheet: ${e.message}`, "error");
      }
    }

    // Modal Form Học viên
    async function openAddStudentModal() {
      const idInput = document.getElementById('add_id');
      idInput.value = '';
      idInput.readOnly = true;
      idInput.placeholder = 'Đang tải mã học viên...';
      document.getElementById('add_name').value = '';
      document.getElementById('add_level').value = '';
      document.getElementById('add_class_type').value = '';
      setStudentDateInputValue('add_dob', '');
      const today = new Date();
      setStudentDateInputValue('add_regDate',
        `${String(today.getDate()).padStart(2, '0')}/` +
        `${String(today.getMonth() + 1).padStart(2, '0')}/` +
        `${today.getFullYear()}`);
      document.getElementById('add_parentName').value = '';
      document.getElementById('add_parentPhone').value = '';
      document.getElementById('add_address').value = '';
      document.getElementById('add_note').value = '';
      document.getElementById('add_avatar').value = '';
      setAvatarImage(document.getElementById('avatar-preview'), '');
      document.getElementById('add_avatar_file').value = '';
      document.getElementById('upload-status').innerText = 'Chọn ảnh để tải lên tự động.';
      document.getElementById('modal-add-student').classList.remove('hidden');
      try {
        const result = await apiCall('getNextStudentId');
        if (result?.status !== 'success' || !result.studentId) {
          throw new Error(result?.message || 'Không nhận được mã học viên tiếp theo.');
        }
        idInput.value = result.studentId;
        idInput.placeholder = 'Mã tự động tạo khi lưu';
      } catch (error) {
        idInput.placeholder = 'Mã tự động tạo khi lưu';
        showToast(`Không tải được mã HV dự kiến: ${error.message}`, 'error');
      }
    }

    async function handleAddStudentSubmit(e) {
      e.preventDefault();
      const saveButton = document.getElementById('btn-save-student');
      if (saveButton.disabled) return;

      const dob = document.getElementById('add_dob').value.trim();
      const regDate = document.getElementById('add_regDate').value.trim();
      if (!areStudentDatesValid(dob, regDate)) return;

      const newStudent = {
        id: '',
        name: document.getElementById('add_name').value.trim(),
        dob: formatShortDate(dob),
        gender: document.getElementById('add_gender').value,
        level: document.getElementById('add_level').value,
        classType: document.getElementById('add_class_type').value,
        regDate: formatShortDate(regDate),
        parentName: document.getElementById('add_parentName').value.trim(),
        parentPhone: document.getElementById('add_parentPhone').value.trim(),
        address: document.getElementById('add_address').value.trim(),
        feeStatus: document.getElementById('add_feeStatus').value,
        note: document.getElementById('add_note').value.trim(),
        avatar: document.getElementById('add_avatar').value || DEFAULT_AVATAR,
        assistants: currentUserRole === 'teacher' ? [currentUserName] : [],
        sessions: Array(40).fill(""),
        completedSessions: 0
      };

      saveButton.disabled = true;
      const originalButtonText = saveButton.textContent;
      saveButton.textContent = 'Đang lưu...';
      try {
        const result = await apiCall('addStudent', { student: newStudent });
        if (result?.status !== 'success') {
          throw new Error(result?.message || 'Apps Script không xác nhận đã lưu học viên.');
        }

        if (!result?.studentId) {
          throw new Error('Máy chủ chưa trả về mã học viên đã cấp.');
        }
        newStudent.id = String(result.studentId).trim();
        studentsData.push(newStudent);
        closeModal('modal-add-student');
        refreshActiveStudentView();
        showToast(`Đã thêm thành công học viên ${newStudent.name}`);
        void refreshDataAfterMutation();
      } catch (err) {
        console.error('Lỗi thêm học viên lên Google Sheet:', err);
        showToast(`✕ Không thể lưu học viên lên Google Sheet: ${err.message}`, 'error');
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = originalButtonText;
      }
    }

    function openEditStudentModal(idx) {
      editingInactiveStudentIndex = -1;
      const student = studentsData[idx];
      if (!student) return;

      document.getElementById('edit_id').value = student.id;
      document.getElementById('edit_id_display').value = student.id;
      document.getElementById('edit_name').value = student.name;
      setStudentDateInputValue('edit_dob', student.dob);
      document.getElementById('edit_gender').value = student.gender || 'Nam';
      document.getElementById('edit_level').value = student.level || '';
      document.getElementById('edit_class_type').value = student.classType || '';
      setStudentDateInputValue('edit_regDate', student.regDate);
      document.getElementById('edit_parentName').value = student.parentName || '';
      document.getElementById('edit_parentPhone').value = student.parentPhone || student.phone || '';
      document.getElementById('edit_feeStatus').value = student.feeStatus || 'Chưa đóng';
      document.getElementById('edit_address').value = student.address || '';
      document.getElementById('edit_note').value = student.note || '';
      document.getElementById('edit_avatar').value = student.avatar || '';
      setAvatarImage(document.getElementById('edit-avatar-preview'), student.avatar);
      document.getElementById('edit_avatar_file').value = '';
      document.getElementById('edit-upload-status').innerText = student.avatar ? 'Đang dùng ảnh đại diện hiện tại. Chọn ảnh mới để thay.' : 'Chọn ảnh để tải lên tự động.';

      document.querySelector('#modal-edit-student form').noValidate = true;
      document.getElementById('modal-edit-student').classList.remove('hidden');
    }

    function openEditInactiveStudentModal(idx) {
      const student = inactiveStudentsData[idx];
      if (!student) return;
      editingInactiveStudentIndex = idx;

      document.getElementById('edit_id').value = student.id;
      document.getElementById('edit_id_display').value = student.id;
      document.getElementById('edit_name').value = student.name || '';
      setStudentDateInputValue('edit_dob', student.dob);
      document.getElementById('edit_gender').value = student.gender || 'Nam';
      document.getElementById('edit_level').value = student.level || '';
      document.getElementById('edit_class_type').value = student.classType || '';
      setStudentDateInputValue('edit_regDate', student.regDate);
      document.getElementById('edit_parentName').value = student.parentName || '';
      document.getElementById('edit_parentPhone').value = student.parentPhone || student.phone || '';
      document.getElementById('edit_feeStatus').value = student.feeStatus || 'Chưa đóng';
      document.getElementById('edit_address').value = student.address || '';
      document.getElementById('edit_note').value = student.note || '';
      document.getElementById('edit_avatar').value = student.avatar || '';
      setAvatarImage(document.getElementById('edit-avatar-preview'), student.avatar);
      document.getElementById('edit_avatar_file').value = '';
      document.getElementById('edit-upload-status').innerText = student.avatar
        ? 'Đang dùng ảnh đại diện hiện tại. Chọn ảnh mới để thay.'
        : 'Chọn ảnh để tải lên tự động.';

      document.querySelector('#modal-edit-student form').noValidate = true;
      document.getElementById('modal-edit-student').classList.remove('hidden');
    }

    async function handleEditStudentSubmit(e) {
      e.preventDefault();
      const id = document.getElementById('edit_id').value;
      const student = editingInactiveStudentIndex >= 0
        ? inactiveStudentsData[editingInactiveStudentIndex]
        : studentsData.find(s => s.id === id);
      if (!student) return;
      const form = e.currentTarget;
      const saveButton = form.querySelector('button[type="submit"]');
      if (saveButton.disabled) return;
      const originalButtonText = saveButton.textContent;
      const previousStudent = { ...student };
      const requiredProfileFields = [
        ['edit_name', 'Họ và tên'],
        ['edit_parentName', 'Tên phụ huynh'],
        ['edit_parentPhone', 'Số điện thoại'],
        ['edit_address', 'Địa chỉ']
      ];
      const missingField = requiredProfileFields.find(([fieldId]) =>
        !document.getElementById(fieldId).value.trim()
      );
      if (missingField) {
        const field = document.getElementById(missingField[0]);
        showToast(`Vui lòng nhập ${missingField[1]}.`, 'error');
        field.focus();
        return;
      }

      const dob = getStudentDateInputValue('edit_dob');
      const regDate = getStudentDateInputValue('edit_regDate');
      if (!areStudentDatesValid(dob, regDate)) return;

      const isInactiveEdit = editingInactiveStudentIndex >= 0;
      student.name = document.getElementById('edit_name').value.trim();
      student.dob = formatShortDate(dob);
      student.gender = document.getElementById('edit_gender').value;
      student.level = document.getElementById('edit_level').value;
      student.classType = document.getElementById('edit_class_type').value;
      student.regDate = formatShortDate(regDate);
      student.parentName = document.getElementById('edit_parentName').value.trim();
      student.parentPhone = document.getElementById('edit_parentPhone').value.trim();
      student.feeStatus = document.getElementById('edit_feeStatus').value;
      student.address = document.getElementById('edit_address').value.trim();
      student.note = document.getElementById('edit_note').value.trim();
      student.avatar = document.getElementById('edit_avatar').value || DEFAULT_AVATAR;
      if (editingInactiveStudentIndex >= 0) {
        student.phone = student.parentPhone;
      }

      saveButton.disabled = true;
      saveButton.textContent = 'Đang đồng bộ...';
      form.setAttribute('aria-busy', 'true');
      beginStudentMutation();

      try {
        refreshActiveStudentView();
        const updates = { id: student.id };
        ['name', 'dob', 'gender', 'level', 'classType', 'regDate', 'parentName', 'parentPhone', 'address', 'feeStatus', 'note', 'avatar']
          .forEach(key => {
            if (student[key] !== previousStudent[key]) updates[key] = student[key];
          });
        const result = await apiCall('updateStudentInfo', { student: updates });
        if (!result || result.status !== 'success') {
          throw new Error(result?.message || 'Google Sheet không xác nhận đã cập nhật hồ sơ.');
        }
        closeModal('modal-edit-student');
        editingInactiveStudentIndex = -1;
        refreshActiveStudentView();
        showToast(`Đã cập nhật hồ sơ học viên ${student.name} vào Google Sheet`);
        void refreshDataAfterMutation();
      } catch (err) {
        Object.assign(student, previousStudent);
        editingInactiveStudentIndex = isInactiveEdit ? inactiveStudentsData.indexOf(student) : -1;
        refreshActiveStudentView();
        showToast(`✕ Không thể cập nhật hồ sơ lên Google Sheet: ${err.message}`, "error");
      } finally {
        finishStudentMutation();
        saveButton.disabled = false;
        saveButton.textContent = originalButtonText;
        form.removeAttribute('aria-busy');
      }
    }

    const SCHEDULE_DAY_LABELS = {
      MON: 'Thứ 2', TUE: 'Thứ 3', WED: 'Thứ 4', THU: 'Thứ 5',
      FRI: 'Thứ 6', SAT: 'Thứ 7', SUN: 'Chủ nhật'
    };

    function scheduleDayKeyFromDate(dateValue) {
      const date = new Date(`${String(dateValue || '').slice(0, 10)}T12:00:00`);
      if (Number.isNaN(date.getTime())) return '';
      return ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][date.getDay()];
    }

    function hydrateScheduleCache() {
      if (scheduleCache) return scheduleCache;
      const serialized = sessionStorage.getItem(SCHEDULE_CACHE_STORAGE_KEY);
      if (!serialized) return null;

      try {
        const cached = JSON.parse(serialized);
        const isFresh = Number.isFinite(cached?.savedAt)
          && Date.now() - cached.savedAt < SCHEDULE_CACHE_TTL_MS;
        if (isFresh && cached.data?.status === 'success') {
          scheduleCache = cached.data;
          return scheduleCache;
        }
        sessionStorage.removeItem(SCHEDULE_CACHE_STORAGE_KEY);
      } catch (error) {
        sessionStorage.removeItem(SCHEDULE_CACHE_STORAGE_KEY);
        console.warn('Không thể đọc bộ nhớ đệm lịch học:', error);
      }
      return null;
    }

    function persistScheduleCache(data) {
      try {
        sessionStorage.setItem(SCHEDULE_CACHE_STORAGE_KEY, JSON.stringify({
          savedAt: Date.now(),
          data
        }));
      } catch (error) {
        console.warn('Không thể lưu bộ nhớ đệm lịch học:', error);
      }
    }

    async function fetchScheduleData(forceRefresh = false) {
      hydrateScheduleCache();
      if (scheduleCache && !forceRefresh) return scheduleCache;
      if (scheduleCachePromise && !forceRefresh) return scheduleCachePromise;

      const requestId = ++scheduleCacheRequestId;
      const pending = (async () => {
        const result = await apiCall('getSchedule');
        if (result?.status !== 'success') {
          throw new Error(result?.message || 'Không thể tải dữ liệu lịch học.');
        }
        if (requestId === scheduleCacheRequestId) {
          scheduleCache = result;
          persistScheduleCache(result);
        }
        return result;
      })();
      scheduleCachePromise = pending;
      try {
        return await pending;
      } finally {
        if (scheduleCachePromise === pending) scheduleCachePromise = null;
      }
    }

    async function loadScheduleDirectory(forceRefresh = false) {
      await fetchScheduleData(forceRefresh);
      renderScheduleStudentBrowser();
      if (document.body.dataset.appPage === 'page-director-weekly-schedule') {
        renderDirectorWeeklySchedule();
        if (!document.getElementById('weekly-makeup-tracker')?.classList.contains('hidden')) {
          renderMakeupTracker();
        }
      }
    }

    function getDirectorWeekStart() {
      const start = new Date(directorWeekStart);
      start.setHours(12, 0, 0, 0);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      return start;
    }

    function dateKeyFromLocalDate(date) {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    function displayScheduleWeekDate(date) {
      return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
    }

    function scheduleIsMakeup(event) {
      const status = String(event?.status || '').toUpperCase();
      return String(event?.scheduleType || '').toUpperCase() === 'MAKEUP'
        || status === 'MAKEUP'
        || Boolean(String(event?.originalEventId || '').trim());
    }

    function getMakeupTrackerData() {
      const events = Array.isArray(scheduleCache?.schedule) ? scheduleCache.schedule : [];
      const today = currentLocalDayKey();
      const cutoff = new Date(`${today}T12:00:00`);
      cutoff.setDate(cutoff.getDate() - 37);
      const cutoffKey = dateKeyFromLocalDate(cutoff);
      const absences = events.filter(event =>
        !scheduleIsMakeup(event)
        && String(event.status || '').toUpperCase() === 'ABSENT'
        && String(event.date || '') >= cutoffKey
        && String(event.date || '') <= today
      );
      const absenceIds = new Set(absences.map(event => String(event.id || '')));
      const makeups = events.filter(event => {
        if (!scheduleIsMakeup(event)) return false;
        const makeupDate = String(event.date || '');
        const isInTrackingWindow = makeupDate >= cutoffKey;
        const isLinkedToTrackedAbsence = Boolean(
          String(event.originalEventId || '').trim()
          && absenceIds.has(String(event.originalEventId))
        );
        return isInTrackingWindow || isLinkedToTrackedAbsence;
      });
      return { absences, makeups };
    }

    function renderMakeupTracker() {
      const studentList = document.getElementById('weekly-makeup-student-list');
      if (!studentList) return;
      const { absences, makeups } = getMakeupTrackerData();
      const attendedMakeups = makeups.filter(event =>
        ['PRESENT', 'COMPLETED'].includes(String(event.status || '').toUpperCase())
      );
      const absenceStudentCount = new Set(absences.map(event => String(event.studentId))).size;
      const scheduledMakeups = makeups.filter(event =>
        !['PRESENT', 'COMPLETED', 'CANCELLED', 'SKIPPED', 'EXPIRED'].includes(
          String(event.status || '').toUpperCase()
        )
      );
      const stats = document.getElementById('weekly-makeup-tracker-stats');
      if (stats) {
        stats.innerHTML = [
          ['Buổi vắng cần theo dõi', absences.length, 'text-red-700'],
          ['Học viên có buổi vắng', absenceStudentCount, 'text-amber-800'],
          ['Ca bù đã xếp', scheduledMakeups.length, 'text-indigo-700'],
          ['Ca bù đã hoàn tất', attendedMakeups.length, 'text-emerald-700']
        ].map(([label, count, color]) => `
          <div class="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <p class="text-[10px] font-semibold text-slate-500">${label}</p>
            <strong class="mt-1 block text-xl font-extrabold ${color}">${count}</strong>
          </div>`).join('');
      }

      const search = String(document.getElementById('weekly-makeup-search')?.value || '')
        .trim().toLocaleLowerCase('vi');
      const visibleAbsences = absences.filter(event =>
        !search || `${event.student} ${event.studentId} ${event.teacher}`.toLocaleLowerCase('vi').includes(search)
      );
      const visibleMakeups = makeups
        .filter(event => !search
          || `${event.student} ${event.studentId} ${event.teacher}`.toLocaleLowerCase('vi').includes(search))
        .sort((left, right) => String(right.date).localeCompare(String(left.date))
          || String(right.startTime).localeCompare(String(left.startTime)));
      const studentGroups = new Map();
      const studentsById = new Map(studentsData.map(student => [String(student.id), student]));
      const getStudentGroup = event => {
        const key = String(event.studentId || event.student || 'unknown');
        if (!studentGroups.has(key)) {
          const studentInfo = studentsById.get(key);
          studentGroups.set(key, {
            student: event.student || 'Học viên',
            studentId: event.studentId || '',
            avatar: studentInfo?.avatar || '',
            absences: [],
            makeups: []
          });
        }
        return studentGroups.get(key);
      };
      visibleAbsences.forEach(event => getStudentGroup(event).absences.push(event));
      visibleMakeups.forEach(event => getStudentGroup(event).makeups.push(event));
      const groups = [...studentGroups.values()].sort((left, right) =>
        String(left.student).localeCompare(String(right.student), 'vi'));
      weeklyMakeupStudentGroups = new Map();

      studentList.innerHTML = groups.length
        ? groups.map(group => {
          const absenceDetails = group.absences
            .sort((left, right) => String(right.date).localeCompare(String(left.date))
              || String(right.startTime).localeCompare(String(left.startTime)))
            .map(absence => {
              const linked = makeups.filter(event =>
                event.originalEventId === absence.id
              );
              const completed = linked.some(event =>
                ['PRESENT', 'COMPLETED'].includes(String(event.status || '').toUpperCase())
              );
              const active = linked.some(event =>
                ['MAKEUP', 'SCHEDULED'].includes(String(event.status || '').toUpperCase())
              );
              const makeupStatus = completed
                ? '<span class="font-bold text-emerald-700">★ Đã học bù</span>'
                : active
                  ? '<span class="font-bold text-indigo-700">Đã xếp ca bù</span>'
                  : '<span class="text-amber-700">Chưa xếp ca bù</span>';
              const action = completed || active
                ? '<span class="text-[10px] text-slate-400">—</span>'
                : `<button type="button" data-schedule-makeup-for="${escapeHtml(absence.studentId)}" data-original-event="${escapeHtml(absence.id)}" class="rounded-lg bg-[#8B1515] px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-red-900">Xếp ca bù</button>`;
              return `<li class="grid gap-2 rounded-lg border border-red-100 bg-red-50/60 p-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div class="min-w-0">
                  <p class="text-xs font-bold text-slate-800">Vắng · ${escapeHtml(displayScheduleWeekDate(new Date(`${absence.date}T12:00:00`)))} · ${escapeHtml(absence.startTime || '')}-${escapeHtml(absence.endTime || '')}</p>
                  <p class="mt-0.5 text-[10px] text-slate-500">${escapeHtml(absence.teacher || 'Chưa phân công')} · ${makeupStatus}</p>
                </div>
                <div class="sm:text-right">${action}</div>
              </li>`;
            }).join('');
          const makeupDetails = group.makeups.map(event => {
            const status = String(event.status || '').toUpperCase();
            const label = ['PRESENT', 'COMPLETED'].includes(status)
              ? '<span class="font-bold text-emerald-700">★ Đã điểm danh</span>'
              : status === 'ABSENT'
                ? '<span class="font-bold text-red-700">★ Vắng · Có thể xếp lại</span>'
                : status === 'CANCELLED' || status === 'SKIPPED'
                  ? '<span class="text-slate-500">Đã hủy</span>'
                  : '<span class="font-bold text-indigo-700">★ Đã xếp · Chưa điểm danh</span>';
            const original = event.originalEventId
              ? absences.find(item => item.id === event.originalEventId)
              : null;
            const originalLabel = original
              ? displayScheduleWeekDate(new Date(`${original.date}T12:00:00`))
              : event.originalEventId
                ? 'Buổi gốc ngoài hạn theo dõi'
                : 'Đã hết liên kết theo dõi';
            const action = status === 'ABSENT' && original
              ? `<button type="button" data-schedule-makeup-for="${escapeHtml(event.studentId)}" data-original-event="${escapeHtml(original.id)}" class="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold text-amber-900 hover:bg-amber-100">Xếp lại</button>`
              : '<span class="text-[10px] text-slate-400">—</span>';
            return `<li class="grid gap-2 rounded-lg border border-indigo-100 bg-indigo-50/50 p-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-800">★ Học bù · ${escapeHtml(displayScheduleWeekDate(new Date(`${event.date}T12:00:00`)))} · ${escapeHtml(event.startTime || '')}-${escapeHtml(event.endTime || '')}</p>
                <p class="mt-0.5 text-[10px] text-slate-500">${escapeHtml(event.teacher || 'Chưa phân công')} · ${label} · Buổi gốc: ${escapeHtml(originalLabel)}</p>
              </div>
              <div class="sm:text-right">${action}</div>
            </li>`;
          }).join('');
          const studentKey = String(group.studentId || group.student || 'unknown');
          weeklyMakeupStudentGroups.set(studentKey, {
            ...group,
            absenceDetails,
            makeupDetails
          });
          return `<button type="button" data-open-makeup-student="${escapeHtml(studentKey)}" aria-label="Xem ${escapeHtml(group.student)}, ${group.absences.length} buổi vắng và ${group.makeups.length} ca học bù" class="weekly-makeup-student flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-amber-300 hover:bg-amber-50/50">
            <span class="flex min-w-0 items-center gap-3">
              <img src="${escapeHtml(getAvatarDisplayUrl(group.avatar))}" onerror="handleAvatarImageError(this)" alt="" class="weekly-makeup-avatar shrink-0 rounded-full border-2 border-amber-300 object-cover shadow-sm">
              <strong class="min-w-0 text-lg text-slate-800">${escapeHtml(group.student)}</strong>
            </span>
            <span class="flex shrink-0 items-center gap-1 text-sm font-bold">
              ${group.absences.length ? `<span class="rounded-full bg-red-100 px-2 py-0.5 text-red-800">${group.absences.length} vắng</span>` : ''}
              ${group.makeups.length ? `<span class="rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-800">${group.makeups.length} bù</span>` : ''}
              <span aria-hidden="true" class="text-slate-400">›</span>
            </span>
          </button>`;
        }).join('')
        : `<p class="rounded-xl border border-slate-200 bg-white px-3 py-8 text-center text-xs text-slate-500">${absences.length || makeups.length ? 'Không có kết quả phù hợp.' : 'Không có buổi vắng hoặc ca học bù cần theo dõi.'}</p>`;
    }

    function openMakeupStudentDetails(studentKey) {
      const group = weeklyMakeupStudentGroups.get(studentKey);
      if (!group) return;
      const title = document.getElementById('weekly-makeup-student-modal-title');
      const subtitle = document.getElementById('weekly-makeup-student-modal-subtitle');
      const content = document.getElementById('weekly-makeup-student-modal-content');
      const modal = document.getElementById('modal-weekly-makeup-student');
      if (!title || !subtitle || !content || !modal) return;

      title.textContent = group.student || 'Học viên';
      subtitle.textContent = [
        group.studentId,
        `${group.absences.length} buổi vắng`,
        `${group.makeups.length} ca học bù`
      ].filter(Boolean).join(' · ');
      content.innerHTML = `
        ${group.absences.length ? `<section>
          <h3 class="mb-2 text-xs font-extrabold uppercase tracking-wide text-red-800">Buổi vắng</h3>
          <ul class="space-y-2">${group.absenceDetails}</ul>
        </section>` : ''}
        ${group.makeups.length ? `<section>
          <h3 class="mb-2 text-xs font-extrabold uppercase tracking-wide text-indigo-800">Các ca học bù</h3>
          <ul class="space-y-2">${group.makeupDetails}</ul>
        </section>` : ''}
      `;
      modal.classList.remove('hidden');
    }

    function setWeeklyScheduleTrackerVisible(visible) {
      const tracker = document.getElementById('weekly-makeup-tracker');
      const schedulePage = document.getElementById('page-director-weekly-schedule');
      const calendarElements = [
        document.querySelector('#page-director-weekly-schedule > .weekly-toolbar'),
        document.getElementById('weekly-schedule-mobile-days'),
        document.getElementById('weekly-schedule-error'),
        document.getElementById('weekly-schedule-loading'),
        document.querySelector('#page-director-weekly-schedule > .overflow-x-auto')
      ];
      calendarElements.forEach(element => element?.classList.toggle('hidden', visible));
      schedulePage?.classList.toggle('weekly-makeup-tracker-open', visible);
      tracker?.classList.toggle('hidden', !visible);
      document.getElementById('weekly-schedule-tracker-toggle')?.classList.toggle('hidden', visible);
      if (visible) {
        if (tracker) tracker.scrollTop = 0;
        renderMakeupTracker();
      }
    }

    function openMakeupScheduling(studentId, originalEventId) {
      openStudentSchedule(studentId);
      if (!activeScheduleStudent) return;
      openStudentScheduleForm();
      const type = document.getElementById('student-schedule-type');
      if (type) type.value = 'MAKEUP';
      updateStudentScheduleFormFields();
      populateStudentScheduleMakeupOriginal(originalEventId);
      const original = scheduleCache?.schedule?.find(item => item.id === originalEventId);
      if (original) {
        document.getElementById('student-schedule-start').value = original.startTime || '15:00';
        document.getElementById('student-schedule-teacher').value = original.teacher || '';
      }
    }

    async function loadDirectorWeeklySchedule(forceRefresh = false) {
      const loading = document.getElementById('weekly-schedule-loading');
      const errorElement = document.getElementById('weekly-schedule-error');
      if (!loading || !errorElement) return;
      const hasCachedSchedule = Boolean(hydrateScheduleCache());
      loading.classList.toggle('hidden', hasCachedSchedule);
      errorElement.classList.add('hidden');
      if (hasCachedSchedule) renderDirectorWeeklySchedule();
      try {
        await fetchScheduleData(forceRefresh || hasCachedSchedule);
        const audience = document.getElementById('weekly-schedule-audience');
        if (audience) {
          audience.textContent = currentUserRole === 'teacher'
            ? 'Lịch học được phân công cho bạn'
            : currentUserRole === 'manager'
              ? 'Quản lý lịch học toàn trung tâm'
              : 'Tổng quan Giám đốc';
        }
        renderDirectorWeeklySchedule();
        if (!document.getElementById('weekly-makeup-tracker')?.classList.contains('hidden')) {
          renderMakeupTracker();
        }
      } catch (error) {
        errorElement.textContent = `Không tải được lịch học: ${error.message}`;
        errorElement.classList.remove('hidden');
      } finally {
        loading.classList.add('hidden');
      }
    }

    function renderDirectorWeeklySchedule() {
      const grid = document.getElementById('weekly-schedule-grid');
      if (!grid) return;
      const mobileDays = document.getElementById('weekly-schedule-mobile-days');
      const weekStart = getDirectorWeekStart();
      if (weeklyScheduleSelectedDayOffset === null) {
        weeklyScheduleSelectedDayOffset = (new Date().getDay() + 6) % 7;
      }
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      document.getElementById('weekly-schedule-range').textContent =
        `${displayScheduleWeekDate(weekStart)} – ${displayScheduleWeekDate(weekEnd)}`;
      const search = (document.getElementById('weekly-schedule-search')?.value || '').trim().toLowerCase();
      const allClasses = getScheduleClassesForCalendar();
      let totalClasses = 0;
      let totalStudents = 0;
      const classesByDate = new Map();
      const firstDateKey = dateKeyFromLocalDate(weekStart);
      const lastDateKey = dateKeyFromLocalDate(weekEnd);
      allClasses.forEach(item => {
        const eventDate = String(item.date || '');
        if (eventDate < firstDateKey || eventDate > lastDateKey) return;
        const students = Array.isArray(item.students) ? item.students : [];
        const searchable = `${item.teacher} ${students.map(student =>
          `${student.name} ${student.studentId}`
        ).join(' ')}`.toLowerCase();
        if (search && !searchable.includes(search)) return;
        if (!classesByDate.has(eventDate)) classesByDate.set(eventDate, []);
        classesByDate.get(eventDate).push(item);
      });
      grid.replaceChildren();
      if (mobileDays) mobileDays.replaceChildren();

      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const date = new Date(weekStart);
        date.setDate(date.getDate() + dayOffset);
        const dateKey = dateKeyFromLocalDate(date);
        const dayLabel = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][date.getDay()];
        const dateLabel = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
        const classes = (classesByDate.get(dateKey) || [])
          .sort((left, right) => String(left.startTime).localeCompare(String(right.startTime))
            || String(left.teacher).localeCompare(String(right.teacher), 'vi'));
        const studentCount = classes.reduce((total, item) => total + item.students.length, 0);
        totalClasses += classes.length;
        totalStudents += studentCount;
        const isSelectedDay = dayOffset === weeklyScheduleSelectedDayOffset;
        const card = document.createElement('section');
        const isToday = dateKey === currentLocalDayKey();
        card.id = `weekly-schedule-day-${dayOffset}`;
        card.dataset.selectedDay = String(isSelectedDay);
        card.className = `weekly-day-card flex min-h-[250px] flex-col overflow-hidden rounded-2xl border ${
          isToday ? 'weekly-day-card--today border-amber-300 bg-white shadow-md' : 'border-slate-200 bg-white shadow-sm'
        }`;
        card.setAttribute('aria-label', `${dayLabel}, ${classes.length} lớp, ${studentCount} học viên`);
        card.innerHTML = `
          <header class="weekly-day-header flex items-center justify-between gap-3 px-3 py-3">
            <div class="min-w-0">
              <p class="weekly-day-name">${dayLabel}</p>
              ${isToday ? '<p class="weekly-day-today">Hôm nay</p>' : ''}
            </div>
            <time class="weekly-day-date">${dateLabel}</time>
          </header>
          <div class="weekly-day-summary flex items-center justify-between px-3 py-2">
            <span>${classes.length} lớp học</span>
            <strong>${studentCount} học viên</strong>
          </div>
          <div class="flex-1 space-y-2.5 p-2.5" data-day-classes></div>`;
        if (mobileDays) {
          const shortDayLabel = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][dayOffset];
          const dayButton = document.createElement('button');
          dayButton.type = 'button';
          dayButton.className = 'weekly-mobile-day-button';
          dayButton.dataset.weeklyScheduleDay = String(dayOffset);
          dayButton.setAttribute('aria-pressed', String(isSelectedDay));
          dayButton.setAttribute('aria-controls', card.id);
          dayButton.setAttribute('aria-label', `${dayLabel}, ${dateLabel}, ${classes.length} lớp`);
          dayButton.innerHTML = `<span>${shortDayLabel}</span><strong>${date.getDate()}</strong>`;
          mobileDays.append(dayButton);
        }
        const classContainer = card.querySelector('[data-day-classes]');
        if (!classes.length) {
          const empty = document.createElement('p');
          empty.className = 'weekly-empty-state flex min-h-28 items-center justify-center rounded-xl px-3 py-5 text-center';
          empty.innerHTML = search
            ? '<span>Không tìm thấy ca phù hợp</span>'
            : '<span class="weekly-empty-mark" aria-hidden="true">◆</span><span>Chưa có lịch học</span>';
          classContainer.append(empty);
        } else {
          classes.forEach(item => {
            const students = Array.isArray(item.students) ? item.students : [];
            const presentCount = students.filter(student =>
              ['PRESENT', 'COMPLETED'].includes(String(student.status || '').toUpperCase())
            ).length;
            const absentCount = students.filter(student =>
              String(student.status || '').toUpperCase() === 'ABSENT'
            ).length;
            const makeupCount = students.filter(student => student.scheduleType === 'MAKEUP').length;
            const classCard = document.createElement('button');
            classCard.type = 'button';
            classCard.dataset.openWeeklyScheduleClass = scheduleClassKeyForCalendar(item);
            classCard.className = 'weekly-class-card group w-full rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700';
            classCard.setAttribute('aria-label',
              `Mở lớp ${item.startTime}-${item.endTime}, trợ giảng ${item.teacher}, ${students.length} học viên, ${presentCount} đã điểm danh, ${absentCount} vắng`
            );
            classCard.innerHTML = `
              <div class="weekly-class-top">
                <p class="weekly-class-time">${makeupCount ? '★ ' : ''}${escapeHtml(item.startTime)}–${escapeHtml(item.endTime)}</p>
                <span class="weekly-class-count">${students.length} HS</span>
              </div>
              <p class="weekly-class-teacher" title="${escapeHtml(item.teacher || 'Chưa phân công')}">
                Trợ giảng <span class="font-bold text-slate-700">${escapeHtml(item.teacher || 'Chưa phân công')}</span>
              </p>
              <div class="mt-3 flex flex-wrap gap-1.5">
                <span class="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800">Có mặt ${presentCount}</span>
                <span class="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-800">Vắng ${absentCount}</span>
              </div>`;
            classContainer.append(classCard);
          });
        }
        grid.append(card);
      }
    }

    function scheduleAttendancePriority(status) {
      const value = String(status || '').toUpperCase();
      if (value === 'ABSENT') return 0;
      if (value === 'PRESENT' || value === 'COMPLETED') return 1;
      return 2;
    }

    function scheduleClassKeyForCalendar(item) {
      return JSON.stringify([
        String(item.date || ''),
        String(item.startTime || ''),
        String(item.endTime || ''),
        String(item.teacher || '')
      ]);
    }

    function getScheduleClassesForCalendar() {
      if (Array.isArray(scheduleCache?.classes)) return scheduleCache.classes;
      return groupScheduleEventsForCalendar(scheduleCache?.schedule || []);
    }

    function groupScheduleEventsForCalendar(events) {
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
          scheduleAttendancePriority(left.status) - scheduleAttendancePriority(right.status)
          || left.name.localeCompare(right.name, 'vi')
        )
      }));
    }

    function openWeeklyScheduleClass(classKey, trigger) {
      const item = getScheduleClassesForCalendar().find(group =>
        scheduleClassKeyForCalendar(group) === classKey
      );
      if (!item) {
        showToast('Không tìm thấy lớp học trong lịch hiện tại.', 'error');
        return;
      }
      activeWeeklyScheduleClassKey = classKey;
      weeklyScheduleClassTrigger = trigger || null;
      renderWeeklyScheduleClassDetails(item);
      const modal = document.getElementById('weekly-schedule-class-modal');
      modal?.classList.remove('hidden');
      modal?.setAttribute('aria-hidden', 'false');
      document.getElementById('weekly-schedule-class-close')?.focus();
    }

    function renderWeeklyScheduleClassDetails(item) {
      if (!item) return;
      const students = [...(item.students || [])].sort((left, right) =>
        scheduleAttendancePriority(left.status) - scheduleAttendancePriority(right.status)
        || String(left.name || '').localeCompare(String(right.name || ''), 'vi')
      );
      const presentCount = students.filter(student =>
        ['PRESENT', 'COMPLETED'].includes(String(student.status || '').toUpperCase())
      ).length;
      const absentCount = students.filter(student =>
        String(student.status || '').toUpperCase() === 'ABSENT'
      ).length;
      const classDate = new Date(`${item.date}T12:00:00`);
      document.getElementById('weekly-schedule-class-title').textContent =
        `Lớp ${item.startTime}–${item.endTime}`;
      document.getElementById('weekly-schedule-class-subtitle').textContent =
        `${displayScheduleWeekDate(classDate)} · Trợ giảng: ${item.teacher || 'Chưa phân công'}`;
      document.getElementById('weekly-schedule-class-counts').innerHTML = `
        <div class="weekly-class-stat">
          <span>Sĩ số</span>
          <strong>${students.length}</strong>
        </div>
        <div class="weekly-class-stat weekly-class-stat--present">
          <span>Có mặt</span>
          <strong>${presentCount}</strong>
        </div>
        <div class="weekly-class-stat weekly-class-stat--absent">
          <span>Vắng</span>
          <strong>${absentCount}</strong>
        </div>`;
      const canMarkAttendance = item.date <= currentLocalDayKey();
      document.getElementById('weekly-schedule-class-roster').innerHTML = students.map(student => {
        const status = String(student.status || 'SCHEDULED').toUpperCase();
        const isMakeup = student.scheduleType === 'MAKEUP';
        const statusLabel = isMakeup
          ? `★ Học bù · ${status === 'PRESENT' ? 'Đã điểm danh'
            : status === 'ABSENT' ? 'Vắng'
              : status === 'COMPLETED' ? 'Đã học' : 'Đã xếp'}`
          : status === 'PRESENT' ? 'Đã điểm danh'
            : status === 'ABSENT' ? 'Vắng'
              : status === 'COMPLETED' ? 'Đã học'
                : status === 'EXPIRED' ? 'Hết hạn theo dõi' : 'Chưa điểm danh';
        const statusClass = status === 'PRESENT' || status === 'COMPLETED'
          ? 'bg-emerald-100 text-emerald-800'
          : status === 'ABSENT' ? 'bg-red-100 text-red-700'
            : 'bg-slate-100 text-slate-600';
        const actions = `
          <div class="flex shrink-0 flex-wrap gap-1">
            <button type="button" data-edit-student-schedule="${escapeHtml(student.studentId)}"
              aria-label="Mở và chỉnh sửa lịch của ${escapeHtml(student.name)}"
              class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100">Sửa lịch</button>
            ${canMarkAttendance ? `
            <button type="button" data-schedule-attendance="${escapeHtml(student.eventId)}"
              data-attendance-status="PRESENT" aria-label="Đánh dấu có mặt: ${escapeHtml(student.name)}"
              aria-pressed="${status === 'PRESENT'}"
              class="rounded-md px-2 py-1 text-[10px] font-bold ${status === 'PRESENT' ? 'bg-emerald-700 text-white' : 'border border-emerald-200 text-emerald-800'}">Có mặt</button>
            <button type="button" data-schedule-attendance="${escapeHtml(student.eventId)}"
              data-attendance-status="ABSENT" aria-label="Đánh dấu vắng: ${escapeHtml(student.name)}"
              aria-pressed="${status === 'ABSENT'}"
              class="rounded-md px-2 py-1 text-[10px] font-bold ${status === 'ABSENT' ? 'bg-red-700 text-white' : 'border border-red-200 text-red-700'}">Vắng</button>
            ` : ''}
          </div>`;
        return `
          <li class="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <p class="truncate text-sm font-bold text-slate-800">${isMakeup ? '★ ' : ''}${escapeHtml(student.name || 'Học viên')}</p>
              <p class="text-[11px] text-slate-500">${escapeHtml(student.studentId || '')}</p>
              <span class="mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${statusClass}">${statusLabel}</span>
            </div>
            ${actions}
          </li>`;
      }).join('');
    }

    function closeWeeklyScheduleClass() {
      const modal = document.getElementById('weekly-schedule-class-modal');
      modal?.classList.add('hidden');
      modal?.setAttribute('aria-hidden', 'true');
      activeWeeklyScheduleClassKey = '';
      if (weeklyScheduleClassTrigger?.isConnected) weeklyScheduleClassTrigger.focus();
      weeklyScheduleClassTrigger = null;
    }

    async function updateWeeklyScheduleAttendance(button) {
      const eventId = String(button.dataset.scheduleAttendance || '');
      const status = String(button.dataset.attendanceStatus || '').toUpperCase();
      if (!eventId || !['PRESENT', 'ABSENT'].includes(status)) return;
      button.disabled = true;
      try {
        const result = await apiCall('updateScheduleAttendance', { eventId, status });
        if (result?.status !== 'success') {
          throw new Error(result?.message || 'Không thể cập nhật điểm danh.');
        }
        const event = scheduleCache?.schedule?.find(item => String(item.id) === eventId);
        if (event) event.status = status;
        (scheduleCache?.classes || []).forEach(item => {
          const student = item.students?.find(entry => String(entry.eventId) === eventId);
          if (student) student.status = status;
        });
        if (scheduleCache) persistScheduleCache(scheduleCache);
        renderDirectorWeeklySchedule();
        if (!document.getElementById('weekly-makeup-tracker')?.classList.contains('hidden')) {
          renderMakeupTracker();
        }
        if (activeWeeklyScheduleClassKey) {
          const item = getScheduleClassesForCalendar().find(group =>
            scheduleClassKeyForCalendar(group) === activeWeeklyScheduleClassKey
          );
          renderWeeklyScheduleClassDetails(item);
        }
        showToast(status === 'PRESENT' ? 'Đã điểm danh học viên.' : 'Đã ghi nhận học viên vắng.');
      } catch (error) {
        showToast(`Không cập nhật được điểm danh: ${error.message}`, 'error');
      } finally {
        if (button.isConnected) button.disabled = false;
      }
    }

    function renderScheduleStudentBrowser() {
      const list = document.getElementById('schedule-student-list');
      if (!list || !scheduleCache) return;
      const search = (document.getElementById('schedule-student-search')?.value || '').trim().toLowerCase();
      const directoryStudents = scheduleCache.students || [];
      const assignedStudents = currentUserRole === 'teacher'
        ? directoryStudents.filter(student =>
          normalizeAssistants(student.assistants).includes(currentUserName)
        )
        : directoryStudents;
      const students = assignedStudents.filter(student =>
        !search || `${student.id} ${student.name}`.toLowerCase().includes(search)
      );
      list.innerHTML = students.map(student => `
        <button type="button" data-open-student-schedule="${escapeHtml(student.id)}" class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left hover:border-amber-300 hover:bg-amber-50">
          <span class="min-w-0">
            <strong class="block truncate text-xs text-slate-800">${escapeHtml(student.name)}</strong>
            <span class="mt-1 block text-[10px] text-slate-500">${escapeHtml(student.id)} · ${escapeHtml((student.assistants || []).join(', ') || 'Chưa phân công')}</span>
          </span>
          <span class="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#8B1515]">Lịch học</span>
        </button>`).join('');
      const empty = document.getElementById('schedule-student-empty');
      empty?.classList.toggle('hidden', students.length > 0);
      if (empty && students.length === 0) {
        empty.textContent = currentUserRole === 'teacher' && assignedStudents.length === 0
          ? 'Chưa có học viên được phân công cho bạn.'
          : 'Không có học viên phù hợp.';
      }
    }

    function openStudentSchedule(studentId) {
      hydrateScheduleCache();
      const student = studentsData.find(item => String(item.id) === String(studentId))
        || scheduleCache?.students?.find(item => String(item.id) === String(studentId));
      if (!student) {
        showToast('Không tìm thấy học viên để mở lịch.', 'error');
        return;
      }
      activeScheduleStudent = student;
      document.getElementById('student-schedule-title').textContent = `Lịch học · ${student.name}`;
      document.getElementById('student-schedule-subtitle').textContent =
        `${student.id} · ${(student.assistants || []).join(', ') || 'Chưa phân công trợ giảng'}`;
      document.getElementById('modal-student-schedule').classList.remove('hidden');
      if (scheduleCache) {
        renderStudentScheduleList();
        return;
      }

      const list = document.getElementById('student-schedule-list');
      list.innerHTML = '<div class="schedule-loading-state" role="status"><span class="schedule-loading-spinner" aria-hidden="true"></span><span>Đang tải lịch học…</span></div>';
      document.getElementById('student-schedule-empty')?.classList.add('hidden');
      void loadScheduleDirectory().then(() => {
        const modal = document.getElementById('modal-student-schedule');
        if (!modal?.classList.contains('hidden')
          && String(activeScheduleStudent?.id) === String(studentId)) {
          renderStudentScheduleList();
        }
      }).catch(error => {
        const modal = document.getElementById('modal-student-schedule');
        if (modal?.classList.contains('hidden')
          || String(activeScheduleStudent?.id) !== String(studentId)) return;
        list.innerHTML = '<p class="schedule-load-error" role="alert">Không tải được lịch học. Vui lòng thử lại.</p>';
        showToast(`Không tải được lịch học: ${error.message}`, 'error');
      });
    }

    function renderStudentScheduleList() {
      const list = document.getElementById('student-schedule-list');
      if (!list || !activeScheduleStudent) return;
      const entries = (scheduleCache?.schedule || [])
        .filter(item => String(item.studentId) === String(activeScheduleStudent.id))
        .sort((left, right) => String(left.date).localeCompare(String(right.date))
          || String(left.startTime).localeCompare(String(right.startTime)));
      const groups = new Map();
      entries.forEach(entry => {
        const key = entry.seriesId ? `series:${entry.seriesId}` : `event:${entry.id}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(entry);
      });
      const today = currentLocalDayKey();
      const cards = [...groups.values()].map(group => {
        const upcoming = group.find(item => item.date >= today && item.status === 'SCHEDULED') || group[0];
        const isSeries = Boolean(upcoming.seriesId);
        const isMakeup = String(upcoming.scheduleType || '').toUpperCase() === 'MAKEUP'
          || String(upcoming.status || '').toUpperCase() === 'MAKEUP';
        const dayLabels = [...new Set(group
          .map(item => SCHEDULE_DAY_LABELS[scheduleDayKeyFromDate(item.date)])
          .filter(Boolean))];
        const dayLabel = SCHEDULE_DAY_LABELS[scheduleDayKeyFromDate(upcoming.date)] || 'Ngày học';
        const seriesStartDate = upcoming.date < today ? today : upcoming.date;
        const title = isSeries
          ? `Hàng tuần · ${dayLabels.join(', ') || dayLabel}`
          : isMakeup
            ? `★ Học bù · ${dayLabel} ${escapeHtml(upcoming.date)}`
            : `${dayLabel} ${escapeHtml(upcoming.date)}`;
        const detail = `${escapeHtml(upcoming.startTime || '')}–${escapeHtml(upcoming.endTime || '')} · ${escapeHtml(upcoming.teacher || '')}`;
        return `
          <article class="student-schedule-card flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div class="student-schedule-card-copy min-w-0">
              <p class="student-schedule-card-title text-xs font-bold text-slate-800">${title}</p>
              <p class="student-schedule-card-detail mt-1 text-[11px] text-slate-600">${detail}</p>
            </div>
            <div class="student-schedule-card-actions flex flex-wrap gap-2">
              ${isSeries ? `<button type="button" data-edit-series="${escapeHtml(upcoming.seriesId)}" data-series-start="${escapeHtml(seriesStartDate)}" class="student-schedule-action student-schedule-action--edit-series rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-bold text-amber-900 hover:bg-amber-100">Sửa lịch lặp</button>` : ''}
              <button type="button" data-edit-schedule="${escapeHtml(upcoming.id)}" class="student-schedule-action student-schedule-action--edit rounded-lg border border-slate-200 px-3 py-2 text-[10px] font-bold text-slate-700 hover:bg-slate-50">${isSeries ? 'Sửa buổi này' : 'Sửa buổi'}</button>
              ${isSeries ? `<button type="button" data-cancel-schedule="${escapeHtml(upcoming.id)}" data-schedule-series="false" data-series-occurrence="true" class="student-schedule-action student-schedule-action--cancel rounded-lg border border-red-200 px-3 py-2 text-[10px] font-bold text-red-700 hover:bg-red-50">Xóa buổi này</button>
              <button type="button" data-cancel-schedule="${escapeHtml(upcoming.seriesId)}" data-schedule-series="true" class="student-schedule-action student-schedule-action--cancel-series rounded-lg border border-red-200 px-3 py-2 text-[10px] font-bold text-red-700 hover:bg-red-50">Dừng lịch lặp</button>`
                : `<button type="button" data-cancel-schedule="${escapeHtml(upcoming.id)}" data-schedule-series="false" class="student-schedule-action student-schedule-action--cancel rounded-lg border border-red-200 px-3 py-2 text-[10px] font-bold text-red-700 hover:bg-red-50">Xóa buổi</button>`}
            </div>
          </article>`;
      });
      list.innerHTML = cards.join('');
      document.getElementById('student-schedule-empty')?.classList.toggle('hidden', cards.length > 0);
    }

    function populateStudentScheduleTeacherSelect(selected = '') {
      const select = document.getElementById('student-schedule-teacher');
      if (!select) return;
      const assigned = normalizeAssistants(activeScheduleStudent?.assistants || []);
      const names = [...new Set([...assigned, ...assistantTeachers])];
      if (selected && !names.includes(selected)) names.unshift(selected);
      if (currentUserName && !names.includes(currentUserName)) names.unshift(currentUserName);
      select.replaceChildren(...names.map(name => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        return option;
      }));
      if (selected && names.includes(selected)) select.value = selected;
      else if (assigned.length) select.value = assigned[0];
    }

    function populateStudentScheduleMakeupOriginal(selectedId = '') {
      const select = document.getElementById('student-schedule-makeup-original');
      if (!select || !activeScheduleStudent) return;
      const originalEvents = (scheduleCache?.schedule || [])
        .filter(item =>
          String(item.studentId) === String(activeScheduleStudent.id)
          && String(item.status || '').toUpperCase() !== 'MAKEUP'
          && String(item.scheduleType || '').toUpperCase() !== 'MAKEUP'
        )
        .sort((left, right) =>
          String(left.date).localeCompare(String(right.date))
          || String(left.startTime).localeCompare(String(right.startTime))
        );
      select.replaceChildren();
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = originalEvents.length ? '-- Chọn buổi cần học bù --' : '-- Chưa có buổi gốc --';
      select.append(placeholder);
      originalEvents.forEach(item => {
        const option = document.createElement('option');
        option.value = item.id;
        const labelDay = SCHEDULE_DAY_LABELS[scheduleDayKeyFromDate(item.date)] || 'Ngày học';
        option.textContent = `${labelDay} ${displayScheduleWeekDate(new Date(`${item.date}T12:00:00`))} · ${item.startTime}-${item.endTime}`;
        select.append(option);
      });
      if (selectedId && [...select.options].some(option => option.value === selectedId)) {
        select.value = selectedId;
      }
    }

    function openStudentScheduleForm(eventId = '') {
      const form = document.getElementById('student-schedule-form');
      const event = eventId
        ? scheduleCache?.schedule?.find(item => String(item.id) === String(eventId))
        : null;
      activeScheduleEvent = event || null;
      activeScheduleSeries = null;
      form.reset();
      document.getElementById('student-schedule-error').classList.add('hidden');
      document.getElementById('student-schedule-form').classList.remove('hidden');
      document.getElementById('student-schedule-form-title').textContent =
        event ? 'Đổi ca học' : 'Xếp ca học';
      const hint = document.getElementById('student-schedule-form-hint');
      hint.textContent = event
        ? 'Chỉ thay đổi buổi này; các buổi khác trong lịch lặp vẫn giữ nguyên.'
        : '';
      hint.classList.toggle('hidden', !event);
      const now = new Date();
      const today = currentLocalDayKey();
      document.getElementById('student-schedule-from').value = today;
      document.getElementById('student-schedule-date').value = today;
      document.getElementById('student-schedule-from').removeAttribute('min');
      document.getElementById('student-schedule-from-label').textContent = 'Bắt đầu từ';
      const eventType = String(event?.scheduleType || '').toUpperCase();
      document.getElementById('student-schedule-type').value =
        event ? (eventType === 'MAKEUP' ? 'MAKEUP' : 'FLEXIBLE') : 'FIXED';
      if (event) {
        document.getElementById('student-schedule-date').value = event.date;
        document.getElementById('student-schedule-start').value = event.startTime;
        populateStudentScheduleTeacherSelect(event.teacher);
        populateStudentScheduleMakeupOriginal(event.originalEventId || '');
      } else {
        document.getElementById('student-schedule-start').value = '15:00';
        const todayKey = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][now.getDay()];
        document.querySelectorAll('input[name="student-schedule-weekday"]').forEach(input => {
          input.checked = input.value === todayKey;
        });
        populateStudentScheduleTeacherSelect();
        populateStudentScheduleMakeupOriginal();
      }
      const duration = event
        ? (Number(event.endTime.slice(0, 2)) * 60 + Number(event.endTime.slice(3, 5)))
          - (Number(event.startTime.slice(0, 2)) * 60 + Number(event.startTime.slice(3, 5)))
        : 90;
      document.getElementById('student-schedule-duration').value = ['45', '60', '90'].includes(String(duration))
        ? String(duration)
        : '90';
      document.getElementById('student-schedule-notes').value = event?.notes || '';
      updateStudentScheduleFormFields();
      requestAnimationFrame(() => {
        form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }

    function openStudentScheduleSeriesForm(seriesId, effectiveFrom) {
      if (!activeScheduleStudent || !seriesId) return;
      const seriesEvents = (scheduleCache?.schedule || [])
        .filter(item => String(item.seriesId) === String(seriesId));
      const requestedStartDate = String(effectiveFrom || currentLocalDayKey());
      const startDate = requestedStartDate < currentLocalDayKey() ? currentLocalDayKey() : requestedStartDate;
      const orderedEvents = [...seriesEvents].sort((left, right) =>
        String(left.date).localeCompare(String(right.date))
          || String(left.startTime).localeCompare(String(right.startTime))
      );
      const scheduledEvents = orderedEvents.filter(item =>
        item.status === 'SCHEDULED' && item.date >= startDate
      );
      const firstEvent = scheduledEvents[0] || orderedEvents[0];
      if (!firstEvent) {
        showToast('Không tìm thấy chuỗi lịch cần chỉnh sửa.', 'error');
        return;
      }

      activeScheduleEvent = null;
      activeScheduleSeries = { seriesId, effectiveFrom: startDate };
      const form = document.getElementById('student-schedule-form');
      form.reset();
      document.getElementById('student-schedule-error').classList.add('hidden');
      form.classList.remove('hidden');
      document.getElementById('student-schedule-form-title').textContent = 'Sửa lịch hàng tuần';
      const hint = document.getElementById('student-schedule-form-hint');
      hint.textContent = 'Thay đổi áp dụng từ ngày đã chọn trở đi. Các buổi đã qua và điểm danh được giữ nguyên.';
      hint.classList.remove('hidden');
      document.getElementById('student-schedule-type').value = 'FIXED';
      const fromInput = document.getElementById('student-schedule-from');
      fromInput.value = startDate;
      fromInput.min = startDate;
      document.getElementById('student-schedule-from-label').textContent = 'Áp dụng từ ngày';
      const weekdays = [...new Set((scheduledEvents.length ? scheduledEvents : seriesEvents)
        .map(item => scheduleDayKeyFromDate(item.date))
        .filter(Boolean))];
      document.querySelectorAll('input[name="student-schedule-weekday"]').forEach(input => {
        input.checked = weekdays.includes(input.value);
      });
      document.getElementById('student-schedule-start').value = firstEvent.startTime || '15:00';
      populateStudentScheduleTeacherSelect(firstEvent.teacher);
      const duration = (Number(firstEvent.endTime?.slice(0, 2)) * 60 + Number(firstEvent.endTime?.slice(3, 5)))
        - (Number(firstEvent.startTime?.slice(0, 2)) * 60 + Number(firstEvent.startTime?.slice(3, 5)));
      document.getElementById('student-schedule-duration').value = ['45', '60', '90'].includes(String(duration))
        ? String(duration)
        : '90';
      document.getElementById('student-schedule-notes').value = firstEvent.notes || '';
      updateStudentScheduleFormFields();
      requestAnimationFrame(() => {
        form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }

    function updateStudentScheduleFormFields() {
      const isEditingOccurrence = Boolean(activeScheduleEvent);
      const isEditingSeries = Boolean(activeScheduleSeries);
      const selectedType = document.getElementById('student-schedule-type').value;
      const isWeekly = !isEditingOccurrence
        && selectedType === 'FIXED';
      const isMakeup = isEditingOccurrence
        ? String(activeScheduleEvent?.scheduleType || '').toUpperCase() === 'MAKEUP'
        : selectedType === 'MAKEUP';
      const isOneOff = selectedType === 'FLEXIBLE' || isMakeup;
      document.getElementById('student-schedule-type-wrap').classList.toggle(
        'hidden',
        isEditingOccurrence || isEditingSeries
      );
      document.getElementById('student-schedule-weekly-fields').classList.toggle(
        'sm:grid-cols-2',
        !isEditingOccurrence
      );
      document.getElementById('student-schedule-weekdays-wrap').classList.toggle('hidden', !isWeekly);
      document.getElementById('student-schedule-from-wrap').classList.toggle('hidden', !isWeekly);
      document.getElementById('student-schedule-date-wrap').classList.toggle('hidden', !isOneOff);
      document.getElementById('student-schedule-makeup-wrap').classList.toggle('hidden', !isMakeup);
      document.getElementById('student-schedule-from').required = isWeekly;
      document.getElementById('student-schedule-date').required = isOneOff;
      document.getElementById('student-schedule-makeup-original').required = isMakeup && !isEditingOccurrence;
    }

    function closeStudentScheduleForm() {
      document.getElementById('student-schedule-form')?.classList.add('hidden');
      activeScheduleEvent = null;
      activeScheduleSeries = null;
    }

    async function saveStudentSchedule(event) {
      event.preventDefault();
      if (!activeScheduleStudent) return;
      const saveButton = document.getElementById('student-schedule-save');
      const error = document.getElementById('student-schedule-error');
      const isEditingOccurrence = Boolean(activeScheduleEvent);
      const isEditingSeries = Boolean(activeScheduleSeries);
      const scheduleType = isEditingSeries
        ? 'FIXED'
        : isEditingOccurrence
          ? (String(activeScheduleEvent?.scheduleType || '').toUpperCase() === 'MAKEUP' ? 'MAKEUP' : 'FLEXIBLE')
        : document.getElementById('student-schedule-type').value;
      error.classList.add('hidden');
      saveButton.disabled = true;
      const weekdays = [...document.querySelectorAll('input[name="student-schedule-weekday"]:checked')]
        .map(input => input.value);
      if (scheduleType === 'FIXED' && !weekdays.length) {
        error.textContent = 'Vui lòng chọn ít nhất một ngày học trong tuần.';
        error.classList.remove('hidden');
        saveButton.disabled = false;
        return;
      }
      const lessonDate = document.getElementById('student-schedule-date').value;
      if (scheduleType === 'FLEXIBLE' && !lessonDate) {
        error.textContent = 'Vui lòng chọn ngày học.';
        error.classList.remove('hidden');
        saveButton.disabled = false;
        return;
      }
      if (scheduleType === 'MAKEUP') {
        if (!lessonDate) {
          error.textContent = 'Vui lòng chọn ngày học bù.';
          error.classList.remove('hidden');
          saveButton.disabled = false;
          return;
        }
        if (!isEditingOccurrence && !document.getElementById('student-schedule-makeup-original').value) {
          error.textContent = 'Vui lòng chọn buổi gốc cần học bù.';
          error.classList.remove('hidden');
          saveButton.disabled = false;
          return;
        }
      }
      const startTime = document.getElementById('student-schedule-start').value;
      const duration = Number(document.getElementById('student-schedule-duration').value);
      const endMinutes = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5)) + duration;
      const schedule = {
        studentId: activeScheduleStudent.id,
        teacher: document.getElementById('student-schedule-teacher').value,
        startTime,
        endTime: `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`,
        notes: document.getElementById('student-schedule-notes').value.trim()
      };
      let mutationSucceeded = false;
      try {
        if (activeScheduleSeries) {
          const result = await apiCall('updateScheduleSeries', {
            seriesId: activeScheduleSeries.seriesId,
            seriesAction: 'EDIT',
            input: {
              studentId: activeScheduleStudent.id,
              teacher: schedule.teacher,
              scheduleType: 'FIXED',
              weekdays,
              effectiveFrom: document.getElementById('student-schedule-from').value,
              startTime: schedule.startTime,
              endTime: schedule.endTime,
              notes: schedule.notes
            }
          });
          if (result?.status !== 'success') {
            throw new Error(result?.message || 'Không thể cập nhật lịch lặp.');
          }
        } else if (activeScheduleEvent) {
          schedule.scheduleType = scheduleType;
          schedule.lessonDate = lessonDate;
          const result = await apiCall('saveSchedule', { schedule, previous: activeScheduleEvent });
          if (result?.status !== 'success') {
            throw new Error(result?.message || 'Không thể cập nhật buổi học.');
          }
        } else if (scheduleType === 'MAKEUP') {
          const result = await apiCall('createMakeupSchedule', {
            makeup: {
              studentId: activeScheduleStudent.id,
              originalEventId: document.getElementById('student-schedule-makeup-original').value,
              lessonDate,
              startTime: schedule.startTime,
              endTime: schedule.endTime,
              reason: schedule.notes,
              teacher: schedule.teacher
            }
          });
          if (result?.status !== 'success') {
            throw new Error(result?.message || 'Không thể xếp buổi học bù.');
          }
        } else if (scheduleType === 'FLEXIBLE') {
          schedule.scheduleType = 'FLEXIBLE';
          schedule.lessonDate = lessonDate;
          const result = await apiCall('saveSchedule', { schedule });
          if (result?.status !== 'success') {
            throw new Error(result?.message || 'Không thể xếp buổi học.');
          }
        } else {
          schedule.scheduleType = 'FIXED';
          schedule.day = weekdays[0];
          schedule.weekdays = weekdays;
          schedule.effectiveFrom = document.getElementById('student-schedule-from').value;
          const result = await apiCall('saveSchedule', { schedule });
          if (result?.status !== 'success') {
            throw new Error(result?.message || 'Không thể xếp lịch hàng tuần.');
          }
        }
        mutationSucceeded = true;
        closeStudentScheduleForm();
        await loadScheduleDirectory(true);
        renderStudentScheduleList();
        showToast(isEditingSeries
          ? 'Đã cập nhật lịch lặp từ ngày đã chọn.'
          : isEditingOccurrence ? 'Đã đổi ca học.'
          : scheduleType === 'MAKEUP'
            ? 'Đã xếp buổi học bù.'
            : scheduleType === 'FLEXIBLE'
              ? 'Đã xếp buổi linh hoạt.'
              : 'Đã xếp ca học hàng tuần.');
      } catch (saveError) {
        if (mutationSucceeded) {
          showToast(`Lịch đã được lưu nhưng chưa tải lại được: ${saveError.message}`, 'error');
          return;
        }
        error.textContent = saveError.message || 'Không lưu được lịch học.';
        error.classList.remove('hidden');
      } finally {
        saveButton.disabled = false;
      }
    }

    async function cancelStudentSchedule(id, isSeries, isSeriesOccurrence = false) {
      const confirmation = isSeries
        ? 'Dừng lịch lặp này và các ca tương lai?'
        : isSeriesOccurrence
          ? 'Xóa riêng buổi học này? Các buổi khác trong lịch lặp sẽ không bị ảnh hưởng.'
          : 'Xóa buổi học này?';
      if (!window.confirm(confirmation)) return;
      let mutationSucceeded = false;
      try {
        if (isSeries) {
          const result = await apiCall('updateScheduleSeries', {
            seriesId: id,
            seriesAction: 'END',
            input: { reason: 'Dừng từ phân công học viên' }
          });
          if (result?.status !== 'success') {
            throw new Error(result?.message || 'Không thể dừng lịch lặp.');
          }
        } else {
          const result = await apiCall('deleteSchedule', {
            schedule: { id, student: activeScheduleStudent?.name || '' }
          });
          if (result?.status !== 'success') {
            throw new Error(result?.message || 'Không thể hủy ca học.');
          }
        }
        mutationSucceeded = true;
        await loadScheduleDirectory(true);
        renderStudentScheduleList();
        showToast(isSeries
          ? 'Đã dừng lịch lặp.'
          : isSeriesOccurrence ? 'Đã xóa riêng buổi học.' : 'Đã xóa buổi học.');
      } catch (error) {
        showToast(mutationSucceeded
          ? `Lịch đã được cập nhật nhưng chưa tải lại được: ${error.message}`
          : `Không thể cập nhật lịch: ${error.message}`, 'error');
      }
    }

    function renderDirectorTable() {
      const tbody = document.getElementById('director-table-body');
      if (!tbody) return;

      const searchKey = (document.getElementById('director-search-input')?.value || '').toLowerCase().trim();
      const levelFilter = document.getElementById('director-filter-level')?.value || '';
      const teacherFilter = document.getElementById('director-filter-teacher')?.value || '';
      const assignedCount = studentsData.filter(student => normalizeAssistants(student.assistants).length > 0).length;
      const unassignedCount = studentsData.length - assignedCount;
      const filteredStudents = studentsData
        .map((student, idx) => ({ student, idx }))
        .filter(({ student }) => {
          const assistants = normalizeAssistants(student.assistants);
          const searchableText = [
            student.id || '',
            student.name || '',
            student.parentName || '',
            student.parentPhone || student.phone || '',
            assistants.join(' '),
          ].join(' ').toLowerCase();
          const matchSearch = !searchKey || searchableText.includes(searchKey);
          const matchLevel = !levelFilter || student.level === levelFilter;
          const matchTeacher = !teacherFilter
            || (teacherFilter === '__UNASSIGNED__' ? assistants.length === 0 : assistants.includes(teacherFilter));
          return matchSearch && matchLevel && matchTeacher;
        });
      const summary = document.getElementById('director-assignment-summary');
      if (summary) {
        summary.innerHTML = `
          <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">Tổng ${studentsData.length} học viên</span>
          <span class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">${assignedCount} đã phân công</span>
          <span class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-semibold">${unassignedCount} chưa phân công</span>
          <span class="sm:ml-auto">Đang hiển thị ${filteredStudents.length} học viên</span>`;
      }

      if (!filteredStudents.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" class="p-6 text-center text-xs text-slate-500">
              Không tìm thấy học viên phù hợp với bộ lọc hiện tại.
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = filteredStudents.map(({ student, idx }) => {
        const warn = getWarningConfig(student.completedSessions, student);
        return `
          <tr class="hover:bg-slate-50 border-b">
            <td class="p-3 text-center font-mono font-bold text-[#8B1515] border-r">${student.id}</td>
            <td class="assignment-student-cell p-3 border-r">
              <div class="flex items-center gap-2.5">
                <div class="relative shrink-0">
                  <button type="button" onclick="openDirectAvatarOptions(${idx})" aria-label="Tùy chọn ảnh đại diện ${student.name}" title="Tùy chọn ảnh đại diện" class="student-avatar-trigger">
                    <img src="${getAvatarDisplayUrl(student.avatar)}" loading="lazy" onerror="handleAvatarImageError(this)" alt="" class="w-12 h-12 rounded-full object-cover border-2 border-amber-300 shadow-sm">
                  </button>
                </div>
                <div class="min-w-0">
                  <h4 class="assignment-student-name font-bold text-slate-800 text-xs">${student.name}</h4>
                  <p class="assignment-student-contact text-[10px] text-slate-400">PH: ${student.parentName || '---'} · SĐT: ${student.parentPhone || student.phone || '---'}</p>
                </div>
              </div>
            </td>
            <td class="p-2 border-r text-center">
              ${renderLevelSelectHtml(student.level, `updateStudentLevel(${idx}, this.value)`, student.id)}
              ${renderClassTypeSelectHtml(student, idx)}
            </td>
            <td class="p-3 border-r text-center font-mono font-bold ${warn.bg} ${warn.text}">${student.completedSessions || 0} / 40</td>
            <td class="p-2 border-r">${generateAssistantCheckboxes(student, idx)}</td>
            <td class="p-3 border-r text-center font-mono text-xs text-slate-500">${escapeHtml(formatDisplayDate(student.regDate) || '---')}</td>
            <td class="p-3 text-center action-cell">
              <div class="action-buttons">
                <button type="button" data-open-student-schedule="${escapeHtml(student.id)}" class="action-button action-button--primary">🗓️ Lịch học</button>
                <button onclick="openEditStudentModal(${idx})" class="action-button action-button--neutral">${renderUiIcon('edit')} Sửa</button>
                <button onclick="openPaymentPopup('${student.id}')" class="action-button action-button--success">${renderUiIcon('payment')} Thanh toán</button>
                <button onclick="deleteStudent(${idx})" class="action-button action-button--danger">${renderUiIcon('trash')} Dừng</button>
              </div>
            </td>
          </tr>`;
      }).join('');
    }

    function generateAssistantCheckboxes(student, index) {
      if (!assistantTeachers.length) return `<span class="text-xs text-slate-400 italic">Chưa có Trợ Giảng</span>`;
      const isSaving = assistantSavingStudentIds.has(String(student.id));
      return `<div class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">` +
        assistantTeachers.map(t => {
          const isChecked = student.assistants?.includes(t) ? 'checked' : '';
          const checkedStyle = isChecked ? 'border-red-200 bg-red-50 text-red-800' : 'border-slate-200 bg-white text-slate-600';
          return `<label class="inline-flex items-center gap-1.5 border ${checkedStyle} px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer hover:border-red-300 ${isSaving ? 'opacity-60' : ''}"><input type="checkbox" ${isChecked} ${isSaving ? 'disabled' : ''} onchange="toggleAssistant(${index}, '${t}', this.checked)" class="w-3.5 h-3.5 accent-[#8B1515]"> ${t}</label>`;
        }).join('') + `</div>`;
    }

    async function toggleAssistant(studentIdx, teacherName, isChecked) {
      const student = studentsData[studentIdx];
      if (!student) return;
      const studentId = String(student.id);
      if (assistantSavingStudentIds.has(studentId)) return;
      const previousAssistants = normalizeAssistants(student.assistants);
      const nextAssistants = [...previousAssistants];

      if (isChecked) {
        if (!nextAssistants.includes(teacherName)) nextAssistants.push(teacherName);
      } else {
        const teacherIndex = nextAssistants.indexOf(teacherName);
        if (teacherIndex !== -1) nextAssistants.splice(teacherIndex, 1);
      }
      student.assistants = nextAssistants;
      assistantSavingStudentIds.add(studentId);
      beginStudentMutation();

      try {
        refreshActiveStudentView();
        const result = await apiCall('update_assistants', { studentId: student.id, assistants: nextAssistants });
        if (!result || result.status !== 'success') {
          throw new Error(result?.message || 'Google Sheet không xác nhận lưu phân công.');
        }
        void refreshDataAfterMutation();
        showToast(`Đã lưu phân công ${teacherName} cho ${student.name}`);
      } catch (error) {
        student.assistants = previousAssistants;
        refreshActiveStudentView();
        console.error('Lỗi lưu phân công trợ giảng:', error);
        showToast(`Không lưu được phân công: ${error.message}`, 'error');
      } finally {
        finishStudentMutation();
        assistantSavingStudentIds.delete(studentId);
        refreshActiveStudentView();
      }
    }

    function renderStudentProfileCards() {
      const container = document.getElementById('profile-cards-container');
      if (!container) return;

      const searchKey = (document.getElementById('profile-search-input')?.value || '').toLowerCase();
      const levelFilter = document.getElementById('profile-filter-level')?.value || '';
      const teacherFilter = document.getElementById('profile-filter-teacher')?.value || '';
      const progressFilter = document.getElementById('profile-filter-progress')?.value || '';

      let filtered = studentsData.filter(s => {
        const matchSearch = !searchKey || s.name.toLowerCase().includes(searchKey) || s.id.toLowerCase().includes(searchKey) || (s.parentName && s.parentName.toLowerCase().includes(searchKey));
        const matchLevel = !levelFilter || s.level === levelFilter;
        const assistants = normalizeAssistants(s.assistants);
        const matchTeacher = !teacherFilter
          || (teacherFilter === '__UNASSIGNED__' ? assistants.length === 0 : assistants.includes(teacherFilter));
        
        let matchProgress = true;
        if (progressFilter === 'over30') matchProgress = isStudentOverdue(s);
        else if (progressFilter === 'over9') matchProgress = (s.completedSessions > 6 && !isStudentOverdue(s));
        else if (progressFilter === 'under9') matchProgress = s.completedSessions <= 6;

        return matchSearch && matchLevel && matchTeacher && matchProgress;
      });

      document.getElementById('profile-student-count').innerText = filtered.length;

      const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
      if (profileCurrentPage > totalPages) profileCurrentPage = totalPages;
      const startIdx = (profileCurrentPage - 1) * PAGE_SIZE;
      const paged = filtered.slice(startIdx, startIdx + PAGE_SIZE);

      if (!paged.length) {
        container.innerHTML = `<div class="col-span-full p-8 text-center text-slate-400 bg-white rounded-2xl border">Không tìm thấy hồ sơ học viên phù hợp.</div>`;
        return;
      }

      container.innerHTML = paged.map(s => {
        const globalIdx = studentsData.findIndex(st => st.id === s.id);
        const warn = getWarningConfig(s.completedSessions, s);
        return `
          <div class="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-3 relative overflow-hidden flex flex-col justify-between">
            <div class="flex items-start justify-between gap-3 border-b pb-3">
              <div class="flex items-center gap-3">
                <button type="button" onclick="openDirectAvatarOptions(${globalIdx})" aria-label="Tùy chọn ảnh đại diện ${escapeHtml(s.name)}" title="Tùy chọn ảnh đại diện" class="student-avatar-trigger shrink-0">
                  <img src="${getAvatarDisplayUrl(s.avatar)}" loading="lazy" onerror="handleAvatarImageError(this)" alt="" class="w-12 h-12 rounded-full object-cover border-2 border-amber-300">
                </button>
                <div>
                  <span class="text-[10px] font-mono font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded">${s.id}</span>
                  <h3 class="font-bold text-slate-800 text-sm mt-0.5">${s.name}</h3>
                  <p class="text-[11px] text-slate-500 font-medium">Cấp độ: <strong class="text-slate-700">${escapeHtml(s.level || 'Chưa xếp')}</strong></p>
                  <p class="text-[11px] text-slate-500 font-medium">Loại lớp: <strong class="text-slate-700">${escapeHtml(getStudentClassTypeValue(s) || 'Chưa chọn')}</strong></p>
                </div>
              </div>
            </div>
            
            <div class="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              <div class="flex justify-between"><span>Phụ huynh:</span><strong class="text-slate-800">${s.parentName || '---'}</strong></div>
              <div class="flex justify-between"><span>Số điện thoại:</span><strong class="text-slate-800 font-mono">${s.parentPhone || s.phone || '---'}</strong></div>
              <div class="flex justify-between"><span>Trợ Giảng:</span><span class="font-semibold text-red-800">${(s.assistants || []).join(', ') || 'Chưa phân'}</span></div>
              <div class="flex justify-between items-center pt-1 border-t"><span>Đã học:</span><span class="font-bold font-mono px-2 py-0.5 rounded ${warn.bg} ${warn.text}">${s.completedSessions || 0} / 40 buổi</span></div>
            </div>

            <div class="action-buttons action-buttons--card pt-1">
              <button onclick="openStudentReportCard('${s.id}')" class="action-button action-button--primary">${renderUiIcon('report')} Thẻ báo cáo</button>
              <button onclick="openEditStudentModal(${globalIdx})" class="action-button action-button--neutral">${renderUiIcon('edit')} Sửa</button>
            </div>
          </div>`;
      }).join('');

      const controls = document.getElementById('profile-pagination-controls');
      if (controls) {
        controls.innerHTML = `
          <span class="text-slate-500">Hiển thị ${startIdx + 1} - ${Math.min(startIdx + PAGE_SIZE, filtered.length)} / ${filtered.length} hồ sơ</span>
          <div class="flex gap-1.5">
            <button onclick="profileCurrentPage--; renderStudentProfileCards();" ${profileCurrentPage === 1 ? 'disabled' : ''} class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg font-bold">Trang trước</button>
            <span class="px-3 py-1.5 bg-slate-200 rounded-lg font-mono font-bold">${profileCurrentPage} / ${totalPages}</span>
            <button onclick="profileCurrentPage++; renderStudentProfileCards();" ${profileCurrentPage === totalPages ? 'disabled' : ''} class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg font-bold">Trang sau</button>
          </div>`;
      }
    }

    function renderTeacherCards() {
      const container = document.getElementById('teacher-cards-container');
      if (!container) return;

      const searchKey = (document.getElementById('teacher-search-input')?.value || '').toLowerCase().trim();
      const assignedStudents = studentsData.filter(s => {
        const isMyClass = ['director', 'manager'].includes(currentUserRole) || (s.assistants && s.assistants.includes(currentUserName));
        return isMyClass;
      });
      const myStudents = assignedStudents
        .filter(s => {
          const searchableText = `${s.name || ''} ${s.id || ''}`.toLowerCase();
          return !searchKey || searchableText.includes(searchKey);
        })
        .sort((a, b) => {
          const priorityDifference = getProgressWarningPriority(b.completedSessions || 0, b)
            - getProgressWarningPriority(a.completedSessions || 0, a);
          return priorityDifference || studentsData.indexOf(a) - studentsData.indexOf(b);
        });

      const countEl = document.getElementById('teacher-student-count');
      if (countEl) countEl.innerText = assignedStudents.length;
      const renewalCount = document.getElementById('teacher-renewal-count');
      if (renewalCount) renewalCount.innerText = assignedStudents.filter(student => getProgressWarningPriority(student.completedSessions || 0, student) === 3).length;
      const careCount = document.getElementById('teacher-care-count');
      if (careCount) careCount.innerText = assignedStudents.filter(student => getProgressWarningPriority(student.completedSessions || 0, student) === 2).length;

      if (!myStudents.length) {
        container.innerHTML = `<div class="col-span-full p-8 text-center text-slate-400 bg-white rounded-2xl border">Không có học viên nào thuộc lớp phụ trách.</div>`;
        return;
      }

      container.innerHTML = myStudents.map(s => {
        const globalIdx = studentsData.findIndex(st => st.id === s.id);
        const warn = getWarningConfig(s.completedSessions, s);
        const priority = getProgressWarningPriority(s.completedSessions || 0, s);
        const canEditProfile = currentUserRole === 'teacher' || ['director', 'manager'].includes(currentUserRole);
        const warningLabel = priority === 3
          ? '<span class="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">Cần gia hạn</span>'
          : priority === 2
            ? '<span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Cần chăm sóc</span>'
            : priority === 1
              ? '<span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Theo dõi tốt</span>'
              : '';
        const attendedToday = hasAttendanceDate(s.sessions, getFormattedToday());
        const studentId = String(s.id);
        const nextSessionIndex = (Array.isArray(s.sessions) ? s.sessions : [])
          .findIndex(value => !hasRecordedAttendance(value));
        const isSavingAttendance = attendanceSavingStudentIds.has(studentId);
        const canMarkAttendance = !attendedToday && nextSessionIndex >= 0 && !isSavingAttendance;
        return `
          <div class="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-3">
            <div class="flex items-center justify-between border-b pb-3">
              <div class="flex items-center gap-3">
                <button type="button" onclick="openDirectAvatarOptions(${globalIdx})" aria-label="Tùy chọn ảnh đại diện ${escapeHtml(s.name || '')}" title="Tùy chọn ảnh đại diện" class="student-avatar-trigger rounded-full">
                  <img src="${getAvatarDisplayUrl(s.avatar)}" loading="lazy" onerror="handleAvatarImageError(this)" alt="" class="w-10 h-10 rounded-full object-cover border">
                </button>
                <div>
                  <h3 class="font-bold text-slate-800 text-sm">${s.name}</h3>
                  <p class="text-[11px] text-slate-400 font-mono">${s.id} - ${escapeHtml(getStudentClassLabel(s))}</p>
                </div>
              </div>
              <div class="flex flex-col items-end gap-1">
                <span class="px-2.5 py-1 rounded-full text-xs font-bold font-mono ${warn.bg} ${warn.text}">${s.completedSessions || 0} / 40b</span>
                ${warningLabel}
              </div>
            </div>
            
            <div class="flex flex-col gap-2 text-xs">
              <div>
                <span class="text-slate-500">Buổi kế tiếp: <strong class="text-slate-800">Buổi ${(s.completedSessions || 0) + 1}</strong></span>
              </div>
              <div class="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-xs">
                <span class="text-slate-500">Điểm danh hôm nay</span>
                <strong class="${attendedToday ? 'text-emerald-700' : 'text-slate-500'}">${attendedToday ? '✓ Đã điểm danh' : 'Chưa điểm danh'}</strong>
              </div>
              <button type="button" onclick="markTeacherAttendance(${globalIdx})" ${canMarkAttendance ? '' : 'disabled'} class="w-full px-3 py-2.5 rounded-xl text-xs font-bold shadow-sm transition ${canMarkAttendance ? 'bg-emerald-700 hover:bg-emerald-800 text-white active:scale-[0.98]' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}">
                ${isSavingAttendance ? 'Đang lưu điểm danh...' : attendedToday ? '✓ Đã điểm danh hôm nay' : nextSessionIndex < 0 ? 'Đã đủ 40 buổi' : '✓ Điểm danh hôm nay'}
              </button>
              <div class="action-buttons action-buttons--card">
                <button onclick="openTeacherStudentDetails('${s.id}')" class="action-button action-button--neutral">${renderUiIcon('clipboard')} Chi tiết</button>
                ${canEditProfile ? `<button onclick="openEditStudentModal(${globalIdx})" class="action-button action-button--neutral">${renderUiIcon('edit')} Sửa hồ sơ</button>` : ''}
                <button onclick="openPaymentPopup('${s.id}')" class="action-button action-button--primary">${renderUiIcon('payment')} Gia hạn</button>
              </div>
            </div>
          </div>`;
      }).join('');
      upgradeUiEmojis(container);
    }

    function openTeacherPriorityStudentsPopup(priority) {
      if (currentUserRole !== 'teacher') {
        showToast('Danh sách này chỉ dành cho tài khoản trợ giảng.', 'error');
        return;
      }

      const modal = document.getElementById('modal-teacher-priority-students');
      const list = document.getElementById('teacher-priority-student-list');
      const title = document.getElementById('teacher-priority-students-title');
      const summary = document.getElementById('teacher-priority-students-summary');
      if (!modal || !list || !title || !summary) {
        showToast('Không mở được danh sách ưu tiên: giao diện chưa tải đầy đủ.', 'error');
        return;
      }
      if (priority !== 2 && priority !== 3) {
        showToast('Loại danh sách ưu tiên không hợp lệ.', 'error');
        return;
      }

      const students = studentsData
        .filter(student => normalizeAssistants(student.assistants).includes(currentUserName)
          && getProgressWarningPriority(student.completedSessions || 0, student) === priority)
        .sort((left, right) => (Number(right.completedSessions) || 0) - (Number(left.completedSessions) || 0)
          || String(left.name || '').localeCompare(String(right.name || ''), 'vi'));
      const isRenewal = priority === 3;
      title.textContent = isRenewal ? 'Học viên cần gia hạn' : 'Học viên cần chăm sóc';
      summary.textContent = students.length
        ? `${students.length} học viên được phân công cho ${currentUserName}. Bấm Chi tiết để xem tiến độ.`
        : 'Không có học viên nào trong danh sách này.';
      list.innerHTML = students.map(student => {
        const studentId = escapeHtml(student.id);
        const phone = String(student.parentPhone || student.phone || '').trim();
        const phoneHref = phone.replace(/[^\d+]/g, '');
        return `<article class="rounded-xl border ${isRenewal ? 'border-red-200 bg-red-50/50' : 'border-amber-200 bg-amber-50/50'} p-3 sm:p-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <h4 class="font-bold text-sm text-slate-800">${escapeHtml(student.name || 'Chưa có tên')}</h4>
              <p class="mt-1 text-[11px] text-slate-500">Mã: ${studentId || '—'} · ${escapeHtml(getStudentClassLabel(student))}</p>
              <p class="mt-1 text-xs font-semibold ${isRenewal ? 'text-red-700' : 'text-amber-800'}">${Number(student.completedSessions) || 0} buổi đã học · ${isRenewal ? 'Cần gia hạn' : 'Cần chăm sóc'}</p>
              <p class="mt-1 text-[11px] text-slate-600">Phụ huynh: ${escapeHtml(student.parentName || 'Chưa cập nhật')}${phone ? ` · ${escapeHtml(phone)}` : ''}</p>
            </div>
            <div class="flex shrink-0 flex-wrap gap-2">
              <button type="button" class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50" data-priority-student-action="details" data-student-id="${studentId}">Chi tiết</button>
              ${phoneHref ? `<a class="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50" href="tel:${escapeHtml(phoneHref)}">Gọi phụ huynh</a>` : ''}
            </div>
          </div>
        </article>`;
      }).join('');
      modal.classList.remove('hidden');
    }

    function handleTeacherPriorityStudentAction(event) {
      const button = event.target.closest('[data-priority-student-action]');
      if (!button) return;
      const studentId = button.dataset.studentId;
      const action = button.dataset.priorityStudentAction;
      closeModal('modal-teacher-priority-students');
      if (action === 'details') openTeacherStudentDetails(studentId);
    }

    async function markTeacherAttendance(studentIndex) {
      if (currentUserRole !== 'teacher') {
        showToast('Chức năng này chỉ dành cho tài khoản trợ giảng.', 'error');
        return;
      }

      const student = studentsData[studentIndex];
      if (!student || (currentUserRole === 'teacher'
        && (!Array.isArray(student.assistants) || !student.assistants.includes(currentUserName)))) {
        showToast('Bạn không được phân công phụ trách học viên này.', 'error');
        return;
      }

      const today = getFormattedToday();
      if (hasAttendanceDate(student.sessions, today)) {
        showToast(`${student.name} đã được điểm danh hôm nay.`, 'error');
        renderTeacherCards();
        return;
      }

      const sessionIndex = (Array.isArray(student.sessions) ? student.sessions : [])
        .findIndex(value => !hasRecordedAttendance(value));
      if (sessionIndex < 0) {
        showToast(`${student.name} đã đủ 40 buổi học.`, 'error');
        renderTeacherCards();
        return;
      }

      const key = String(student.id);
      if (attendanceSavingStudentIds.has(key)) return;
      attendanceSavingStudentIds.add(key);
      renderTeacherCards();
      try {
        await updateMasterSession(studentIndex, sessionIndex, today);
      } finally {
        attendanceSavingStudentIds.delete(key);
        renderTeacherCards();
      }
    }

    function openTeacherStudentDetails(studentId) {
      const student = studentsData.find(s => s.id === studentId);
      if (!student) return;

      const sessions = Array.isArray(student.sessions) ? student.sessions.slice(0, 40) : [];
      while (sessions.length < 40) sessions.push('');
      const completedCount = sessions.filter(hasRecordedAttendance).length;

      document.getElementById('teacher-detail-student-name').textContent = student.name || 'Học viên';
      document.getElementById('teacher-detail-student-level').textContent = `Mã: ${student.id || '---'} · ${getStudentClassLabel(student)}`;
      document.getElementById('teacher-detail-registration-date').textContent = formatDisplayDate(student.regDate) || 'Chưa cập nhật';
      document.getElementById('teacher-detail-session-count').textContent = `${completedCount} / 40 buổi`;

      const sessionContainer = document.getElementById('teacher-detail-sessions');
      sessionContainer.replaceChildren();
      sessions.forEach((value, index) => {
        const entry = parseSessionEntry(value);
        const attendedDate = getSessionDisplayDate(value);
        const hasAttended = hasRecordedAttendance(value);
        const sessionCard = document.createElement(hasAttended ? 'button' : 'div');
        if (hasAttended) {
          sessionCard.type = 'button';
          sessionCard.onclick = () => openSessionEditor(studentsData.findIndex(item => item.id === student.id), index);
        }
        sessionCard.className = `text-left ${hasAttended
          ? 'rounded border border-emerald-200 bg-emerald-50 px-1 py-0.5'
          : 'rounded border border-slate-200 bg-white px-1 py-0.5'} min-w-0 overflow-hidden hover:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500`;

        const sessionNumber = document.createElement('p');
        sessionNumber.className = 'text-[8px] font-bold leading-none text-slate-500';
        sessionNumber.textContent = `B${index + 1}`;

        const sessionDate = document.createElement('p');
        sessionDate.className = `mt-0.5 text-[8px] font-semibold leading-none whitespace-nowrap ${hasAttended ? 'text-emerald-800' : 'text-slate-400'}`;
        sessionDate.textContent = attendedDate ? (normalizeAttendanceDate(attendedDate) || attendedDate) : 'Chưa học';

        sessionCard.append(sessionNumber, sessionDate);
        if (entry.note) {
          const note = document.createElement('p');
          note.className = 'mt-0.5 truncate text-[8px] leading-none text-amber-800';
          note.textContent = entry.note;
          note.insertAdjacentHTML('afterbegin', `${renderUiIcon('note')} `);
          note.title = entry.note;
          sessionCard.appendChild(note);
        }
        sessionContainer.appendChild(sessionCard);
      });

      document.getElementById('modal-teacher-student-details').classList.remove('hidden');
    }

    function setDirectorAttendanceToday() {
      const dateInput = document.getElementById('director-attendance-date');
      if (dateInput) dateInput.value = getLocalDateInputValue();
      renderDirectorAttendance();
    }

    function renderDirectorAttendance() {
      const container = document.getElementById('director-attendance-cards');
      const dateInput = document.getElementById('director-attendance-date');
      if (!container || !dateInput) return;

      if (!dateInput.value) dateInput.value = getLocalDateInputValue();
      const selectedDate = formatAttendanceDate(dateInput.value);
      const dateLabel = document.getElementById('director-attendance-selected-date');
      const countLabel = document.getElementById('director-attendance-count');
      if (!selectedDate) {
        if (dateLabel) dateLabel.textContent = 'Vui lòng chọn ngày hợp lệ.';
        if (countLabel) countLabel.textContent = '';
        container.innerHTML = '';
        return;
      }

      const searchKey = (document.getElementById('director-attendance-search')?.value || '').trim().toLocaleLowerCase('vi');
      const filteredStudents = studentsData
        .map((student, index) => ({ student, index }))
        .filter(({ student }) => {
          const searchableText = `${student.name || ''} ${student.id || ''}`.toLocaleLowerCase('vi');
          return !searchKey || searchableText.includes(searchKey);
        });
      const attendedCount = filteredStudents.filter(({ student }) => hasAttendanceDate(student.sessions, selectedDate)).length;
      if (dateLabel) dateLabel.textContent = `Ngày điểm danh: ${selectedDate}`;
      if (countLabel) countLabel.textContent = `${attendedCount} / ${filteredStudents.length} học viên đã điểm danh`;

      if (!filteredStudents.length) {
        container.innerHTML = `<div class="col-span-full p-8 text-center text-slate-500 bg-white rounded-2xl border border-slate-200">${studentsData.length ? 'Không tìm thấy học viên phù hợp.' : 'Chưa có dữ liệu học viên. Hãy đồng bộ Google Sheet để tải danh sách mới nhất.'}</div>`;
        return;
      }

      container.innerHTML = filteredStudents.map(({ student, index }) => {
        const sessions = Array.isArray(student.sessions) ? student.sessions : [];
        const isAttended = hasAttendanceDate(sessions, selectedDate);
        const nextSessionIndex = sessions.findIndex(value => !hasRecordedAttendance(value));
        const isSaving = attendanceSavingStudentIds.has(String(student.id));
        const isFull = nextSessionIndex === -1;
        const statusClass = isAttended
          ? 'bg-emerald-50 border-emerald-200'
          : isFull ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200';
        const statusText = isAttended
          ? 'Đã ghi nhận ngày này'
          : isFull ? 'Đã đủ 40 buổi' : `Buổi tiếp theo: ${nextSessionIndex + 1}`;
        const buttonText = isSaving ? 'Đang lưu điểm danh...' : isAttended ? '✓ Đã điểm danh' : '✓ Ghi nhận điểm danh';
        return `
          <article class="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <img src="${getAvatarDisplayUrl(student.avatar)}" loading="lazy" onerror="handleAvatarImageError(this)" alt="Ảnh đại diện ${student.name || 'học viên'}" class="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0">
              <div class="min-w-0 flex-1">
                <h3 class="font-bold text-slate-800 truncate">${student.name || 'Chưa có tên'}</h3>
                <p class="text-xs text-slate-500">${student.id || 'Chưa có mã'} · ${escapeHtml(getStudentClassLabel(student))}</p>
              </div>
              <span class="shrink-0 px-2.5 py-1 rounded-full text-xs font-bold ${isAttended ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${student.completedSessions || 0}/40 buổi</span>
            </div>
            <div class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${statusClass}">
              <span>${statusText}</span>
              ${student.assistants?.length ? `<span class="text-slate-500 text-right">${student.assistants.join(', ')}</span>` : ''}
            </div>
            <button type="button" onclick="markDirectorAttendance(${index})" ${isAttended || isSaving || isFull ? 'disabled' : ''} class="w-full px-3 py-2.5 rounded-xl text-sm font-bold shadow-sm ${isAttended || isFull || isSaving ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-emerald-700 hover:bg-emerald-800 text-white'}">
              ${isFull && !isAttended && !isSaving ? 'Đã đủ số buổi' : buttonText}
            </button>
          </article>`;
      }).join('');
    }

    async function markDirectorAttendance(studentIndex) {
      if (!['director', 'manager'].includes(currentUserRole)) {
        showToast('Chức năng này chỉ dành cho Giám đốc hoặc Manager.', 'error');
        return;
      }
      const student = studentsData[studentIndex];
      const dateInput = document.getElementById('director-attendance-date');
      const selectedDate = formatAttendanceDate(dateInput?.value);
      if (!student || !selectedDate) {
        showToast('Vui lòng chọn học viên và ngày điểm danh hợp lệ.', 'error');
        return;
      }
      const studentId = String(student.id);
      if (attendanceSavingStudentIds.has(studentId)) return;
      if (hasAttendanceDate(student.sessions, selectedDate)) {
        showToast(`${student.name} đã được điểm danh ngày ${selectedDate}.`, 'error');
        renderDirectorAttendance();
        return;
      }

      const sessionIndex = (Array.isArray(student.sessions) ? student.sessions : [])
        .findIndex(value => !hasRecordedAttendance(value));
      if (sessionIndex < 0) {
        showToast(`${student.name} đã đủ 40 buổi học.`, 'error');
        return;
      }

      attendanceSavingStudentIds.add(studentId);
      renderDirectorAttendance();
      try {
        const attendanceValue = selectedDate === formatAttendanceDate(getLocalDateInputValue())
          ? getFormattedToday()
          : selectedDate;
        await updateMasterSession(studentIndex, sessionIndex, attendanceValue);
      } finally {
        attendanceSavingStudentIds.delete(studentId);
        renderDirectorAttendance();
      }
    }

    function renderDailySummaryCards() {
      const container = document.getElementById('summary-cards-container');
      const dateDisplay = document.getElementById('summary-date-display');
      if (!container) return;

      const today = getFormattedToday();
      if (dateDisplay) dateDisplay.innerText = today;

      const searchKey = (document.getElementById('summary-search-input')?.value || '').toLowerCase().trim();
      const attended = studentsData.filter(s => {
        const hasToday = hasAttendanceDate(s.sessions, today);
        const matchSearch = !searchKey || s.name.toLowerCase().includes(searchKey) || s.id.toLowerCase().includes(searchKey);
        return hasToday && matchSearch;
      });

      document.getElementById('summary-student-count').innerText = attended.length;

      if (!attended.length) {
        container.innerHTML = `<div class="col-span-full p-8 text-center text-slate-400 bg-white rounded-2xl border">Chưa có học viên nào được điểm danh trong ngày hôm nay (${today}).</div>`;
        return;
      }

      container.innerHTML = attended.map(s => `
        <div class="bg-white p-4 rounded-2xl shadow-sm border border-emerald-200 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <img src="${getAvatarDisplayUrl(s.avatar)}" loading="lazy" onerror="handleAvatarImageError(this)" alt="Ảnh đại diện ${s.name}" class="w-10 h-10 rounded-full object-cover border">
            <div>
              <h4 class="font-bold text-slate-800 text-sm">${s.name}</h4>
              <p class="text-[11px] text-slate-400">${s.id} - ${escapeHtml(getStudentClassLabel(s))}</p>
            </div>
          </div>
          <span class="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-bold rounded-xl text-xs font-mono">Đã có mặt</span>
        </div>`).join('');
    }

    function openStudentReportCard(studentId) {
      const student = studentsData.find(s => s.id === studentId);
      if (!student) return;
      currentReportStudent = student;

      document.getElementById('card-student-id').innerText = student.id;
      document.getElementById('card-student-name').innerText = student.name;
      document.getElementById('card-student-level').innerText = getStudentClassLabel(student);
      document.getElementById('card-student-parent').innerText = student.parentName || '---';
      setAvatarImage(document.getElementById('card-student-avatar'), student.avatar);
      document.getElementById('card-student-sessions').innerText = `${student.completedSessions || 0} / 40 buổi`;

      const pct = Math.min(100, Math.round(((student.completedSessions || 0) / 40) * 100));
      document.getElementById('card-progress-bar').style.width = `${pct}%`;

      const lastSess = (student.sessions || []).filter(hasRecordedAttendance).pop();
      document.getElementById('card-student-lastdate').innerText = lastSess ? getSessionDisplayDate(lastSess) : 'Chưa có vết';

      document.getElementById('modal-student-card').classList.remove('hidden');
    }

    async function downloadReportCard(format) {
      const el = document.getElementById('report-card-element');
      if (!el) return;

      try {
        await Promise.all([
          loadOptionalLibrary('html2canvas'),
          ...(format === 'pdf' ? [loadOptionalLibrary('jspdf')] : [])
        ]);
        const canvas = await html2canvas(el, { scale: 2, useCORS: true });
        if (format === 'image') {
          const link = document.createElement('a');
          link.download = `BaoCao_${currentReportStudent?.name || 'HocVien'}.png`;
          link.href = canvas.toDataURL('image/png');
          link.click();
        } else if (format === 'pdf') {
          const { jsPDF } = window.jspdf;
          const pdf = new jsPDF('p', 'mm', 'a5');
          const imgData = canvas.toDataURL('image/png');
          pdf.addImage(imgData, 'PNG', 10, 10, 128, 0);
          pdf.save(`BaoCao_${currentReportStudent?.name || 'HocVien'}.pdf`);
        }
      } catch (err) { showToast(`Không thể xuất thẻ báo cáo: ${err.message}`, 'error'); }
    }

    function renderTeacherManagementPage() {
      const container = document.getElementById('list-assistant-teachers');
      if (!container) return;
      container.innerHTML = assistantTeachers.length 
        ? assistantTeachers.map(t => `
          <div class="flex justify-between items-center p-3 bg-slate-50 border rounded-xl">
            <div>
              <span class="text-xs font-bold text-slate-800">${renderUiIcon('user')} ${escapeHtml(t)}</span>
            </div>
            <button onclick="removeTeacher('${t}')" class="action-button action-button--danger">${renderUiIcon('trash')} Xóa</button>
          </div>`).join('')
        : `<p class="text-xs text-slate-400">Chưa có trợ giảng nào.</p>`;
    }

    function renderLevelManagementPage() {
      const container = document.getElementById('list-custom-levels');
      if (!container) return;
      const allLevels = getAllLevels();
      container.innerHTML = allLevels.length 
        ? allLevels.map(lvl => `
          <div class="flex justify-between items-center p-3 bg-slate-50 border rounded-xl">
            <span class="text-xs font-bold text-slate-700">${renderUiIcon('book')} ${escapeHtml(lvl)}</span>
            <button onclick="removeCustomLevel('${lvl}')" class="action-button action-button--danger">${renderUiIcon('trash')} Xóa</button>
          </div>`).join('')
        : `<p class="text-xs text-slate-400">Chưa có cấp độ nào.</p>`;
    }

    async function handleAddNewLevelSubmit(e) {
      e.preventDefault();
      const input = document.getElementById('new_level_name_input');
      const val = input.value.trim();
      if (!val) return;
      if (getStudentClassTypeValue(val)) return alert("Combo, Thường và Full được chọn riêng ở trường Loại lớp.");
      if (getAllLevels().includes(val)) return alert("Cấp độ này đã tồn tại!");

      try {
        await apiCall('addLevel', { level: val });
        customLevelsList.push(val);
        input.value = '';
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã thêm cấp độ "${val}"`);
      } catch (err) {
        showToast(`✕ Không thể lưu cấp độ lên Sheet: ${err.message}`, 'error');
      }
    }

    async function removeCustomLevel(lvlName) {
      const confirmOk = await showConfirmModal(`Xóa cấp độ "${lvlName}" khỏi danh sách?`);
      if (!confirmOk) return;

      try {
        await apiCall('deleteLevel', { level: lvlName });
        defaultLevelOptions = defaultLevelOptions.filter(l => l !== lvlName);
        customLevelsList = customLevelsList.filter(l => l !== lvlName);
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã xóa loại lớp "${lvlName}"`);
      } catch (err) {
        showToast(`✕ Không thể xóa cấp độ trên Sheet: ${err.message}`, 'error');
      }
    }

    function openAddTeacherModal() {
      document.getElementById('teacher_name_input').value = '';
      document.getElementById('teacher_pwd_input').value = '';
      document.getElementById('modal-add-teacher').classList.remove('hidden');
    }

    async function handleAddTeacherSubmit(e) {
      e.preventDefault();
      const name = document.getElementById('teacher_name_input').value.trim();
      const pwd = document.getElementById('teacher_pwd_input').value;
      if (!name) return;
      if (assistantTeachers.includes(name)) return alert("Trợ Giảng này đã tồn tại!");
      if (pwd.length < 4 || pwd.length > 128) {
        return alert('Mật khẩu trợ giảng phải có từ 4 đến 128 ký tự.');
      }

      closeModal('modal-add-teacher');
      try {
        await apiCall('addTeacher', { teacherName: name, password: pwd });
        assistantTeachers.push(name);
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã thêm trợ giảng ${name}`);
      } catch (err) {
        showToast(`Không thể lưu trợ giảng: ${err.message}`, 'error');
      }
    }

    async function removeTeacher(teacherName) {
      const confirmOk = await showConfirmModal(`Xóa trợ giảng "${teacherName}"?`);
      if (!confirmOk) return;
      try {
        const result = await apiCall('deleteTeacher', { teacherName });
        if (result?.status !== 'success') {
          throw new Error(result?.message || 'Google Sheet không xác nhận đã xóa trợ giảng.');
        }
        assistantTeachers = assistantTeachers.filter(t => t !== teacherName);
        studentsData.forEach(student => {
          if (Array.isArray(student.assistants)) {
            student.assistants = student.assistants.filter(name => name !== teacherName);
          }
        });
        inactiveStudentsData.forEach(student => {
          if (Array.isArray(student.assistants)) {
            student.assistants = student.assistants.filter(name => name !== teacherName);
          }
        });
        refreshActiveStudentView();
        void refreshDataAfterMutation();
        showToast(`Đã xóa trợ giảng ${teacherName}`);
      } catch (err) {
        showToast(`Không thể xóa trợ giảng: ${err.message}`, 'error');
      }
    }

    // Đổi mật khẩu tài khoản
    async function handleChangePasswordSubmit(e) {
      e.preventDefault();
      const oldPwd = document.getElementById('pwd_old').value;
      const newPwd = document.getElementById('pwd_new').value;
      const confirmPwd = document.getElementById('pwd_confirm').value;

      if (newPwd.length < 4 || newPwd.length > 128) {
        return alert('Mật khẩu mới phải có từ 4 đến 128 ký tự.');
      }
      if (newPwd !== confirmPwd) {
        return alert("Mật khẩu mới và xác nhận mật khẩu không khớp!");
      }

      const accountName = currentUserRole === 'director' ? 'director' : currentUserName;

      try {
        await apiCall('changePassword', { username: accountName, oldPassword: oldPwd, newPassword: newPwd });
        void refreshDataAfterMutation();
        showToast("Đã đổi mật khẩu và cập nhật lên Sheet thành công!");

        document.getElementById('pwd_old').value = '';
        document.getElementById('pwd_new').value = '';
        document.getElementById('pwd_confirm').value = '';
      } catch (err) {
        showToast(`✕ Không thể cập nhật mật khẩu lên Sheet: ${err.message}`, 'error');
      }
    }

    // Xác thực & Khởi tạo
    function initLoginTeacherList() {
      const select = document.getElementById('login-teacher-select');
      if (!select) return;

      const previousName = String(select.value || '').trim();
      const sessionName = String(sessionStorage.getItem('TV_GLOBAL_USER') || '').trim();
      const desiredName = previousName || sessionName;
      select.innerHTML = assistantTeachers.length
        ? assistantTeachers.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')
        : `<option value="">${loginTeacherOptionsLoading ? 'Đang tải danh sách...' : loginTeacherOptionsError ? 'Không tải được danh sách' : '-- Chưa có trợ giảng --'}</option>`;

      if (desiredName && assistantTeachers.includes(desiredName)) {
        select.value = desiredName;
      }
      const status = document.getElementById('login-teacher-status');
      if (status) {
        status.textContent = loginTeacherOptionsLoading
          ? 'Đang kết nối để tải tài khoản trợ giảng...'
          : loginTeacherOptionsError
            ? `Không tải được danh sách: ${loginTeacherOptionsError}`
            : assistantTeachers.length ? '' : 'Hiện chưa có tài khoản trợ giảng.';
      }
      const retryButton = document.getElementById('login-teacher-retry');
      if (retryButton) retryButton.style.display = loginTeacherOptionsError ? 'inline-flex' : 'none';
      const submitButton = document.getElementById('login-teacher-submit');
      if (submitButton) submitButton.disabled = assistantTeachers.length === 0;
    }

    async function loadLoginTeacherOptions() {
      const cachedTeachersKey = 'TV_GLOBAL_LOGIN_TEACHERS';
      if (!assistantTeachers.length) {
        try {
          const cachedTeachers = JSON.parse(localStorage.getItem(cachedTeachersKey) || '[]');
          if (Array.isArray(cachedTeachers)) {
            assistantTeachers = cachedTeachers
              .map(name => String(name || '').trim())
              .filter(Boolean);
          }
        } catch (error) {
          console.warn('Không đọc được danh sách trợ giảng đã lưu:', error);
        }
      }
      loginTeacherOptionsLoading = true;
      loginTeacherOptionsError = '';
      initLoginTeacherList();
      try {
        const result = await apiCall('getLoginOptions');
        if (result?.status !== 'success' || !Array.isArray(result.teachers)) {
          throw new Error(result?.message || 'Không tải được danh sách tài khoản trợ giảng.');
        }
        assistantTeachers = result.teachers
          .map(name => String(name || '').trim())
          .filter(Boolean);
        try {
          localStorage.setItem(cachedTeachersKey, JSON.stringify(assistantTeachers));
        } catch (error) {
          console.warn('Không lưu được danh sách trợ giảng để đăng nhập nhanh:', error);
        }
      } catch (error) {
        console.error('Không tải được danh sách tài khoản đăng nhập:', error);
        loginTeacherOptionsError = error.message || 'Lỗi kết nối không xác định.';
      } finally {
        loginTeacherOptionsLoading = false;
        initLoginTeacherList();
      }
    }

    async function handleLoginSubmit(role) {
      const errorMessage = document.getElementById('login-error-msg');
      errorMessage.classList.add('hidden');
      const isDirector = role === 'director';
      const teacherSelect = document.getElementById('login-teacher-select');
      const username = isDirector ? 'director' : String(teacherSelect?.value || '').trim();
      const pwdInput = isDirector ? document.getElementById('login-pwd-director') : document.getElementById('login-pwd-teacher');
      if (!username) {
        errorMessage.textContent = 'Hãy chọn tài khoản trợ giảng trước khi đăng nhập.';
        errorMessage.classList.remove('hidden');
        return;
      }
      if (!pwdInput?.value) {
        errorMessage.textContent = isDirector
          ? 'Hãy nhập mật khẩu quản trị viên.'
          : `Hãy nhập mật khẩu của ${username}.`;
        errorMessage.classList.remove('hidden');
        pwdInput?.focus();
        return;
      }
      const loginButtons = document.querySelectorAll(
        `button[onclick="handleLoginSubmit('${role}')"]`
      );
      loginButtons.forEach(button => { button.disabled = true; button.dataset.originalText = button.textContent; button.textContent = 'Đang đăng nhập...'; });
      try {
        const identity = await apiCall('verifyLogin', {
          username,
          password: pwdInput.value
        });
        if (identity?.status !== 'success') {
          throw new Error(identity?.message || 'Tài khoản hoặc mật khẩu không đúng.');
        }
        if (!identity.token) {
          throw new Error('Apps Script chưa cấp quyền truy cập hệ thống theo dõi công việc. Hãy cập nhật deployment bằng tracker-backend.gs.txt rồi thử lại.');
        }
        const identityName = String(identity.name || username).trim();
        clearPaymentReceiptThumbnailCache();
        sessionStorage.removeItem('TV_GLOBAL_TRACKER_TOKEN');
        sessionStorage.removeItem('TV_GLOBAL_ROLE');
        sessionStorage.removeItem('TV_GLOBAL_USER');
        sessionStorage.setItem('TV_GLOBAL_TRACKER_TOKEN', identity.token);
        sessionStorage.setItem('TV_GLOBAL_ROLE', identity.role);
        sessionStorage.setItem('TV_GLOBAL_USER', identityName);
        teacherTrackerTasks = [];
        saveAllDataToLocalStorage();
        loginAs(identity.role, identityName);
        void fetchDataFromGoogleSheet();
        if (!isDirector && teacherSelect) teacherSelect.value = identityName;
        pwdInput.value = '';
        const pendingView = sessionStorage.getItem('TV_GLOBAL_TRACKER_PENDING_VIEW');
        const canAutoOpenTracker = pendingView === 'director' && identity.role === 'director'
          || pendingView === 'manager' && identity.role === 'manager'
          || pendingView === 'teacher' && ['teacher', 'manager'].includes(identity.role);
        if (pendingView && canAutoOpenTracker) {
          sessionStorage.removeItem('TV_GLOBAL_TRACKER_PENDING_VIEW');
          window.location.replace(`executive-tracker.html?view=${encodeURIComponent(pendingView)}`);
          return;
        }
        if (pendingView) sessionStorage.removeItem('TV_GLOBAL_TRACKER_PENDING_VIEW');
      } catch (error) {
        errorMessage.textContent = error.message || 'Không thể xác minh tài khoản. Vui lòng thử lại.';
        errorMessage.classList.remove('hidden');
      } finally {
        loginButtons.forEach(button => {
          button.disabled = false;
          if (button.dataset.originalText) button.textContent = button.dataset.originalText;
        });
      }
    }

    function loginAs(role, name, fromSession = false) {
      currentUserRole = role;
      currentUserName = name;
      teacherLoginSummaryPending = role === 'teacher';
      teacherLoginSummaryTrackerReady = role !== 'teacher';
      teacherTrackerLoadSucceeded = false;
      updateTrackerNavigation();
      sessionStorage.setItem('TV_GLOBAL_ROLE', role);
      sessionStorage.setItem('TV_GLOBAL_USER', name);
      showUpcomingBirthdays();

      document.getElementById('screen-login').classList.add('hidden');
      document.getElementById('app-container').classList.remove('hidden');
      const userInfo = document.getElementById('user-info-text');
      if (userInfo) userInfo.innerText = name;
      initializeNotificationCenter();
      const passwordUsername = document.getElementById('pwd-change-username-display');
      if (passwordUsername) passwordUsername.innerText = name;

      const badge = document.getElementById('user-role-badge');
      document.getElementById('renumber-student-ids-button')?.classList.toggle('hidden', role !== 'director');
      const currentRoutePage = document.body.dataset.appPage;
      const restoredPage = currentRoutePage === 'page-admin-master' && role === 'teacher'
        ? 'page-teacher-attendance'
        : currentRoutePage || (fromSession ? sessionStorage.getItem('TV_GLOBAL_PAGE') : '');
      if (['director', 'manager'].includes(role)) {
        const isManager = role === 'manager';
        badge.innerText = isManager ? 'Manager' : 'Admin';
        badge.className = isManager
          ? "text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-emerald-500 text-white sm:inline-block hidden"
          : "text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-amber-200 text-[#8B1515] sm:inline-block hidden";
        document.getElementById('admin-nav-buttons')?.classList.remove('hidden');
        const trackerLink = document.getElementById('admin-tracker-link');
        if (trackerLink) trackerLink.href = isManager
          ? 'executive-tracker.html?view=manager'
          : 'executive-tracker.html?view=director';
        showPage(restoredPage || 'page-admin-master');
      } else {
        badge.innerText = 'Trợ Giảng';
        badge.className = "text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-emerald-500 text-white sm:inline-block hidden";
        document.getElementById('admin-nav-buttons')?.classList.add('hidden');
        const teacherClassName = document.getElementById('teacher-class-name');
        if (teacherClassName) teacherClassName.innerText = name;
        showPage(restoredPage || 'page-teacher-attendance');
      }
      refreshActiveStudentView();
      if (role === 'teacher') loadTeacherTrackerTasks();
    }

    async function renumberStudentIds() {
      if (currentUserRole !== 'director') {
        showToast('Chỉ Giám đốc mới được đánh lại mã học viên.', 'error');
        return;
      }
      const confirmed = await showConfirmModal(
        'Đánh lại mã học viên từ HV001 theo thứ tự tên hiện tại? Hệ thống sẽ cập nhật toàn bộ sheet liên quan và tự tạo bản sao lưu.'
      );
      if (!confirmed) return;

      const button = document.getElementById('renumber-student-ids-button');
      if (button) {
        button.disabled = true;
        button.textContent = 'Đang đánh lại...';
      }
      try {
        const result = await apiCall('renumberStudentIds');
        showToast(`Đã đánh lại ${result.count} học viên từ HV001 đến ${result.lastId}.`, 'success');
        await fetchDataFromGoogleSheet(true);
      } catch (error) {
        showToast(error?.message || 'Không thể đánh lại mã học viên.', 'error');
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = '# Đánh lại mã học viên';
        }
      }
    }

    async function logout() {
      clearPaymentReceiptThumbnailCache();
      const token = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');
      if (dataRefreshTimer) {
        clearTimeout(dataRefreshTimer);
        dataRefreshTimer = null;
      }
      if (token) {
        try {
          await apiCall('logout', { token });
        } catch (error) {
          console.warn('Không thể thu hồi phiên đăng nhập trên máy chủ:', error);
        }
      }
      sessionStorage.clear();
      saveAllDataToLocalStorage();
      window.location.reload();
    }

    function restoreSession() {
      const role = sessionStorage.getItem('TV_GLOBAL_ROLE');
      const name = sessionStorage.getItem('TV_GLOBAL_USER');
      const token = sessionStorage.getItem('TV_GLOBAL_TRACKER_TOKEN');
      if (role && name && !token) {
        sessionStorage.removeItem('TV_GLOBAL_ROLE');
        sessionStorage.removeItem('TV_GLOBAL_USER');
        return;
      }
      if (role && name) {
        loginAs(role, name, true);
      }
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch(error => {
          console.error('Không đăng ký được service worker:', error);
        });
      });
    }

    // Khởi chạy khi nạp xong trang
    window.onload = async function() {
      initializeAccessibility();
      if (new URLSearchParams(window.location.search).get('session') === 'tracker-expired') {
        const loginError = document.getElementById('login-error-msg');
        if (loginError) {
          loginError.textContent = 'Phiên theo dõi công việc đã hết hạn hoặc không còn hợp lệ. Vui lòng đăng nhập lại để nhận phiên mới.';
          loginError.classList.remove('hidden');
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
      document.getElementById('teacher-task-list')?.addEventListener('click', handleTeacherTrackerAction);
      document.getElementById('teacher-priority-student-list')?.addEventListener('click', handleTeacherPriorityStudentAction);
      document.getElementById('teacher-progress-report-form')?.addEventListener('submit', submitTeacherProgressReport);
      document.getElementById('director-table-body')?.addEventListener('click', event => {
        const button = event.target.closest('[data-open-student-schedule]');
        if (button) void openStudentSchedule(button.dataset.openStudentSchedule);
      });
      document.getElementById('schedule-student-list')?.addEventListener('click', event => {
        const button = event.target.closest('[data-open-student-schedule]');
        if (button) void openStudentSchedule(button.dataset.openStudentSchedule);
      });
      document.getElementById('student-schedule-list')?.addEventListener('click', event => {
        const seriesButton = event.target.closest('[data-edit-series]');
        if (seriesButton) {
          openStudentScheduleSeriesForm(
            seriesButton.dataset.editSeries,
            seriesButton.dataset.seriesStart
          );
          return;
        }
        const editButton = event.target.closest('[data-edit-schedule]');
        if (editButton) {
          openStudentScheduleForm(editButton.dataset.editSchedule);
          return;
        }
        const cancelButton = event.target.closest('[data-cancel-schedule]');
        if (cancelButton) {
          void cancelStudentSchedule(
            cancelButton.dataset.cancelSchedule,
            cancelButton.dataset.scheduleSeries === 'true',
            cancelButton.dataset.seriesOccurrence === 'true'
          );
        }
      });
      document.getElementById('student-schedule-add')?.addEventListener('click', () => openStudentScheduleForm());
      document.getElementById('student-schedule-form')?.addEventListener('submit', saveStudentSchedule);
      document.getElementById('student-schedule-type')?.addEventListener(
        'change',
        updateStudentScheduleFormFields
      );
      document.getElementById('student-schedule-cancel')?.addEventListener('click', closeStudentScheduleForm);
      document.getElementById('schedule-student-search')?.addEventListener('input', renderScheduleStudentBrowser);
      document.getElementById('weekly-schedule-prev')?.addEventListener('click', () => {
        directorWeekStart.setDate(directorWeekStart.getDate() - 7);
        renderDirectorWeeklySchedule();
      });
      document.getElementById('weekly-schedule-current')?.addEventListener('click', () => {
        directorWeekStart = new Date();
        weeklyScheduleSelectedDayOffset = (new Date().getDay() + 6) % 7;
        renderDirectorWeeklySchedule();
      });
      document.getElementById('weekly-schedule-next')?.addEventListener('click', () => {
        directorWeekStart.setDate(directorWeekStart.getDate() + 7);
        renderDirectorWeeklySchedule();
      });
      document.getElementById('weekly-schedule-refresh')?.addEventListener(
        'click',
        () => loadDirectorWeeklySchedule(true)
      );
      document.getElementById('weekly-schedule-tracker-toggle')?.addEventListener(
        'click',
        () => setWeeklyScheduleTrackerVisible(true)
      );
      document.getElementById('weekly-makeup-tracker-back')?.addEventListener(
        'click',
        () => setWeeklyScheduleTrackerVisible(false)
      );
      document.getElementById('weekly-makeup-refresh')?.addEventListener(
        'click',
        () => loadDirectorWeeklySchedule(true)
      );
      document.getElementById('weekly-makeup-search')?.addEventListener(
        'input',
        renderMakeupTracker
      );
      document.getElementById('weekly-makeup-tracker')?.addEventListener('click', event => {
        const studentButton = event.target.closest('[data-open-makeup-student]');
        if (studentButton) {
          openMakeupStudentDetails(studentButton.dataset.openMakeupStudent);
          return;
        }
        const button = event.target.closest('[data-schedule-makeup-for]');
        if (!button) return;
        openMakeupScheduling(button.dataset.scheduleMakeupFor, button.dataset.originalEvent);
      });
      document.getElementById('modal-weekly-makeup-student')?.addEventListener('click', event => {
        const modal = event.currentTarget;
        if (!event.target.closest('.weekly-makeup-dialog')) {
          closeModal(modal.id);
          return;
        }
        const button = event.target.closest('[data-schedule-makeup-for]');
        if (!button) return;
        closeModal(modal.id);
        openMakeupScheduling(button.dataset.scheduleMakeupFor, button.dataset.originalEvent);
      });
      document.getElementById('weekly-schedule-grid')?.addEventListener('click', event => {
        const button = event.target.closest('[data-open-weekly-schedule-class]');
        if (button) openWeeklyScheduleClass(button.dataset.openWeeklyScheduleClass, button);
      });
      document.getElementById('weekly-schedule-class-roster')?.addEventListener('click', event => {
        const editButton = event.target.closest('[data-edit-student-schedule]');
        if (editButton) {
          const studentId = editButton.dataset.editStudentSchedule;
          closeWeeklyScheduleClass();
          void openStudentSchedule(studentId);
          return;
        }
        const button = event.target.closest('[data-schedule-attendance]');
        if (button) void updateWeeklyScheduleAttendance(button);
      });
      document.getElementById('weekly-schedule-class-close')?.addEventListener('click', closeWeeklyScheduleClass);
      document.getElementById('weekly-schedule-class-modal')?.addEventListener('click', event => {
        if (!event.target.closest('[role="dialog"]')) closeWeeklyScheduleClass();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape'
          && !document.getElementById('weekly-schedule-class-modal')?.classList.contains('hidden')) {
          closeWeeklyScheduleClass();
        }
      });
      document.getElementById('weekly-schedule-search')?.addEventListener('input', renderDirectorWeeklySchedule);
      document.getElementById('weekly-schedule-mobile-days')?.addEventListener('click', event => {
        const button = event.target.closest('[data-weekly-schedule-day]');
        if (!button) return;
        weeklyScheduleSelectedDayOffset = Number(button.dataset.weeklyScheduleDay);
        renderDirectorWeeklySchedule();
      });
      document.getElementById('teacher-task-toggle')?.addEventListener('click', event => {
        const toggle = event.currentTarget;
        const content = document.getElementById('teacher-task-content');
        const chevron = document.getElementById('teacher-task-chevron');
        if (!content) return;
        const expanded = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(expanded));
        content.hidden = !expanded;
        chevron?.classList.toggle('rotate-180', expanded);
      });
      setupAllDateInputs();
      loadDataFromLocalStorage();
      initLoginTeacherList();
      restoreSession();
      if (currentUserRole) {
        await fetchDataFromGoogleSheet();
      } else if (!currentUserRole) {
        await loadLoginTeacherOptions();
      }
    };
