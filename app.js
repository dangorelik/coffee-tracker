'use strict';

const TYPES = ['Beans', 'Espresso Grind', 'Moka', 'Filter', 'Cold Brew', 'Black'];
const NOTES = ['Caramel', 'Sweet', 'Cherry', 'Plum', 'Vanilla', 'Cocoa', 'Toffee', 'Honey', 'Chocolate', 'Dark chocolate', 'Citrus', 'Floral', 'Milk chocolate', 'Soft', 'Fruity'];
const TEXT_FIELDS = ['name', 'roastery', 'type', 'origin', 'roastDate', 'originalPrice', 'pricePaid', 'bagSize', 'grind', 'doseIn', 'drinkOut', 'brewTime', 'comments'];

const view = document.getElementById('view');
const nav = document.getElementById('nav');
let db;
let data = { coffees: [], wishes: [], settings: { grinder: '', machine: '', customNotes: [] } };

/* ---------- storage (everything stays on this phone) ---------- */
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('coffee-tracker', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('state');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function load() {
  return new Promise((resolve, reject) => {
    const req = db.transaction('state').objectStore('state').get('data');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function save() {
  return new Promise((resolve) => {
    const tx = db.transaction('state', 'readwrite');
    tx.objectStore('state').put(data, 'data');
    tx.oncomplete = () => resolve(true);
    tx.onabort = () => { alert('Could not save. The phone storage may be full.'); resolve(false); };
  });
}

/* ---------- helpers ---------- */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = (v) => parseFloat(String(v ?? '').replace(',', '.'));
const perKg = (c) => (num(c.pricePaid) >= 0 && num(c.bagSize) > 0 ? '₪' + Math.round((num(c.pricePaid) / num(c.bagSize)) * 1000) : '');
const byId = (id) => data.coffees.find((c) => c.id === id);
const allNotes = () => [...NOTES, ...data.settings.customNotes];
const shortDate = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
function today() {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function freshness(c) {
  if (!c.roastDate) return '';
  const days = Math.round((new Date(today()) - new Date(c.roastDate)) / 86400000);
  const old = days > 30;
  return `<span class="badge${old ? ' old' : ''}">${old ? 'Use soon' : 'Fresh'} · roasted ${esc(shortDate(c.roastDate))} (${days} days)</span>`;
}
function thumb(c, cls = '') {
  return c.photo
    ? `<img class="thumb ${cls}" src="${esc(c.photo)}" alt="Photo of ${esc(c.name)}">`
    : `<span class="thumb ${cls}" aria-hidden="true">${esc((c.name || '?')[0].toUpperCase())}</span>`;
}
const field = (label, name, value, attrs = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const decimal = 'inputmode="decimal"';

/* ---------- screens ---------- */
function inventory() {
  const list = data.coffees.filter((c) => !c.finished);
  view.innerHTML = `
    <div class="row"><h1>Inventory</h1><a class="add" href="#/add">+ Add</a></div>
    <div class="muted">${list.length} ${list.length === 1 ? 'coffee' : 'coffees'} at home</div>
    ${list.length ? '' : '<div class="card">No coffee yet. Tap <b>+ Add</b> to add your first bag.</div>'}
    ${list.map((c) => `
      <a class="card coffee" href="#/coffee/${esc(c.id)}">${thumb(c)}<span>
        <strong>${esc(c.name)}</strong>
        <span class="muted">${esc(c.roastery)}</span><br>
        <span class="muted">${[c.type, c.bagSize && c.bagSize + ' g', c.pricePaid && '₪' + c.pricePaid].filter(Boolean).map(esc).join(' · ')}</span><br>
        ${freshness(c)}
      </span></a>`).join('')}`;
}

function history() {
  view.innerHTML = `
    <h1>History</h1>
    <label>Search coffee or roastery<input type="search" id="q"></label>
    <label>Sort by<select id="sort"><option value="date">Newest first</option><option value="rating">Highest rating</option></select></label>
    <div id="list" style="display:contents"></div>`;
  const q = view.querySelector('#q');
  const sort = view.querySelector('#sort');
  const draw = () => {
    const all = data.coffees.filter((c) => c.finished);
    const list = all
      .filter((c) => (c.name + ' ' + c.roastery).toLowerCase().includes(q.value.trim().toLowerCase()))
      .sort((a, b) => (sort.value === 'rating' ? (b.rating || 0) - (a.rating || 0) : b.finished.localeCompare(a.finished)));
    view.querySelector('#list').innerHTML = list.length ? list.map((c) => `
      <a class="card coffee" href="#/coffee/${esc(c.id)}">${thumb(c)}<span>
        <strong>${esc(c.name)}</strong>
        <span class="muted">${[c.roastery, 'finished ' + shortDate(c.finished)].filter(Boolean).map(esc).join(' · ')}</span><br>
        <span class="score">${c.rating ? '★ ' + Number(c.rating).toFixed(1) : 'Not rated'}</span><br>
        <span class="muted">${[c.pricePaid && '₪' + c.pricePaid, perKg(c) && perKg(c) + ' per kg'].filter(Boolean).map(esc).join(' · ')}</span>
      </span></a>`).join('')
      : `<div class="card">${all.length ? 'Nothing matches your search.' : 'Finished coffees will appear here.'}</div>`;
  };
  q.oninput = draw;
  sort.onchange = draw;
  draw();
}

function details(c) {
  view.innerHTML = `
    <a class="back" href="#/${c.finished ? 'history' : 'inventory'}">‹ ${c.finished ? 'History' : 'Inventory'}</a>
    <div class="coffee" style="align-items:center">${thumb(c, 'big')}<div>
      <h1 style="font-size:27px">${esc(c.name)}</h1>
      <div class="muted">${[c.roastery, c.origin].filter(Boolean).map(esc).join(' · ')}</div>
      <div class="muted">${[c.type, c.roastDate && 'Roasted ' + shortDate(c.roastDate), c.bagSize && c.bagSize + ' g'].filter(Boolean).map(esc).join(' · ')}</div>
      <div class="muted">${[c.pricePaid && 'Paid ₪' + c.pricePaid, c.originalPrice && 'original ₪' + c.originalPrice, perKg(c) && perKg(c) + ' per kg'].filter(Boolean).map(esc).join(' · ')}</div>
    </div></div>
    <h2>My recipe</h2>
    <div class="two">
      ${field('Grind setting', 'grind', c.grind)}
      ${field('Coffee in (g)', 'doseIn', c.doseIn, decimal)}
      ${field('Drink out (g)', 'drinkOut', c.drinkOut, decimal)}
      ${field('Brew time (sec)', 'brewTime', c.brewTime, decimal)}
    </div>
    <h2>Notes</h2>
    <div class="tags">
      ${allNotes().map((n) => `<button class="tag" data-note="${esc(n)}" aria-pressed="${c.notes.includes(n)}">${esc(n)}</button>`).join('')}
      <button class="tag" id="more" aria-label="Add your own note">+</button>
    </div>
    <form id="newNote" hidden style="display:none;gap:8px"><input aria-label="New note" placeholder="New note" maxlength="30"><button class="add" style="border:0">Add</button></form>
    <div class="card">
      <div class="row"><h2 style="margin:0">My rating</h2><span class="score" id="score" style="font-size:24px">${c.rating ? '★ ' + Number(c.rating).toFixed(1) : 'Not rated'}</span></div>
      <input type="range" id="rating" aria-label="Rating from 1 to 5" min="1" max="5" step="0.1" value="${c.rating || 3}">
      <div class="row muted"><span>1.0</span><span>5.0</span></div>
    </div>
    <label><h2>Comments</h2><textarea name="comments" rows="3">${esc(c.comments)}</textarea></label>
    <button class="primary" id="finish">${c.finished ? 'Move back to Inventory' : 'Finished – move to History'}</button>
    <a class="secondary" href="#/edit/${esc(c.id)}">Edit details</a>
    <button class="danger" id="delete">Delete coffee</button>`;

  view.querySelectorAll('input[name], textarea[name]').forEach((el) => {
    el.onchange = () => { c[el.name] = el.value.trim(); save(); };
  });
  view.querySelectorAll('[data-note]').forEach((b) => {
    b.onclick = () => {
      const n = b.dataset.note;
      c.notes = c.notes.includes(n) ? c.notes.filter((x) => x !== n) : [...c.notes, n];
      b.setAttribute('aria-pressed', c.notes.includes(n));
      save();
    };
  });
  const form = view.querySelector('#newNote');
  view.querySelector('#more').onclick = () => {
    form.hidden = !form.hidden;
    form.style.display = form.hidden ? 'none' : 'flex';
    if (!form.hidden) form.querySelector('input').focus();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const typed = form.querySelector('input').value.trim();
    if (!typed) return;
    const found = allNotes().find((n) => n.toLowerCase() === typed.toLowerCase());
    if (!found) data.settings.customNotes.push(typed);
    const name = found || typed;
    if (!c.notes.includes(name)) c.notes.push(name);
    await save();
    const y = scrollY;
    details(c);
    scrollTo(0, y);
  };
  const range = view.querySelector('#rating');
  const rate = () => {
    c.rating = Number(range.value);
    view.querySelector('#score').textContent = '★ ' + c.rating.toFixed(1);
  };
  range.oninput = rate;
  range.onchange = () => { rate(); save(); };
  view.querySelector('#finish').onclick = async () => {
    c.finished = c.finished ? '' : today();
    await save();
    location.hash = c.finished ? '#/history' : '#/inventory';
  };
  view.querySelector('#delete').onclick = async () => {
    if (!confirm(`Delete "${c.name}"? This cannot be undone.`)) return;
    data.coffees = data.coffees.filter((x) => x !== c);
    await save();
    location.hash = c.finished ? '#/history' : '#/inventory';
  };
}

function editor(c) {
  const isNew = !c;
  const v = c || { type: TYPES[0], bagSize: '250' };
  let photo = v.photo || '';
  const roasteries = [...new Set([...data.coffees.map((x) => x.roastery), ...data.wishes.filter((w) => w.kind === 'roastery').map((w) => w.name)].filter(Boolean))];
  view.innerHTML = `
    <a class="back" href="#/${isNew ? 'inventory' : 'coffee/' + esc(v.id)}">‹ Cancel</a>
    <h1>${isNew ? 'Add coffee' : 'Edit coffee'}</h1>
    <form id="form" style="display:contents">
      <div class="photo"><img id="preview" alt="Chosen photo" ${photo ? `src="${esc(photo)}"` : 'hidden'}><span>Take or choose a photo</span><input type="file" accept="image/*" id="photo" aria-label="Take or choose a photo"></div>
      ${field('Coffee name', 'name', v.name, 'required')}
      ${field('Roastery', 'roastery', v.roastery, 'list="roasteries"')}
      <datalist id="roasteries">${roasteries.map((r) => `<option value="${esc(r)}">`).join('')}</datalist>
      <label>Type<select name="type">${TYPES.map((t) => `<option ${t === v.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <div class="two">${field('Origin', 'origin', v.origin)}${field('Roast date', 'roastDate', v.roastDate, 'type="date"')}</div>
      <div class="two">${field('Original price (₪)', 'originalPrice', v.originalPrice, decimal)}${field('Price paid (₪)', 'pricePaid', v.pricePaid, decimal)}</div>
      <div class="two">${field('Bag size (g)', 'bagSize', v.bagSize, decimal)}<label>Price per 1 kg<output id="kg"></output></label></div>
      <div class="two">${field('Grind setting', 'grind', v.grind)}${field('Coffee in (g)', 'doseIn', v.doseIn, decimal)}</div>
      <div class="two">${field('Drink out (g)', 'drinkOut', v.drinkOut, decimal)}${field('Brew time (sec)', 'brewTime', v.brewTime, decimal)}</div>
      <label>Comments<textarea name="comments" rows="3">${esc(v.comments)}</textarea></label>
      <button class="primary">${isNew ? 'Save to Inventory' : 'Save changes'}</button>
    </form>`;
  const form = view.querySelector('#form');
  const price = () => {
    view.querySelector('#kg').textContent = perKg({ pricePaid: form.elements.pricePaid.value, bagSize: form.elements.bagSize.value }) || '–';
  };
  form.oninput = price;
  price();
  let loading = Promise.resolve();
  view.querySelector('#photo').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    loading = shrink(file).then((url) => {
      photo = url;
      const img = view.querySelector('#preview');
      img.src = url;
      img.hidden = false;
    }).catch(() => alert('This photo could not be read. Try another one.'));
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    await loading;
    const values = {};
    TEXT_FIELDS.forEach((k) => { values[k] = form.elements[k].value.trim(); });
    if (!values.name) return;
    const coffee = c || { id: newId(), notes: [], rating: 0, finished: '' };
    Object.assign(coffee, values, { photo });
    if (isNew) data.coffees.unshift(coffee);
    if (await save()) location.hash = isNew ? '#/inventory' : '#/coffee/' + coffee.id;
  };
}

/* Photos are made smaller so they do not fill the phone. */
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

function roasteryStats(name) {
  const tried = data.coffees.filter((c) => c.roastery.toLowerCase() === name.toLowerCase());
  if (!tried.length) return '';
  const rated = tried.filter((c) => c.rating);
  const avg = rated.reduce((s, c) => s + c.rating, 0) / rated.length;
  return `${tried.length} ${tried.length === 1 ? 'coffee' : 'coffees'} tried${rated.length ? ' · average ★ ' + avg.toFixed(1) : ''}`;
}

function wishlist() {
  const section = (kind, title) => {
    const list = data.wishes.filter((w) => w.kind === kind);
    return `<h2>${title}</h2>` + (list.length ? list.map((w) => `
      <a class="card" href="#/wish/${esc(w.id)}"><b style="font-size:18px">${esc(w.name)}</b>
      <div class="muted">${[w.note, kind === 'roastery' && roasteryStats(w.name)].filter(Boolean).map(esc).join(' · ')}</div></a>`).join('')
      : '<div class="muted">Nothing saved yet.</div>');
  };
  view.innerHTML = `
    <h1>Wish list</h1>
    <form id="form" class="card" style="display:flex;flex-direction:column;gap:10px">
      <label>Save a<select name="kind"><option value="coffee">Coffee</option><option value="roastery">Roastery</option></select></label>
      ${field('Name', 'name', '', 'required')}
      ${field('Note (optional)', 'note', '')}
      <button class="primary">Add</button>
    </form>
    ${section('coffee', 'Coffees to try')}
    ${section('roastery', 'Roasteries')}`;
  view.querySelector('#form').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    if (!f.name.value.trim()) return;
    data.wishes.unshift({ id: newId(), kind: f.kind.value, name: f.name.value.trim(), note: f.note.value.trim() });
    await save();
    wishlist();
  };
}

function wishEditor(w) {
  view.innerHTML = `
    <a class="back" href="#/wishlist">‹ Wish list</a>
    <h1>Edit</h1>
    <form id="form" style="display:contents">
      ${field('Name', 'name', w.name, 'required')}
      ${field('Note', 'note', w.note)}
      <button class="primary">Save changes</button>
    </form>
    <button class="danger" id="delete">Remove from wish list</button>`;
  view.querySelector('#form').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    if (!f.name.value.trim()) return;
    w.name = f.name.value.trim();
    w.note = f.note.value.trim();
    await save();
    location.hash = '#/wishlist';
  };
  view.querySelector('#delete').onclick = async () => {
    if (!confirm(`Remove "${w.name}"?`)) return;
    data.wishes = data.wishes.filter((x) => x !== w);
    await save();
    location.hash = '#/wishlist';
  };
}

function settings() {
  view.innerHTML = `
    <h1>Settings</h1>
    <h2>My equipment</h2>
    <div class="card" style="display:flex;flex-direction:column;gap:12px">
      ${field('Grinder', 'grinder', data.settings.grinder, 'placeholder="Your grinder model"')}
      ${field('Coffee machine', 'machine', data.settings.machine, 'placeholder="Your machine model"')}
    </div>
    <h2>My data</h2>
    <div class="card muted">Everything is saved on this phone only. Save a backup from time to time so you don’t lose it.</div>
    <button class="primary" id="backup">Save a backup</button>
    <label class="secondary" style="position:relative;flex-direction:row;font-size:17px;color:#6b3a20">Restore from backup<input type="file" id="restore" accept=".json,application/json" style="position:absolute;inset:0;opacity:0"></label>`;
  view.querySelectorAll('input[name]').forEach((el) => {
    el.onchange = () => { data.settings[el.name] = el.value.trim(); save(); };
  });
  view.querySelector('#backup').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'coffee-tracker', version: 1, data })], { type: 'application/json' }));
    a.download = `coffee-backup-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  view.querySelector('#restore').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      if (backup.app !== 'coffee-tracker') throw new Error('not a backup');
      const restored = clean(backup.data);
      if (!confirm(`Replace everything on this phone with the backup (${restored.coffees.length} coffees)?`)) return;
      data = restored;
      if (await save()) alert('Backup restored.');
    } catch {
      alert('This file is not a Coffee Tracker backup.');
    }
    settings();
  };
}

/* Makes sure loaded data has the expected shape. */
function clean(d) {
  const text = (v) => (typeof v === 'string' ? v : '');
  const coffees = d.coffees.map((c) => {
    const out = { id: /^[a-z0-9]+$/.test(c.id) ? c.id : newId() };
    TEXT_FIELDS.forEach((k) => { out[k] = text(c[k]); });
    out.photo = text(c.photo).startsWith('data:image/') ? c.photo : '';
    out.notes = Array.isArray(c.notes) ? c.notes.filter((n) => typeof n === 'string') : [];
    out.rating = c.rating >= 1 && c.rating <= 5 ? Number(c.rating) : 0;
    out.finished = text(c.finished);
    return out;
  });
  const wishes = d.wishes.map((w) => ({ id: /^[a-z0-9]+$/.test(w.id) ? w.id : newId(), kind: w.kind === 'roastery' ? 'roastery' : 'coffee', name: text(w.name), note: text(w.note) }));
  const s = d.settings || {};
  return { coffees, wishes, settings: { grinder: text(s.grinder), machine: text(s.machine), customNotes: (s.customNotes || []).filter((n) => typeof n === 'string') } };
}

/* ---------- navigation ---------- */
function render() {
  const [, page = 'inventory', id] = location.hash.split('/');
  const coffee = id && byId(id);
  const wish = id && data.wishes.find((w) => w.id === id);
  let tab = '';
  if (page === 'add') editor();
  else if (page === 'edit' && coffee) editor(coffee);
  else if (page === 'coffee' && coffee) details(coffee);
  else if (page === 'wish' && wish) wishEditor(wish);
  else if (page === 'history') { tab = page; history(); }
  else if (page === 'wishlist') { tab = page; wishlist(); }
  else if (page === 'settings') { tab = page; settings(); }
  else { tab = 'inventory'; inventory(); }
  nav.hidden = !tab;
  nav.querySelectorAll('a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  scrollTo(0, 0);
}

(async function start() {
  try {
    db = await openDb();
    const saved = await load();
    if (saved) data = clean(saved);
  } catch {
    view.textContent = 'The app could not open its storage. If you are in a private window, open it in a normal one.';
    return;
  }
  navigator.storage?.persist?.();
  addEventListener('hashchange', render);
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
