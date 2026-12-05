'use strict';

const MIN_STRUGGLING_AVG = 40;
const MAX_STRUGGLING_AVG = 49;
const GRACE_POINTS = 5;
const MAX_FINAL_AVERAGE = 50;

const SAMPLE_STUDENTS = [
  { id: 1, name: 'عبدالله علي', average: 42 },
  { id: 2, name: 'أحمد محمود', average: 85 },
  { id: 3, name: 'سارة خالد', average: 90 },
  { id: 4, name: 'يوسف حسن', average: 48 }
];

const FILTER_LABELS = {
  all: 'عرض جميع الطلاب المسجلين في القائمة.',
  struggling: 'تصفية: الطلاب المتعثرون فقط (من 40 إلى 49).',
  pass: 'تصفية: الطلاب الناجحون فقط (50 فأكثر).',
  fail: 'تصفية: الطلاب أقل من 40 درجة.'
};

let students = SAMPLE_STUDENTS.map((s) => ({ ...s }));
let activeFilter = 'all';

// DOM Elements
const form = document.getElementById('student-form');
const nameInput = document.getElementById('student-name');
const idInput = document.getElementById('student-id');
const averageInput = document.getElementById('student-average');
const nameErrorText = document.querySelector('#name-error .error-text');
const idErrorText = document.querySelector('#id-error .error-text');
const averageErrorText = document.querySelector('#average-error .error-text');

const resetSampleBtn = document.getElementById('reset-sample-btn');
const clearAllBtn = document.getElementById('clear-all-btn');

const totalStudentsEl = document.getElementById('total-students-count');
const strugglingCountEl = document.getElementById('struggling-count');
const beforeAverageEl = document.getElementById('before-average');
const afterAverageEl = document.getElementById('after-average');
const afterAverageNoteEl = document.getElementById('after-average-note');

const allTableBadgeEl = document.getElementById('all-table-badge');
const strugglingTableBadgeEl = document.getElementById('struggling-table-badge');
const activeFilterLabelEl = document.getElementById('active-filter-label');

const navCountAllEl = document.getElementById('nav-count-all');
const navCountStrugglingEl = document.getElementById('nav-count-struggling');
const navCountPassEl = document.getElementById('nav-count-pass');
const navCountFailEl = document.getElementById('nav-count-fail');

const pipeFilterCountEl = document.getElementById('pipe-filter-count');
const pipeTotalSumEl = document.getElementById('pipe-total-sum');
const guardCardEl = document.getElementById('guard-card');
const guardStatusTextEl = document.getElementById('guard-status-text');

const allStudentsWrapper = document.getElementById('all-students-wrapper');
const allStudentsEmpty = document.getElementById('all-students-empty');
const allStudentsBody = document.getElementById('all-students-body');

const strugglingWrapper = document.getElementById('struggling-wrapper');
const strugglingEmpty = document.getElementById('struggling-empty');
const strugglingBody = document.getElementById('struggling-students-body');
const statusAnnouncer = document.getElementById('status-announcer');

const sidebarButtons = document.querySelectorAll('[data-filter]');

const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
const dirtyState = new WeakMap();
const flaggedFields = new WeakSet();

function formatNumber(value) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function formatStudentCount(count, singular = 'طالب', plural = 'طلاب') {
  return `${count} ${count === 1 || count > 10 || count === 0 ? singular : plural}`;
}

function announceStatus(message) {
  statusAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    statusAnnouncer.textContent = message;
  });
}

/**
 * Core Grace Committee logic using filter, map, reduce, and protection guard.
 */
function analyzeStrugglingStudents(studentList) {
  // 1. filter: extract students whose average is between 40 and 49
  const strugglingStudents = studentList.filter(
    (s) => s.average >= MIN_STRUGGLING_AVG && s.average <= MAX_STRUGGLING_AVG
  );

  // 2. map: add 5 grace marks, capped so the new average does not exceed 50
  const upgradedDetails = strugglingStudents.map((s) => {
    const rawNew = s.average + GRACE_POINTS;
    const cappedNew = Math.min(rawNew, MAX_FINAL_AVERAGE);
    return {
      id: s.id,
      name: s.name,
      originalAverage: s.average,
      addedGrace: Math.round((cappedNew - s.average) * 100) / 100,
      newAverage: Math.round(cappedNew * 100) / 100,
      wasCapped: rawNew > MAX_FINAL_AVERAGE
    };
  });

  // 3. reduce: sum original and upgraded grades
  const totalBefore = strugglingStudents.reduce((sum, s) => sum + s.average, 0);
  const totalUpgraded = upgradedDetails
    .map((item) => item.newAverage)
    .reduce((sum, grade) => sum + grade, 0);

  // 4. Guard Clause: prevent division by zero when no struggling students exist
  let beforeAverage = 0;
  let upgradedAverage = 0;
  if (strugglingStudents.length > 0) {
    beforeAverage = totalBefore / strugglingStudents.length;
    upgradedAverage = Math.min(totalUpgraded / strugglingStudents.length, MAX_FINAL_AVERAGE);
  }

  return {
    strugglingStudents,
    upgradedDetails,
    totalUpgraded: Math.round(totalUpgraded * 100) / 100,
    beforeAverage,
    upgradedAverage
  };
}

function getStudentCategory(average) {
  if (average >= MIN_STRUGGLING_AVG && average <= MAX_STRUGGLING_AVG) {
    return { key: 'struggling', label: 'متعثر (مشمول بالرأفة)', className: 'status-badge--struggling', isStruggling: true };
  }
  if (average >= 50) {
    return { key: 'pass', label: 'ناجح', className: 'status-badge--pass', isStruggling: false };
  }
  return { key: 'fail', label: 'أقل من 40', className: 'status-badge--fail', isStruggling: false };
}

function updateSidebarCounts() {
  const counts = { all: students.length, struggling: 0, pass: 0, fail: 0 };
  for (const s of students) {
    counts[getStudentCategory(s.average).key] += 1;
  }

  navCountAllEl.textContent = String(counts.all);
  navCountStrugglingEl.textContent = String(counts.struggling);
  navCountPassEl.textContent = String(counts.pass);
  navCountFailEl.textContent = String(counts.fail);

  sidebarButtons.forEach((btn) => {
    const isHome = btn.classList.contains('sidebar-home-btn');
    const matches = btn.dataset.filter === activeFilter;
    if (isHome) {
      btn.classList.toggle('is-active', activeFilter === 'all');
      btn.setAttribute('aria-pressed', activeFilter === 'all' ? 'true' : 'false');
    } else {
      btn.classList.toggle('is-selected', matches);
      btn.setAttribute('aria-pressed', matches ? 'true' : 'false');
    }
  });

  activeFilterLabelEl.textContent = FILTER_LABELS[activeFilter] || FILTER_LABELS.all;
}

function renderAllStudentsTable() {
  allStudentsBody.replaceChildren();

  const visibleStudents = activeFilter === 'all'
    ? students
    : students.filter((s) => getStudentCategory(s.average).key === activeFilter);

  const hasStudents = visibleStudents.length > 0;
  allStudentsWrapper.hidden = !hasStudents;
  allStudentsEmpty.hidden = hasStudents;
  allTableBadgeEl.textContent = formatStudentCount(visibleStudents.length);

  if (!hasStudents) return;

  const fragment = document.createDocumentFragment();
  for (const student of visibleStudents) {
    const category = getStudentCategory(student.average);
    const tr = document.createElement('tr');
    if (category.isStruggling) {
      tr.classList.add('row-struggling');
    }

    const idCell = document.createElement('th');
    idCell.scope = 'row';
    idCell.textContent = String(student.id);

    const nameCell = document.createElement('td');
    nameCell.textContent = student.name;

    const avgCell = document.createElement('td');
    avgCell.textContent = formatNumber(student.average);

    const statusCell = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `status-badge ${category.className}`;
    badge.textContent = category.label;
    statusCell.append(badge);

    const actionCell = document.createElement('td');
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-row-delete';
    deleteBtn.textContent = 'حذف';
    deleteBtn.setAttribute('aria-label', `حذف الطالب ${student.name} رقم ${student.id}`);
    deleteBtn.addEventListener('click', () => removeStudent(student.id));
    actionCell.append(deleteBtn);

    tr.append(idCell, nameCell, avgCell, statusCell, actionCell);
    fragment.append(tr);
  }

  allStudentsBody.append(fragment);
}

function renderResults(analysis) {
  const { upgradedDetails, totalUpgraded, beforeAverage, upgradedAverage } = analysis;
  const hasStruggling = upgradedDetails.length > 0;

  totalStudentsEl.textContent = String(students.length);
  strugglingCountEl.textContent = String(upgradedDetails.length);
  beforeAverageEl.textContent = formatNumber(beforeAverage);
  afterAverageEl.textContent = formatNumber(upgradedAverage);

  pipeFilterCountEl.textContent = formatStudentCount(upgradedDetails.length);
  pipeTotalSumEl.textContent = formatNumber(totalUpgraded);
  strugglingTableBadgeEl.textContent = `${upgradedDetails.length} متعثر`;

  guardCardEl.classList.toggle('pipe-card--guard-triggered', !hasStruggling);
  guardStatusTextEl.textContent = hasStruggling
    ? `length = ${upgradedDetails.length} — قسمة آمنة`
    : 'length = 0 — تم منع القسمة على صفر';

  afterAverageNoteEl.textContent = hasStruggling
    ? `مجموع الدرجات المعدلة (${formatNumber(totalUpgraded)}) ÷ ${upgradedDetails.length} مع تقييد السقف عند 50.`
    : 'لا يوجد طلاب متعثرون حالياً، لذا أرجع درع الحماية القيمة 0.';

  strugglingWrapper.hidden = !hasStruggling;
  strugglingEmpty.hidden = hasStruggling;

  strugglingBody.replaceChildren();
  if (!hasStruggling) return;

  const fragment = document.createDocumentFragment();
  for (const item of upgradedDetails) {
    const tr = document.createElement('tr');

    const idCell = document.createElement('th');
    idCell.scope = 'row';
    idCell.textContent = String(item.id);

    const nameCell = document.createElement('td');
    nameCell.textContent = item.name;

    const originalCell = document.createElement('td');
    originalCell.textContent = formatNumber(item.originalAverage);

    const graceCell = document.createElement('td');
    const bonusPill = document.createElement('span');
    bonusPill.className = 'bonus-pill';
    bonusPill.textContent = item.wasCapped
      ? `+${formatNumber(item.addedGrace)} (سقف 50)`
      : `+${formatNumber(item.addedGrace)}`;
    graceCell.append(bonusPill);

    const newCell = document.createElement('td');
    const newValSpan = document.createElement('span');
    newValSpan.className = 'new-grade-value';
    newValSpan.textContent = formatNumber(item.newAverage);
    newCell.append(newValSpan);

    if (item.wasCapped) {
      const capSpan = document.createElement('span');
      capSpan.className = 'cap-note';
      capSpan.textContent = 'الحد الأقصى';
      newCell.append(capSpan);
    }

    tr.append(idCell, nameCell, originalCell, graceCell, newCell);
    fragment.append(tr);
  }

  strugglingBody.append(fragment);
}

function renderApp() {
  updateSidebarCounts();
  renderAllStudentsTable();
  const analysis = analyzeStrugglingStudents(students);
  renderResults(analysis);
}

function removeStudent(studentId) {
  students = students.filter((s) => s.id !== studentId);
  validateIdField();
  renderApp();
  announceStatus(`تم حذف الطالب رقم ${studentId}.`);
}

// Validation and ARIA sync
function linkError(el, shown) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

function validateNameField() {
  const raw = nameInput.value.trim();
  nameInput.setCustomValidity('');

  if (!raw) {
    const msg = 'يرجى إدخال اسم الطالب.';
    nameInput.setCustomValidity(msg);
    nameErrorText.textContent = msg;
    return false;
  }

  if (raw.length < 2) {
    const msg = 'يجب أن يتكون اسم الطالب من حرفين على الأقل.';
    nameInput.setCustomValidity(msg);
    nameErrorText.textContent = msg;
    return false;
  }

  return true;
}

function validateIdField() {
  const raw = idInput.value.trim();
  idInput.setCustomValidity('');

  if (!raw) {
    const msg = 'يرجى إدخال رقم الطالب.';
    idInput.setCustomValidity(msg);
    idErrorText.textContent = msg;
    return false;
  }

  if (!/^[1-9][0-9]*$/.test(raw)) {
    const msg = 'يجب أن يكون رقم الطالب رقماً صحيحاً موجباً أكبر من 0.';
    idInput.setCustomValidity(msg);
    idErrorText.textContent = msg;
    return false;
  }

  const parsedId = Number(raw);
  if (students.some((s) => s.id === parsedId)) {
    const msg = `رقم الطالب (${parsedId}) مسجل بالفعل في القائمة.`;
    idInput.setCustomValidity(msg);
    idErrorText.textContent = msg;
    return false;
  }

  return true;
}

function validateAverageField() {
  const raw = averageInput.value.trim();
  averageInput.setCustomValidity('');

  if (!raw) {
    const msg = 'يرجى إدخال متوسط الدرجات.';
    averageInput.setCustomValidity(msg);
    averageErrorText.textContent = msg;
    return false;
  }

  const value = Number(raw);
  if (Number.isNaN(value) || value < 0 || value > 100) {
    const msg = 'يجب أن يتراوح متوسط الدرجات بين 0 و 100.';
    averageInput.setCustomValidity(msg);
    averageErrorText.textContent = msg;
    return false;
  }

  return true;
}

function syncFieldState(el, { forceShow = false } = {}) {
  if (el === nameInput) validateNameField();
  if (el === idInput) validateIdField();
  if (el === averageInput) validateAverageField();

  const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
  const isValid = el.validity.valid;

  let showInvalid = false;
  if (supportsUserInvalid) {
    showInvalid = el.matches(':user-invalid') || (forceShow && !isValid);
  } else {
    showInvalid = (forceShow || (state.hasInteracted && state.hasBlurred)) && !isValid;
    el.classList.toggle('user-invalid-fallback', showInvalid);
    el.classList.toggle('user-valid-fallback', (state.hasInteracted && state.hasBlurred) && isValid);
  }

  if (forceShow && !isValid && supportsUserInvalid) {
    el.classList.add('user-invalid-fallback');
  } else if (isValid) {
    el.classList.remove('user-invalid-fallback');
  }

  if (showInvalid) {
    el.setAttribute('aria-invalid', 'true');
    linkError(el, true);
    flaggedFields.add(el);
  } else if (flaggedFields.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    linkError(el, false);
    flaggedFields.delete(el);
  }
}

function resetFormValidation() {
  [nameInput, idInput, averageInput].forEach((el) => {
    el.setCustomValidity('');
    dirtyState.delete(el);
    flaggedFields.delete(el);
    el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
    el.setAttribute('aria-invalid', 'false');
    linkError(el, false);
  });
}

[nameInput, idInput, averageInput].forEach((inputEl) => {
  inputEl.addEventListener('input', () => {
    const state = dirtyState.get(inputEl) || { hasInteracted: false, hasBlurred: false };
    state.hasInteracted = true;
    dirtyState.set(inputEl, state);
    syncFieldState(inputEl);
  });

  inputEl.addEventListener('blur', () => {
    const state = dirtyState.get(inputEl) || { hasInteracted: false, hasBlurred: false };
    state.hasBlurred = true;
    dirtyState.set(inputEl, state);
    if (state.hasInteracted || inputEl.value.trim() !== '') {
      state.hasInteracted = true;
      syncFieldState(inputEl);
    }
  });
});

sidebarButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeFilter = btn.dataset.filter || 'all';
    renderApp();
  });
});

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const isNameOk = validateNameField();
  const isIdOk = validateIdField();
  const isAvgOk = validateAverageField();

  if (!isNameOk || !isIdOk || !isAvgOk) {
    syncFieldState(nameInput, { forceShow: !isNameOk });
    syncFieldState(idInput, { forceShow: !isIdOk });
    syncFieldState(averageInput, { forceShow: !isAvgOk });

    const firstInvalid = !isNameOk ? nameInput : (!isIdOk ? idInput : averageInput);
    firstInvalid.focus();
    const errorMsg = firstInvalid === nameInput
      ? nameErrorText.textContent
      : (firstInvalid === idInput ? idErrorText.textContent : averageErrorText.textContent);
    announceStatus(`تعذر الإضافة: ${errorMsg}`);
    return;
  }

  const newStudent = {
    id: Number(idInput.value.trim()),
    name: nameInput.value.trim(),
    average: Number(averageInput.value.trim())
  };

  students.push(newStudent);
  form.reset();
  resetFormValidation();
  renderApp();

  nameInput.focus();
  announceStatus(`تمت إضافة الطالب ${newStudent.name} رقم ${newStudent.id} بمتوسط ${formatNumber(newStudent.average)}.`);
});

resetSampleBtn.addEventListener('click', () => {
  students = SAMPLE_STUDENTS.map((s) => ({ ...s }));
  activeFilter = 'all';
  form.reset();
  resetFormValidation();
  renderApp();
  announceStatus('تمت استعادة بيانات التدريب الأساسية (4 طلاب).');
});

clearAllBtn.addEventListener('click', () => {
  students = [];
  form.reset();
  resetFormValidation();
  renderApp();
  announceStatus('تم مسح جميع بيانات الطلاب.');
});

// Initial render
renderApp();
