'use strict';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

/* ================= Icons (stroke = currentColor, shown red) ================= */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  upload: svg('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>'),
  backup: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  compare: svg('<rect x="3" y="5" width="8" height="14" rx="1.5"/><rect x="13" y="5" width="8" height="14" rx="1.5"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
  star: svg('<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 2.9 1.1-6.2L3 9.7l6.2-.9z"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
};
function applyIcons(root = document) {
  $$('[data-icon]', root).forEach(el => {
    if (!el.dataset.iconDone) {
      el.insertAdjacentHTML('afterbegin', ICONS[el.dataset.icon] || '');
      el.dataset.iconDone = '1';
    }
  });
}

/* ================= Storage (IndexedDB) ================= */
const DB_NAME = 'tumble';
const STORE = 'batches';
let dbPromise;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}
async function dbGetAll() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function dbWrite(fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Save was aborted'));
  });
}
const dbPut = b => dbWrite(s => s.put(b));
const dbPutMany = list => dbWrite(s => list.forEach(b => s.put(b)));
const dbDelete = id => dbWrite(s => s.delete(id));

/* ================= State ================= */
let batches = [];
const byId = id => batches.find(b => b.id === id);

// Bring older records (single beforeImg/afterImg, status, start date) up to the current shape.
function normalize(b) {
  const imgs = (list, single) => {
    const out = Array.isArray(list) ? list.filter(i => i && i.src) : [];
    if (!out.length && single) out.push({ id: uid(), src: single });
    return out;
  };
  b.before = imgs(b.before, b.beforeImg);
  b.after = imgs(b.after, b.afterImg);
  b.sessions = Array.isArray(b.sessions) ? b.sessions : [];
  if (b.sampleId) {
    b.notes = [b.notes, `ID # (from older version): ${b.sampleId}`].filter(Boolean).join('\n');
    delete b.sampleId;
  }
  delete b.beforeImg; delete b.afterImg; delete b.status; delete b.startDate;
  return b;
}

async function saveBatch(b) {
  b.updatedAt = Date.now();
  await dbPut(b);
  const i = batches.findIndex(x => x.id === b.id);
  if (i >= 0) batches[i] = b; else batches.push(b);
  render();
}

/* ================= Helpers ================= */
function uid() {
  return crypto.randomUUID ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => String(Math.round((+n || 0) * 100) / 100);
const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const totalHours = b => (b.sessions || []).reduce((a, s) => a + (+s.hours || 0), 0);
const daysText = h => `${(h / 24).toFixed(2)} days`;
const dhText = h => { const d = Math.floor(h / 24); return `${d}d ${num(h - d * 24)}h`; };
function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
const batchTitle = b => (b.name && b.name.trim()) ||
  (b.createdAt ? `Batch ${new Date(b.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : 'Untitled batch');
const photoIds = b => [...b.before, ...b.after].map(i => i.sampleId).filter(Boolean);
const idSuffix = im => (im && im.sampleId ? ` · ID # ${im.sampleId}` : '');
const sideLabel = s => (s === 'before' ? 'Before' : 'After');

// Shrink photos so storage and backups stay a sensible size.
function compressImage(file, max = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const scale = Math.min(1, max / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`"${file.name}" could not be read. Try a JPG or PNG.`));
    };
    img.src = url;
  });
}

function onSwipe(el, cb) {
  let x0 = null, y0 = 0;
  el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) cb(dx < 0 ? 1 : -1);
    x0 = null;
  });
}

/* ================= Batch list ================= */
function thumbHTML(b) {
  const half = (side) => {
    const list = b[side];
    return `<div class="half">
      ${list.length ? `<img src="${esc(list[0].src)}" alt="" loading="lazy">` : '<div class="no-photo">No photo</div>'}
      <span class="tag">${sideLabel(side)}${list.length ? ` · ${list.length}` : ''}</span>
    </div>`;
  };
  return `<div class="thumb">${half('before')}${half('after')}</div>`;
}

function cardHTML(b) {
  const h = totalHours(b);
  const ids = new Set(photoIds(b)).size;
  const bits = [b.qty != null && b.qty !== '' ? `${esc(b.qty)} rocks` : '', b.grit ? `Grit ${esc(b.grit)}` : '', ids ? `${ids} ID #${ids === 1 ? '' : 's'}` : '']
    .filter(Boolean).join(' · ');
  return `<button class="card" data-id="${esc(b.id)}">
    ${thumbHTML(b)}
    <div class="card-body">
      <span class="card-title">${esc(batchTitle(b))}</span>
      ${b.rockType ? `<div class="meta">${esc(b.rockType)}</div>` : ''}
      ${bits ? `<div class="meta">${bits}</div>` : ''}
      <div class="hours">${ICONS.clock}<b>${num(h)} hrs</b><span>${daysText(h)}</span></div>
    </div>
  </button>`;
}

function render() {
  const q = $('#search').value.trim().toLowerCase();
  const list = batches
    .filter(b => !q || [...photoIds(b), b.name, b.notes, b.rockType, b.grit].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  $('#grid').innerHTML = list.map(cardHTML).join('');
  $('#empty').hidden = batches.length > 0;
  $('#noMatch').hidden = !(batches.length && !list.length);

  const all = batches.reduce((a, b) => a + totalHours(b), 0);
  $('#summary').innerHTML = `
    <div><b>${batches.length}</b><span>batches</span></div>
    <div><b>${num(all)}</b><span>total hrs</span></div>
    <div><b>${(all / 24).toFixed(2)}</b><span>total days</span></div>`;
}

/* ================= Batch detail ================= */
let currentId = null;
let editingSessionId = null;

function openDetail(id) {
  currentId = id;
  editingSessionId = null;
  renderDetail();
  const d = $('#detailDlg');
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}

function galleryHTML(b, side) {
  const list = b[side];
  return `<section class="gallery">
    <div class="sec-head"><h3>${sideLabel(side)}</h3><span class="count">${list.length} photo${list.length === 1 ? '' : 's'}</span></div>
    ${list.length
      ? `<div class="g-grid">${list.map((im, i) =>
          `<button class="g-item" data-view="${side}" data-i="${i}"><img src="${esc(im.src)}" alt="${sideLabel(side)} ${i + 1}" loading="lazy">${i === 0 ? '<span class="cover">Cover</span>' : ''}${im.sampleId ? `<span class="pid">ID # ${esc(im.sampleId)}</span>` : ''}</button>`).join('')}</div>`
      : `<p class="muted">No ${side} photos yet. Add them with Edit.</p>`}
  </section>`;
}

function renderDetail() {
  const b = byId(currentId);
  if (!b) return;
  const h = totalHours(b);
  const sessions = [...b.sessions].reverse(); // newest first
  const canCompare = b.before.length && b.after.length;

  $('#detailBody').innerHTML = `
    <header class="dlg-head">
      <h2>${esc(batchTitle(b))}</h2>
      <button type="button" class="icon-btn" data-close aria-label="Close" data-icon="close"></button>
    </header>

    ${galleryHTML(b, 'before')}
    ${galleryHTML(b, 'after')}
    ${canCompare ? `<button type="button" class="btn wide-btn" id="compareBtn" data-icon="compare">Compare before &amp; after</button>` : ''}

    <dl class="facts">
      <div><dt>Rock type</dt><dd>${esc(b.rockType) || '—'}</dd></div>
      <div><dt>Qty rocks</dt><dd>${b.qty != null && b.qty !== '' ? esc(b.qty) : '—'}</dd></div>
      <div><dt>Grit #</dt><dd>${esc(b.grit) || '—'}</dd></div>
    </dl>
    ${b.notes ? `<p class="notes">${esc(b.notes)}</p>` : ''}

    <section class="time">
      <div class="sec-head"><h3>Tumble time</h3></div>
      <div class="total">
        <div class="big">${num(h)}<small> hrs</small></div>
        <div class="eq">= <b>${daysText(h)}</b><br><span>${dhText(h)} · ${sessions.length} run${sessions.length === 1 ? '' : 's'}</span></div>
      </div>

      <form id="sessForm" class="sess-form" novalidate>
        <input type="number" name="hours" step="any" min="0" inputmode="decimal" placeholder="Hrs" aria-label="Hours" required>
        <button type="submit" class="btn primary" id="sessSubmit">Add</button>
        <button type="button" class="btn" id="sessCancel" hidden>Cancel</button>
      </form>

      ${sessions.length ? `<table class="log">
        <thead><tr><th>Date</th><th>Hrs</th><th></th></tr></thead>
        <tbody>${sessions.map(s => `<tr${s.id === editingSessionId ? ' class="editing"' : ''}>
          <td>${fmtDate(s.date)}</td><td>${num(s.hours)}</td>
          <td class="row-btns">
            <button class="mini" data-edit-sess="${esc(s.id)}" aria-label="Edit entry" data-icon="edit"></button>
            <button class="mini" data-del-sess="${esc(s.id)}" aria-label="Delete entry" data-icon="trash"></button>
          </td></tr>`).join('')}</tbody>
      </table>` : '<p class="muted">No time logged yet. Enter the hrs for each run and tap Add.</p>'}
    </section>

    <div class="actions">
      <button type="button" class="btn danger" id="delBtn" data-icon="trash">Delete</button>
      <button type="button" class="btn primary" id="editBtn" data-icon="edit">Edit</button>
    </div>`;
  applyIcons($('#detailBody'));
}

async function onSessionSubmit(e) {
  e.preventDefault();
  const b = byId(currentId);
  const f = e.target;
  const hours = parseFloat(f.hours.value);
  if (!(hours > 0)) { f.hours.focus(); return; }
  if (editingSessionId) {
    const s = b.sessions.find(x => x.id === editingSessionId);
    if (s) s.hours = hours;
  } else {
    b.sessions.push({ id: uid(), date: todayISO(), hours });
  }
  try { await saveBatch(b); } catch (err) { alert('Could not save: ' + err.message); return; }
  editingSessionId = null;
  renderDetail();
}

function startEditSession(sid) {
  const s = byId(currentId).sessions.find(x => x.id === sid);
  if (!s) return;
  editingSessionId = sid;
  renderDetail();
  const f = $('#sessForm');
  f.hours.value = s.hours;
  $('#sessSubmit').textContent = 'Update';
  $('#sessCancel').hidden = false;
  f.hours.focus();
}

async function deleteSession(sid) {
  if (!confirm('Delete this time entry?')) return;
  const b = byId(currentId);
  b.sessions = b.sessions.filter(s => s.id !== sid);
  if (editingSessionId === sid) editingSessionId = null;
  await saveBatch(b);
  renderDetail();
}

async function deleteBatch() {
  const b = byId(currentId);
  if (!confirm(`Delete "${batchTitle(b)}" and all its photos? This cannot be undone.`)) return;
  await dbDelete(b.id);
  batches = batches.filter(x => x.id !== b.id);
  $('#detailDlg').close();
  render();
}

/* ================= Photo viewer ================= */
const viewer = { side: 'before', i: 0 };

function openViewer(side, i) {
  viewer.side = side; viewer.i = i;
  showViewer();
  $('#viewer').showModal();
}
function showViewer() {
  const list = byId(currentId)[viewer.side];
  if (!list.length) return $('#viewer').close();
  viewer.i = (viewer.i + list.length) % list.length;
  $('#viewerImg').src = list[viewer.i].src;
  $('#viewerLabel').textContent = `${sideLabel(viewer.side)} ${viewer.i + 1} / ${list.length}${idSuffix(list[viewer.i])}`;
  $$('#viewer .nav').forEach(n => { n.hidden = list.length < 2; });
}
function stepViewer(d) { viewer.i += d; showViewer(); }

/* ================= Compare ================= */
const cmp = { before: 0, after: 0 };

function syncMatch(from) {
  if (!$('#matchId').checked) return;
  const b = byId(currentId);
  const other = from === 'before' ? 'after' : 'before';
  const sid = b[from][cmp[from]] && b[from][cmp[from]].sampleId;
  const j = sid ? b[other].findIndex(im => im.sampleId === sid) : -1;
  if (j >= 0) cmp[other] = j;
}
function openCompare() {
  cmp.before = 0; cmp.after = 0;
  syncMatch('before');
  showCompare();
  $('#compareDlg').showModal();
}
function showCompare() {
  const b = byId(currentId);
  for (const side of ['before', 'after']) {
    const list = b[side];
    const pane = $(`#compareDlg .pane[data-side="${side}"]`);
    if (!list.length) continue;
    cmp[side] = (cmp[side] + list.length) % list.length;
    $('img', pane).src = list[cmp[side]].src;
    $('.pane-count', pane).textContent = `${cmp[side] + 1} / ${list.length}${idSuffix(list[cmp[side]])}`;
    $$('.nav', pane).forEach(n => { n.hidden = list.length < 2; });
  }
}
function stepCompare(side, d) {
  const b = byId(currentId);
  const n = b[side].length;
  cmp[side] = ((cmp[side] + d) % n + n) % n;
  syncMatch(side); // Match ID #: jump the other side to the same rock, if it has one
  showCompare();
}

/* ================= New / edit form ================= */
let formState = null; // { mode, id, before: [], after: [] }
let pickSide = null;

function openForm(mode, id) {
  const b = id ? byId(id) : null;
  formState = {
    mode, id,
    before: b ? b.before.map(x => ({ ...x })) : [],
    after: b ? b.after.map(x => ({ ...x })) : [],
  };
  const f = $('#batchForm');
  f.reset();
  $('#formTitle').textContent = mode === 'new' ? 'New batch' : 'Edit batch';
  f.name.value = b?.name || '';
  f.rockType.value = b?.rockType || 'Igneous';
  f.qty.value = b?.qty ?? '';
  f.grit.value = b?.grit || '';
  f.notes.value = b?.notes || '';
  $('#edit-after').hidden = mode === 'new';
  renderImageEditors();
  $('#formDlg').showModal();
  $('#formDlg').scrollTop = 0;
}

function renderImageEditors() {
  for (const side of ['before', 'after']) {
    const list = formState[side];
    const btns = formState.mode === 'new'
      // New batch: camera only. Each tap adds another photo.
      ? `<button type="button" class="btn" data-pick="${side}" data-cam="1" data-icon="camera">${list.length ? 'Take another' : 'Take photo'}</button>`
      // Edit: upload files (several at once) or use the camera
      : `<button type="button" class="btn" data-pick="${side}" data-cam="0" data-icon="upload">Upload</button>
         <button type="button" class="btn" data-pick="${side}" data-cam="1" data-icon="camera">Camera</button>`;
    $(`#edit-${side}`).innerHTML = `
      <div class="sec-head"><h3>${sideLabel(side)} photos</h3><span class="count">${list.length}</span></div>
      ${list.length ? `<div class="e-grid">${list.map((im, i) => `
        <div class="e-item">
          <div class="e-img"><img src="${esc(im.src)}" alt=""></div>
          <input class="e-id" data-id-side="${side}" data-i="${i}" value="${esc(im.sampleId || '')}" placeholder="ID #" aria-label="ID # for this rock" autocomplete="off">
          ${i === 0 ? '<span class="cover">Cover</span>'
            : `<button type="button" class="e-btn star" data-cover="${side}" data-i="${i}" aria-label="Make cover photo" data-icon="star"></button>`}
          <button type="button" class="e-btn del" data-remove="${side}" data-i="${i}" aria-label="Remove photo" data-icon="close"></button>
        </div>`).join('')}</div>` : ''}
      <div class="e-btns">${btns}</div>
      <p class="hint" id="busy-${side}" hidden>Adding photos…</p>`;
  }
  applyIcons($('#formDlg'));
}

function pick(side, useCamera) {
  pickSide = side;
  const input = useCamera ? $('#camInput') : $('#fileInput');
  input.value = '';
  input.click();
}

async function onPicked(e) {
  const files = [...(e.target.files || [])];
  if (!files.length || !pickSide || !formState) return;
  const side = pickSide;
  const busy = $(`#busy-${side}`);
  if (busy) busy.hidden = false;
  for (const file of files) {
    try { formState[side].push({ id: uid(), src: await compressImage(file) }); }
    catch (err) { alert(err.message); }
  }
  renderImageEditors();
}

async function onFormSave(e) {
  e.preventDefault();
  const f = e.target;
  const isEdit = formState.mode === 'edit';
  const b = isEdit ? { ...byId(formState.id) } : { id: uid(), sessions: [], createdAt: Date.now() };
  const qtyRaw = f.qty.value.trim();
  Object.assign(b, {
    name: f.name.value.trim(),
    rockType: f.rockType.value,
    qty: qtyRaw === '' ? null : Math.max(0, parseInt(qtyRaw, 10) || 0),
    grit: f.grit.value.trim(),
    notes: f.notes.value.trim(),
    before: formState.before.map(im => ({ ...im, sampleId: (im.sampleId || '').trim() })),
    after: formState.after.map(im => ({ ...im, sampleId: (im.sampleId || '').trim() })),
  });
  try { await saveBatch(b); } catch (err) { alert('Could not save: ' + err.message); return; }
  $('#formDlg').close();
  if (isEdit) renderDetail(); else openDetail(b.id);
}

/* ================= Backup ================= */
const backupName = () => `tumble-backup-${todayISO()}.json`;

function backupBlob() {
  const data = { app: 'tumble', version: 2, exportedAt: new Date().toISOString(), batches };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}
function markBackedUp() {
  try { localStorage.setItem('tumble-last-backup', new Date().toISOString()); } catch (_) {}
  updateLastBackup();
}
function updateLastBackup() {
  let last = null;
  try { last = localStorage.getItem('tumble-last-backup'); } catch (_) {}
  $('#lastBackup').textContent = last
    ? `Last backup: ${new Date(last).toLocaleString()}`
    : 'No backup made from this device yet.';
}
function downloadBackup() {
  if (!batches.length) { alert('There are no batches to back up yet.'); return; }
  const url = URL.createObjectURL(backupBlob());
  const a = document.createElement('a');
  a.href = url;
  a.download = backupName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  markBackedUp();
}
async function shareBackup() {
  if (!batches.length) { alert('There are no batches to back up yet.'); return; }
  const file = new File([backupBlob()], backupName(), { type: 'application/json' });
  try {
    await navigator.share({ files: [file], title: 'Tumble backup' });
    markBackedUp();
  } catch (err) {
    if (err.name !== 'AbortError') alert('Sharing failed: ' + err.message);
  }
}
async function onImport(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data.batches;
    if (!Array.isArray(list)) throw new Error('This is not a Tumble backup file.');
    const valid = list.filter(b => b && typeof b === 'object' && b.id).map(normalize);
    if (!valid.length) throw new Error('No batches found in this file.');
    const overlap = valid.filter(b => byId(b.id)).length;
    const msg = `Restore ${valid.length} batch${valid.length === 1 ? '' : 'es'} from this backup?` +
      (overlap ? `\n\n${overlap} already on this device will be overwritten with the backup's version.` : '');
    if (!confirm(msg)) return;
    await dbPutMany(valid);
    batches = (await dbGetAll()).map(normalize);
    render();
    $('#menuDlg').close();
    alert('Backup restored.');
  } catch (err) {
    alert('Could not restore: ' + err.message);
  }
}

/* ================= Wiring ================= */
function bind() {
  $('#addBtn').addEventListener('click', () => openForm('new'));
  $('#search').addEventListener('input', render);

  $('#grid').addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (card) openDetail(card.dataset.id);
  });

  document.addEventListener('click', e => {
    const c = e.target.closest('[data-close]');
    if (c) c.closest('dialog').close();
  });

  // Detail
  const detail = $('#detailDlg');
  detail.addEventListener('click', e => {
    const t = e.target;
    const v = t.closest('[data-view]');
    if (v) return openViewer(v.dataset.view, +v.dataset.i);
    const es = t.closest('[data-edit-sess]');
    if (es) return startEditSession(es.dataset.editSess);
    const ds = t.closest('[data-del-sess]');
    if (ds) return deleteSession(ds.dataset.delSess);
    if (t.closest('#sessCancel')) { editingSessionId = null; return renderDetail(); }
    if (t.closest('#compareBtn')) return openCompare();
    if (t.closest('#editBtn')) return openForm('edit', currentId);
    if (t.closest('#delBtn')) return deleteBatch();
  });
  detail.addEventListener('submit', e => { if (e.target.id === 'sessForm') onSessionSubmit(e); });

  // Viewer
  $('#viewer').addEventListener('click', e => {
    const s = e.target.closest('[data-vstep]');
    if (s) stepViewer(+s.dataset.vstep);
  });
  onSwipe($('#viewer .viewer-stage'), stepViewer);
  document.addEventListener('keydown', e => {
    if ($('#viewer').open && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) stepViewer(e.key === 'ArrowLeft' ? -1 : 1);
  });

  // Compare
  $('#compareDlg').addEventListener('click', e => {
    const s = e.target.closest('[data-cstep]');
    if (s) stepCompare(s.closest('.pane').dataset.side, +s.dataset.cstep);
  });
  $('#matchId').addEventListener('change', () => { syncMatch('before'); showCompare(); });
  $$('#compareDlg .pane').forEach(p => onSwipe($('.pane-img', p), d => stepCompare(p.dataset.side, d)));

  // Form
  $('#batchForm').addEventListener('submit', onFormSave);
  $('#formDlg').addEventListener('click', e => {
    const p = e.target.closest('[data-pick]');
    if (p) return pick(p.dataset.pick, p.dataset.cam === '1');
    const r = e.target.closest('[data-remove]');
    if (r) { formState[r.dataset.remove].splice(+r.dataset.i, 1); return renderImageEditors(); }
    const c = e.target.closest('[data-cover]');
    if (c) {
      const list = formState[c.dataset.cover];
      list.unshift(...list.splice(+c.dataset.i, 1));
      renderImageEditors();
    }
  });
  $('#formDlg').addEventListener('input', e => {
    const t = e.target.closest('[data-id-side]');
    if (t) formState[t.dataset.idSide][+t.dataset.i].sampleId = t.value;
  });
  $('#camInput').addEventListener('change', onPicked);
  $('#fileInput').addEventListener('change', onPicked);

  // Backup
  $('#menuBtn').addEventListener('click', () => { updateLastBackup(); $('#menuDlg').showModal(); });
  $('#exportBtn').addEventListener('click', downloadBackup);
  $('#shareBtn').addEventListener('click', shareBackup);
  $('#importBtn').addEventListener('click', () => { $('#importFile').value = ''; $('#importFile').click(); });
  $('#importFile').addEventListener('change', onImport);
  try {
    const probe = new File(['{}'], 't.json', { type: 'application/json' });
    $('#shareBtn').hidden = !(navigator.canShare && navigator.canShare({ files: [probe] }));
  } catch (_) {}
}

async function init() {
  applyIcons();
  bind();
  try {
    batches = (await dbGetAll()).map(normalize);
  } catch (err) {
    alert('Storage is unavailable in this browser: ' + err.message);
  }
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

init();
