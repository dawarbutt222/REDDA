const $ = id => document.getElementById(id);
const all = sel => document.querySelectorAll(sel);

const COLORS = { pink:['#ffdbe7','#f5b3c9'], lavender:['#e6ddff','#c7b6f7'], mint:['#d6f5e3','#a8dfbe'], peach:['#ffe4cf','#f7c29d'], blue:['#daeeff','#aed3f4'] };
const STICKERS = ['🌷','📚','💼','🛒','💊','🎂','🏃','📞'];
const DEFAULTS = { alwaysOnTop:true, launchAtLogin:false, sound:true, theme:'sky', compact:false, goal:3 };

let data = { notes:[], settings:{ ...DEFAULTS }, history:{}, water:{ date:'', count:0 } };
let editingId = null, contextId = null, filter = 'all', pick = { sticker:'', color:'lavender' };
let toastTimer, moodTimer, lastGrown = false;
const timer = { minutes:25, left:25 * 60, end:0, id:null };

/* ---------- helpers ---------- */
const save = () => window.redda.save(data).catch(() => toast('Could not save. Check your disk space.'));
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const localInput = d => `${dayKey(d)}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
const doneToday = () => data.history[dayKey()] || 0;
const isLate = n => !n.done && n.due && new Date(n.due) < new Date();
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

function toast(msg, undo) {
  $('toastText').textContent = msg;
  const b = $('toastAction');
  b.hidden = !undo;
  b.onclick = () => { $('toast').classList.remove('show'); undo(); };
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), undo ? 5000 : 2200);
}

/* ---------- sound + effects ---------- */
let audio;
function chime(notes) {
  if (data.settings.sound === false) return;
  audio = audio || new AudioContext();
  notes.forEach((freq, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .09;
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .25);
  });
}

function burst(x, y, shapes = ['●','■','♥','★','✿'], count = 26) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const tones = ['#ff8fb1','#ffc94d','#6fd39a','#7fc4ff','#b39bff'];
  for (let i = 0; i < count; i++) {
    const p = make('i', '', shapes[i % shapes.length]);
    p.style.cssText = `left:${x}px;top:${y}px;color:${tones[i % tones.length]};font-size:${9 + Math.random() * 12}px`;
    $('fx').append(p);
    const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 90;
    p.animate([
      { transform:'translate(-50%,-50%) scale(.3)', opacity:1 },
      { transform:`translate(${Math.cos(a) * r}px, ${Math.sin(a) * r - 40}px) scale(1.2) rotate(${a}rad)`, opacity:1, offset:.6 },
      { transform:`translate(${Math.cos(a) * r * 1.2}px, ${Math.sin(a) * r + 50}px) rotate(${a * 3}rad)`, opacity:0 }
    ], { duration:900 + Math.random() * 500, easing:'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => p.remove();
  }
}

/* ---------- mascot ---------- */
function say(text) {
  const b = $('bubble');
  if (b.textContent === text) return;
  b.textContent = text; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
}
function restingMood() {
  if (timer.id) return ['sleep', 'Shh… focusing with you.'];
  const late = data.notes.filter(isLate).length;
  if (late) return ['worried', late === 1 ? 'One task is waiting for a little love.' : `${late} tasks are waiting for a little love.`];
  const todo = data.notes.filter(n => !n.done).length;
  if (new Date().getHours() >= 22 || new Date().getHours() < 6) return ['sleep', 'Sleepy time… rest well.'];
  if (!todo) return ['', doneToday() ? 'All done! Look at our garden.' : "Hi! I'm Redda. What shall we plant?"];
  return ['', todo === 1 ? 'Just one little task. You can!' : `${todo} little tasks. One at a time!`];
}
function setMood(mood) { $('pet').classList.remove('happy','sleep','worried'); if (mood) $('pet').classList.add(mood); }
function settle() { const [mood, line] = restingMood(); setMood(mood); say(line); }
function react(mood, line, ms = 2400) {
  clearTimeout(moodTimer);
  setMood(''); void $('pet').offsetWidth; setMood(mood); say(line);
  moodTimer = setTimeout(() => { moodTimer = null; settle(); }, ms);
}

/* ---------- tasks ---------- */
function setDone(n, done, at) {
  if (n.done === done) return;
  n.done = done;
  if (done) {
    n.doneAt = Date.now();
    data.history[dayKey()] = doneToday() + 1;
    lastGrown = true;
    const reachedGoal = doneToday() === data.settings.goal;
    chime(reachedGoal ? [523,659,784,1047] : [660,880]);
    if (at) burst(at.x, at.y, undefined, reachedGoal ? 60 : 26);
    react('happy', reachedGoal ? 'Daily goal! You are amazing!' : ['Yay! A new flower!','So proud of you!','Nice one!','Look at you go!'][Math.floor(Math.random() * 4)]);
  } else {
    const key = dayKey(new Date(n.doneAt || Date.now()));
    if (data.history[key]) data.history[key]--;
    delete n.doneAt;
    chime([440]);
  }
  save(); render();
}

function removeNote(id) {
  const i = data.notes.findIndex(n => n.id === id);
  if (i < 0) return;
  const [gone] = data.notes.splice(i, 1);
  save(); render(); chime([330]);
  toast('Task deleted', () => { data.notes.splice(i, 0, gone); save(); render(); });
}

function dueLabel(n) {
  const d = new Date(n.due), time = d.toLocaleTimeString([], { hour:'numeric', minute:'2-digit' });
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const day = dayKey(d) === dayKey() ? 'Today' : dayKey(d) === dayKey(tomorrow) ? 'Tomorrow' : d.toLocaleDateString([], { month:'short', day:'numeric' });
  return `${day}, ${time}${n.reminder ? ' 🔔' : ''}${isLate(n) ? ' (overdue)' : ''}`;
}

function noteCard(n, isNew) {
  const el = make('article', 'note' + (n.done ? ' done' : '') + (isNew ? ' enter' : ''));
  const [fill, edge] = COLORS[n.color] || COLORS.lavender;
  el.style.setProperty('--c', fill); el.style.setProperty('--cd', edge);
  el.tabIndex = 0; el.dataset.id = n.id;

  const tick = make('button', 'tick');
  tick.setAttribute('aria-label', n.done ? 'Mark as to do' : 'Mark as done');
  tick.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 13l5 5 9-11"/></svg>';
  tick.onclick = e => { e.stopPropagation(); const r = tick.getBoundingClientRect(); setDone(n, !n.done, { x:r.x + 15, y:r.y + 15 }); };

  const main = make('div', 'note-main');
  main.append(make('div', 'note-title', n.title));
  if (n.body) main.append(make('div', 'note-body', n.body));
  if (n.due) main.append(make('span', 'note-meta' + (isLate(n) ? ' late' : ''), dueLabel(n)));

  const more = make('button', 'more', '⋮');
  more.setAttribute('aria-label', 'Task options');
  more.onclick = e => { e.stopPropagation(); const r = more.getBoundingClientRect(); showContext(n.id, r.right - 160, r.bottom + 4); };

  el.append(tick, main);
  if (n.sticker) el.append(make('span', 'sticker', n.sticker));
  el.append(more);

  // click edits, long press or right click opens the menu (never both)
  let press, start, held = false;
  el.onpointerdown = e => {
    held = false;
    if (e.button !== 0 || e.target.closest('button')) return;
    start = { x:e.clientX, y:e.clientY };
    press = setTimeout(() => { held = true; showContext(n.id, start.x, start.y); }, 550);
  };
  el.onpointermove = e => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) clearTimeout(press); };
  el.onpointerup = el.onpointerleave = el.onpointercancel = () => clearTimeout(press);
  el.onclick = () => { if (held) { held = false; return; } openEditor(n.id); };
  el.onkeydown = e => { if (e.key === 'Enter' && e.target === el) { e.preventDefault(); openEditor(n.id); } };
  el.oncontextmenu = e => { e.preventDefault(); clearTimeout(press); showContext(n.id, e.clientX, e.clientY); };
  return el;
}

let knownIds = null;
function render() {
  const q = $('searchInput').value.trim().toLowerCase();
  const shown = data.notes.filter(n =>
    (filter === 'all' || (filter === 'done') === n.done) && `${n.title} ${n.body || ''}`.toLowerCase().includes(q));

  const groups = [['Needs a hug','#ffc9d8',[]], ['Today','#ffe59c',[]], ['Coming up','#c9e6ff',[]], ['Anytime','#e3dafd',[]], ['Bloomed','#c4eed4',[]]];
  shown.forEach(n => {
    const g = n.done ? 4 : isLate(n) ? 0 : !n.due ? 3 : dayKey(new Date(n.due)) === dayKey() ? 1 : 2;
    groups[g][2].push(n);
  });

  const list = $('notesList');
  list.replaceChildren();
  groups.forEach(([name, tone, notes]) => {
    if (!notes.length) return;
    notes.sort((a, b) => name === 'Bloomed' ? (b.doneAt || 0) - (a.doneAt || 0) : (a.due || '').localeCompare(b.due || '') || (b.created || 0) - (a.created || 0));
    const h = make('h3', 'group-title', name), count = make('i', '', notes.length);
    h.style.setProperty('--tone', tone); h.append(count); list.append(h);
    notes.forEach(n => list.append(noteCard(n, knownIds && !knownIds.has(n.id))));
  });
  knownIds = new Set(data.notes.map(n => n.id));

  $('emptyState').classList.toggle('show', !shown.length);
  $('emptyTitle').textContent = q ? 'No matching tasks' : filter === 'done' ? 'Nothing bloomed yet' : filter === 'todo' ? 'Nothing left to do' : 'Your garden is ready';
  $('emptyText').textContent = q ? 'Try a different word.' : filter === 'todo' ? 'Enjoy your break.' : filter === 'done' ? 'Finish a task to grow a flower.' : 'Type a task below and press Enter.';
  document.body.classList.toggle('compact', !!data.settings.compact);

  renderGarden(); renderWidgets();
  const hour = new Date().getHours();
  document.body.classList.toggle('night', hour >= 19 || hour < 6);
  if (!moodTimer) settle();
}

function renderGarden() {
  const garden = $('garden'), count = Math.min(doneToday(), 10);
  const petals = ['#ff8fb1','#ffc94d','#b39bff','#fff','#ff9e7a'];
  garden.replaceChildren();
  for (let i = 0; i < count; i++) {
    const f = make('span', 'flower' + (lastGrown && i === count - 1 ? ' new' : ''));
    const c = petals[i % petals.length], h = [0,8,3,11,5][i % 5];
    f.style.animationDelay = `${-i * .4}s`;
    f.innerHTML = `<svg viewBox="0 0 24 ${40 + h}"><path d="M12 ${40 + h}V14" stroke="#4fae77" stroke-width="3" fill="none"/><path d="M12 ${32 + h}q9-1 10-9q-9 0-10 9" fill="#6fca92"/><g fill="${c}" stroke="#4a3b6b22"><circle cx="12" cy="5" r="5"/><circle cx="19" cy="11" r="5"/><circle cx="16" cy="19" r="5"/><circle cx="8" cy="19" r="5"/><circle cx="5" cy="11" r="5"/></g><circle cx="12" cy="13" r="4.5" fill="${c === '#ffc94d' ? '#a86b3c' : '#ffd34d'}"/></svg>`;
    garden.append(f);
  }
  lastGrown = false;
}

/* ---------- widgets ---------- */
function streak() {
  const d = new Date();
  if (!data.history[dayKey(d)]) d.setDate(d.getDate() - 1); // today can still be earned
  let n = 0;
  while (data.history[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function renderWidgets() {
  const done = doneToday(), goal = data.settings.goal;
  $('goalNum').textContent = `${done}/${goal}`;
  $('ringFill').style.strokeDashoffset = 201 * (1 - Math.min(done / goal, 1));
  $('ringFill').style.visibility = done ? 'visible' : 'hidden';
  $('goalText').textContent = done >= goal ? 'Goal reached. Well done!' : `${goal - done} more to reach your goal.`;
  const s = streak();
  $('streakNum').textContent = s;
  document.querySelector('.streak').classList.toggle('cold', !s);

  const water = data.water.date === dayKey() ? data.water.count : 0;
  $('waterText').textContent = `${water} of 8 glasses`;
  $('cups').replaceChildren(...Array.from({ length:8 }, (_, i) => {
    const b = make('button', 'cup' + (i < water ? ' full' : ''));
    b.setAttribute('aria-label', `${i + 1} glasses`);
    b.onclick = () => {
      const count = i + 1 === water ? i : i + 1;
      data.water = { date:dayKey(), count };
      chime([520 + count * 50]);
      const r = b.getBoundingClientRect();
      if (count > water) burst(r.x + 14, r.y + 8, ['●'], 9);
      if (count === 8 && water < 8) react('happy', 'Fully watered! Great job.');
      save(); renderWidgets();
    };
    return b;
  }));

  const days = Array.from({ length:7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
  const max = Math.max(goal, ...days.map(d => data.history[dayKey(d)] || 0));
  $('weekBars').replaceChildren(...days.map(d => {
    const n = data.history[dayKey(d)] || 0;
    const col = make('div'), bar = make('div', 'bar'), fill = make('i');
    col.title = `${n} done`;
    fill.style.height = `${n / max * 100}%`;
    bar.append(fill); col.append(bar, d.toLocaleDateString([], { weekday:'short' }).slice(0, 2));
    return col;
  }));
}

function drawTimer() {
  $('timerText').textContent = `${String(Math.floor(timer.left / 60)).padStart(2,'0')}:${String(timer.left % 60).padStart(2,'0')}`;
  $('timerBtn').textContent = timer.id ? 'Pause' : timer.left < timer.minutes * 60 ? 'Resume' : 'Start';
}
function stopTimer() { clearInterval(timer.id); timer.id = null; }
function resetTimer() { stopTimer(); timer.left = timer.minutes * 60; drawTimer(); settle(); }
function tickTimer() {
  timer.left = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000));
  if (!timer.left) {
    resetTimer();
    chime([784,988,1175]);
    window.redda.notify({ title:'Focus time finished', body:'Stretch and have a sip of water.', sound:data.settings.sound !== false });
    burst(innerWidth - 70, 140, undefined, 50);
    react('happy', 'You did it! Time for a stretch.', 4000);
  }
  drawTimer();
}
$('timerBtn').onclick = () => {
  if (timer.id) stopTimer();
  else { timer.end = Date.now() + timer.left * 1000; timer.id = setInterval(tickTimer, 500); chime([587,740]); }
  clearTimeout(moodTimer); moodTimer = null;
  drawTimer(); settle();
};
$('timerReset').onclick = resetTimer;
all('#timerChips button').forEach(b => b.onclick = () => {
  timer.minutes = Number(b.dataset.min);
  all('#timerChips button').forEach(x => x.classList.toggle('on', x === b));
  resetTimer();
});

/* ---------- editor ---------- */
function drawPickers() {
  const option = (kind, value, label) => {
    const b = make('button', '', kind === 'sticker' ? value : '');
    b.type = 'button'; b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', pick[kind] === value);
    if (kind === 'color') b.style.background = COLORS[value][1];
    b.onclick = () => { pick[kind] = kind === 'sticker' && pick.sticker === value ? '' : value; drawPickers(); };
    return b;
  };
  $('stickerPick').replaceChildren(...STICKERS.map(s => option('sticker', s, `Sticker ${s}`)));
  $('colorPick').replaceChildren(...Object.keys(COLORS).map(c => option('color', c, c)));
}
function openEditor(id = null) {
  hideContext();
  editingId = id;
  const n = data.notes.find(x => x.id === id);
  $('editorTitle').textContent = n ? 'Edit task' : 'New task';
  $('noteTitle').value = n ? n.title : $('quickInput').value.trim();
  $('noteBody').value = n?.body || '';
  $('noteDue').value = n?.due || '';
  $('noteReminder').checked = !!n?.reminder;
  pick = { sticker:n?.sticker || '', color:n?.color || 'lavender' };
  drawPickers();
  $('editorBackdrop').classList.add('open');
  $('noteTitle').focus();
}
function closeEditor() { $('editorBackdrop').classList.remove('open'); editingId = null; }
function addNote(fields) {
  data.notes.unshift({ id:crypto.randomUUID(), body:'', due:'', sticker:'', color:Object.keys(COLORS)[data.notes.length % 5], reminder:false, done:false, created:Date.now(), notified:false, ...fields });
  chime([523,784]);
  react('happy', 'Planted! I will help you remember.', 1800);
}
$('editorForm').onsubmit = e => {
  e.preventDefault();
  const title = $('noteTitle').value.trim(), due = $('noteDue').value, reminder = $('noteReminder').checked;
  if (!title) { toast('Give your task a name first.'); $('noteTitle').focus(); return; }
  if (reminder && !due) { toast('Pick a date and time for the reminder.'); $('noteDue').focus(); return; }
  const fields = { title, due, reminder, body:$('noteBody').value.trim(), sticker:pick.sticker, color:pick.color };
  const old = data.notes.find(x => x.id === editingId);
  if (old) {
    // only ring again if the time or the reminder switch changed
    if (old.due !== due || old.reminder !== reminder) old.notified = false;
    Object.assign(old, fields);
    toast('Task saved');
  } else { addNote(fields); $('quickInput').value = ''; }
  save(); closeEditor(); render();
};
$('cancelBtn').onclick = closeEditor;
$('editorBackdrop').onpointerdown = e => { if (e.target === e.currentTarget) closeEditor(); };
all('#dueChips button').forEach(b => b.onclick = () => {
  const d = new Date(), kind = b.dataset.due;
  if (kind === 'none') { $('noteDue').value = ''; $('noteReminder').checked = false; return; }
  if (kind === 'hour') d.setHours(d.getHours() + 1);
  if (kind === 'tonight') { d.setHours(20, 0, 0, 0); if (d < new Date()) d.setHours(23, 59); }
  if (kind === 'tomorrow') { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
  $('noteDue').value = localInput(d);
  $('noteReminder').checked = true;
});

$('quickForm').onsubmit = e => {
  e.preventDefault();
  const input = $('quickInput'), title = input.value.trim();
  if (!title) { input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); input.focus(); return; }
  addNote({ title });
  input.value = ''; $('searchInput').value = '';
  if (filter === 'done') setFilter('all');
  showView('tasks'); save(); render();
  const r = input.getBoundingClientRect();
  burst(r.right - 20, r.y, ['✿','♥'], 10);
};
$('addBtn').onclick = () => openEditor();

/* ---------- menu, tabs, settings ---------- */
function showContext(id, x, y) {
  contextId = id;
  const m = $('contextMenu');
  $('toggleContext').textContent = data.notes.find(n => n.id === id)?.done ? 'Mark as to do' : 'Mark as done';
  m.classList.add('show');
  m.style.left = Math.max(6, Math.min(x, innerWidth - m.offsetWidth - 6)) + 'px';
  m.style.top = Math.max(6, Math.min(y, innerHeight - m.offsetHeight - 10)) + 'px';
}
function hideContext() { $('contextMenu').classList.remove('show'); }
$('editContext').onclick = () => openEditor(contextId);
$('toggleContext').onclick = () => { const n = data.notes.find(x => x.id === contextId); hideContext(); if (n) setDone(n, !n.done, { x:innerWidth / 2, y:innerHeight / 2 }); };
$('deleteContext').onclick = () => { hideContext(); removeNote(contextId); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('.context-menu')) hideContext(); });

function showView(name) {
  $('quickForm').hidden = name !== 'tasks';
  all('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`));
  all('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === name));
}
all('.tab').forEach(t => t.onclick = () => { showView(t.dataset.view); chime([700]); });
function setFilter(name) { filter = name; all('.filter').forEach(x => x.classList.toggle('active', x.dataset.filter === name)); render(); }
all('.filter').forEach(b => b.onclick = () => setFilter(b.dataset.filter));
$('searchInput').oninput = render;

function applySettings() {
  const s = data.settings;
  document.body.dataset.theme = s.theme;
  all('.theme-dot').forEach(b => b.classList.toggle('selected', b.dataset.theme === s.theme));
  $('topToggle').checked = s.alwaysOnTop !== false;
  $('launchToggle').checked = !!s.launchAtLogin;
  $('soundToggle').checked = s.sound !== false;
  $('compactToggle').checked = !!s.compact;
  $('goalSelect').value = String(s.goal);
}
function changeSetting(key, value) { data.settings[key] = value; applySettings(); save(); render(); }
all('.theme-dot').forEach(b => b.onclick = () => changeSetting('theme', b.dataset.theme));
$('topToggle').onchange = e => { changeSetting('alwaysOnTop', e.target.checked); window.redda.alwaysOnTop(e.target.checked); };
$('launchToggle').onchange = e => { changeSetting('launchAtLogin', e.target.checked); window.redda.launchAtLogin(e.target.checked); };
$('soundToggle').onchange = e => changeSetting('sound', e.target.checked);
$('compactToggle').onchange = e => changeSetting('compact', e.target.checked);
$('goalSelect').onchange = e => changeSetting('goal', Number(e.target.value));

/* ---------- mascot interactions ---------- */
$('pet').onclick = () => {
  const lines = ['Hehe, that tickles!','You are doing great.','Did you drink water?','One small step is enough.','I like you!'];
  const r = $('pet').getBoundingClientRect();
  burst(r.x + r.width / 2, r.y + 30, ['♥'], 8);
  chime([880,1175]);
  $('pet').classList.remove('squish'); void $('pet').offsetWidth; $('pet').classList.add('squish');
  say(lines[Math.floor(Math.random() * lines.length)]);
  clearTimeout(moodTimer);
  moodTimer = setTimeout(() => { moodTimer = null; $('pet').classList.remove('squish'); settle(); }, 2200);
};
document.addEventListener('pointermove', e => {
  const r = $('pet').getBoundingClientRect();
  const dx = e.clientX - (r.x + r.width / 2), dy = e.clientY - (r.y + r.height / 2), d = Math.hypot(dx, dy) || 1;
  const reach = Math.min(d / 40, 3);
  document.querySelector('.pupils').style.transform = `translate(${dx / d * reach}px, ${dy / d * reach}px)`;
});

/* ---------- keyboard, reminders, start ---------- */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeEditor(); hideContext(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n' && !$('editorBackdrop').classList.contains('open')) { e.preventDefault(); openEditor(); }
});
window.redda.onQuickAdd(() => { if (!$('editorBackdrop').classList.contains('open')) openEditor(); });

function checkReminders() {
  let changed = false;
  data.notes.forEach(n => {
    if (n.reminder && n.due && !n.done && !n.notified && new Date(n.due) <= new Date()) {
      window.redda.notify({ title:'Redda reminder', body:n.title + (n.body ? ' — ' + n.body : ''), sound:data.settings.sound !== false });
      n.notified = true; changed = true;
    }
  });
  if (changed) { save(); render(); }
}

(async () => {
  try {
    const loaded = await window.redda.load();
    if (loaded && Array.isArray(loaded.notes)) data = { ...data, ...loaded };
  } catch { toast('Could not read your saved tasks.'); }
  // fill in anything an older version did not save
  data.settings = { ...DEFAULTS, ...data.settings };
  data.history = data.history || {};
  data.water = data.water || { date:'', count:0 };
  applySettings(); render(); drawTimer();
  setTimeout(() => $('splash').remove(), 1800);
  checkReminders();
  setInterval(checkReminders, 10000);
  // refresh "overdue", "today" and the greeting as time passes
  setInterval(() => { if (!$('contextMenu').classList.contains('show') && !moodTimer) render(); }, 60000);
})();
