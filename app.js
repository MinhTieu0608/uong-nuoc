const $ = id => document.getElementById(id);
// Fall back to in-memory storage where localStorage is blocked (e.g. sandboxed preview).
const store = (() => {
  try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; }
  catch { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), keys: () => [...m.keys()] }; }
})();
const storeKeys = () => store.keys ? store.keys() : Object.keys(localStorage);
const DEFAULTS = { goal: 2000, start: '08:00', end: '21:00', every: 60, cup: 250, stopWhenDone: true, weight: 55, activity: 0, health: false, shortcutName: 'Ghi nước' };
const settings = { ...DEFAULTS, ...JSON.parse(store.getItem('settings') || '{}') };
const saveSettings = () => store.setItem('settings', JSON.stringify(settings));

// Hydration factor: how much of each drink counts toward the water goal.
const DRINKS = {
  water:   { name: 'Nước lọc',  icon: '💧', f: 1.0 },
  tea:     { name: 'Trà',       icon: '🍵', f: 0.9 },
  coffee:  { name: 'Cà phê',    icon: '☕', f: 0.8 },
  milk:    { name: 'Sữa',       icon: '🥛', f: 0.9 },
  juice:   { name: 'Nước ép',   icon: '🧃', f: 0.85 },
  coconut: { name: 'Nước dừa',  icon: '🥥', f: 0.95 },
  smoothie:{ name: 'Sinh tố',   icon: '🥤', f: 0.8 },
  soda:    { name: 'Nước ngọt', icon: '🥫', f: 0.7 },
};

const dayKey = d => d.toLocaleDateString('sv'); // YYYY-MM-DD, local time
const todayKey = () => dayKey(new Date());
const getLog = (k = todayKey()) => JSON.parse(store.getItem('log-' + k) || '[]');
const setLog = (log, k = todayKey()) => store.setItem('log-' + k, JSON.stringify(log));
const hyd = x => x.h ?? x.ml; // older entries had no hydration value
const dayTotal = k => getLog(k).reduce((a, x) => a + hyd(x), 0);
const goals = () => JSON.parse(store.getItem('goals') || '{}'); // goal snapshot per day
const goalFor = k => goals()[k] ?? settings.goal;
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fmt = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const num = n => Math.round(n).toLocaleString('vi');
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return dayKey(d); };

function reminderTimes() {
  const out = [], s = toMin(settings.start), e = toMin(settings.end), step = Math.max(15, +settings.every || 60);
  for (let m = s; m <= e; m += step) out.push(m);
  return out;
}

function snapshotGoal() {
  const g = goals(); g[todayKey()] = settings.goal; store.setItem('goals', JSON.stringify(g));
}

// ---------- Streaks & badges ----------
const hitDay = k => dayTotal(k) >= goalFor(k);
function currentStreak() {
  let n = 0, i = hitDay(daysAgo(0)) ? 0 : 1;
  while (hitDay(daysAgo(i))) { n++; i++; }
  return n;
}
function allDays() {
  return storeKeys().filter(k => k.startsWith('log-')).map(k => k.slice(4)).sort();
}
function bestStreak() {
  const hits = new Set(allDays().filter(hitDay));
  let best = 0;
  hits.forEach(k => {
    const d = new Date(k + 'T12:00'); d.setDate(d.getDate() - 1);
    if (hits.has(dayKey(d))) return; // not the start of a run
    let n = 0; const c = new Date(k + 'T12:00');
    while (hits.has(dayKey(c))) { n++; c.setDate(c.getDate() + 1); }
    best = Math.max(best, n);
  });
  return best;
}
function badgeList() {
  const days = allDays();
  const entries = days.reduce((a, k) => a + getLog(k).length, 0);
  const liters = days.reduce((a, k) => a + dayTotal(k), 0) / 1000;
  const best = bestStreak(), hits = days.filter(hitDay).length;
  return [
    { e: '💧', n: 'Ngụm đầu tiên', d: 'Ghi lần uống đầu', ok: entries > 0 },
    { e: '🎯', n: 'Đủ nước', d: 'Đạt mục tiêu 1 ngày', ok: hits >= 1 },
    { e: '🔥', n: 'Khởi động', d: 'Chuỗi 3 ngày', ok: best >= 3 },
    { e: '⚡', n: 'Một tuần', d: 'Chuỗi 7 ngày', ok: best >= 7 },
    { e: '🌊', n: 'Đại dương', d: 'Tổng 50 lít', ok: liters >= 50 },
    { e: '🏆', n: 'Bền bỉ', d: 'Chuỗi 30 ngày', ok: best >= 30 },
  ];
}

// ---------- Render ----------
function renderToday() {
  const log = getLog(), total = dayTotal(todayKey()), goal = settings.goal;
  const pct = Math.min(total / goal, 1);
  $('total').textContent = num(total);
  $('goalTxt').textContent = num(goal);
  $('water').style.height = (pct * 100) + '%';

  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), h = now.getHours();
  $('hello').textContent = h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  const next = reminderTimes().find(m => m > nowMin);
  const done = total >= goal;
  $('nextTxt').textContent = done ? 'Tuyệt vời, đã đủ nước hôm nay 🎉' : `Đã được ${Math.round(pct * 100)}% mục tiêu`;
  $('left').textContent = num(Math.max(goal - total, 0));
  $('next').textContent = next !== undefined && !(done && settings.stopWhenDone) ? fmt(next) : '--:--';
  $('cups').textContent = log.length;
  const s = currentStreak();
  $('streakPill').textContent = $('streakPill2').textContent = `🔥 ${s} ngày`;

  $('quick').innerHTML = '';
  const tiles = [['water', settings.cup], ['water', 500], ['coffee', 200]];
  tiles.forEach(([type, ml]) => {
    const b = document.createElement('button');
    b.className = 'tile';
    b.innerHTML = `<span class="ic">${DRINKS[type].icon}</span><span class="ml">${ml} ml</span><span class="sub">${DRINKS[type].name}</span>`;
    b.onclick = () => addEntry(type, ml);
    $('quick').appendChild(b);
  });
  const more = document.createElement('button');
  more.className = 'tile';
  more.innerHTML = `<span class="ic">＋</span><span class="ml">Khác</span><span class="sub">Tuỳ chọn</span>`;
  more.onclick = () => openSheet('drinkSheet');
  $('quick').appendChild(more);

  $('log').innerHTML = '';
  $('empty').style.display = log.length ? 'none' : 'block';
  log.slice().reverse().forEach(x => {
    const d = DRINKS[x.type || 'water'];
    const row = document.createElement('div');
    row.className = 'row';
    const counted = hyd(x) !== x.ml ? ` · tính ${num(hyd(x))} ml` : '';
    row.innerHTML = `<div class="dot">${d.icon}</div><div class="grow"><div>${d.name} ${num(x.ml)} ml</div>
      <div class="t">${new Date(x.t).toLocaleTimeString('vi', { hour: '2-digit', minute: '2-digit' })}${counted}</div></div>`;
    const del = document.createElement('button');
    del.className = 'x'; del.textContent = '✕'; del.setAttribute('aria-label', 'Xoá');
    del.onclick = () => { setLog(getLog().filter(y => y.t !== x.t)); render(); };
    row.appendChild(del);
    $('log').appendChild(row);
  });
}

function renderStats() {
  const days = [...Array(7)].map((_, i) => daysAgo(6 - i));
  const totals = days.map(dayTotal);
  const maxV = Math.max(settings.goal, ...totals) * 1.1;
  const chart = $('chart');
  chart.innerHTML = `<div class="goal-line" style="bottom:${(settings.goal / maxV) * 122 + 24}px"></div>`;
  days.forEach((k, i) => {
    const d = new Date(k + 'T12:00');
    const bar = document.createElement('div');
    bar.className = 'bar' + (totals[i] >= goalFor(k) ? ' ok' : '') + (i === 6 ? ' today' : '');
    bar.innerHTML = `<i style="height:${(totals[i] / maxV) * 122}px" title="${num(totals[i])} ml"></i>
      <span>${i === 6 ? 'Nay' : d.toLocaleDateString('vi', { weekday: 'short' }).replace(/^Th(ứ)? /, 'T')}</span>`;
    chart.appendChild(bar);
  });
  const logged = totals.filter(t => t > 0);
  $('avg').textContent = num(logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0);
  $('hit').textContent = `${days.filter(hitDay).length}/7`;
  $('best').textContent = bestStreak();

  $('badges').innerHTML = badgeList().map(b =>
    `<div class="badge ${b.ok ? '' : 'locked'}"><div class="e">${b.e}</div><b>${b.n}</b><span>${b.d}</span></div>`).join('');
}

function render() { snapshotGoal(); renderToday(); renderStats(); if (typeof renderWatch === "function" && $("wRange")) renderWatch(); }

// ---------- Adding drinks, undo, celebration ----------
let lastAdded = null, toastTimer;
function addEntry(type, ml) {
  const wasDone = dayTotal(todayKey()) >= settings.goal;
  const entry = { t: Date.now(), ml, type, h: Math.round(ml * DRINKS[type].f) };
  const l = getLog(); l.push(entry); setLog(l);
  lastAdded = entry;
  navigator.vibrate?.(15);
  showToast(`Đã thêm ${DRINKS[type].name.toLowerCase()} ${ml} ml`);
  render();
  if (!wasDone && dayTotal(todayKey()) >= settings.goal) celebrate();
  if (settings.health) logToHealth(entry.h);
}

// Apple Health: a web app can't write to Health directly, so we run the user's
// Shortcut (Get Numbers from Input -> Log Health Sample: Water) with the amount as text input.
function logToHealth(ml) {
  const name = encodeURIComponent(settings.shortcutName || DEFAULTS.shortcutName);
  setTimeout(() => { location.href = `shortcuts://run-shortcut?name=${name}&input=text&text=${ml}`; }, 350);
}
function showToast(msg) {
  $('toastTxt').textContent = msg;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4000);
}
$('undoBtn').onclick = () => {
  if (lastAdded) { setLog(getLog().filter(y => y.t !== lastAdded.t)); lastAdded = null; render(); }
  $('toast').classList.remove('on');
};
function celebrate() {
  const icons = ['💧', '🎉', '✨', '💙'];
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('div');
    s.className = 'confetti';
    s.textContent = icons[i % icons.length];
    s.style.left = Math.random() * 100 + 'vw';
    s.style.animationDelay = Math.random() * 0.6 + 's';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 3200);
  }
}

// ---------- Sheets ----------
function openSheet(id) { $(id).classList.add('on'); $('scrim').classList.add('on'); }
function closeSheets() { document.querySelectorAll('.sheet').forEach(s => s.classList.remove('on')); $('scrim').classList.remove('on'); }
$('scrim').onclick = closeSheets;

let pickType = 'water', pickMl = 250;
function renderPicker() {
  $('types').innerHTML = '';
  Object.entries(DRINKS).forEach(([k, d]) => {
    const b = document.createElement('button');
    b.className = 'tile' + (k === pickType ? ' on' : '');
    b.innerHTML = `<span class="ic">${d.icon}</span><span class="sub" style="margin:0">${d.name}</span>`;
    b.onclick = () => { pickType = k; renderPicker(); };
    $('types').appendChild(b);
  });
  $('amt').textContent = pickMl;
  const f = DRINKS[pickType].f;
  $('hint').textContent = f === 1 ? 'Tính đủ 100% vào mục tiêu' : `Tính ${Math.round(f * 100)}% vào mục tiêu (${Math.round(pickMl * f)} ml)`;
}
$('minus').onclick = () => { pickMl = Math.max(50, pickMl - 50); renderPicker(); };
$('plus').onclick = () => { pickMl = Math.min(2000, pickMl + 50); renderPicker(); };
$('addDrink').onclick = () => { addEntry(pickType, pickMl); closeSheets(); };

function calcGoal() {
  const w = +$('weight').value || settings.weight;
  return Math.round((w * 35 + +$('activity').value + ($('hot').checked ? 500 : 0)) / 50) * 50;
}
$('calcOpen').onclick = e => {
  e.preventDefault();
  $('weight').value = settings.weight; $('activity').value = settings.activity;
  $('calcRes').textContent = num(calcGoal());
  openSheet('calcSheet');
};
['weight', 'activity', 'hot'].forEach(id => $(id).oninput = () => $('calcRes').textContent = num(calcGoal()));
$('applyGoal').onclick = () => {
  settings.goal = calcGoal(); settings.weight = +$('weight').value; settings.activity = +$('activity').value;
  saveSettings(); $('goal').value = settings.goal; closeSheets(); render();
  showToast(`Mục tiêu mới: ${num(settings.goal)} ml`);
};

// ---------- Tabs ----------
document.querySelectorAll('.tabbar button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabbar button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === b.dataset.p));
  window.scrollTo(0, 0);
});

// ---------- Settings ----------
['goal', 'start', 'end', 'every', 'cup'].forEach(k => {
  $(k).value = settings[k];
  $(k).onchange = () => { settings[k] = $(k).type === 'number' ? +$(k).value : $(k).value; saveSettings(); render(); };
});
$('health').checked = settings.health;
$('health').onchange = () => {
  settings.health = $('health').checked; saveSettings();
  if (settings.health) $('healthHelp').style.display = 'block';
};
$('shortcutName').value = settings.shortcutName;
$('scName2').textContent = settings.shortcutName;
$('shortcutName').onchange = () => {
  settings.shortcutName = $('shortcutName').value.trim() || DEFAULTS.shortcutName;
  $('shortcutName').value = $('scName2').textContent = settings.shortcutName; saveSettings();
};
$('healthHelpBtn').onclick = e => {
  e.preventDefault();
  const h = $('healthHelp'); h.style.display = h.style.display === 'none' ? 'block' : 'none';
};
$('stopWhenDone').checked = settings.stopWhenDone;
$('stopWhenDone').onchange = () => { settings.stopWhenDone = $('stopWhenDone').checked; saveSettings(); render(); };

// ---------- Notifications (iOS: only for Home Screen apps, only while open) ----------
async function notify() {
  const total = dayTotal(todayKey());
  if (Notification.permission !== 'granted') return;
  if (total >= settings.goal && settings.stopWhenDone) return;
  const reg = await navigator.serviceWorker.ready;
  reg.showNotification('Đến giờ uống nước 💧', { body: `Còn ${num(Math.max(settings.goal - total, 0))} ml nữa là đủ hôm nay.`, icon: 'icon-192.png', tag: 'water' });
}
let lastFired = null;
setInterval(() => {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  if (reminderTimes().includes(m) && lastFired !== m) { lastFired = m; notify(); }
  renderToday();
}, 30000);

$('notifBtn').onclick = async () => {
  if (!('Notification' in window)) { alertBanner('Trên iPhone, hãy thêm app vào Màn hình chính trước rồi mở lại để bật thông báo.'); return; }
  const p = await Notification.requestPermission();
  $('notifBtn').textContent = p === 'granted' ? '🔔 Đã bật thông báo' : 'Thông báo bị chặn';
};

function buildIcs(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//uong-nuoc//VI', 'CALSCALE:GREGORIAN'];
  const dt = d => dayKey(d).replace(/-/g, '') + 'T' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '00';
  events.forEach(({ uid, start, repeat, summary }) => {
    const endD = new Date(start.getTime() + 5 * 60000);
    lines.push('BEGIN:VEVENT', `UID:${uid}@uong-nuoc`, `DTSTAMP:${stamp}`, `DTSTART:${dt(start)}`, `DTEND:${dt(endD)}`,
      ...(repeat ? ['RRULE:FREQ=DAILY'] : []), `SUMMARY:${summary}`, 'DESCRIPTION:Uống một ly nước nhé.', 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Uống nước', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return new Blob([lines.join('\r\n')], { type: 'text/calendar' });
}

// Calendar file: one daily repeating event with an alarm per reminder time.
// Calendar alarms fire even when the app is closed, and iPhone mirrors them to the watch.
function downloadReminders() {
  const today = new Date(); today.setSeconds(0, 0);
  const events = reminderTimes().map(m => {
    const d = new Date(today); d.setHours(Math.floor(m / 60), m % 60);
    return { uid: 'daily-' + fmt(m).replace(':', ''), start: d, repeat: true, summary: '💧 Uống nước' };
  });
  download(buildIcs(events), 'nhac-uong-nuoc.ics');
}
$('icsBtn').onclick = downloadReminders;
$('icsBtn2').onclick = downloadReminders;

// ---------- Huawei Watch GT 4 ----------
function renderWatch() {
  $('watchStatus').textContent = settings.watchSetup ? 'Đã cài · đồng hồ sẽ rung khi đến giờ uống' : 'Chưa cài · bấm để cài tự động';
  $('watchOpen').classList.toggle('ok', !!settings.watchSetup);
  $('wRange').textContent = `${settings.start} đến ${settings.end}`;
  $('wEvery').textContent = settings.every;
}
$('watchOpen').onclick = $('watchOpen2').onclick = () => { renderWatch(); renderAuto(); openSheet('watchSheet'); };
$('watchDone').onclick = () => { settings.watchSetup = true; saveSettings(); renderWatch(); closeSheets(); showToast('Đã lưu: đồng hồ sẽ nhắc bạn uống nước'); };
$('testNotif').onclick = async () => {
  try {
    if (!('Notification' in window)) throw 0;
    if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') throw 0;
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('Thử nhắc uống nước 💧', { body: 'Nếu đồng hồ rung là đã cài đúng.', icon: 'icon-192.png', tag: 'water-test' });
    showToast('Đã gửi thông báo thử');
  } catch {
    showToast('Chưa gửi được. Hãy dùng “Nhắc thử sau 2 phút”.');
  }
};
// ---------- One-button setup ----------
// iOS needs a fresh tap for each download/permission prompt, so the same button
// runs one step per tap and moves on by itself.
const AUTO = [
  { label: 'Thêm lịch nhắc hằng ngày vào iPhone', hint: 'iPhone mở lịch: bấm “Thêm tất cả”, rồi quay lại đây.',
    run: async () => { downloadReminders(); } },
  { label: 'Bật thông báo của app', hint: 'Bấm “Cho phép” khi iPhone hỏi.',
    run: async () => { if ('Notification' in window) await Notification.requestPermission().catch(() => {}); } },
  { label: 'Gửi nhắc thử sau 2 phút', hint: 'Bấm “Thêm”, rồi khoá iPhone và chờ đồng hồ rung.',
    run: async () => { $('testIcs').onclick(); } },
];
let autoStep = 0;
function renderAuto() {
  $('autoList').innerHTML = AUTO.map((a, i) =>
    `<div class="astep ${i < autoStep ? 'done' : i === autoStep ? 'now' : ''}"><span class="st">${i < autoStep ? '✓' : i + 1}</span><div class="grow">${a.label}</div></div>`).join('');
  const done = autoStep >= AUTO.length;
  $('autoBtn').textContent = done ? '✓ Xong, đóng lại' : autoStep === 0 ? '⚡ Cài đặt tự động' : `Tiếp tục (bước ${autoStep + 1}/${AUTO.length})`;
  $('autoHint').textContent = done ? 'Nếu đồng hồ chưa rung, kiểm tra lại việc bật trong Huawei Health ở dưới.' : AUTO[autoStep].hint;
}
$('autoBtn').onclick = async () => {
  if (autoStep >= AUTO.length) { closeSheets(); return; }
  try { await AUTO[autoStep].run(); } catch {}
  autoStep++;
  if (autoStep >= AUTO.length) { settings.watchSetup = true; saveSettings(); renderWatch(); }
  renderAuto();
};

$('testIcs').onclick = () => {
  const d = new Date(Date.now() + 2 * 60000); d.setSeconds(0, 0);
  download(buildIcs([{ uid: 'test-' + Date.now(), start: d, repeat: false, summary: '💧 Thử nhắc uống nước' }]), 'thu-nhac-2-phut.ics');
  showToast(`Thêm vào Lịch, rồi khoá iPhone. Nhắc lúc ${fmt(d.getHours() * 60 + d.getMinutes())}`);
};

// ---------- Backup ----------
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
}
$('exportBtn').onclick = () => {
  const data = {};
  storeKeys().filter(k => k.startsWith('log-') || k === 'settings' || k === 'goals').forEach(k => data[k] = store.getItem(k));
  download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `uong-nuoc-${todayKey()}.json`);
};
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async () => {
  try {
    const data = JSON.parse(await $('importFile').files[0].text());
    Object.entries(data).forEach(([k, v]) => { if (k.startsWith('log-') || k === 'settings' || k === 'goals') store.setItem(k, v); });
    location.reload();
  } catch { showToast('File không hợp lệ'); }
};

// ---------- Startup ----------
function alertBanner(msg) { $('banner').textContent = msg; $('banner').style.display = 'block'; }
const isIOS = /iPhone|iPad/.test(navigator.userAgent);
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (isIOS && !standalone) alertBanner('Mở bằng Safari, bấm nút Chia sẻ rồi chọn “Thêm vào Màn hình chính” để dùng như app.');
if ('Notification' in window && Notification.permission === 'granted') $('notifBtn').textContent = '🔔 Đã bật thông báo';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
renderPicker();
renderWatch();
render();
