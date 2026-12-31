'use strict';

const TYPES = ['Beans', 'Espresso Grind', 'Moka', 'Filter', 'Cold Brew', 'Black'];
const NOTES = ['Caramel', 'Sweet', 'Cherry', 'Plum', 'Vanilla', 'Cocoa', 'Toffee', 'Honey', 'Chocolate', 'Dark chocolate', 'Citrus', 'Floral', 'Milk chocolate', 'Soft', 'Fruity'];
const PROCESSES = ['Washed (Wet)', 'Natural (Dry)', 'Honey', 'Anaerobic Fermentation', 'Carbonic Maceration', 'Wet-Hulled', 'Supernatural'];
const COUNTRIES = ['Bolivia', 'Brazil', 'Burundi', 'China', 'Colombia', 'Congo (DRC)', 'Costa Rica', 'Cuba', 'Dominican Republic', 'Ecuador', 'El Salvador', 'Ethiopia', 'Guatemala', 'Haiti', 'Honduras', 'India', 'Indonesia', 'Jamaica', 'Kenya', 'Laos', 'Malawi', 'Mexico', 'Myanmar', 'Nicaragua', 'Panama', 'Papua New Guinea', 'Peru', 'Philippines', 'Rwanda', 'Tanzania', 'Thailand', 'Timor-Leste', 'Uganda', 'United States (Hawaii)', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Blend (several countries)'];
const MAIN_LIST = 'wish';
const TEXT_FIELDS = ['name', 'roastery', 'type', 'origin', 'roastDate', 'originalPrice', 'pricePaid', 'bagSize', 'grind', 'doseIn', 'drinkOut', 'brewTime', 'comments'];

const view = document.getElementById('view');
const nav = document.getElementById('nav');
let db;
let currentList = MAIN_LIST;
let data = { coffees: [], wishes: [], lists: [], settings: { grinder: '', machine: '', customNotes: [] } };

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
const NEW_VALUE = '__new__';
/* A drop-down of known values, with a way to type a new one. */
function choice(label, name, value, options, newLabel) {
  const all = value && !options.includes(value) ? [value, ...options] : options;
  return `<div style="display:flex;flex-direction:column;gap:8px;min-width:0"><label>${label}<select name="${name}">
    <option value="">Choose…</option>
    ${all.map((o) => `<option value="${esc(o)}" ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}
    <option value="${NEW_VALUE}">${newLabel}</option></select></label>
    <input name="${name}New" aria-label="${newLabel}" placeholder="Type it here" hidden></div>`;
}

/* ---------- screens ---------- */
function inventory() {
  // Open bags first, then oldest roast first; bags without a roast date go last.
  const list = data.coffees.filter((c) => !c.finished)
    .sort((a, b) => Number(b.open) - Number(a.open) || (a.roastDate || '9999').localeCompare(b.roastDate || '9999'));
  view.innerHTML = `
    <div class="row"><h1>Inventory</h1><a class="add" href="#/add">+ Add</a></div>
    <div class="muted">${list.length} ${list.length === 1 ? 'coffee' : 'coffees'} at home</div>
    ${list.length ? '' : '<div class="card">No coffee yet. Tap <b>+ Add</b> to add your first bag.</div>'}
    ${list.map((c) => `
      <div class="item${c.open ? ' open' : ''}">
        <a class="card coffee" href="#/coffee/${esc(c.id)}">${thumb(c)}<span>
          <strong>${esc(c.name)}</strong>
          <span class="muted">${esc(c.roastery)}</span><br>
          <span class="muted">${[c.type, c.bagSize && c.bagSize + ' g', c.pricePaid && '₪' + c.pricePaid].filter(Boolean).map(esc).join(' · ')}</span><br>
          ${freshness(c)}
        </span></a>
        <button class="use" data-open="${esc(c.id)}" aria-pressed="${c.open}" aria-label="${esc(c.name)} is open">✓ ${c.open ? 'Open' : 'Mark open'}</button>
      </div>`).join('')}`;
  view.querySelectorAll('[data-open]').forEach((b) => {
    b.onclick = async () => {
      const c = byId(b.dataset.open);
      c.open = !c.open;
      await save();
      const y = scrollY;
      inventory();
      scrollTo(0, y);
    };
  });
}

function history() {
  view.innerHTML = `
    <div class="row"><h1>History</h1><a class="add" href="#/add/history">+ Add</a></div>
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
      <div class="muted">${c.process.map(esc).join(' · ')}</div>
      <div class="muted">${[c.pricePaid && 'Paid ₪' + c.pricePaid, c.originalPrice && 'original ₪' + c.originalPrice, perKg(c) && perKg(c) + ' per kg'].filter(Boolean).map(esc).join(' · ')}</div>
    </div></div>
    ${c.finished ? '' : `<button class="use wide" id="use" aria-pressed="${c.open}">✓ ${c.open ? 'Open' : 'Mark open'}</button>`}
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
  const use = view.querySelector('#use');
  if (use) use.onclick = () => {
    c.open = !c.open;
    use.setAttribute('aria-pressed', c.open);
    use.textContent = c.open ? '✓ Open' : '✓ Mark open';
    save();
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
    c.open = false;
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

function editor(c, toHistory = false) {
  const isNew = !c;
  const past = toHistory || Boolean(c?.finished);
  const home = toHistory ? 'history' : 'inventory';
  const process = c?.process || [];
  const v = c || { type: TYPES[0], bagSize: '250' };
  let photo = v.photo || '';
  const roasteries = [...new Set([...data.coffees.map((x) => x.roastery), ...data.wishes.filter((w) => w.kind === 'roastery').map((w) => w.name)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  view.innerHTML = `
    <a class="back" href="#/${isNew ? home : 'coffee/' + esc(v.id)}">‹ Cancel</a>
    <h1>${isNew ? (toHistory ? 'Add to History' : 'Add coffee') : 'Edit coffee'}</h1>
    <form id="form" style="display:contents">
      <img id="preview" alt="Chosen photo" ${photo ? `src="${esc(photo)}"` : 'hidden'}>
      <div class="two">
        <div class="photo">📷 Take photo<input type="file" accept="image/*" capture="environment" id="camera" aria-label="Take photo with camera"></div>
        <div class="photo">From gallery<input type="file" accept="image/*" id="gallery" aria-label="Choose photo from gallery"></div>
      </div>
      ${field('Coffee name', 'name', v.name, 'required')}
      ${choice('Roastery', 'roastery', v.roastery, roasteries, '+ New roastery')}
      <label>Type<select name="type">${TYPES.map((t) => `<option ${t === v.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <fieldset><legend>Processing (choose any)</legend><div class="tags">${PROCESSES.map((p) => `<button type="button" class="tag" data-process="${p}" aria-pressed="${process.includes(p)}">${p}</button>`).join('')}</div></fieldset>
      ${past ? field('Date finished', 'finished', v.finished || today(), 'type="date" required') : ''}
      ${choice('Origin country', 'origin', v.origin, COUNTRIES, '+ Other country')}
      ${field('Roast date', 'roastDate', v.roastDate, 'type="date"')}
      <div class="two">${field('Original price (₪)', 'originalPrice', v.originalPrice, decimal)}${field('Price paid (₪)', 'pricePaid', v.pricePaid, decimal)}</div>
      <div class="two">${field('Bag size (g)', 'bagSize', v.bagSize, decimal)}<label>Price per 1 kg<output id="kg"></output></label></div>
      <div class="two">${field('Grind setting', 'grind', v.grind)}${field('Coffee in (g)', 'doseIn', v.doseIn, decimal)}</div>
      <div class="two">${field('Drink out (g)', 'drinkOut', v.drinkOut, decimal)}${field('Brew time (sec)', 'brewTime', v.brewTime, decimal)}</div>
      ${toHistory ? `<div class="card">
        <div class="row"><h2 style="margin:0">My rating</h2><span class="score" id="score">Not rated</span></div>
        <input type="range" id="rating" aria-label="Rating from 1 to 5" min="1" max="5" step="0.1" value="3">
        <div class="row muted"><span>1.0</span><span>5.0</span></div></div>` : ''}
      <label>Comments<textarea name="comments" rows="3">${esc(v.comments)}</textarea></label>
      <button class="primary">${isNew ? 'Save to ' + (toHistory ? 'History' : 'Inventory') : 'Save changes'}</button>
    </form>`;
  const form = view.querySelector('#form');
  const price = () => {
    view.querySelector('#kg').textContent = perKg({ pricePaid: form.elements.pricePaid.value, bagSize: form.elements.bagSize.value }) || '–';
  };
  form.oninput = price;
  price();
  form.querySelectorAll('select[name=roastery], select[name=origin]').forEach((select) => {
    const input = form.elements[select.name + 'New'];
    select.onchange = () => {
      input.hidden = select.value !== NEW_VALUE;
      if (!input.hidden) input.focus();
    };
  });
  let rating = 0;
  const range = view.querySelector('#rating');
  if (range) range.oninput = range.onchange = () => {
    rating = Number(range.value);
    view.querySelector('#score').textContent = '★ ' + rating.toFixed(1);
  };
  let loading = Promise.resolve();
  view.querySelectorAll('[data-process]').forEach((b) => {
    b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
  });
  const pick = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    loading = shrink(file).then((url) => {
      photo = url;
      const img = view.querySelector('#preview');
      img.src = url;
      img.hidden = false;
    }).catch(() => alert('This photo could not be read. Try another one.'));
  };
  view.querySelector('#camera').onchange = pick;
  view.querySelector('#gallery').onchange = pick;
  form.onsubmit = async (e) => {
    e.preventDefault();
    await loading;
    const values = {};
    TEXT_FIELDS.forEach((k) => {
      const value = form.elements[k].value;
      values[k] = (value === NEW_VALUE ? form.elements[k + 'New'].value : value).trim();
    });
    if (!values.name) return;
    const coffee = c || { id: newId(), notes: [], rating: 0, finished: '', open: false };
    const chosen = [...view.querySelectorAll('[data-process][aria-pressed=true]')].map((b) => b.dataset.process);
    Object.assign(coffee, values, { photo, process: chosen });
    if (past) coffee.finished = form.elements.finished.value;
    if (toHistory) coffee.rating = rating;
    if (isNew) data.coffees.unshift(coffee);
    if (await save()) location.hash = isNew && !toHistory ? '#/inventory' : '#/coffee/' + coffee.id;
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

const allLists = () => [{ id: MAIN_LIST, name: 'Wish list' }, ...data.lists];
function webAddress(typed) {
  const t = typed.trim();
  if (!t) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t);
    return url.hostname.includes('.') ? url.href : '';
  } catch {
    return '';
  }
}

async function share(list) {
  const items = data.wishes.filter((w) => w.list === list.id);
  if (!items.length) return alert('This list is empty.');
  const text = `${list.name}\n\n` + items.map((w) => `• ${w.name} (${w.kind})${w.note ? ' – ' + w.note : ''}${w.link ? '\n  ' + w.link : ''}`).join('\n');
  try {
    if (navigator.share) await navigator.share({ title: list.name, text });
    else {
      await navigator.clipboard.writeText(text);
      alert('List copied. You can paste it into a message.');
    }
  } catch (e) {
    if (e.name !== 'AbortError') alert('Could not share the list.');
  }
}

function lists() {
  const list = allLists().find((l) => l.id === currentList) || allLists()[0];
  currentList = list.id;
  const section = (kind, title) => {
    const items = data.wishes.filter((w) => w.list === list.id && w.kind === kind);
    return `<h2>${title}</h2>` + (items.length ? items.map((w) => `
      <div class="card row">
        <div style="min-width:0"><b style="font-size:18px">${esc(w.name)}</b>
          <div class="muted">${[w.note, kind === 'roastery' && roasteryStats(w.name)].filter(Boolean).map(esc).join(' · ').replace(/★ [\d.]+/, '<span class="score">$&</span>')}</div>
          ${w.link ? `<a class="link" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Website ↗</a>` : ''}</div>
        <a class="link" href="#/wish/${esc(w.id)}" aria-label="Edit ${esc(w.name)}">Edit</a>
      </div>`).join('') : '<div class="muted">Nothing saved yet.</div>');
  };
  view.innerHTML = `
    <div class="row"><h1>Lists</h1><button class="add" id="share" style="border:0">Share</button></div>
    <div class="tags">
      ${allLists().map((l) => `<button class="tag" data-list="${esc(l.id)}" aria-pressed="${l.id === list.id}">${esc(l.name)}</button>`).join('')}
      <button class="tag" id="newList">+ New list</button>
    </div>
    <form id="form" class="card" style="display:flex;flex-direction:column;gap:10px">
      <label>Save a<select name="kind"><option value="roastery">Roastery</option><option value="coffee">Coffee</option></select></label>
      ${field('Name', 'name', '', 'required')}
      ${field('Website (optional)', 'link', '', 'inputmode="url" autocapitalize="none"')}
      ${field('Note (optional)', 'note', '')}
      <button class="primary">Add to ${esc(list.name)}</button>
    </form>
    ${section('roastery', 'Roasteries')}
    ${section('coffee', 'Coffees')}
    ${list.id === MAIN_LIST ? '' : '<button class="secondary" id="rename">Rename list</button><button class="danger" id="remove">Delete list</button>'}`;
  view.querySelector('#share').onclick = () => share(list);
  view.querySelectorAll('[data-list]').forEach((b) => {
    b.onclick = () => { currentList = b.dataset.list; lists(); };
  });
  view.querySelector('#newList').onclick = async () => {
    const name = prompt('Name of the new list')?.trim();
    if (!name) return;
    const added = { id: newId(), name };
    data.lists.push(added);
    currentList = added.id;
    await save();
    lists();
  };
  view.querySelector('#form').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    if (!f.name.value.trim()) return;
    const link = webAddress(f.link.value);
    if (f.link.value.trim() && !link) return alert('This website address does not look right.');
    data.wishes.unshift({ id: newId(), list: list.id, kind: f.kind.value, name: f.name.value.trim(), note: f.note.value.trim(), link });
    await save();
    lists();
  };
  if (list.id === MAIN_LIST) return;
  view.querySelector('#rename').onclick = async () => {
    const name = prompt('New name', list.name)?.trim();
    if (!name) return;
    list.name = name;
    await save();
    lists();
  };
  view.querySelector('#remove').onclick = async () => {
    if (!confirm(`Delete the list "${list.name}" and everything in it?`)) return;
    data.lists = data.lists.filter((l) => l.id !== list.id);
    data.wishes = data.wishes.filter((w) => w.list !== list.id);
    currentList = MAIN_LIST;
    await save();
    lists();
  };
}

function wishEditor(w) {
  view.innerHTML = `
    <a class="back" href="#/wishlist">‹ Lists</a>
    <h1>Edit</h1>
    <form id="form" style="display:contents">
      ${field('Name', 'name', w.name, 'required')}
      ${field('Website', 'link', w.link, 'inputmode="url" autocapitalize="none"')}
      ${field('Note', 'note', w.note)}
      <label>List<select name="list">${allLists().map((l) => `<option value="${esc(l.id)}" ${l.id === w.list ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
      <button class="primary">Save changes</button>
    </form>
    <button class="danger" id="delete">Remove from list</button>`;
  view.querySelector('#form').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    if (!f.name.value.trim()) return;
    const link = webAddress(f.link.value);
    if (f.link.value.trim() && !link) return alert('This website address does not look right.');
    Object.assign(w, { name: f.name.value.trim(), note: f.note.value.trim(), link, list: f.list.value });
    currentList = w.list;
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
    out.open = c.open === true;
    out.process = Array.isArray(c.process) ? c.process.filter((p) => PROCESSES.includes(p)) : [];
    return out;
  });
  const lists = (d.lists || []).filter((l) => /^[a-z0-9]+$/.test(l.id) && l.id !== MAIN_LIST).map((l) => ({ id: l.id, name: text(l.name) }));
  const wishes = d.wishes.map((w) => ({
    id: /^[a-z0-9]+$/.test(w.id) ? w.id : newId(),
    list: lists.some((l) => l.id === w.list) ? w.list : MAIN_LIST,
    kind: w.kind === 'roastery' ? 'roastery' : 'coffee',
    name: text(w.name), note: text(w.note), link: webAddress(text(w.link)),
  }));
  const s = d.settings || {};
  return { coffees, wishes, lists, settings: { grinder: text(s.grinder), machine: text(s.machine), customNotes: (s.customNotes || []).filter((n) => typeof n === 'string') } };
}

/* ---------- navigation ---------- */
function render() {
  const [, page = 'inventory', id] = location.hash.split('/');
  const coffee = id && byId(id);
  const wish = id && data.wishes.find((w) => w.id === id);
  let tab = '';
  if (page === 'add') editor(null, id === 'history');
  else if (page === 'edit' && coffee) editor(coffee);
  else if (page === 'coffee' && coffee) details(coffee);
  else if (page === 'wish' && wish) wishEditor(wish);
  else if (page === 'history') { tab = page; history(); }
  else if (page === 'wishlist') { tab = page; lists(); }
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
