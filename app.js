'use strict';

/* ==========================================================
   1. YOUR DETAILS: edit this block to fill in the Home page
   ========================================================== */
const PROFILE = {
  name: 'Your Name',
  tagline: 'Student, maker and note-taker.',
  about: 'Hi, I’m … Write a few lines about yourself here.',
  why: 'I built this site to keep my everyday study tools in one place: private, offline and free.',
  links: [
    ['Email', 'mailto:you@example.com'],
    ['GitHub', 'https://github.com/your-username']
  ]
};

// Four colours, three shades each (light, medium, dark) = 12 highlights.
const HIGHLIGHTS = [
  { name: 'Blue',   shades: ['#cce0ff', '#8db9ff', '#4f8ff0'] },
  { name: 'Red',    shades: ['#ffd0d0', '#ff9a9a', '#f05a5a'] },
  { name: 'Yellow', shades: ['#fff3a3', '#ffe14d', '#f2c200'] },
  { name: 'Green',  shades: ['#cdeccd', '#8fd68f', '#3fb55a'] }
];
const SHADE_NAMES = ['light', 'medium', 'dark'];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'];
const FIRST_YEAR = 2000;
const LAST_YEAR = 2030;

/* ==========================================================
   2. SMALL HELPERS
   ========================================================== */
const $ = (selector, root = document) => root.querySelector(selector);

function escapeHtml(text) {
  const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  return String(text).replace(/[&<>"]/g, char => replacements[char]);
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function loadJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value === null ? fallback : value;
  } catch (error) {
    return fallback;
  }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* storage full or blocked */ }
}

const sortNewest = list => list.sort((a, b) => b.t - a.t);   // "t" = time last changed

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

/* ==========================================================
   3. DATABASE (IndexedDB) for notes and files
   ========================================================== */
const dbReady = new Promise((resolve, reject) => {
  const request = indexedDB.open('workspace', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('notes', { keyPath: 'id' });
    request.result.createObjectStore('files', { keyPath: 'id' });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function dbRun(store, mode, action) {
  const db = await dbReady;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request && request.result);
    transaction.onerror = () => reject(transaction.error);
  });
}
const dbGetAll = store => dbRun(store, 'readonly', s => s.getAll());
const dbPut = (store, value) => dbRun(store, 'readwrite', s => s.put(value));
const dbDelete = (store, id) => dbRun(store, 'readwrite', s => s.delete(id));

/* ==========================================================
   4. PAGES AND HOME
   ========================================================== */
const PAGES = ['home', 'notes', 'focus', 'calendar', 'files'];

function showPage() {
  let page = location.hash.slice(1);
  if (!PAGES.includes(page)) page = 'home';
  document.body.dataset.page = page;          // lets the CSS style Home differently from the tools
  PAGES.forEach(name => $('#page-' + name).classList.toggle('on', name === page));
  document.querySelectorAll('#nav a').forEach(link => link.classList.toggle('on', link.hash === '#' + page));
  window.scrollTo(0, 0);
}

function renderHome() {
  const tools = [
    ['notes', 'Notes', 'A private notebook with search, images and highlights.'],
    ['focus', 'Focus', 'Timers and stopwatches with tasks and descriptions.'],
    ['calendar', 'Calendar', 'Every month to 2030. Double-click a day to type.'],
    ['files', 'Files', 'Keep PDFs and text files on this device.']
  ];
  document.title = PROFILE.name + ' · Workspace';
  $('#page-home').innerHTML = `
    <h1 class="hero">${escapeHtml(PROFILE.name)}</h1>
    <p class="tag">${escapeHtml(PROFILE.tagline)}</p>
    <div class="card">
      <h2>About</h2><p>${escapeHtml(PROFILE.about)}</p>
      <h2>Why this site exists</h2><p>${escapeHtml(PROFILE.why)}</p>
    </div>
    <h2>Tools</h2>
    <div class="tiles">
      ${tools.map(([page, title, text]) => `<a class="tile" href="#${page}"><b>${title}</b><span>${text}</span></a>`).join('')}
    </div>
    <div class="card">
      <h2>Contact</h2>
      <p>${PROFILE.links.map(([label, url]) => `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`).join(' &nbsp; ')}</p>
    </div>
    <p class="small">Everything you save stays on your device. Nothing is uploaded.</p>`;
}

function showSplash() {
  $('#splash-name').textContent = PROFILE.name;
  let alreadySeen = false;
  try {
    alreadySeen = sessionStorage.getItem('splashSeen');
    sessionStorage.setItem('splashSeen', '1');
  } catch (error) { /* ignore */ }
  if (alreadySeen) { $('#splash').remove(); return; }
  setTimeout(() => $('#splash').remove(), 1600);
}

/* ==========================================================
   5. NOTES
   ========================================================== */
const editor = $('#editor');
let notes = [];
let currentNote = null;
let saveTimer = null;

async function loadNotes() {
  notes = sortNewest(await dbGetAll('notes'));
  renderNoteList();
}

function renderNoteList() {
  const query = $('#note-search').value.toLowerCase();
  const matches = notes.filter(note => (note.title + ' ' + note.prev).toLowerCase().includes(query));
  $('#note-list').innerHTML = matches.map(note => `
    <div class="note-item${currentNote && currentNote.id === note.id ? ' on' : ''}" data-id="${note.id}">
      ${escapeHtml(note.title)}
      <small>${new Date(note.t).toLocaleDateString()} · ${escapeHtml(note.prev)}</small>
    </div>`).join('') || '<p class="small">No notes found.</p>';
}

async function openNote(note) {
  await flushSave();
  currentNote = note;
  editor.innerHTML = note.html;
  $('#note-area').hidden = false;
  $('#note-empty').hidden = true;
  updateWordCount();
  renderNoteList();
}

async function createNote() {
  const note = { id: newId(), html: '', title: 'New Note', prev: '', t: Date.now() };
  notes.unshift(note);
  await dbPut('notes', note);
  await openNote(note);
  editor.focus();
}

async function deleteNote() {
  if (!currentNote || !confirm('Delete this note?')) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  await dbDelete('notes', currentNote.id);
  notes = notes.filter(note => note !== currentNote);
  currentNote = null;
  $('#note-area').hidden = true;
  $('#note-empty').hidden = false;
  renderNoteList();
}

// Saving is delayed slightly so we don't write on every keystroke.
function scheduleSave() {
  if (!currentNote) return;
  updateWordCount();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNote, 400);
}

async function saveNote() {
  saveTimer = null;
  const lines = editor.innerText.split('\n').map(line => line.trim()).filter(Boolean);
  Object.assign(currentNote, {
    html: editor.innerHTML,
    title: lines[0] || 'New Note',
    prev: lines[1] || 'No additional text',
    t: Date.now()
  });
  sortNewest(notes);
  await dbPut('notes', currentNote);
  renderNoteList();
}

async function flushSave() {
  if (saveTimer && currentNote) {
    clearTimeout(saveTimer);
    await saveNote();
  }
}

/* Word count (optional) */
function updateWordCount() {
  const output = $('#word-count');
  if (!$('#count-toggle').checked) { output.textContent = ''; return; }
  const words = editor.innerText.trim().split(/\s+/).filter(Boolean).length;
  output.textContent = words + (words === 1 ? ' word' : ' words');
}

/* Formatting and highlights */
function runCommand(command) {
  if (command === 'heading') document.execCommand('formatBlock', false, 'h2');
  else document.execCommand(command);
  scheduleSave();
}

function applyHighlight(color) {
  document.execCommand('styleWithCSS', false, true);
  if (!document.execCommand('hiliteColor', false, color)) document.execCommand('backColor', false, color);
  scheduleSave();
}

function buildSwatches() {
  $('#swatches').innerHTML = HIGHLIGHTS.map(group => `
    <tr>
      <td>${group.name}</td>
      ${group.shades.map((color, index) => `
        <td><button class="swatch" data-highlight="${color}" style="background:${color}"
            title="${group.name}, ${SHADE_NAMES[index]}" aria-label="${group.name}, ${SHADE_NAMES[index]}"></button></td>`).join('')}
    </tr>`).join('');
}

/* Images (shrunk first so notes stay small) */
async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 1400 / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL('image/jpeg', 0.85);
}

async function insertImage(file) {
  if (!currentNote) return;
  const dataUrl = await shrinkImage(file);
  editor.focus();
  const selection = getSelection();
  if (!editor.contains(selection.anchorNode)) {      // no cursor in the note: add to the end
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  document.execCommand('insertImage', false, dataUrl);
  scheduleSave();
}

/* Notes: events */
$('#note-search').addEventListener('input', renderNoteList);
$('#note-new').addEventListener('click', createNote);
$('#note-delete').addEventListener('click', deleteNote);
$('#note-image').addEventListener('click', () => $('#note-image-input').click());
$('#note-image-input').addEventListener('change', async event => {
  for (const file of event.target.files) await insertImage(file);
  event.target.value = '';
});
$('#note-list').addEventListener('click', event => {
  const item = event.target.closest('.note-item');
  if (item) openNote(notes.find(note => note.id === item.dataset.id));
});
editor.addEventListener('input', scheduleSave);
editor.addEventListener('paste', event => {
  const image = [...event.clipboardData.files].find(file => file.type.startsWith('image/'));
  if (image) { event.preventDefault(); insertImage(image); }
});

// Keep the text selection when a toolbar button is pressed.
$('#tools').addEventListener('mousedown', event => {
  if (event.target.closest('button')) event.preventDefault();
});
$('#tools').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || !currentNote) return;
  if (button.dataset.cmd) runCommand(button.dataset.cmd);
  if (button.dataset.highlight) applyHighlight(button.dataset.highlight);
});

$('#count-toggle').checked = loadJSON('showWordCount', false);
$('#count-toggle').addEventListener('change', () => {
  saveJSON('showWordCount', $('#count-toggle').checked);
  updateWordCount();
});

/* ==========================================================
   6. FOCUS: timers that also hold tasks and descriptions
   A timer is { id, name, duration, elapsed, startedAt, items }.
   duration is in milliseconds (0 means stopwatch).
   items is a list of { id, text, done }.
   ========================================================== */
const timerList = $('#timer-list');

function normaliseTimer(timer) {       // also reads the older, shorter field names
  return {
    id: timer.id,
    name: timer.name ?? timer.n ?? 'Timer',
    duration: timer.duration ?? timer.D ?? 0,
    elapsed: timer.elapsed ?? timer.a ?? 0,
    startedAt: timer.startedAt ?? timer.s ?? 0,
    items: timer.items ?? []
  };
}

let timers = loadJSON('timers', []).map(normaliseTimer);
const saveTimers = () => saveJSON('timers', timers);

// Older versions had a separate task list. Move it into its own card once.
const oldTasks = loadJSON('tasks', []);
if (oldTasks.length) {
  timers.unshift({
    id: newId(), name: 'Tasks', duration: 0, elapsed: 0, startedAt: 0,
    items: oldTasks.map(task => ({ id: task.id, text: task.t, done: !!task.d }))
  });
  localStorage.removeItem('tasks');
  saveTimers();
}

const elapsedMs = timer => timer.elapsed + (timer.startedAt ? Date.now() - timer.startedAt : 0);

function formatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

function beep() {
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)();
    const tone = audio.createOscillator();
    tone.connect(audio.destination);
    tone.frequency.value = 880;
    tone.start();
    setTimeout(() => { tone.stop(); audio.close(); }, 700);
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  } catch (error) { /* sound not available */ }
}

function renderItem(item) {
  return `
    <div class="item" data-item="${item.id}">
      <input type="checkbox" data-field="done" ${item.done ? 'checked' : ''} aria-label="Done">
      <input class="item-text${item.done ? ' done' : ''}" data-field="text" value="${escapeHtml(item.text)}" placeholder="Write here">
      <button data-action="remove-item">Delete</button>
    </div>`;
}

function renderTimers() {
  timerList.innerHTML = timers.map(timer => `
    <div class="box" data-id="${timer.id}">
      <input class="title" data-field="name" value="${escapeHtml(timer.name)}" aria-label="Name">
      <div class="small">${timer.duration ? 'Countdown, ' + Math.round(timer.duration / 6000) / 10 + ' minutes' : 'Stopwatch'}</div>
      <div class="clock" data-clock="${timer.id}"></div>
      <button data-action="toggle">${timer.startedAt ? 'Pause' : 'Start'}</button>
      <button data-action="reset">Reset</button>
      <button data-action="remove">Remove</button>
      ${timer.items.map(renderItem).join('')}
      <p><button data-action="add-item">Add a description or task</button></p>
    </div>`).join('') || '<p>No timers yet. Add one above.</p>';
  tick();
}

// Runs four times a second: updates the clocks and rings finished countdowns.
function tick() {
  timers.forEach(timer => {
    const elapsed = elapsedMs(timer);
    if (timer.duration && timer.startedAt && elapsed >= timer.duration) {
      timer.elapsed = timer.duration;
      timer.startedAt = 0;
      saveTimers();
      beep();
      renderTimers();
      return;
    }
    const clock = document.querySelector(`[data-clock="${timer.id}"]`);
    if (clock) clock.textContent = formatTime(timer.duration ? Math.max(0, timer.duration - elapsed) : elapsed);
  });
}

function toggleTimer(timer) {
  if (timer.startedAt) {
    timer.elapsed += Date.now() - timer.startedAt;
    timer.startedAt = 0;
  } else {
    if (timer.duration && timer.elapsed >= timer.duration) timer.elapsed = 0;   // restart a finished countdown
    timer.startedAt = Date.now();
  }
}

function findTimer(element) {
  const box = element.closest('[data-id]');
  return box && timers.find(timer => timer.id === box.dataset.id);
}

function findItem(timer, element) {
  const row = element.closest('[data-item]');
  return row && timer.items.find(item => item.id === row.dataset.item);
}

$('#timer-form').addEventListener('submit', event => {
  event.preventDefault();
  const minutes = parseFloat($('#timer-minutes').value);
  timers.push({
    id: newId(),
    name: $('#timer-name').value.trim() || 'Timer',
    duration: minutes > 0 ? minutes * 60000 : 0,
    elapsed: 0, startedAt: 0, items: []
  });
  $('#timer-name').value = '';
  $('#timer-minutes').value = '';
  saveTimers();
  renderTimers();
});

timerList.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  const timer = button && findTimer(button);
  if (!timer) return;
  const action = button.dataset.action;

  if (action === 'toggle') toggleTimer(timer);
  else if (action === 'reset') { timer.elapsed = 0; timer.startedAt = 0; }
  else if (action === 'remove') timers = timers.filter(other => other !== timer);
  else if (action === 'add-item') timer.items.push({ id: newId(), text: '', done: false });
  else if (action === 'remove-item') timer.items = timer.items.filter(item => item !== findItem(timer, button));

  saveTimers();
  renderTimers();
  if (action === 'add-item') {             // put the cursor in the new box
    const boxes = timerList.querySelectorAll(`[data-id="${timer.id}"] .item-text`);
    boxes[boxes.length - 1].focus();
  }
});

// Typing in a name or description saves straight away without redrawing (so the cursor stays put).
timerList.addEventListener('input', event => {
  const timer = findTimer(event.target);
  if (!timer) return;
  if (event.target.dataset.field === 'name') timer.name = event.target.value;
  if (event.target.dataset.field === 'text') findItem(timer, event.target).text = event.target.value;
  saveTimers();
});

timerList.addEventListener('change', event => {
  const timer = findTimer(event.target);
  if (!timer || event.target.dataset.field !== 'done') return;
  findItem(timer, event.target).done = event.target.checked;
  saveTimers();
  renderTimers();
});

setInterval(tick, 250);

/* ==========================================================
   7. CALENDAR (double-click a day to type an event)
   ========================================================== */
const events = loadJSON('events', {});     // { '2026-12-19': [{ id, text }] }
const today = new Date();
let viewYear = today.getFullYear();
let viewMonth = today.getMonth();
let editing = null;                        // { key, id } while typing; id is null for a new event
let lastClick = { key: null, time: 0 };

const dateKey = (year, month, day) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

function renderDayEvents(key) {
  const inputHtml = text => `<input class="event-input" value="${escapeHtml(text)}" aria-label="Event">`;
  const lines = (events[key] || []).map(item =>
    editing && editing.id === item.id
      ? inputHtml(item.text)
      : `<div class="event" data-event="${item.id}">${escapeHtml(item.text)}</div>`);
  if (editing && editing.key === key && editing.id === null) lines.push(inputHtml(''));
  return lines.join('');
}

function renderCalendar() {
  $('#cal-month').value = viewMonth;
  $('#cal-year').value = viewYear;

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push('<td></td>');
  for (let day = 1; day <= daysInMonth; day++) {
    const key = dateKey(viewYear, viewMonth, day);
    cells.push(`<td class="day${key === todayKey ? ' today' : ''}" data-key="${key}"><b>${day}</b>${renderDayEvents(key)}</td>`);
  }
  while (cells.length % 7) cells.push('<td></td>');

  let rows = '';
  for (let i = 0; i < cells.length; i += 7) rows += '<tr>' + cells.slice(i, i + 7).join('') + '</tr>';
  $('#cal-grid').innerHTML = '<tr>' + WEEKDAYS.map(name => `<th>${name}</th>`).join('') + '</tr>' + rows;

  const input = $('.event-input');
  if (input) { input.focus(); input.select(); }
}

function commitEdit(text) {
  if (!editing) return;
  const { key, id } = editing;
  editing = null;
  text = text.trim();

  const list = events[key] = events[key] || [];
  if (id === null) {
    if (text) list.push({ id: newId(), text });
  } else {
    const item = list.find(entry => entry.id === id);
    if (item && text) item.text = text;
    else if (item) list.splice(list.indexOf(item), 1);       // empty text deletes the event
  }
  if (!list.length) delete events[key];
  saveJSON('events', events);
  renderCalendar();
}

function changeMonth(step) {
  let month = viewMonth + step;
  let year = viewYear;
  if (month < 0) { month = 11; year--; }
  if (month > 11) { month = 0; year++; }
  if (year < FIRST_YEAR || year > LAST_YEAR) return;
  viewMonth = month;
  viewYear = year;
  editing = null;
  renderCalendar();
}

function buildCalendarControls() {
  $('#cal-month').innerHTML = MONTHS.map((name, index) => `<option value="${index}">${name}</option>`).join('');
  let years = '';
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) years += `<option>${year}</option>`;
  $('#cal-year').innerHTML = years;
}

$('#cal-prev').addEventListener('click', () => changeMonth(-1));
$('#cal-next').addEventListener('click', () => changeMonth(1));
$('#cal-today').addEventListener('click', () => {
  viewYear = today.getFullYear();
  viewMonth = today.getMonth();
  editing = null;
  renderCalendar();
});
$('#cal-month').addEventListener('change', event => { viewMonth = +event.target.value; editing = null; renderCalendar(); });
$('#cal-year').addEventListener('change', event => { viewYear = +event.target.value; editing = null; renderCalendar(); });

// Two clicks on the same day within 0.4 seconds count as a double click (this also works for double-taps on a phone).
$('#cal-grid').addEventListener('click', event => {
  if (event.target.closest('.event-input')) return;
  const cell = event.target.closest('td.day');
  if (!cell) return;
  const key = cell.dataset.key;
  const now = Date.now();
  const isDouble = lastClick.key === key && now - lastClick.time < 600;
  lastClick = { key, time: isDouble ? 0 : now };
  if (!isDouble) return;

  const clickedEvent = event.target.closest('[data-event]');
  editing = { key, id: clickedEvent ? clickedEvent.dataset.event : null };
  renderCalendar();
});

$('#cal-grid').addEventListener('keydown', event => {
  if (!event.target.matches('.event-input')) return;
  if (event.key === 'Enter') commitEdit(event.target.value);
  if (event.key === 'Escape') { editing = null; renderCalendar(); }
});
$('#cal-grid').addEventListener('focusout', event => {
  if (event.target.matches('.event-input')) commitEdit(event.target.value);
});

/* ==========================================================
   8. FILES
   ========================================================== */
async function renderFiles() {
  const files = (await dbGetAll('files')).sort((a, b) => b.t - a.t);
  $('#file-list').innerHTML = files.map(file => `
    <p><b>${escapeHtml(file.name)}</b> (${formatSize(file.size)}, added ${new Date(file.t).toLocaleDateString()})<br>
      <button data-file="open" data-id="${file.id}">Open</button>
      <button data-file="save" data-id="${file.id}">Save a copy</button>
      <button data-file="delete" data-id="${file.id}">Delete</button></p>`).join('') || '<p>No files yet.</p>';
  try {
    const estimate = await navigator.storage.estimate();
    $('#storage-note').textContent = 'Using ' + formatSize(estimate.usage) + ' on this device.';
  } catch (error) { /* not supported */ }
}

$('#file-input').addEventListener('change', async event => {
  for (const file of event.target.files) {
    await dbPut('files', { id: newId(), name: file.name, type: file.type, size: file.size, t: Date.now(), blob: file });
  }
  event.target.value = '';
  renderFiles();
});

$('#file-list').addEventListener('click', async event => {
  const button = event.target.closest('button[data-file]');
  if (!button) return;
  const file = (await dbGetAll('files')).find(entry => entry.id === button.dataset.id);
  if (!file) return;

  if (button.dataset.file === 'delete') {
    if (confirm('Delete ' + file.name + '?')) { await dbDelete('files', file.id); renderFiles(); }
    return;
  }
  const url = URL.createObjectURL(file.blob);
  if (button.dataset.file === 'open') {
    window.open(url, '_blank');
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
});

/* ==========================================================
   9. START
   ========================================================== */
showSplash();
renderHome();
buildSwatches();
buildCalendarControls();
renderTimers();
renderCalendar();
loadNotes().catch(() => {});
renderFiles().catch(() => {});
window.addEventListener('hashchange', showPage);
showPage();

try { navigator.storage.persist(); } catch (error) { /* ignore */ }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
