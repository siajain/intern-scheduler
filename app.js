/* ============================================
   DEFAULT DATA (used only on first visit)
   ============================================ */
const DEFAULT_INTERNS = [
  {name:'Alba',level:'L1'},{name:'Alisson',level:'L1'},{name:'Ariana',level:'L1'},
  {name:'Chloe',level:'L1'},{name:'Claire',level:'L1'},{name:'Darwin',level:'L1'},
  {name:'Justus',level:'L1'},{name:'Lavender',level:'L1'},{name:'Liana',level:'L1'},
  {name:'Lola',level:'L1'},{name:'Melisa',level:'L1'},{name:'Sana',level:'L1'},
  {name:'Saudah',level:'L1'},{name:'Shirley',level:'L1'},{name:'Yizhen',level:'L1'},
  {name:'Aiken',level:'L2'},{name:'Bairo',level:'L2'},{name:'Cindy',level:'L2'},
  {name:'Curtis',level:'L2'},{name:'Emery',level:'L2'},{name:'Gaby',level:'L2'},
  {name:'Haley',level:'L2'},{name:'Helen',level:'L2'},{name:'Isaac',level:'L2'},
  {name:'Isabella',level:'L2'},{name:'Nathaniel',level:'L2'},{name:'Ruhami',level:'L2'},
  {name:'Stephanie',level:'L2'},{name:'Terry',level:'L2'},{name:'Zackery',level:'L2'},
  {name:'Clover',level:'L4'},{name:'Zoe',level:'L4'},
];
const DEFAULT_STATIONS = ['Ants','Butterflies','Eels','Extinctions','Geode','Giraffes','Jellyfish','Limb Homology','Macaws','Marine Mammals','Rays','Snakes','Strawberry DNA'];
const DEFAULT_EMOJIS = {'Ants':'🐜','Butterflies':'🦋','Eels':'🐟','Extinctions':'🦕','Geode':'💎','Giraffes':'🦒','Jellyfish':'🪼','Limb Homology':'🦴','Macaws':'🦜','Marine Mammals':'🐬','Rays':'🦈','Snakes':'🐍','Strawberry DNA':'🍓'};
const DEFAULT_RF = ['Ants','Butterflies','Macaws'];
const DEFAULT_COLORS = {l1:'#0891b2',l2:'#7c3aed',l3:'#db2777',l4:'#d97706'};

/* ============================================
   MUTABLE STATE
   ============================================ */
let interns, stations, stationEmojis, rainforestStations, levelColors;
let currentSchedule = null, currentRotationKeys = [], currentShifts = [], currentStationsForShift = {};
let undoStack = [], redoStack = [];

/* ============================================
   LOCAL STORAGE
   ============================================ */
const STORAGE_PREFIX = 'cis_sched_';
function lsGet(k) { try { const v = localStorage.getItem(STORAGE_PREFIX + k); return v ? JSON.parse(v) : null; } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(STORAGE_PREFIX + k, JSON.stringify(v)); } catch {} }

function loadSavedData() {
  interns = lsGet('interns') || JSON.parse(JSON.stringify(DEFAULT_INTERNS));
  stations = lsGet('stations') || [...DEFAULT_STATIONS];
  stationEmojis = lsGet('emojis') || { ...DEFAULT_EMOJIS };
  rainforestStations = new Set(lsGet('rf') || [...DEFAULT_RF]);
  levelColors = lsGet('colors') || { ...DEFAULT_COLORS };

  // One-time migration: add new interns if they don't exist yet
  const newInterns = [
    {name:'Sana',level:'L1'},
    {name:'Nathaniel',level:'L2'},{name:'Haley',level:'L2'},{name:'Helen',level:'L2'},{name:'Isaac',level:'L2'},
  ];
  let changed = false;
  for (const ni of newInterns) {
    if (!interns.some(i => i.name.toLowerCase() === ni.name.toLowerCase())) {
      interns.push(ni); changed = true;
    }
  }
  if (changed) { interns.sort((a, b) => a.name.localeCompare(b.name)); saveInterns(); }

  for (const [level, hex] of Object.entries(levelColors)) applyColor(level, hex);
  for (const [level, hex] of Object.entries(levelColors)) {
    const p = document.querySelector(`.level-color-picker[data-level="${level}"]`);
    if (p) p.value = hex;
  }
}
function saveInterns() { lsSet('interns', interns); }
function saveStations() { lsSet('stations', stations); lsSet('emojis', stationEmojis); lsSet('rf', [...rainforestStations]); }
function saveColors() { lsSet('colors', levelColors); }

function applyColor(level, hex) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  document.documentElement.style.setProperty(`--${level}`, hex);
  document.documentElement.style.setProperty(`--${level}-bg`, `rgba(${r},${g},${b},.08)`);
  document.documentElement.style.setProperty(`--${level}-border`, `rgba(${r},${g},${b},.25)`);
}

/* ============================================
   UNDO / REDO
   ============================================ */
function cloneSchedule(s) { if (!s) return null; const c = {}; for (const k of Object.keys(s)) { c[k] = {}; for (const st of Object.keys(s[k])) c[k][st] = s[k][st].map(i => ({ ...i })); } return c; }
function cloneState() { return { schedule: cloneSchedule(currentSchedule), stationsForShift: JSON.parse(JSON.stringify(currentStationsForShift)) }; }
function saveUndoState() { undoStack.push(cloneState()); redoStack = []; updateUndoRedoButtons(); }
function undo() { if (!undoStack.length || !currentSchedule) return; redoStack.push(cloneState()); const s = undoStack.pop(); currentSchedule = s.schedule; currentStationsForShift = s.stationsForShift; syncAllCheckboxes(); renderScheduleTable(); renderViolations(); updateUndoRedoButtons(); showToast('Change undone!'); }
function redo() { if (!redoStack.length) return; undoStack.push(cloneState()); const s = redoStack.pop(); currentSchedule = s.schedule; currentStationsForShift = s.stationsForShift; syncAllCheckboxes(); renderScheduleTable(); renderViolations(); updateUndoRedoButtons(); showToast('Change redone!'); }
function updateUndoRedoButtons() { const u = document.getElementById('undo-btn'), r = document.getElementById('redo-btn'); if (u) u.disabled = !undoStack.length; if (r) r.disabled = !redoStack.length; }

/* ============================================
   HELPERS
   ============================================ */
const $ = id => document.getElementById(id);
function shuffle(arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function stationDisplay(name) { return name + (stationEmojis[name] ? ' ' + stationEmojis[name] : ''); }
function formatRotKey(key) { return `${key.startsWith('am') ? 'AM' : 'PM'} Rot ${key.endsWith('Rot1') ? '1' : '2'}`; }
function getPairs(asg) { const p = new Set(); for (const st of Object.keys(asg)) { const g = asg[st]; for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) p.add([g[i].name, g[j].name].sort().join('|')); } return p; }
function stationSortOrder(name) { return (rainforestStations.has(name) ? '0_' : '1_') + name; }
function showMessage(text, type = 'error') { $('message-area').innerHTML = `<div class="message ${type}">${text}</div>`; }
function clearMessage() { $('message-area').innerHTML = ''; }

/* ============================================
   TOAST
   ============================================ */
function showToast(msg) {
  const old = document.querySelector('.toast'); if (old) old.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 1600);
}

/* ============================================
   RENDER INTERNS
   ============================================ */
function createInternRow(intern) {
  const row = document.createElement('div');
  row.className = `intern-row ${intern.level.toLowerCase()}`;
  row.dataset.name = intern.name;

  const nameCell = document.createElement('span');
  nameCell.className = 'intern-name-cell';
  nameCell.textContent = intern.name;
  nameCell.setAttribute('data-editable', 'true');
  attachRename(nameCell, intern.name, 'intern');
  row.appendChild(nameCell);

  const amLabel = document.createElement('label');
  amLabel.className = `shift-check ${intern.level.toLowerCase()}`;
  amLabel.innerHTML = `<input type="checkbox" data-name="${intern.name}" data-level="${intern.level}" data-shift="AM" checked><span class="custom-check"></span>`;
  row.appendChild(amLabel);

  const pmLabel = document.createElement('label');
  pmLabel.className = `shift-check ${intern.level.toLowerCase()}`;
  pmLabel.innerHTML = `<input type="checkbox" data-name="${intern.name}" data-level="${intern.level}" data-shift="PM" checked><span class="custom-check"></span>`;
  row.appendChild(pmLabel);

  const del = document.createElement('button');
  del.className = 'btn-delete-inline'; del.title = `Remove ${intern.name}`; del.textContent = '×';
  del.addEventListener('click', () => removeIntern(intern.name));
  row.appendChild(del);
  return row;
}

function renderInterns() {
  ['L1','L2','L3','L4'].forEach(level => {
    const c = $(`${level.toLowerCase()}-interns`); c.innerHTML = '';
    interns.filter(i => i.level === level).forEach(i => c.appendChild(createInternRow(i)));
  });
}

/* ============================================
   RENDER STATIONS
   ============================================ */
function createStationRow(name) {
  const row = document.createElement('div');
  row.className = 'station-row'; row.dataset.station = name;
  const isRf = rainforestStations.has(name);

  const nameCell = document.createElement('span');
  nameCell.className = 'station-name-cell';
  nameCell.innerHTML = `${stationDisplay(name)}${isRf ? ' <span class="rf-indicator">🌿</span>' : ''}`;
  nameCell.setAttribute('data-editable', 'true');
  attachRename(nameCell, name, 'station');
  row.appendChild(nameCell);

  const amLabel = document.createElement('label');
  amLabel.className = 'shift-check';
  amLabel.innerHTML = `<input type="checkbox" data-station="${name}" data-shift="AM" checked><span class="custom-check"></span>`;
  row.appendChild(amLabel);

  const pmLabel = document.createElement('label');
  pmLabel.className = 'shift-check';
  pmLabel.innerHTML = `<input type="checkbox" data-station="${name}" data-shift="PM" checked><span class="custom-check"></span>`;
  row.appendChild(pmLabel);

  const del = document.createElement('button');
  del.className = 'btn-delete-inline'; del.title = `Remove ${name}`; del.textContent = '×';
  del.addEventListener('click', () => removeStation(name));
  row.appendChild(del);
  return row;
}
function renderStations() { const c = $('station-list'); c.innerHTML = ''; stations.forEach(n => c.appendChild(createStationRow(n))); }

/* ============================================
   INLINE RENAME
   ============================================ */
function attachRename(el, currentName, type) {
  el.addEventListener('dblclick', e => {
    e.stopPropagation();
    const input = document.createElement('input');
    input.type = 'text'; input.value = currentName; input.className = 'inline-edit-input';
    el.textContent = ''; el.appendChild(input);
    input.focus(); input.select();
    let done = false;
    const commit = () => {
      if (done) return; done = true;
      const nv = input.value.trim();
      if (nv && nv !== currentName) {
        const ok = type === 'intern' ? handleInternRename(currentName, nv) : handleStationRename(currentName, nv);
        if (!ok) { el.textContent = currentName; return; }
      }
      renderInterns(); renderStations();
      ['L1','L2','L3','L4'].forEach(updateGroupToggle);
      updateGlobalSelectAll(); updateStationSelectAll();
    };
    input.addEventListener('blur', commit);
    input.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); commit(); } if (ev.key === 'Escape') { done = true; el.textContent = currentName; } });
  });
}

function handleInternRename(oldN, newN) {
  if (interns.some(i => i.name.toLowerCase() === newN.toLowerCase() && i.name !== oldN)) { showToast(`"${newN}" already exists!`); return false; }
  const intern = interns.find(i => i.name === oldN); if (!intern) return false;
  intern.name = newN; saveInterns();
  if (currentSchedule) { for (const rk of currentRotationKeys) { if (!currentSchedule[rk]) continue; for (const st of Object.keys(currentSchedule[rk])) for (const i of currentSchedule[rk][st]) if (i.name === oldN) i.name = newN; } renderScheduleTable(); renderViolations(); }
  showToast(`Renamed "${oldN}" → "${newN}"!`); return true;
}

function handleStationRename(oldN, newN) {
  if (stations.some(s => s.toLowerCase() === newN.toLowerCase() && s !== oldN)) { showToast(`"${newN}" already exists!`); return false; }
  const idx = stations.indexOf(oldN); if (idx === -1) return false;
  stations[idx] = newN; stations.sort((a, b) => a.localeCompare(b));
  if (stationEmojis[oldN]) { stationEmojis[newN] = stationEmojis[oldN]; delete stationEmojis[oldN]; }
  if (rainforestStations.has(oldN)) { rainforestStations.delete(oldN); rainforestStations.add(newN); }
  saveStations();
  if (currentSchedule) {
    for (const rk of currentRotationKeys) { if (currentSchedule[rk] && currentSchedule[rk][oldN]) { currentSchedule[rk][newN] = currentSchedule[rk][oldN]; delete currentSchedule[rk][oldN]; } }
    for (const sh of currentShifts) { const arr = currentStationsForShift[sh]; if (arr) { const si = arr.indexOf(oldN); if (si !== -1) arr[si] = newN; } }
    renderScheduleTable(); renderViolations();
  }
  showToast(`Renamed "${oldN}" → "${newN}"!`); return true;
}

/* ============================================
   CRUD — INTERNS
   ============================================ */
function addIntern(name, level) {
  name = name.trim(); if (!name) return;
  if (interns.some(i => i.name.toLowerCase() === name.toLowerCase())) { showMessage(`"${name}" already exists.`); return; }
  interns.push({ name, level }); interns.sort((a, b) => a.name.localeCompare(b.name)); saveInterns();
  renderInterns(); clearScheduleState(); updateGroupToggle(level); updateGlobalSelectAll(); showToast(`${name} was added!`);
}
function removeIntern(name) {
  interns = interns.filter(i => i.name !== name); saveInterns();
  renderInterns(); clearScheduleState(); updateGlobalSelectAll(); ['L1','L2','L3','L4'].forEach(updateGroupToggle); showToast(`${name} was removed!`);
}

/* ============================================
   CRUD — STATIONS
   ============================================ */
function addStation(name, emoji, isRf) {
  name = name.trim(); if (!name) return;
  if (stations.some(s => s.toLowerCase() === name.toLowerCase())) { showMessage(`"${name}" already exists.`); return; }
  stations.push(name); stations.sort((a, b) => a.localeCompare(b));
  if (emoji && emoji.trim()) stationEmojis[name] = emoji.trim();
  if (isRf) rainforestStations.add(name);
  saveStations(); renderStations(); clearScheduleState(); updateStationSelectAll(); showToast(`${name} was added!`);
}
function removeStation(name) {
  stations = stations.filter(s => s !== name); delete stationEmojis[name]; rainforestStations.delete(name); saveStations();
  renderStations(); clearScheduleState(); updateStationSelectAll(); showToast(`${name} was removed!`);
}

/* ============================================
   SELECTION QUERIES
   ============================================ */
function getSelectedInternsForShift(shift) { return [...document.querySelectorAll(`#interns-panel input[data-shift="${shift}"]:checked`)].map(cb => ({ name: cb.dataset.name, level: cb.dataset.level })); }
function getSelectedStationsForShift(shift) { return [...document.querySelectorAll(`#station-list input[data-shift="${shift}"]:checked`)].map(cb => cb.dataset.station); }
function getSelectedShifts() { const s = []; if ($('shift-am').checked) s.push('AM'); if ($('shift-pm').checked) s.push('PM'); return s; }

/* ============================================
   ALGORITHM — True round-robin level mixing
   ============================================ */
function levelMixedShuffle(internList) {
  const byLevel = {};
  internList.forEach(i => { if (!byLevel[i.level]) byLevel[i.level] = []; byLevel[i.level].push(i); });
  for (const l of Object.keys(byLevel)) byLevel[l] = shuffle(byLevel[l]);
  const keys = shuffle(Object.keys(byLevel));
  const result = [];
  while (result.length < internList.length) {
    let added = false;
    for (let k = keys.length - 1; k >= 0; k--) {
      if (byLevel[keys[k]].length > 0) { result.push(byLevel[keys[k]].shift()); added = true; }
      else keys.splice(k, 1);
    }
    if (!added) break;
  }
  return result;
}

/* ============================================
   ALGORITHM — Assign with Extinctions priority + L4-L1 fix
   ============================================ */
function assignWithPriority(internList, stationList) {
  const N = internList.length, M = stationList.length;
  if (M === 0 || N === 0) return {};
  const base = Math.floor(N / M), remainder = N % M;
  const mixed = levelMixedShuffle(internList);

  let stationOrder;
  if (remainder > 0 && stationList.includes('Extinctions')) {
    stationOrder = ['Extinctions', ...shuffle(stationList.filter(s => s !== 'Extinctions'))];
  } else { stationOrder = shuffle([...stationList]); }

  const assignment = {};
  let idx = 0;
  for (let i = 0; i < M; i++) {
    const count = i < remainder ? base + 1 : base;
    assignment[stationOrder[i]] = mixed.slice(idx, idx + count);
    idx += count;
  }
  ensureL4WithL1(assignment);
  return assignment;
}

function ensureL4WithL1(assignment) {
  const stns = Object.keys(assignment);
  for (const st of stns) {
    const group = assignment[st];
    const hasL4 = group.some(i => i.level === 'L4');
    const hasL1 = group.some(i => i.level === 'L1');
    if (hasL4 && !hasL1) {
      for (const other of stns) {
        if (other === st) continue;
        const og = assignment[other];
        if (og.some(i => i.level === 'L1') && !og.some(i => i.level === 'L4')) {
          const l1i = og.findIndex(i => i.level === 'L1');
          const nonL4i = group.findIndex(i => i.level !== 'L4');
          if (l1i !== -1 && nonL4i !== -1) { [og[l1i], group[nonL4i]] = [group[nonL4i], og[l1i]]; break; }
        }
      }
    }
  }
}

/* ============================================
   ALGORITHM — Weighted scoring
   ============================================ */
function scoreCandidate(candidate, prevRot, shiftRot1, history) {
  let score = 0;
  if (prevRot) {
    for (const st of Object.keys(candidate)) {
      if (prevRot[st]) { const prev = new Set(prevRot[st].map(i => i.name)); for (const i of candidate[st]) if (prev.has(i.name)) score -= 1000; }
    }
    const prevRf = new Set();
    for (const s of Object.keys(prevRot)) if (rainforestStations.has(s)) prevRot[s].forEach(i => prevRf.add(i.name));
    for (const s of Object.keys(candidate)) if (rainforestStations.has(s)) for (const i of candidate[s]) if (prevRf.has(i.name)) score -= 1000;
  }
  for (const st of Object.keys(candidate)) { if (candidate[st].some(i => i.level === 'L4') && !candidate[st].some(i => i.level === 'L1')) score -= 500; }
  if (history) { for (const st of Object.keys(candidate)) for (const i of candidate[st]) if (history[i.name] && history[i.name].has(st)) score -= 50; }
  if (shiftRot1) { const r1p = getPairs(shiftRot1), cp = getPairs(candidate); for (const p of cp) if (r1p.has(p)) score -= 10; }
  return score;
}

function updateHistory(asg, history) { for (const st of Object.keys(asg)) for (const i of asg[st]) { if (!history[i.name]) history[i.name] = new Set(); history[i.name].add(st); } }

function generateConstrainedRotation(internList, stationList, prevRot, shiftRot1, history, maxAtt = 200) {
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < maxAtt; i++) {
    const c = assignWithPriority(internList, stationList);
    const s = scoreCandidate(c, prevRot, shiftRot1, history);
    if (s === 0) return { assignment: c, constraintsMet: true };
    if (s > bestScore) { bestScore = s; best = c; }
  }
  return { assignment: best || assignWithPriority(internList, stationList), constraintsMet: bestScore === 0 };
}

/* ============================================
   ALGORITHM — Multi-attempt full schedule
   ============================================ */
function generateScheduleAttempt(shifts, stationsMap) {
  const warnings = [], schedule = {}, history = {};
  let prevRot = null;
  for (const shift of shifts) {
    const si = getSelectedInternsForShift(shift), ss = stationsMap[shift];
    let rot1;
    if (prevRot) { const r = generateConstrainedRotation(si, ss, prevRot, null, history); if (!r.constraintsMet) warnings.push(`Shift boundary before ${shift}.`); rot1 = r.assignment; }
    else rot1 = assignWithPriority(si, ss);
    updateHistory(rot1, history); schedule[`${shift.toLowerCase()}Rot1`] = rot1;
    const r2 = generateConstrainedRotation(si, ss, rot1, rot1, history);
    if (!r2.constraintsMet) warnings.push(`Constraints for ${shift}.`);
    updateHistory(r2.assignment, history); schedule[`${shift.toLowerCase()}Rot2`] = r2.assignment;
    prevRot = r2.assignment;
  }
  return { schedule, warnings };
}

function countScheduleViolations(schedule, rotKeys) {
  let count = 0;
  for (let i = 1; i < rotKeys.length; i++) {
    const prev = schedule[rotKeys[i - 1]], curr = schedule[rotKeys[i]];
    for (const st of Object.keys(curr)) {
      if (prev[st]) { const pn = new Set(prev[st].map(x => x.name)); for (const intern of curr[st]) if (pn.has(intern.name)) count += 10; }
    }
    const prevRf = new Set();
    for (const s of Object.keys(prev)) if (rainforestStations.has(s)) prev[s].forEach(x => prevRf.add(x.name));
    for (const s of Object.keys(curr)) if (rainforestStations.has(s)) for (const intern of curr[s]) if (prevRf.has(intern.name)) count += 10;
  }
  const im = {};
  for (const rk of rotKeys) for (const st of Object.keys(schedule[rk])) for (const intern of schedule[rk][st]) { if (!im[intern.name]) im[intern.name] = new Set(); if (im[intern.name].has(st)) count++; im[intern.name].add(st); }
  for (const rk of rotKeys) for (const st of Object.keys(schedule[rk])) { const g = schedule[rk][st]; if (g.some(i => i.level === 'L4') && !g.some(i => i.level === 'L1')) count += 5; }
  return count;
}

function generateSchedule() {
  const shifts = getSelectedShifts();
  const rotKeys = [], stationsMap = {};
  for (const shift of shifts) { stationsMap[shift] = getSelectedStationsForShift(shift); rotKeys.push(`${shift.toLowerCase()}Rot1`, `${shift.toLowerCase()}Rot2`); }

  let bestSchedule = null, bestWarnings = [], bestViolations = Infinity;
  for (let attempt = 0; attempt < 12; attempt++) {
    const { schedule, warnings } = generateScheduleAttempt(shifts, stationsMap);
    const v = countScheduleViolations(schedule, rotKeys);
    if (v < bestViolations) { bestViolations = v; bestSchedule = schedule; bestWarnings = warnings; }
    if (v === 0) break;
  }

  undoStack = []; redoStack = [];
  currentSchedule = bestSchedule;
  currentShifts = shifts;
  currentRotationKeys = rotKeys;
  currentStationsForShift = stationsMap;
  return { schedule: bestSchedule, warnings: bestWarnings };
}

/* ============================================
   RENDER SCHEDULE TABLE
   ============================================ */
function renderScheduleTable() {
  if (!currentSchedule) return;
  const $h = $('schedule-head'), $b = $('schedule-body');
  $h.innerHTML = ''; $b.innerHTML = '';

  const allStations = new Set();
  for (const sh of currentShifts) (currentStationsForShift[sh] || []).forEach(s => allStations.add(s));
  const sorted = [...allStations].sort((a, b) => stationSortOrder(a).localeCompare(stationSortOrder(b)));

  const hr = document.createElement('tr');
  const corner = document.createElement('th'); corner.className = 'rot-label-th'; hr.appendChild(corner);
  for (const station of sorted) {
    const th = document.createElement('th'); th.className = 'station-col-th';
    const isRf = rainforestStations.has(station);
    const nd = document.createElement('div'); nd.className = `station-col-name${isRf ? ' rainforest' : ''}`;
    nd.innerHTML = `${stationDisplay(station)}${isRf ? ' <span class="rf-tag">RF</span>' : ''}`;
    th.appendChild(nd);
    const del = document.createElement('button'); del.className = 'btn-delete-station-col'; del.title = `Remove ${station}`; del.textContent = '×';
    del.addEventListener('click', () => handleStationDeleteFromSchedule(station));
    th.appendChild(del);
    hr.appendChild(th);
  }
  $h.appendChild(hr);

  for (const rotKey of currentRotationKeys) {
    const shift = rotKey.startsWith('am') ? 'AM' : 'PM';
    const tr = document.createElement('tr');
    const ltd = document.createElement('td'); ltd.className = 'rot-label-td'; ltd.textContent = formatRotKey(rotKey); tr.appendChild(ltd);
    for (const station of sorted) {
      const td = document.createElement('td');
      const ss = currentStationsForShift[shift] || [];
      if (!ss.includes(station)) { td.innerHTML = '<span class="inactive-cell">—</span>'; }
      else {
        const cell = document.createElement('div'); cell.className = 'cell-interns'; cell.dataset.rotKey = rotKey; cell.dataset.station = station;
        const list = (currentSchedule[rotKey] && currentSchedule[rotKey][station]) || [];
        list.forEach(intern => {
          const chip = document.createElement('span');
          chip.className = `intern-chip ${intern.level.toLowerCase()}`; chip.draggable = true;
          chip.dataset.rotKey = rotKey; chip.dataset.station = station; chip.dataset.internName = intern.name; chip.dataset.internLevel = intern.level;
          const ns = document.createElement('span'); ns.textContent = intern.name; chip.appendChild(ns);
          const db = document.createElement('span'); db.className = 'chip-delete'; db.textContent = '×'; db.title = `Remove ${intern.name}`;
          db.addEventListener('click', e => { e.stopPropagation(); handleChipDelete(rotKey, station, intern.name); });
          chip.appendChild(db);
          chip.addEventListener('dragstart', handleDragStart); chip.addEventListener('dragend', handleDragEnd);
          cell.appendChild(chip);
        });
        cell.addEventListener('dragover', handleDragOver); cell.addEventListener('dragleave', handleDragLeave); cell.addEventListener('drop', handleDrop);
        td.appendChild(cell);
      }
      tr.appendChild(td);
    }
    $b.appendChild(tr);
  }
  $('schedule-section').style.display = '';
  updateUndoRedoButtons();
}

/* ============================================
   CHIP DELETE
   ============================================ */
function handleChipDelete(rotKey, station, internName) {
  const rot = currentSchedule[rotKey]; if (!rot || !rot[station]) return;
  if (rot[station].findIndex(i => i.name === internName) === -1) return;
  saveUndoState();
  const shift = rotKey.startsWith('am') ? 'AM' : 'PM';
  const rk1 = `${shift.toLowerCase()}Rot1`, rk2 = `${shift.toLowerCase()}Rot2`;
  for (const rk of [rk1, rk2]) { if (!currentSchedule[rk]) continue; for (const st of Object.keys(currentSchedule[rk])) currentSchedule[rk][st] = currentSchedule[rk][st].filter(i => i.name !== internName); }
  const cb = document.querySelector(`#interns-panel input[data-name="${internName}"][data-shift="${shift}"]`);
  if (cb) cb.checked = false;
  ['L1','L2','L3','L4'].forEach(updateGroupToggle); updateGlobalSelectAll();
  renderScheduleTable(); renderViolations(); showToast(`${internName} removed from ${shift}!`);
}

/* ============================================
   STATION DELETE FROM SCHEDULE
   ============================================ */
function handleStationDeleteFromSchedule(station) {
  saveUndoState();
  for (const rk of currentRotationKeys) if (currentSchedule[rk] && currentSchedule[rk][station]) delete currentSchedule[rk][station];
  for (const sh of currentShifts) if (currentStationsForShift[sh]) currentStationsForShift[sh] = currentStationsForShift[sh].filter(s => s !== station);
  document.querySelectorAll(`#station-list input[data-station="${station}"]`).forEach(cb => { cb.checked = false; });
  renderScheduleTable(); renderViolations(); updateStationSelectAll();
  showToast(`${station} removed from schedule!`);
}

/* ============================================
   SYNC CHECKBOXES
   ============================================ */
function syncAllCheckboxes() {
  if (!currentSchedule) return;
  for (const shift of currentShifts) {
    const rk1 = `${shift.toLowerCase()}Rot1`, rk2 = `${shift.toLowerCase()}Rot2`;
    const names = new Set();
    for (const rk of [rk1, rk2]) { if (!currentSchedule[rk]) continue; for (const st of Object.keys(currentSchedule[rk])) for (const i of currentSchedule[rk][st]) names.add(i.name); }
    document.querySelectorAll(`#interns-panel input[data-shift="${shift}"]`).forEach(cb => { cb.checked = names.has(cb.dataset.name); });
    const ss = new Set(currentStationsForShift[shift] || []);
    document.querySelectorAll(`#station-list input[data-shift="${shift}"]`).forEach(cb => { cb.checked = ss.has(cb.dataset.station); });
  }
  ['L1','L2','L3','L4'].forEach(updateGroupToggle); updateGlobalSelectAll(); updateStationSelectAll();
}

/* ============================================
   DRAG & DROP
   ============================================ */
let dragData = null;
function handleDragStart(e) { dragData = { rotKey: e.target.dataset.rotKey, station: e.target.dataset.station, internName: e.target.dataset.internName, internLevel: e.target.dataset.internLevel }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); requestAnimationFrame(() => e.target.classList.add('dragging')); }
function handleDragEnd(e) { e.target.classList.remove('dragging'); document.querySelectorAll('.cell-interns.drag-over').forEach(el => el.classList.remove('drag-over')); dragData = null; }
function handleDragOver(e) { if (!dragData) return; if (e.currentTarget.dataset.rotKey !== dragData.rotKey) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; e.currentTarget.classList.add('drag-over'); }
function handleDragLeave(e) { e.currentTarget.classList.remove('drag-over'); }
function handleDrop(e) {
  e.preventDefault(); const cell = e.currentTarget; cell.classList.remove('drag-over'); if (!dragData) return;
  const { rotKey, station: src, internName } = dragData; const tgt = cell.dataset.station;
  if (rotKey !== cell.dataset.rotKey || src === tgt) return;
  const rot = currentSchedule[rotKey]; const srcArr = rot[src]; const idx = srcArr.findIndex(i => i.name === internName); if (idx === -1) return;
  saveUndoState(); const [intern] = srcArr.splice(idx, 1); rot[tgt].push(intern);
  renderScheduleTable(); renderViolations(); showToast(`${internName} moved to ${tgt}!`); dragData = null;
}

/* ============================================
   VIOLATIONS
   ============================================ */
function findViolations() {
  if (!currentSchedule) return [];
  const v = [];
  for (const rk of currentRotationKeys) for (const st of Object.keys(currentSchedule[rk])) { const c = currentSchedule[rk][st].length; if (c < 2) v.push(`${st} in ${formatRotKey(rk)} has ${c} intern(s).`); if (c > 3) v.push(`${st} in ${formatRotKey(rk)} has ${c} interns.`); }
  const ism = {};
  for (const rk of currentRotationKeys) for (const st of Object.keys(currentSchedule[rk])) for (const i of currentSchedule[rk][st]) { if (!ism[i.name]) ism[i.name] = {}; if (!ism[i.name][st]) ism[i.name][st] = []; ism[i.name][st].push(rk); }
  for (const [name, sm] of Object.entries(ism)) for (const [st, rks] of Object.entries(sm)) {
    if (rks.length > 1) { let bb = false; for (let i = 0; i < rks.length - 1; i++) { const a = currentRotationKeys.indexOf(rks[i]), b = currentRotationKeys.indexOf(rks[i + 1]); if (Math.abs(a - b) === 1) bb = true; } v.push(`${name} at ${st} in ${rks.map(formatRotKey).join(' & ')}${bb ? ' (back-to-back!)' : ''}.`); }
  }
  for (let i = 1; i < currentRotationKeys.length; i++) {
    const pk = currentRotationKeys[i - 1], ck = currentRotationKeys[i];
    const prf = new Set();
    for (const s of Object.keys(currentSchedule[pk])) if (rainforestStations.has(s)) currentSchedule[pk][s].forEach(x => prf.add(x.name));
    for (const s of Object.keys(currentSchedule[ck])) if (rainforestStations.has(s)) for (const x of currentSchedule[ck][s]) if (prf.has(x.name)) v.push(`${x.name} at RF in ${formatRotKey(pk)} & ${formatRotKey(ck)} (back-to-back).`);
  }
  for (const rk of currentRotationKeys) for (const st of Object.keys(currentSchedule[rk])) { const g = currentSchedule[rk][st]; if (g.some(i => i.level === 'L4') && !g.some(i => i.level === 'L1')) { const l4n = g.filter(i => i.level === 'L4').map(i => i.name).join(', '); v.push(`${l4n} (L4) at ${st} in ${formatRotKey(rk)} without an L1 partner.`); } }
  for (const sh of currentShifts) { const r1k = `${sh.toLowerCase()}Rot1`, r2k = `${sh.toLowerCase()}Rot2`; if (!currentSchedule[r1k] || !currentSchedule[r2k]) continue; const r1p = getPairs(currentSchedule[r1k]), r2p = getPairs(currentSchedule[r2k]); for (const p of r2p) if (r1p.has(p)) { const [a, b] = p.split('|'); v.push(`${a} & ${b} paired in both rotations of ${sh}.`); } }
  return v;
}
function renderViolations() { const v = findViolations(); const p = $('violations-panel'), l = $('violations-list'); if (!v.length) { p.style.display = 'none'; return; } l.innerHTML = v.map(x => `<li>${x}</li>`).join(''); p.style.display = ''; }

/* ============================================
   VALIDATION
   ============================================ */
function validate() {
  const shifts = getSelectedShifts();
  if (!shifts.length) { showMessage('Select at least one shift.'); return false; }
  for (const sh of shifts) {
    const si = getSelectedInternsForShift(sh), ss = getSelectedStationsForShift(sh);
    if (!ss.length) { showMessage(`No stations for ${sh}.`); return false; }
    if (!si.length) { showMessage(`No interns for ${sh}.`); return false; }
    if (si.length < ss.length * 2) { showMessage(`Not enough interns for ${sh}. Need ≥${ss.length * 2}, have ${si.length}.`); return false; }
    if (si.length > ss.length * 3) { showMessage(`Too many interns for ${sh}. Max ${ss.length * 3}, have ${si.length}.`); return false; }
  }
  return true;
}

/* ============================================
   SELECT-ALL LOGIC
   ============================================ */
function updateGlobalSelectAll() { const b = document.querySelectorAll('#interns-panel input[data-shift]'); $('select-all-interns').checked = b.length > 0 && [...b].every(cb => cb.checked); }
function updateGroupToggle(level) { const cid = `${level.toLowerCase()}-interns`; const b = document.querySelectorAll(`#${cid} input[type="checkbox"]`); const t = document.querySelector(`.group-select-all input[data-group="${level}"]`); if (t) t.checked = b.length > 0 && [...b].every(cb => cb.checked); }
function updateStationSelectAll() { const b = document.querySelectorAll('#station-list input[data-shift]'); $('select-all-stations').checked = b.length > 0 && [...b].every(cb => cb.checked); }

function setupSelectAll() {
  $('select-all-interns').addEventListener('change', function () {
    document.querySelectorAll('#interns-panel input[data-shift]').forEach(cb => { cb.checked = this.checked; });
    document.querySelectorAll('.group-select-all input[data-group]').forEach(t => { t.checked = this.checked; });
  });
  $('select-all-stations').addEventListener('change', function () {
    document.querySelectorAll('#station-list input[data-shift]').forEach(cb => { cb.checked = this.checked; });
  });
  document.querySelectorAll('.group-select-all input[data-group]').forEach(toggle => {
    const level = toggle.dataset.group;
    toggle.addEventListener('change', () => {
      document.querySelectorAll(`#${level.toLowerCase()}-interns input[type="checkbox"]`).forEach(cb => { cb.checked = toggle.checked; });
      updateGlobalSelectAll();
    });
  });
  ['l1','l2','l3','l4'].forEach(l => { $(l + '-interns').addEventListener('change', () => { updateGroupToggle(l.toUpperCase()); updateGlobalSelectAll(); }); });
  $('station-list').addEventListener('change', () => updateStationSelectAll());
}

/* ============================================
   CRUD FORM SETUP
   ============================================ */
function setupCrudForms() {
  document.querySelectorAll('.add-inline[data-level]').forEach(form => {
    const level = form.dataset.level; const input = form.querySelector('.add-input'); const btn = form.querySelector('.btn-add-sm');
    const doAdd = () => { if (input.value.trim()) { addIntern(input.value, level); input.value = ''; } };
    btn.addEventListener('click', doAdd); input.addEventListener('keydown', e => { if (e.key === 'Enter') doAdd(); });
  });
  const ni = $('new-station-name'), ei = $('new-station-emoji'), rf = $('new-station-rf'), ab = $('add-station-btn');
  const doAddS = () => { if (ni.value.trim()) { addStation(ni.value, ei.value, rf.checked); ni.value = ''; ei.value = ''; rf.checked = false; } };
  ab.addEventListener('click', doAddS); ni.addEventListener('keydown', e => { if (e.key === 'Enter') doAddS(); });
}

/* ============================================
   COLOR PICKERS
   ============================================ */
function setupColorPickers() {
  document.querySelectorAll('.level-color-picker').forEach(picker => {
    picker.addEventListener('input', () => {
      const level = picker.dataset.level, hex = picker.value;
      levelColors[level] = hex;
      applyColor(level, hex);
      saveColors();
    });
  });
}

/* ============================================
   PDF DOWNLOAD — opens a clean printable page
   ============================================ */
function downloadSchedulePdf(filterShifts) {
  if (!currentSchedule) { showToast('Generate a schedule first!'); return; }
  const rotKeys = currentRotationKeys.filter(key => {
    const shift = key.startsWith('am') ? 'AM' : 'PM';
    return filterShifts.includes(shift);
  });
  if (!rotKeys.length) { showToast('No rotations for the selected shift(s).'); return; }

  // Collect active stations for these shifts
  const allStations = new Set();
  for (const sh of filterShifts) (currentStationsForShift[sh] || []).forEach(s => allStations.add(s));
  const sorted = [...allStations].sort((a, b) => stationSortOrder(a).localeCompare(stationSortOrder(b)));

  // Read current level colors
  const cs = getComputedStyle(document.documentElement);
  const l1c = cs.getPropertyValue('--l1').trim() || '#0891b2';
  const l2c = cs.getPropertyValue('--l2').trim() || '#7c3aed';
  const l3c = cs.getPropertyValue('--l3').trim() || '#db2777';
  const l4c = cs.getPropertyValue('--l4').trim() || '#d97706';
  const rfc = cs.getPropertyValue('--rainforest').trim() || '#059669';

  // Build header
  let thead = '<tr><th class="rot-hd"></th>';
  for (const station of sorted) {
    const isRf = rainforestStations.has(station);
    thead += `<th class="st-hd" style="${isRf ? 'color:' + rfc : ''}">${stationDisplay(station)}${isRf ? ' 🌿' : ''}</th>`;
  }
  thead += '</tr>';

  // Build body
  let tbody = '';
  for (const rotKey of rotKeys) {
    const shift = rotKey.startsWith('am') ? 'AM' : 'PM';
    tbody += `<tr><td class="rot-td">${formatRotKey(rotKey)}</td>`;
    for (const station of sorted) {
      const ss = currentStationsForShift[shift] || [];
      if (!ss.includes(station)) { tbody += '<td class="na">—</td>'; continue; }
      const list = (currentSchedule[rotKey] && currentSchedule[rotKey][station]) || [];
      if (!list.length) { tbody += '<td class="na">—</td>'; continue; }
      const names = list.map(i => {
        let c = l1c;
        if (i.level === 'L2') c = l2c;
        else if (i.level === 'L3') c = l3c;
        else if (i.level === 'L4') c = l4c;
        return `<span style="color:${c};font-weight:500">${i.name}</span>`;
      }).join(', ');
      tbody += `<td>${names}</td>`;
    }
    tbody += '</tr>';
  }

  const title = filterShifts.join(' & ') + ' Schedule';
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${title}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Inter',system-ui,sans-serif;margin:1.5rem;color:#1e293b}
  h1{font-size:1.25rem;font-weight:700;margin-bottom:.75rem;text-align:center}
  table{border-collapse:collapse;width:100%;font-size:.8rem}
  th,td{border:1px solid #e2e8f0;padding:.4rem .5rem;text-align:center}
  .rot-hd{background:#f1f5f9;width:90px;text-align:left}
  .st-hd{background:#f1f5f9;font-weight:700;font-size:.75rem;letter-spacing:.03em}
  .rot-td{font-weight:700;background:#f8fafc;text-align:left;text-transform:uppercase;letter-spacing:.04em;font-size:.72rem;color:#64748b;white-space:nowrap}
  .na{color:#94a3b8}
  .footer{text-align:center;margin-top:.75rem;font-size:.7rem;color:#94a3b8;font-style:italic}
  @media print{body{margin:.75rem}h1{font-size:1.1rem;margin-bottom:.5rem}table{font-size:.72rem}th,td{padding:.3rem .4rem}}
</style></head><body>
<h1>📋 ${title} — CiS Public Floor Work</h1>
<table><thead>${thead}</thead><tbody>${tbody}</tbody></table>
<p class="footer">Created by Sia Jain</p>
<script>window.onload=function(){window.print()}</script>
</body></html>`;

  const win = window.open('', '_blank');
  if (!win) { showToast('Pop-up blocked! Allow pop-ups and try again.'); return; }
  win.document.write(html);
  win.document.close();
}

function setupDownloadButtons() {
  $('dl-am').addEventListener('click', () => downloadSchedulePdf(['AM']));
  $('dl-pm').addEventListener('click', () => downloadSchedulePdf(['PM']));
  $('dl-both').addEventListener('click', () => downloadSchedulePdf(['AM', 'PM']));
}

/* ============================================
   CLEAR STATE
   ============================================ */
function clearScheduleState() {
  currentSchedule = null; currentRotationKeys = []; currentShifts = []; currentStationsForShift = {};
  undoStack = []; redoStack = [];
  $('schedule-section').style.display = 'none'; $('violations-panel').style.display = 'none';
  $('reshuffle-btn').disabled = true; clearMessage();
}

/* ============================================
   GENERATE HANDLER
   ============================================ */
function handleGenerate() {
  clearMessage(); if (!validate()) return;
  const { warnings } = generateSchedule();
  renderScheduleTable(); renderViolations();
  const viol = findViolations();
  if (viol.length > 0) showMessage(`⚠️ Schedule generated with ${viol.length} issue(s). See below.`, 'warning');
  else if (warnings.length > 0) showMessage(warnings.join(' '), 'warning');
  else showMessage('✅ All constraints satisfied!', 'success');
  $('reshuffle-btn').disabled = false;
}

/* ============================================
   INIT
   ============================================ */
function init() {
  loadSavedData();
  renderInterns();
  renderStations();
  setupSelectAll();
  setupCrudForms();
  setupColorPickers();
  setupDownloadButtons();
  $('generate-btn').addEventListener('click', handleGenerate);
  $('reshuffle-btn').addEventListener('click', handleGenerate);
  $('undo-btn').addEventListener('click', undo);
  $('redo-btn').addEventListener('click', redo);
}
init();
