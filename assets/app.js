const CONFIG = {
  APP_NAME: 'ClassQuest Bot',
  LIFF_ID: '2010315108-GfQGlC5Q',
  API_URL: 'https://script.google.com/macros/s/AKfycbxnlrIlkcVfeASxYTEtKJT9nYpzdinfj1K5ZmINzu97sHQ5z_Fpz0CY4pjBHTjtoGJS-g/exec'
};

const LEVELS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];
const RANKS = [
  'นักเรียนฝึกหัด',
  'นักผจญภัยคณิตศาสตร์',
  'นักล่าภารกิจ',
  'นักเวทพหุนาม',
  'ผู้พิชิตสมการ',
  'อัศวินพีทาโกรัส',
  'จอมเวทเรขาคณิต',
  'นักปราชญ์ตัวเลข',
  'ผู้พิทักษ์ห้องเรียน',
  'ตำนานแห่ง ClassQuest'
];

const state = {
  page: 'student-dashboard',
  lineUserId: '',
  idToken: '',
  profile: null,
  dashboard: null,
  currentFilter: 'all',
  gradeContext: { assignment_id: '', class_name: '' },
  missingContext: { assignment_id: '', class_name: '' }
};

const app = document.getElementById('app');
const toastBox = document.getElementById('toast');

function escapeHtml(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function qs(name) {
  return new URLSearchParams(window.location.search).get(name) || '';
}

function getPageFromLocation() {
  const direct = qs('page');
  if (direct) return direct;
  let liffState = qs('liff.state');
  if (liffState) {
    try {
      liffState = decodeURIComponent(liffState);
    } catch (err) {}
    const match = liffState.match(/[?&]page=([^&]+)/);
    if (match) return decodeURIComponent(match[1]);
  }
  return 'student-dashboard';
}

function pageUrl(page, extra) {
  const params = new URLSearchParams(extra || {});
  params.set('page', page);
  return '?' + params.toString();
}

function go(page, extra) {
  state.page = page;
  window.history.pushState({}, '', pageUrl(page, extra));
  render();
}

function toast(message, type) {
  toastBox.textContent = message;
  toastBox.style.background = type === 'error' ? '#e03131' : '#2f9e44';
  toastBox.classList.add('show');
  setTimeout(() => toastBox.classList.remove('show'), 2600);
}

function setBusy(isBusy) {
  document.querySelectorAll('button, .btn').forEach((item) => {
    if (item.dataset.keepEnabled !== 'true') item.disabled = !!isBusy;
  });
}

function levelOf(exp) {
  let level = 1;
  LEVELS.forEach((need, index) => {
    if (Number(exp || 0) >= need) level = index + 1;
  });
  return Math.min(level, 10);
}

function nextLevelExp(level) {
  return LEVELS[Math.min(Math.max(level, 1), LEVELS.length - 1)] || LEVELS[LEVELS.length - 1];
}

function progressPercent(exp) {
  const level = levelOf(exp);
  const prev = LEVELS[level - 1] || 0;
  const next = nextLevelExp(level);
  if (level >= 10) return 100;
  return Math.max(0, Math.min(100, Math.round(((Number(exp || 0) - prev) / (next - prev)) * 100)));
}

function thaiDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok'
  }).format(date);
}

function dueInfo(value) {
  if (!value) return { text: 'ไม่ระบุวันส่ง', urgent: false, over: false };
  const due = new Date(value);
  if (Number.isNaN(due.getTime())) return { text: value, urgent: false, over: false };
  const diff = due.getTime() - Date.now();
  if (diff < 0) return { text: 'หมดเขตแล้ว', urgent: true, over: true };
  const hours = Math.ceil(diff / 36e5);
  if (hours <= 24) return { text: `เหลือ ${hours} ชม.`, urgent: true, over: false };
  const days = Math.ceil(diff / 864e5);
  return { text: `เหลือ ${days} วัน`, urgent: days <= 2, over: false };
}

function statusClass(label) {
  const text = String(label || '').toLowerCase();
  if (text.includes('ยังไม่ส่ง')) return 'missing';
  if (text.includes('รอตรวจ') || text.includes('ส่งช้า')) return 'wait';
  if (text.includes('ตรวจแล้ว') || text.includes('checked')) return 'done';
  if (text.includes('ปิด')) return 'closed';
  return 'done';
}

function itemIcon(item) {
  const text = `${item.item_id || ''} ${item.item_name || ''} ${item.item_type || ''}`.toLowerCase();
  if (text.includes('crown') || text.includes('มงกุฎ')) return '👑';
  if (text.includes('hat') || text.includes('หมวก')) return '🎩';
  if (text.includes('weapon') || text.includes('ดาบ')) return '⚔️';
  if (text.includes('shield') || text.includes('โล่')) return '🛡️';
  if (text.includes('outfit') || text.includes('เสื้อ')) return '🧥';
  if (text.includes('accessory') || text.includes('แว่น')) return '🕶️';
  if (text.includes('background')) return '🌌';
  return '✨';
}

async function initLiff() {
  state.page = getPageFromLocation();

  if (!window.liff) {
    renderFatal('โหลด LIFF SDK ไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วเปิดใหม่อีกครั้ง');
    return false;
  }

  try {
    await liff.init({
      liffId: CONFIG.LIFF_ID,
      withLoginOnExternalBrowser: true
    });
  } catch (err) {
    renderLoginHelp(err);
    return false;
  }

  if (!liff.isLoggedIn()) {
    renderLoginHelp();
    return false;
  }

  state.profile = await liff.getProfile();
  state.lineUserId = state.profile.userId;
  state.idToken = liff.getIDToken() || '';
  return true;
}

async function api(action, data) {
  setBusy(true);
  try {
    const response = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        line_user_id: state.lineUserId,
        id_token: state.idToken,
        data: data || {}
      })
    });
    const json = await response.json();
    if (!json.ok) throw new Error(json.error || 'เกิดข้อผิดพลาด');
    return json.data;
  } finally {
    setBusy(false);
  }
}

async function safeApi(action, data, fallback) {
  try {
    return await api(action, data);
  } catch (err) {
    toast(err.message || String(err), 'error');
    return fallback;
  }
}

async function loadDashboard(force) {
  if (state.dashboard && !force) return state.dashboard;
  state.dashboard = await safeApi('getStudentDashboard', {}, { registered: false });
  return state.dashboard;
}

function renderLoginHelp(error) {
  const liffUrl = `https://liff.line.me/${encodeURIComponent(CONFIG.LIFF_ID)}/?page=${encodeURIComponent(state.page)}`;
  app.innerHTML = `
    <section class="boot-card">
      <h1>เปิด ClassQuest ผ่าน LINE</h1>
      <p class="muted">หน้านี้เป็น LIFF App กรุณาเปิดผ่านแอป LINE หรือกดเข้าสู่ระบบด้วย LINE ก่อนใช้งาน</p>
      ${error ? `<p class="muted small">${escapeHtml(error.message || error)}</p>` : ''}
      <div class="btn-row">
        <button class="btn green" onclick="loginWithLine()">เข้าสู่ระบบด้วย LINE</button>
        <a class="btn ghost" href="${liffUrl}">เปิดผ่าน LIFF</a>
      </div>
    </section>
  `;
}

function renderFatal(message) {
  app.innerHTML = `
    <section class="boot-card">
      <h1>ยังเปิดไม่ได้</h1>
      <p class="muted">${escapeHtml(message)}</p>
    </section>
  `;
}

function loginWithLine() {
  if (window.liff) {
    liff.login({ redirectUri: window.location.href });
  }
}

function shell(content, options) {
  options = options || {};
  const profile = options.profile || (state.dashboard && state.dashboard.profile) || {};
  const exp = Number(profile.exp || 0);
  const level = Number(profile.level || levelOf(exp));
  const rank = profile.rank_name || RANKS[level - 1] || RANKS[0];
  const pct = progressPercent(exp);
  const isTeacher = !!(state.dashboard && state.dashboard.teacher);
  const externalNote = window.liff && !liff.isInClient()
    ? '<section class="card"><b>โหมดเบราว์เซอร์ภายนอก</b><p class="muted small">ใช้งานได้หลังเข้าสู่ระบบ LINE แต่ถ้าเปิดจาก Rich Menu ในแอป LINE ประสบการณ์จะดีที่สุด</p></section>'
    : '';

  app.innerHTML = `
    <section class="hero">
      <div class="coin-pill">🪙 ${escapeHtml(profile.coin || 0)}</div>
      <div class="hero-row">
        <div class="avatar-bubble">🧙</div>
        <div>
          <h1>${escapeHtml(profile.nickname || (isTeacher ? 'โหมดครู' : 'นักผจญภัย'))}</h1>
          <span class="rank-pill">⭐ ${escapeHtml(rank)}${profile.class_name ? ` · ${escapeHtml(profile.class_name)}` : ''}</span>
        </div>
      </div>
      <div class="xp-wrap">
        <div class="xp-label"><span>Level ${escapeHtml(level)}</span><span>${escapeHtml(exp)} / ${escapeHtml(nextLevelExp(level))} EXP</span></div>
        <div class="xp-bar"><div class="xp-fill" style="width:${pct}%"></div></div>
      </div>
    </section>

    <div class="tool-row">
      <span>ปรับการอ่าน</span>
      <button class="mini-btn" data-keep-enabled="true" onclick="setFont(1)">ก</button>
      <button class="mini-btn" data-keep-enabled="true" onclick="setFont(1.16)">ก+</button>
      <button class="mini-btn" data-keep-enabled="true" onclick="setFont(1.32)">ก++</button>
      <button class="mini-btn" data-keep-enabled="true" onclick="toggleContrast()">◐</button>
    </div>
    ${externalNote}
    ${content}
    ${nav(options.teacherMode)}
  `;
}

function nav(teacherMode) {
  const items = teacherMode ? [
    ['teacher-dashboard', '🏰', 'สรุป'],
    ['create-assignment', '📝', 'มอบหมาย'],
    ['grade-submission', '✅', 'ตรวจ'],
    ['teacher-missing', '📣', 'ทวง'],
    ['reward-settings', '🎁', 'รางวัล']
  ] : [
    ['student-dashboard', '🏠', 'หน้าหลัก'],
    ['assignments', '🗺️', 'ภารกิจ'],
    ['submit-assignment', '📤', 'ส่งงาน'],
    ['scores', '🏆', 'คะแนน'],
    ['shop', '🛒', 'ร้านค้า']
  ];

  return `
    <nav class="nav">
      ${items.map(([page, icon, label]) => `
        <button class="${state.page === page ? 'on' : ''}" data-keep-enabled="true" onclick="go('${page}')">
          <span>${icon}</span>${label}
        </button>
      `).join('')}
    </nav>
  `;
}

function empty(title, text, action) {
  return `
    <section class="card empty">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(text || '')}</p>
      ${action || ''}
    </section>
  `;
}

function needRegister() {
  return empty(
    'ยังไม่ได้ลงทะเบียน',
    'ลงทะเบียนก่อนเพื่อผูกบัญชี LINE กับข้อมูลนักเรียน แล้วจึงดูภารกิจ/ส่งงานได้',
    '<button class="btn green" onclick="go(\'student-register\')">ลงทะเบียนนักเรียน</button>'
  );
}

function noTeacher() {
  return empty('หน้านี้สำหรับครู', 'บัญชี LINE นี้ยังไม่ได้อยู่ใน Sheet Teachers');
}

async function render() {
  const page = state.page;
  const teacherPages = ['teacher-dashboard', 'create-assignment', 'grade-submission', 'teacher-missing', 'teacher-room-scores', 'reward-settings'];
  const teacherMode = teacherPages.includes(page);
  const dashboard = await loadDashboard();
  const profile = dashboard.profile || {};

  if (page === 'privacy') return shell(renderPrivacy(), { profile });
  if (page === 'student-register') return renderStudentRegister();
  if (teacherMode && !dashboard.teacher) return shell(noTeacher(), { teacherMode: true, profile });

  if (teacherMode) {
    if (page === 'create-assignment') return renderCreateAssignment();
    if (page === 'grade-submission') return renderGradeSubmission();
    if (page === 'teacher-missing') return renderTeacherMissing();
    if (page === 'teacher-room-scores') return renderTeacherRoomScores();
    if (page === 'reward-settings') return renderRewardSettings();
    return renderTeacherDashboard();
  }

  if (!dashboard.registered) {
    const teacherShortcut = dashboard.teacher ? `
      <section class="card">
        <h2 class="card-title">โหมดครูพร้อมใช้งาน</h2>
        <div class="action-grid">
          <button class="action-card primary" onclick="go('create-assignment')"><strong>มอบหมายงาน</strong><span>สร้างภารกิจใหม่</span></button>
          <button class="action-card gold" onclick="go('teacher-dashboard')"><strong>Dashboard ครู</strong><span>ดูภาพรวมทั้งหมด</span></button>
        </div>
      </section>` : '';
    return shell(needRegister() + teacherShortcut, { profile: { nickname: 'ClassQuest' } });
  }

  if (page === 'assignments') return renderAssignments();
  if (page === 'submit-assignment') return renderSubmitAssignment();
  if (page === 'scores') return renderScores();
  if (page === 'avatar') return renderAvatar();
  if (page === 'leaderboard') return renderLeaderboard();
  if (page === 'shop') return renderShop();
  return renderStudentDashboard();
}

function renderStudentDashboard() {
  const dashboard = state.dashboard;
  const profile = dashboard.profile;
  const summary = dashboard.summary || {};
  const pending = dashboard.pending_assignments || [];
  const content = `
    <section class="card">
      <h2 class="card-title">Quest Console <span class="pill">วันนี้</span></h2>
      <div class="grid three">
        <div class="tile"><b>${escapeHtml(summary.pending_count || 0)}</b><span>งานค้าง</span></div>
        <div class="tile"><b>${escapeHtml(summary.submitted_count || 0)}</b><span>ส่งแล้ว</span></div>
        <div class="tile"><b>${escapeHtml(summary.checked_count || 0)}</b><span>ตรวจแล้ว</span></div>
      </div>
    </section>
    <section class="card">
      <h2 class="card-title">ทางลัด</h2>
      <div class="action-grid">
        <button class="action-card primary" onclick="go('assignments')"><strong>ดูภารกิจ</strong><span>เช็กงานทั้งหมด</span></button>
        <button class="action-card gold" onclick="go('submit-assignment')"><strong>ส่งงาน</strong><span>แนบลิงก์หรือไฟล์</span></button>
        <button class="action-card" onclick="go('scores')"><strong>คะแนน</strong><span>ดูเฉพาะของฉัน</span></button>
        <button class="action-card" onclick="go('avatar')"><strong>ตัวละคร</strong><span>เลเวลและ Badge</span></button>
      </div>
    </section>
    <section class="card">
      <h2 class="card-title">ภารกิจเร่งด่วน</h2>
      ${pending.length ? pending.map((item) => assignmentCard(item, true)).join('') : '<div class="empty">ไม่มีงานค้างตอนนี้ เยี่ยมมาก!</div>'}
    </section>
  `;
  shell(content, { profile });
}

async function renderStudentRegister() {
  const dashboard = await loadDashboard();
  const profile = dashboard.profile || {};
  const content = `
    <section class="card">
      <h2 class="card-title">ลงทะเบียนนักผจญภัย</h2>
      <p class="muted">กรอกข้อมูลครั้งแรกเพื่อผูกกับ LINE ของคุณ ถ้าเคยลงทะเบียนแล้วหน้านี้ใช้แก้ไขข้อมูลได้</p>
      <form id="registerForm">
        <div class="form-row"><label>รหัสนักเรียน</label><input name="student_code" required value="${escapeHtml(profile.student_code || '')}"></div>
        <div class="form-row"><label>ชื่อ-สกุล</label><input name="full_name" required value="${escapeHtml(profile.full_name || '')}"></div>
        <div class="form-row"><label>ชื่อเล่น</label><input name="nickname" required value="${escapeHtml(profile.nickname || '')}"></div>
        <div class="form-row"><label>ห้องเรียน</label><select name="class_name" required>${classOptions(profile.class_name)}</select></div>
        <div class="form-row"><label>เลขที่</label><input name="number" type="number" min="1" required value="${escapeHtml(profile.number || '')}"></div>
        <button class="btn green" type="submit">บันทึกข้อมูล</button>
      </form>
    </section>
  `;
  shell(content, { profile: profile.nickname ? profile : { nickname: 'ลงทะเบียน' } });
  document.getElementById('registerForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    const result = await safeApi('registerStudent', data);
    if (result) {
      toast(result.message || 'บันทึกข้อมูลแล้ว');
      await loadDashboard(true);
      go('student-dashboard');
    }
  });
}

function classOptions(selected) {
  const classes = ['ม.2/1', 'ม.2/3', 'ม.2/5', 'ม.2/7', 'ม.2/9'];
  return classes.map((name) => `<option value="${name}" ${name === selected ? 'selected' : ''}>${name}</option>`).join('');
}

async function renderAssignments() {
  const data = await safeApi('getMyAssignments', {}, { registered: false, assignments: [] });
  if (!data.registered) return shell(needRegister(), { profile: {} });
  const items = data.assignments || [];
  const filters = [
    ['all', 'ทั้งหมด'],
    ['missing', 'ยังไม่ส่ง'],
    ['wait', 'รอตรวจ'],
    ['done', 'ตรวจแล้ว']
  ];
  const filtered = items.filter((item) => {
    if (state.currentFilter === 'all') return true;
    return statusClass(item.my_status) === state.currentFilter;
  });
  const content = `
    <section class="card">
      <h2 class="card-title">Quest Board</h2>
      <div class="tabs">
        ${filters.map(([key, label]) => `<button class="tab ${state.currentFilter === key ? 'on' : ''}" onclick="setFilter('${key}')">${label}</button>`).join('')}
      </div>
      ${filtered.length ? filtered.map((item) => assignmentCard(item, true)).join('') : '<div class="empty">ไม่พบภารกิจในตัวกรองนี้</div>'}
    </section>
  `;
  shell(content, { profile: data.profile });
}

function assignmentCard(item, submitButton) {
  const due = dueInfo(item.due_date);
  const status = item.my_status || item.status || 'ยังไม่ส่ง';
  const canSubmit = submitButton && statusClass(status) === 'missing' && String(item.status || '').toLowerCase() === 'open';
  const canResubmit = submitButton && ['wait', 'done'].includes(statusClass(status));
  return `
    <article class="quest-card ${due.urgent && statusClass(status) === 'missing' ? 'urgent' : ''}">
      <div class="quest-top">
        <h3>${escapeHtml(item.title)}</h3>
        <span class="status-pill ${statusClass(status)}">${escapeHtml(status)}</span>
      </div>
      <p class="muted small">${escapeHtml(item.description || 'ไม่มีรายละเอียดเพิ่มเติม')}</p>
      <div class="chips">
        <span class="chip">${escapeHtml(item.subject || '-')}</span>
        <span class="chip">${escapeHtml(item.class_name || '-')}</span>
        <span class="chip ${due.urgent ? 'soon' : ''}">⏳ ${escapeHtml(due.text)}</span>
        <span class="chip">ส่ง: ${escapeHtml(item.due_date_text || thaiDate(item.due_date))}</span>
        <span class="chip reward">⭐ ${escapeHtml(item.exp_reward || 0)} · 🪙 ${escapeHtml(item.coin_reward || 0)}</span>
      </div>
      ${canSubmit || canResubmit ? `<button class="btn gold" onclick="go('submit-assignment',{assignment_id:'${escapeHtml(item.assignment_id)}'})">${canSubmit ? 'ส่งภารกิจนี้' : 'ส่งใหม่/แก้ไขไฟล์'}</button>` : ''}
    </article>
  `;
}

function setFilter(filter) {
  state.currentFilter = filter;
  renderAssignments();
}

async function renderSubmitAssignment() {
  const data = await safeApi('getMyAssignments', {}, { registered: false, assignments: [] });
  if (!data.registered) return shell(needRegister(), { profile: {} });
  const assignmentId = qs('assignment_id') || '';
  const options = (data.assignments || []).map((item) => `
    <option value="${escapeHtml(item.assignment_id)}" ${item.assignment_id === assignmentId ? 'selected' : ''}>
      ${escapeHtml(item.title)} (${escapeHtml(item.my_status || '')})
    </option>
  `).join('');
  const content = `
    <section class="card">
      <h2 class="card-title">ส่งภารกิจ</h2>
      <p class="muted">ส่งเป็นลิงก์ หรือแนบไฟล์ JPG, PNG, WEBP, PDF ขนาดไม่เกิน 8MB</p>
      <form id="submitForm">
        <div class="form-row"><label>เลือกงาน</label><select name="assignment_id" required>${options}</select></div>
        <div class="form-row"><label>ลิงก์งาน</label><input name="file_url" type="url" placeholder="https://drive.google.com/..."></div>
        <div class="form-row"><label>หรือแนบไฟล์</label><input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></div>
        <div class="form-row"><label>ข้อความถึงครู</label><textarea name="message" placeholder="เช่น ทำข้อ 5 ไม่ทันค่ะ"></textarea></div>
        <button class="btn gold" type="submit">ส่งภารกิจ</button>
      </form>
    </section>
  `;
  shell(content, { profile: data.profile });
  document.getElementById('submitForm').addEventListener('submit', handleSubmitAssignment);
}

async function handleSubmitAssignment(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const file = formData.get('file');
  const payload = {
    assignment_id: formData.get('assignment_id'),
    file_url: String(formData.get('file_url') || '').trim(),
    message: String(formData.get('message') || '').trim()
  };

  if (file && file.name) {
    payload.file_data = await readFileData(file);
  }
  if (!payload.file_url && !payload.file_data) {
    toast('กรุณาใส่ลิงก์หรือแนบไฟล์ก่อนส่ง', 'error');
    return;
  }

  const result = await safeApi('submitAssignment', payload);
  if (result) {
    toast(result.message || 'ส่งงานสำเร็จ');
    await loadDashboard(true);
    go('assignments');
  }
}

function readFileData(file) {
  return new Promise((resolve, reject) => {
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('ไฟล์ใหญ่เกินไป กรุณาใช้ไฟล์ไม่เกิน 8MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({
      name: file.name,
      mimeType: file.type,
      base64: String(reader.result || '')
    });
    reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
    reader.readAsDataURL(file);
  });
}

async function renderScores() {
  const data = await safeApi('getMyScores', {}, { registered: false, scores: [] });
  if (!data.registered) return shell(needRegister(), { profile: {} });
  const scores = data.scores || [];
  const summary = data.summary || {};
  const content = `
    <section class="card">
      <h2 class="card-title">คะแนนของฉัน</h2>
      <div class="grid three">
        <div class="tile"><b>${escapeHtml(summary.average_percent || 0)}%</b><span>เฉลี่ย</span></div>
        <div class="tile"><b>${escapeHtml(summary.total_exp_earned || 0)}</b><span>EXP จากคะแนน</span></div>
        <div class="tile"><b>${escapeHtml(summary.total_coin_earned || 0)}</b><span>Coin จากคะแนน</span></div>
      </div>
    </section>
    <section class="card">
      ${scores.length ? scores.map((score) => `
        <article class="quest-card">
          <div class="quest-top"><h3>${escapeHtml(score.assignment_title)}</h3><span class="status-pill done">${escapeHtml(score.score)}/${escapeHtml(score.full_score)}</span></div>
          <div class="chips"><span class="chip reward">⭐ ${escapeHtml(score.exp_earned)} · 🪙 ${escapeHtml(score.coin_earned)}</span><span class="chip">${escapeHtml(score.subject || '-')}</span></div>
          <p class="muted small">หมายเหตุครู: ${escapeHtml(score.teacher_comment || '-')}</p>
        </article>
      `).join('') : '<div class="empty">ยังไม่มีคะแนนที่ตรวจแล้ว</div>'}
    </section>
  `;
  shell(content, { profile: data.profile });
}

async function renderAvatar() {
  const data = await safeApi('getMyAvatar', {}, { registered: false });
  if (!data.registered) return shell(needRegister(), { profile: {} });
  const profile = data.profile;
  const badges = data.badges || [];
  const equipped = data.equipped_items || [];
  const progress = data.progress || {};
  const content = `
    <section class="card">
      <h2 class="card-title">ตัวละครของฉัน</h2>
      <div class="grid">
        <div class="tile"><b>${escapeHtml(profile.level)}</b><span>Level</span></div>
        <div class="tile"><b>${escapeHtml(profile.coin)}</b><span>Coin</span></div>
      </div>
      <div class="chips"><span class="chip reward">Rank: ${escapeHtml(profile.rank_name)}</span><span class="chip">อีก ${escapeHtml(progress.exp_to_next_level || 0)} EXP ถึงเลเวลถัดไป</span></div>
      <div class="avatar-bubble" style="margin:14px auto">${equipped.map(itemIcon).join('') || '🧙'}</div>
    </section>
    <section class="card">
      <h2 class="card-title">ไอเท็มที่สวมใส่</h2>
      ${equipped.length ? `<div class="grid three">${equipped.map((item) => `<div class="tile"><b>${itemIcon(item)}</b><span>${escapeHtml(item.item_name)}</span></div>`).join('')}</div>` : '<div class="empty">ยังไม่ได้สวมไอเท็ม ไปซื้อที่ร้านค้าได้เลย</div>'}
    </section>
    <section class="card">
      <h2 class="card-title">Badge</h2>
      ${badges.length ? `<div class="grid three">${badges.map((badge) => `<div class="tile"><b>🏅</b><span>${escapeHtml(badge.badge_name)}</span></div>`).join('')}</div>` : '<div class="empty">ยังไม่มี Badge แรก ภารกิจแรกกำลังรออยู่</div>'}
    </section>
  `;
  shell(content, { profile });
}

async function renderShop() {
  const data = await safeApi('getShopData', {}, { registered: false, items: [] });
  if (!data.registered) return shell(needRegister(), { profile: {} });
  const items = data.items || [];
  const content = `
    <section class="card">
      <h2 class="card-title">Item Shop <span class="pill">🪙 ${escapeHtml(data.profile.coin)}</span></h2>
      ${items.length ? `<div class="grid three">${items.map((item) => `
        <div class="tile">
          <b>${itemIcon(item)}</b>
          <span>${escapeHtml(item.item_name)}</span>
          <p class="small muted">ราคา ${escapeHtml(item.price)} Coin</p>
          ${!item.unlocked ? '<button class="btn ghost" disabled>ยังไม่ปลดล็อก</button>' : item.owned
            ? `<button class="btn ${item.equipped ? 'green' : 'ghost'}" onclick="equipItem('${escapeHtml(item.item_id)}')">${item.equipped ? 'สวมใส่อยู่' : 'สวมใส่'}</button>`
            : `<button class="btn gold" onclick="buyItem('${escapeHtml(item.item_id)}')">ซื้อ</button>`}
        </div>
      `).join('')}</div>` : '<div class="empty">ร้านค้ายังไม่มีไอเท็ม</div>'}
    </section>
  `;
  shell(content, { profile: data.profile });
}

async function buyItem(itemId) {
  const result = await safeApi('buyItem', { item_id: itemId });
  if (result) {
    toast(result.message || 'ซื้อสำเร็จ');
    await loadDashboard(true);
    renderShop();
  }
}

async function equipItem(itemId) {
  const result = await safeApi('equipItem', { item_id: itemId });
  if (result) {
    toast(result.message || 'สวมใส่แล้ว');
    renderShop();
  }
}

async function renderLeaderboard() {
  const data = await safeApi('getLeaderboard', {}, { leaderboard: [] });
  const rows = data.leaderboard || [];
  const content = `
    <section class="card">
      <h2 class="card-title">Leaderboard ปลอดภัย</h2>
      <p class="muted small">${escapeHtml(data.note || 'จัดอันดับจาก EXP และภารกิจ ไม่แสดงคะแนนสอบรายบุคคล')}</p>
      <div class="list">
        ${rows.length ? rows.map((row) => `
          <div class="row-card">
            <div class="num">${escapeHtml(row.rank)}</div>
            <div><b>${escapeHtml(row.nickname || '-')}</b><p class="muted small">${escapeHtml(row.rank_name || '')} · ${escapeHtml(row.exp || 0)} EXP · ส่ง ${escapeHtml(row.completed_count || 0)} งาน</p></div>
          </div>
        `).join('') : '<div class="empty">ยังไม่มีข้อมูลอันดับ</div>'}
      </div>
    </section>
  `;
  shell(content, { profile: state.dashboard.profile || {} });
}

async function renderTeacherDashboard() {
  const data = await safeApi('getTeacherDashboard', {}, null);
  if (!data) return shell(noTeacher(), { teacherMode: true });
  const s = data.summary || {};
  const byClass = data.by_class || [];
  const watch = data.watch_list || [];
  const content = `
    <section class="card">
      <h2 class="card-title">Teacher Command Center</h2>
      <div class="grid three">
        <div class="tile"><b>${escapeHtml(s.total_students || 0)}</b><span>นักเรียน</span></div>
        <div class="tile"><b>${escapeHtml(s.total_assignments || 0)}</b><span>ภารกิจ</span></div>
        <div class="tile"><b>${escapeHtml(s.overall_submit_rate || 0)}%</b><span>อัตราส่ง</span></div>
      </div>
    </section>
    <section class="card">
      <h2 class="card-title">เครื่องมือครู</h2>
      <div class="action-grid">
        <button class="action-card primary" onclick="go('create-assignment')"><strong>มอบหมายงาน</strong><span>สร้างภารกิจใหม่</span></button>
        <button class="action-card gold" onclick="go('grade-submission')"><strong>ตรวจงาน</strong><span>ให้คะแนนเร็ว</span></button>
        <button class="action-card" onclick="go('teacher-missing')"><strong>ทวงงาน</strong><span>ส่งเฉพาะคนค้าง</span></button>
        <button class="action-card" onclick="go('teacher-room-scores')"><strong>คะแนนห้อง</strong><span>ดูค่าเฉลี่ย</span></button>
        <button class="action-card" onclick="installAutomation()"><strong>เตือนอัตโนมัติ</strong><span>ติดตั้ง trigger ครั้งเดียว</span></button>
      </div>
    </section>
    <section class="card">
      <h2 class="card-title">กราฟรายห้อง</h2>
      ${byClass.length ? byClass.map((row) => barRow(row.class_name, row.submit_rate || 0)).join('') : '<div class="empty">ยังไม่มีข้อมูลรายห้อง</div>'}
    </section>
    <section class="card">
      <h2 class="card-title">ควรติดตาม</h2>
      ${watch.length ? watch.map((student) => `<div class="row-card"><div class="num">${escapeHtml(student.number || '-')}</div><div><b>${escapeHtml(student.nickname || student.full_name)}</b><p class="muted small">${escapeHtml(student.class_name)} · ค้าง ${escapeHtml(student.missing_count)} งาน</p></div></div>`).join('') : '<div class="empty">ยังไม่มีนักเรียนที่ค้างเกิน 2 งาน</div>'}
    </section>
  `;
  shell(content, { teacherMode: true, profile: { nickname: data.teacher.full_name, rank_name: 'Teacher Mode' } });
}

function barRow(label, percent) {
  return `
    <div class="bar-row">
      <b>${escapeHtml(label)}</b>
      <div class="bar-shell"><div class="bar-fill" style="width:${Math.max(0, Math.min(100, percent))}%"></div></div>
      <span>${escapeHtml(percent)}%</span>
    </div>
  `;
}

async function renderCreateAssignment() {
  const profile = { nickname: 'มอบหมายงาน', rank_name: 'Teacher Mode' };
  const content = `
    <section class="card">
      <h2 class="card-title">สร้างภารกิจใหม่</h2>
      <div class="btn-row">
        <button class="btn ghost" onclick="fillPreset('แบบฝึกหัดสั้น',10,100,30)">แบบฝึกหัดสั้น</button>
        <button class="btn ghost" onclick="fillPreset('ใบงานท้ายคาบ',20,180,50)">ใบงานท้ายคาบ</button>
      </div>
      <form id="assignmentForm" style="margin-top:12px">
        <div class="form-row"><label>ชื่องาน</label><input name="title" required></div>
        <div class="form-row"><label>รายละเอียด</label><textarea name="description"></textarea></div>
        <div class="form-row"><label>วิชา</label><input name="subject" value="คณิตศาสตร์"></div>
        <div class="form-row"><label>ห้องเรียนเป้าหมาย</label><input name="class_name" required placeholder="ม.2/1 หรือ ม.2/1,ม.2/3"></div>
        <div class="form-row"><label>กำหนดส่ง</label><input name="due_date" type="datetime-local" required></div>
        <div class="grid">
          <div class="form-row"><label>คะแนนเต็ม</label><input name="full_score" type="number" min="1" value="10"></div>
          <div class="form-row"><label>EXP</label><input name="exp_reward" type="number" min="0" value="100"></div>
          <div class="form-row"><label>Coin</label><input name="coin_reward" type="number" min="0" value="30"></div>
          <div class="form-row"><label>หักส่งช้า</label><input name="late_penalty" type="number" min="0" value="0"></div>
        </div>
        <label class="checkbox-line"><input name="allow_late" type="checkbox" checked> อนุญาตให้ส่งช้า</label>
        <label class="checkbox-line"><input name="notify_students" type="checkbox" checked> แจ้งเตือนนักเรียนหลังสร้าง</label>
        <button class="btn gold" type="submit">มอบหมายภารกิจ</button>
      </form>
    </section>
  `;
  shell(content, { teacherMode: true, profile });
  document.getElementById('assignmentForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    data.allow_late = event.currentTarget.allow_late.checked;
    data.notify_students = event.currentTarget.notify_students.checked;
    data.status = 'open';
    const result = await safeApi('createAssignment', data);
    if (result) {
      toast(`สร้างงานแล้ว แจ้งเตือน ${result.notified_count || 0} คน`);
      await loadDashboard(true);
      go('teacher-dashboard');
    }
  });
}

function fillPreset(title, score, exp, coin) {
  const form = document.getElementById('assignmentForm');
  if (!form) return;
  form.title.value = title;
  form.full_score.value = score;
  form.exp_reward.value = exp;
  form.coin_reward.value = coin;
}

async function getTeacherAssignments() {
  const data = await safeApi('getTeacherAssignments', {}, { assignments: [] });
  return data.assignments || [];
}

function splitClasses(className) {
  return String(className || '').split(',').map((item) => item.trim()).filter(Boolean);
}

async function renderGradeSubmission() {
  const assignments = await getTeacherAssignments();
  if (!state.gradeContext.assignment_id && assignments[0]) {
    state.gradeContext.assignment_id = assignments[0].assignment_id;
    state.gradeContext.class_name = splitClasses(assignments[0].class_name)[0] || assignments[0].class_name;
  }
  const selected = assignments.find((item) => item.assignment_id === state.gradeContext.assignment_id) || assignments[0] || {};
  const classNames = splitClasses(selected.class_name);
  const data = state.gradeContext.assignment_id && state.gradeContext.class_name
    ? await safeApi('getTeacherGradingData', state.gradeContext, { rows: [], assignments })
    : { rows: [], assignments };
  const rows = data.rows || [];
  const content = `
    <section class="card">
      <h2 class="card-title">ตรวจงานเร็ว</h2>
      <div class="form-row"><label>เลือกงาน</label><select onchange="setGradeAssignment(this.value)">
        ${assignments.map((item) => `<option value="${escapeHtml(item.assignment_id)}" ${item.assignment_id === state.gradeContext.assignment_id ? 'selected' : ''}>${escapeHtml(item.title)}</option>`).join('')}
      </select></div>
      <div class="form-row"><label>เลือกห้อง</label><select onchange="setGradeClass(this.value)">
        ${classNames.map((name) => `<option value="${escapeHtml(name)}" ${name === state.gradeContext.class_name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
      </select></div>
      ${rows.length ? rows.map(gradeRow).join('') : '<div class="empty">เลือกงานและห้องเพื่อโหลดรายชื่อนักเรียน</div>'}
    </section>
  `;
  shell(content, { teacherMode: true, profile: { nickname: 'ตรวจงาน', rank_name: 'Teacher Mode' } });
}

function gradeRow(row) {
  const sub = row.submission;
  const score = row.score || {};
  const student = row.student || {};
  return `
    <article class="quest-card">
      <div class="quest-top"><h3>${escapeHtml(student.number || '-')} · ${escapeHtml(student.nickname || student.full_name)}</h3><span class="status-pill ${sub ? 'wait' : 'missing'}">${sub ? 'ส่งแล้ว' : 'ยังไม่ส่ง'}</span></div>
      ${sub ? `<p><a href="${escapeHtml(sub.file_url)}" target="_blank" rel="noopener">เปิดไฟล์งาน</a></p>` : '<p class="muted small">ยังไม่มีไฟล์ส่ง</p>'}
      ${sub ? `
        <div class="grid">
          <div class="form-row"><label>คะแนน</label><input id="score-${escapeHtml(sub.submission_id)}" type="number" min="0" value="${escapeHtml(score.score || '')}"></div>
          <div class="form-row"><label>สถานะ</label><select id="status-${escapeHtml(sub.submission_id)}"><option value="passed">ผ่าน</option><option value="needs_revision">ต้องแก้ไข</option><option value="late">ส่งช้า</option><option value="failed">ไม่ผ่าน</option></select></div>
        </div>
        <div class="form-row"><label>หมายเหตุ</label><input id="comment-${escapeHtml(sub.submission_id)}" value="${escapeHtml(score.teacher_comment || '')}"></div>
        <button class="btn green" onclick="saveGrade('${escapeHtml(sub.submission_id)}')">บันทึกและแจ้งคะแนน</button>
      ` : ''}
    </article>
  `;
}

function setGradeAssignment(id) {
  state.gradeContext.assignment_id = id;
  state.gradeContext.class_name = '';
  renderGradeSubmission();
}

function setGradeClass(className) {
  state.gradeContext.class_name = className;
  renderGradeSubmission();
}

async function saveGrade(submissionId) {
  const score = document.getElementById(`score-${submissionId}`).value;
  const status = document.getElementById(`status-${submissionId}`).value;
  const teacher_comment = document.getElementById(`comment-${submissionId}`).value;
  const result = await safeApi('gradeSubmission', { submission_id: submissionId, score, status, teacher_comment });
  if (result) {
    if (result.level_up) showLevelUp(result.student.level, result.student.rank_name);
    toast(result.message || 'บันทึกคะแนนแล้ว');
    await loadDashboard(true);
    renderGradeSubmission();
  }
}

async function renderTeacherMissing() {
  const assignments = await getTeacherAssignments();
  if (!state.missingContext.assignment_id && assignments[0]) {
    state.missingContext.assignment_id = assignments[0].assignment_id;
    state.missingContext.class_name = splitClasses(assignments[0].class_name)[0] || assignments[0].class_name;
  }
  const selected = assignments.find((item) => item.assignment_id === state.missingContext.assignment_id) || assignments[0] || {};
  const classNames = splitClasses(selected.class_name);
  const data = state.missingContext.assignment_id && state.missingContext.class_name
    ? await safeApi('getMissingStudents', state.missingContext, { missing_students: [] })
    : { missing_students: [] };
  const rows = data.missing_students || [];
  const content = `
    <section class="card">
      <h2 class="card-title">ทวงงานเฉพาะคนค้าง</h2>
      <div class="form-row"><label>เลือกงาน</label><select onchange="setMissingAssignment(this.value)">
        ${assignments.map((item) => `<option value="${escapeHtml(item.assignment_id)}" ${item.assignment_id === state.missingContext.assignment_id ? 'selected' : ''}>${escapeHtml(item.title)}</option>`).join('')}
      </select></div>
      <div class="form-row"><label>เลือกห้อง</label><select onchange="setMissingClass(this.value)">
        ${classNames.map((name) => `<option value="${escapeHtml(name)}" ${name === state.missingContext.class_name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
      </select></div>
      <button class="btn gold" onclick="remindMissing()">ส่งข้อความทวงงาน ${rows.length} คน</button>
    </section>
    <section class="card">
      <h2 class="card-title">รายชื่อยังไม่ส่ง</h2>
      ${rows.length ? rows.map((student) => `<div class="row-card"><div class="num">${escapeHtml(student.number || '-')}</div><div><b>${escapeHtml(student.nickname || student.full_name)}</b><p class="muted small">${escapeHtml(student.class_name)} · ${escapeHtml(student.student_code || '')}</p></div></div>`).join('') : '<div class="empty">ไม่มีคนค้างงานนี้</div>'}
    </section>
  `;
  shell(content, { teacherMode: true, profile: { nickname: 'ทวงงาน', rank_name: 'Teacher Mode' } });
}

function setMissingAssignment(id) {
  state.missingContext.assignment_id = id;
  state.missingContext.class_name = '';
  renderTeacherMissing();
}

function setMissingClass(className) {
  state.missingContext.class_name = className;
  renderTeacherMissing();
}

async function remindMissing() {
  const result = await safeApi('remindMissingStudents', state.missingContext);
  if (result) toast(`ทวงงานแล้ว ${result.pushed_count || 0} คน`);
}

async function installAutomation() {
  const result = await safeApi('installAutomation', {});
  if (result) {
    toast(result.message || 'ติดตั้งระบบเตือนอัตโนมัติแล้ว');
  }
}

async function renderTeacherRoomScores() {
  const data = await safeApi('getTeacherRoomScores', {}, { by_class: [], recent_scores: [] });
  const content = `
    <section class="card">
      <h2 class="card-title">คะแนนห้อง</h2>
      ${data.by_class.length ? data.by_class.map((row) => barRow(`${row.class_name} (${row.score_count} คะแนน)`, row.average_percent || 0)).join('') : '<div class="empty">ยังไม่มีคะแนนให้สรุป</div>'}
    </section>
    <section class="card">
      <h2 class="card-title">คะแนนล่าสุด</h2>
      ${data.recent_scores.length ? data.recent_scores.map((row) => `<div class="row-card"><div class="num">${escapeHtml(row.score)}/${escapeHtml(row.full_score)}</div><div><b>${escapeHtml(row.nickname || row.full_name)}</b><p class="muted small">${escapeHtml(row.assignment_title)} · ${escapeHtml(row.class_name)}</p></div></div>`).join('') : '<div class="empty">ยังไม่มีรายการตรวจล่าสุด</div>'}
    </section>
  `;
  shell(content, { teacherMode: true, profile: { nickname: 'คะแนนห้อง', rank_name: 'Teacher Mode' } });
}

async function renderRewardSettings() {
  const data = await safeApi('getRewardSettings', {}, { items: [], badges: [], missions: [] });
  const content = `
    <section class="card">
      <h2 class="card-title">ตั้งค่ารางวัล</h2>
      <form id="rewardForm">
        <div class="form-row"><label>ชื่อไอเท็ม</label><input name="item_name" required placeholder="เช่น หมวกนักล่าสมการ"></div>
        <div class="form-row"><label>ประเภท</label><select name="item_type"><option value="hat">hat</option><option value="weapon">weapon</option><option value="shield">shield</option><option value="outfit">outfit</option><option value="accessory">accessory</option><option value="background">background</option></select></div>
        <div class="form-row"><label>ราคา Coin</label><input name="price" type="number" min="0" value="50"></div>
        <div class="form-row"><label>รูปภาพ URL</label><input name="image_url" type="url"></div>
        <div class="form-row"><label>เงื่อนไขปลดล็อก</label><input name="unlock_condition" value="none"></div>
        <button class="btn gold" type="submit">เพิ่มไอเท็ม</button>
      </form>
    </section>
    <section class="card">
      <h2 class="card-title">ไอเท็มในร้าน</h2>
      ${data.items.length ? `<div class="grid three">${data.items.map((item) => `<div class="tile"><b>${itemIcon(item)}</b><span>${escapeHtml(item.item_name)}</span><p class="small muted">${escapeHtml(item.item_type)} · ${escapeHtml(item.price)} Coin</p></div>`).join('')}</div>` : '<div class="empty">ยังไม่มีไอเท็ม</div>'}
    </section>
    <section class="card">
      <h2 class="card-title">Badge ที่มี</h2>
      ${data.badges.length ? data.badges.map((badge) => `<div class="row-card"><div class="num">🏅</div><div><b>${escapeHtml(badge.badge_name)}</b><p class="muted small">${escapeHtml(badge.description || '')}</p></div></div>`).join('') : '<div class="empty">ยังไม่มี Badge</div>'}
    </section>
  `;
  shell(content, { teacherMode: true, profile: { nickname: 'ตั้งค่ารางวัล', rank_name: 'Teacher Mode' } });
  document.getElementById('rewardForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.status = 'active';
    const result = await safeApi('createRewardItem', payload);
    if (result) {
      toast(result.message || 'เพิ่มไอเท็มแล้ว');
      renderRewardSettings();
    }
  });
}

function renderPrivacy() {
  return `
    <section class="card">
      <h2 class="card-title">Privacy Notice</h2>
      <p>ระบบนี้ใช้สำหรับติดตามการส่งงาน แจ้งคะแนน และสร้างแรงจูงใจในการเรียน ข้อมูลที่เก็บ ได้แก่ ชื่อ รหัสนักเรียน ห้องเรียน สถานะการส่งงาน คะแนน และข้อมูลเกมในระบบ ข้อมูลจะใช้เพื่อการจัดการเรียนการสอนเท่านั้น และจะไม่เปิดเผยคะแนนรายบุคคลต่อสาธารณะ</p>
      <button class="btn ghost" onclick="go('student-dashboard')">กลับหน้าหลัก</button>
    </section>
  `;
}

function setFont(scale) {
  document.documentElement.style.setProperty('--fs', scale);
  localStorage.setItem('cq-font-scale', String(scale));
}

function toggleContrast() {
  document.body.classList.toggle('contrast');
  localStorage.setItem('cq-contrast', document.body.classList.contains('contrast') ? '1' : '0');
}

function showLevelUp(level, rank) {
  const box = document.getElementById('levelOverlay');
  box.innerHTML = `<div class="level-box"><div class="level-big">LEVEL UP!</div><div class="level-num">${escapeHtml(level)}</div><h2>${escapeHtml(rank || '')}</h2><p>แตะเพื่อปิด</p></div>`;
  box.classList.add('show');
  box.onclick = () => box.classList.remove('show');
  confetti();
}

function confetti() {
  const colors = ['#ffd43b', '#f59f00', '#7048e8', '#3b5bdb', '#2f9e44', '#e03131'];
  for (let i = 0; i < 70; i += 1) {
    const piece = document.createElement('div');
    piece.className = 'confetti';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDuration = `${1.5 + Math.random() * 1.6}s`;
    piece.style.animationDelay = `${Math.random() * .35}s`;
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 3600);
  }
}

window.go = go;
window.loginWithLine = loginWithLine;
window.setFont = setFont;
window.toggleContrast = toggleContrast;
window.setFilter = setFilter;
window.handleSubmitAssignment = handleSubmitAssignment;
window.buyItem = buyItem;
window.equipItem = equipItem;
window.fillPreset = fillPreset;
window.setGradeAssignment = setGradeAssignment;
window.setGradeClass = setGradeClass;
window.saveGrade = saveGrade;
window.setMissingAssignment = setMissingAssignment;
window.setMissingClass = setMissingClass;
window.remindMissing = remindMissing;
window.installAutomation = installAutomation;

window.addEventListener('popstate', () => {
  state.page = getPageFromLocation();
  render();
});

(async function boot() {
  const fontScale = localStorage.getItem('cq-font-scale');
  if (fontScale) setFont(fontScale);
  if (localStorage.getItem('cq-contrast') === '1') document.body.classList.add('contrast');

  const ok = await initLiff();
  if (ok) render();
})();
