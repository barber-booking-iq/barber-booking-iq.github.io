/* منظومة حجز مواعيد الحلاقة - النواة: البيانات، الأدوات، واجهة الزبون */
(() => {
'use strict';
const BB = window.BB = {};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const t2m = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const m2t = m => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
const m2h = m => { let h = Math.floor(m / 60) % 24; const mi = m % 60; const ap = h >= 12 ? 'م' : 'ص'; h = h % 12 || 12; return h + ':' + pad(mi) + ' ' + ap; };
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const fmtD = s => { const d = parse(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
const uid = () => Math.random().toString(36).slice(2, 10);
const ST = { pending: ['بانتظار التأكيد', 'warn'], confirmed: ['مؤكد', 'info'], arrived: ['وصل', 'violet'], done: ['مكتمل', 'ok'], cancelled: ['ملغي', 'mute'], noshow: ['لم يحضر', 'bad'] };
const ACTIVE = ['pending', 'confirmed', 'arrived', 'done'];
const COLORS = ['#c62f2f', '#1d5cc0', '#157347', '#9a5b00', '#6a3fb5', '#0e7490', '#be185d', '#475569'];
const KEY = 'barber_booking_v1';

Object.assign(BB, { $, $$, esc, pad, iso, parse, today, addDays, nowMin, t2m, m2t, m2h, DAYS, MONTHS, fmtD, uid, ST, ACTIVE, COLORS });

/* ---------- تخزين ---------- */
let storageOK = true;
function load() { try { const r = localStorage.getItem(KEY); if (r) { const d = JSON.parse(r); if (d && d.settings && d.bookings) return d; } } catch (e) { storageOK = false; } return null; }
function save() { if (BB.hookSave) { BB.hookSave(); return; } try { localStorage.setItem(KEY, JSON.stringify(BB.DB)); storageOK = true; } catch (e) { storageOK = false; } }
BB.save = save;
BB.load = load;
BB.storageOK = () => storageOK;

function defaults() {
  return {
    name: 'مصطفى الحلاق', tagline: 'حلاقة رجالية · عناية بالشعر واللحية', phone: '', whatsapp: '',
    address: '', currency: 'د.ع',
    hours: [0, 1, 2, 3, 4, 5, 6].map(d => ({ open: true, from: d === 5 ? '14:00' : '10:00', to: '22:00' })),
    slot: 30, buffer: 5, smart: true, horizon: 14, minNotice: 60, cancelHours: 2, autoConfirm: true, maxActive: 3, loyaltyEvery: 10,
    closedDates: [], pin: '1234',
    msgs: {
      confirm: 'مرحباً {name}، تم تأكيد حجزك في {salon}.\nالموعد: {date} الساعة {time}\nالخدمات: {services}\nالمبلغ: {price}\nنتشرف بزيارتك.',
      reminder: 'تذكير من {salon}: موعدك {date} الساعة {time}. بانتظارك. للتغيير أو الإلغاء يرجى التواصل معنا.',
      cancel: 'عزيزي {name}، تم إلغاء موعدك بتاريخ {date} الساعة {time}. للحجز من جديد تواصل معنا.',
      advance: 'مرحباً {name}، تقدّم موعدك في {salon}. موعدك الجديد الساعة {time}. تقدر تحضر من الآن.',
      freed: 'مرحباً {name}، تحرر موعد مبكر في {salon} الساعة {time}.\n\nللحضور الساعة {time} اضغط هنا:\n{yes}\n\nلإبقاء موعدك الأصلي الساعة {orig} اضغط هنا:\n{no}'
    }
  };
}

function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function seed() {
  const D = { v: 1, demo: true, settings: defaults(), barbers: [], services: [], bookings: [], customers: {} };
  D.services = [
    { id: 's1', name: 'حلاقة شعر', cat: 'الشعر', dur: 30, price: 8000, active: true },
    { id: 's2', name: 'حلاقة أطفال', cat: 'الشعر', dur: 20, price: 6000, active: true },
    { id: 's3', name: 'صبغة شعر', cat: 'الشعر', dur: 60, price: 15000, active: true },
    { id: 's4', name: 'تحديد لحية', cat: 'اللحية', dur: 15, price: 5000, active: true },
    { id: 's5', name: 'حلاقة شعر + لحية', cat: 'باقات', dur: 45, price: 12000, active: true },
    { id: 's6', name: 'تنظيف بشرة', cat: 'العناية', dur: 30, price: 15000, active: true },
    { id: 's7', name: 'حلاقة عريس', cat: 'باقات', dur: 120, price: 50000, active: true }
  ];
  D.barbers = [
    { id: 'b1', name: 'مصطفى الحلاق', title: 'حلاقة رجالية', color: COLORS[0], active: true, days: [1, 1, 1, 1, 1, 1, 1].map(Boolean), start: '', end: '', bfrom: '15:00', bto: '16:00', off: [] }
  ];
  BB.DB = D;
  const R = rng(7);
  const people = [['أحمد كريم', '07701110001'], ['علي حسن', '07701110002'], ['محمد جاسم', '07701110003'], ['حيدر نعمة', '07701110004'], ['زيد الكعبي', '07701110005'], ['مرتضى فاضل', '07701110006'], ['سجاد عباس', '07701110007'], ['يوسف عدنان', '07701110008'], ['كرار صالح', '07701110009'], ['عمر طارق', '07701110010'], ['باقر هادي', '07701110011'], ['ليث ماجد', '07701110012']];
  const t = today();
  for (let off = -45; off <= 3; off++) {
    const date = addDays(t, off);
    D.barbers.forEach(b => {
      const w = barberWindow(b, date); if (!w) return;
      const n = off < 0 ? 2 + Math.floor(R() * 4) : off === 0 ? 3 : 2;
      for (let k = 0; k < n * 3 && D.bookings.filter(x => x.date === date && x.barberId === b.id).length < n; k++) {
        const ids = R() < .7 ? [D.services[Math.floor(R() * 6)]] : [D.services[0], D.services[3]];
        const dur = ids.reduce((a, s) => a + s.dur, 0);
        const start = w[0] + Math.floor(R() * Math.max(1, (w[1] - w[0] - dur) / 15)) * 15;
        if (!slotOK(b, date, start, dur)) continue;
        const p = people[Math.floor(R() * people.length)];
        let status;
        if (off < 0) status = R() < .86 ? 'done' : (R() < .5 ? 'noshow' : 'cancelled');
        else if (off === 0) status = start + dur <= nowMin() ? 'done' : (start <= nowMin() ? 'arrived' : 'confirmed');
        else status = R() < .2 ? 'pending' : 'confirmed';
        D.bookings.push({ id: uid(), code: genCode(), date, start, dur, barberId: b.id, barberName: b.name, svcs: ids.map(s => ({ id: s.id, name: s.name, price: s.price, dur: s.dur })), price: ids.reduce((a, s) => a + s.price, 0), name: p[0], phone: p[1], notes: '', status, created: Date.now() - 86400000 * 2, source: R() < .6 ? 'online' : 'admin', demo: true });
      }
    });
  }
  D.customers['07701110001'] = { vip: true, blocked: false, note: 'يفضل مقص رقم 2 على الجوانب' };
  return D;
}

/* ---------- محرك المواعيد ---------- */
const S = () => BB.DB.settings;

/* ---------- التنبيهات: صوت + إشعار الجهاز ---------- */
const NOTI = BB.notify = {
  supported: () => 'Notification' in window,
  perm: () => (NOTI.supported() ? Notification.permission : 'unsupported'),
  soundOn: () => { try { return localStorage.getItem('bb_snd') !== '0'; } catch (e) { return true; } },
  setSound: v => { try { localStorage.setItem('bb_snd', v ? '1' : '0'); } catch (e) {} },
  unlock() { try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = NOTI.ctx || (NOTI.ctx = new C()); if (c.state === 'suspended') c.resume(); } catch (e) {} },
  beep() {
    try {
      NOTI.unlock(); const c = NOTI.ctx; if (!c) return; const t = c.currentTime;
      [[880, 0], [1175, .2], [1568, .4]].forEach(([f, o]) => { const os = c.createOscillator(), g = c.createGain(); os.type = 'sine'; os.frequency.value = f;
        g.gain.setValueAtTime(.0001, t + o); g.gain.exponentialRampToValueAtTime(.4, t + o + .02); g.gain.exponentialRampToValueAtTime(.0001, t + o + .32);
        os.connect(g); g.connect(c.destination); os.start(t + o); os.stop(t + o + .35); });
    } catch (e) {}
  },
  async show(title, body, tag) {
    if (NOTI.soundOn()) NOTI.beep();
    try {
      if (NOTI.perm() === 'granted' && document.hidden) {
        const o = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar', vibrate: [200, 100, 200], renotify: !!tag };
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
        if (reg) reg.showNotification(title, o); else new Notification(title, o);
      }
    } catch (e) {}
  },
  async ask() { try { if (NOTI.supported() && Notification.permission === 'default') await Notification.requestPermission(); } catch (e) {} NOTI.beep(); return NOTI.perm(); }
};
document.addEventListener('pointerdown', () => NOTI.unlock(), { once: true });
try { if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); BB.installEv = e; try { if (BB.render && !document.querySelector('.modal-wrap')) BB.render(true); } catch (x) {} });
window.addEventListener('appinstalled', () => { BB.installEv = null; try { BB.render(true); } catch (x) {} });

const SINGLE = true; /* حلاق واحد: مصطفى */
const allBarbers = () => BB.DB.barbers.filter(b => !b.deleted);
const activeBarbers = () => allBarbers().filter(b => b.active);
const allServices = () => BB.DB.services.filter(s => !s.deleted);
const activeServices = () => allServices().filter(s => s.active);
const isClosedDate = date => S().closedDates.some(c => c.date === date);
function salonWindow(date) {
  const h = S().hours[parse(date).getDay()];
  if (!h || !h.open || isClosedDate(date)) return null;
  const a = t2m(h.from), z = t2m(h.to); return z > a ? [a, z] : null;
}
function barberWindow(b, date) {
  if (!b.active || b.deleted) return null;
  const d = parse(date).getDay();
  if (!b.days[d] || (b.off || []).includes(date)) return null;
  const sw = salonWindow(date); if (!sw) return null;
  const from = Math.max(sw[0], b.start ? t2m(b.start) : 0), to = Math.min(sw[1], b.end ? t2m(b.end) : 1440);
  return to > from ? [from, to] : null;
}
const bufMin = () => Math.max(0, +S().buffer || 0);
function clash(bid, date, s, dur, ex) {
  const f = bufMin();
  return BB.DB.bookings.find(x => x.barberId === bid && x.date === date && ACTIVE.includes(x.status) && x.id !== ex && s < x.start + x.dur + f && s + dur + f > x.start);
}
function inBreak(b, s, dur) { if (!b.bfrom || !b.bto) return false; return s < t2m(b.bto) && s + dur > t2m(b.bfrom); }
function slotOK(b, date, s, dur, ex) {
  const w = barberWindow(b, date); if (!w || s < w[0] || s + dur > w[1]) return false;
  if (inBreak(b, s, dur)) return false;
  return !clash(b.id, date, s, dur, ex);
}
const minGap = () => { const l = activeServices().map(x => +x.dur).filter(Boolean); return l.length ? Math.min(...l) : 15; };
function slotsFor(b, date, dur) {
  const w = barberWindow(b, date); if (!w) return [];
  const t = today(); if (date < t) return [];
  const minStart = date === t ? nowMin() + S().minNotice : 0;
  const step = S().slot, f = bufMin(), smart = S().smart !== false;
  const bks = BB.DB.bookings.filter(x => x.barberId === b.id && x.date === date && ACTIVE.includes(x.status));
  const cand = new Set();
  for (let s = w[0]; s + dur <= w[1]; s += step) cand.add(s);
  if (smart) {
    cand.add(w[0]);
    bks.forEach(x => cand.add(x.start + x.dur + f));
    if (b.bfrom && b.bto) cand.add(t2m(b.bto));
  }
  const ok = [...cand].filter(s => s >= w[0] && s + dur <= w[1] && s >= minStart && slotOK(b, date, s, dur)).sort((a, z) => a - z);
  if (!smart) return ok;
  const g = minGap(); const bk = b.bfrom && b.bto ? [t2m(b.bfrom), t2m(b.bto)] : null;
  const clean = ok.filter(s => {
    let prev = w[0]; bks.forEach(x => { const e = x.start + x.dur + f; if (e <= s && e > prev) prev = e; }); if (bk && bk[1] <= s && bk[1] > prev) prev = bk[1];
    let next = w[1]; bks.forEach(x => { if (x.start >= s + dur + f && x.start < next) next = x.start; }); if (bk && bk[0] >= s + dur && bk[0] < next) next = bk[0];
    const before = s - prev, after = next - (s + dur + (next === w[1] ? 0 : f));
    return !(before > 0 && before < g) && !(after > 0 && after < g);
  });
  return clean.length ? clean : ok;
}
function genCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) { let c = ''; for (let i = 0; i < 5; i++) c += a[Math.floor(Math.random() * a.length)]; if (!BB.DB || !BB.DB.bookings.some(b => b.code === c)) return c; }
}
const bookingsOn = d => BB.DB.bookings.filter(b => b.date === d).sort((a, b) => a.start - b.start);
const sumP = l => l.reduce((a, s) => a + (+s.price || 0), 0);
const sumD = l => l.reduce((a, s) => a + (+s.dur || 0), 0);
const money = n => Number(n || 0).toLocaleString('en-US') + ' ' + S().currency;
const bookingTime = b => parse(b.date).getTime() + b.start * 60000;
const custInfo = p => BB.DB.customers[p] || {};
const barberOf = id => BB.DB.barbers.find(b => b.id === id);
const colorOf = id => (barberOf(id) || {}).color || '#64748b';

function normPhone(p) {
  let s = String(p || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d]/g, '');
  if (s.startsWith('00964')) s = s.slice(5); else if (s.startsWith('964')) s = s.slice(3);
  if (s.length === 10 && s[0] === '7') s = '0' + s;
  return s;
}
const validPhone = p => /^07\d{9}$/.test(p);
function waLink(phone, msg) {
  const p = normPhone(phone); const intl = p.startsWith('0') ? '964' + p.slice(1) : p;
  return 'https://wa.me/' + intl + '?text=' + encodeURIComponent(msg);
}
function fillMsg(t, b) {
  const sw = normPhone(S().whatsapp || S().phone || '');
  const base = new URL('r.html', location.href).href; const online = !!(BB.net && BB.net.fb);
  const rep = (a, t) => online ? base + '?b=' + b.id + '&a=' + a : validPhone(sw) ? base + '?a=' + a + '&t=' + t + '&w=' + sw : '';
  const m = { name: b.name, date: fmtD(b.date), time: m2h(b.start), orig: m2h(b._orig ?? b.start), barber: b.barberName, services: b.svcs.map(s => s.name).join(' + '), price: money(b.price), code: b.code, salon: S().name,
    yes: rep('y', b.start), no: rep('n', b._orig ?? b.start) };
  return String(t).replace(/\{(\w+)\}/g, (_, k) => m[k] ?? '');
}
const waCust = (b, kind) => waLink(b.phone, fillMsg(S().msgs[kind], b));

function createBooking(o) {
  const b = barberOf(o.barberId);
  const bk = { id: uid(), code: genCode(), date: o.date, start: o.start, dur: o.dur, barberId: o.barberId, barberName: b ? b.name : '', svcs: o.svcs.map(s => ({ id: s.id, name: s.name, price: s.price, dur: s.dur })), price: o.price ?? sumP(o.svcs), name: o.name, phone: o.phone, notes: o.notes || '', status: o.status, created: Date.now(), source: o.source };
  BB.DB.bookings.push(bk); save(); return bk;
}

BB.seed = seed;
Object.assign(BB, { SINGLE, S, allBarbers, activeBarbers, allServices, activeServices, salonWindow, barberWindow, clash, slotOK, slotsFor, inBreak, bookingsOn, sumP, sumD, money, bookingTime, custInfo, barberOf, colorOf, normPhone, validPhone, waLink, fillMsg, waCust, createBooking, genCode, isClosedDate, defaults });

/* ---------- واجهة: مودال وتنبيه ---------- */
function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), bad ? 4200 : 2400);
}
function closeModal() { $$('.modal-wrap').forEach(m => m.remove()); document.body.classList.remove('lock'); }
function modal(title, body, foot, opts = {}) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal-wrap';
  m.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="m-head"><h3>${esc(title)}</h3><button class="icon-btn" data-act="close" aria-label="إغلاق">×</button></div><div class="m-body">${body}</div>${foot ? `<div class="m-foot">${foot}</div>` : ''}</div>`;
  m.addEventListener('mousedown', e => { if (e.target === m) closeModal(); });
  $('#modal-root').appendChild(m); document.body.classList.add('lock');
  const f = m.querySelector('input:not([type=checkbox]):not([type=radio]),select,textarea'); if (f && !opts.nofocus) f.focus();
}
let pendingYes = null;
function ask(msg, yesLabel, fn, danger = true) {
  modal('تأكيد', `<p>${esc(msg)}</p>`, `<button class="btn ${danger ? 'danger' : 'primary'}" data-act="askyes">${esc(yesLabel)}</button><button class="btn" data-act="close">تراجع</button>`, { nofocus: true });
  pendingYes = fn;
}
async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg || 'تم النسخ'); }
  catch (e) { modal('انسخ النص يدوياً', `<textarea id="cp-area" rows="8" readonly>${esc(text)}</textarea>`, `<button class="btn" data-act="close">إغلاق</button>`); const a = $('#cp-area'); a && a.select(); }
}
Object.assign(BB, { toast, modal, closeModal, ask, copyText });
BB.runYes = () => { closeModal(); const f = pendingYes; pendingYes = null; f && f(); };

/* ---------- حالة الواجهة ---------- */
const ROLE = window.BB_ROLE || '';
const ui = BB.ui = { mode: ROLE === 'admin' ? 'admin' : ROLE === 'customer' ? 'book' : location.hash === '#admin' ? 'admin' : 'book', tab: 'home', day: today(), bf: { range: 'today', date: today(), status: 'all', barber: 'all', q: '' }, cq: '', rr: '30' };
let adminOK = false; try { adminOK = sessionStorage.getItem('bb_admin') === '1'; } catch (e) {}
BB.isAdmin = () => adminOK;
BB.setAdmin = v => { adminOK = v; try { sessionStorage.setItem('bb_admin', v ? '1' : '0'); } catch (e) {} };
const freshBook = () => ({ result: null, busy: false, lost: false, step: 1, tab: 'new', svcs: [], barber: 'any', date: null, time: null, name: '', phone: '', notes: '', done: null, err: '', mine: { phone: '', searched: false } });
let book = BB.book = freshBook();
BB.resetBook = () => { BB.book = book = freshBook(); };

/* ---------- واجهة الزبون ---------- */
const totalDur = () => sumD(selSvcs());
const grpOf = s => (s.grp !== undefined ? s.grp : /^حلاقة/.test(s.name || '') ? 'حلاقة' : '') || '';
BB.grpOf = grpOf;
const selSvcs = () => book.svcs.map(id => allServices().find(s => s.id === id)).filter(Boolean);

function availFor(date) {
  const list = book.barber === 'any' ? activeBarbers() : activeBarbers().filter(b => b.id === book.barber);
  const dur = totalDur(); const map = new Map();
  list.forEach(b => slotsFor(b, date, dur).forEach(s => { if (!map.has(s)) map.set(s, []); map.get(s).push(b.id); }));
  return { map, open: list.some(b => barberWindow(b, date)) };
}
function dateStatus(date) { const a = availFor(date); return !a.open ? 'closed' : a.map.size ? 'ok' : 'full'; }
function pickBarber(date, time) {
  const ids = (availFor(date).map.get(time) || []);
  if (book.barber !== 'any') return ids.includes(book.barber) ? book.barber : null;
  if (!ids.length) return null;
  const load = id => bookingsOn(date).filter(x => x.barberId === id && ACTIVE.includes(x.status)).reduce((a, x) => a + x.dur, 0);
  return ids.slice().sort((a, b) => load(a) - load(b))[0];
}

function navHTML() {
  const admin = ui.mode === 'admin';
  try { document.title = S().name + ' · ' + (admin ? 'الإدارة' : 'حجز موعد'); } catch (e) {}
  return `<div class="brand"><span class="logo" aria-hidden="true"></span><span class="t">${esc(S().name)}</span></div>
  ${ROLE ? (admin ? '<span class="role-tag">لوحة الإدارة</span>' : '') : `<div class="seg" role="tablist" aria-label="الواجهة"><button role="tab" data-act="mode" data-v="book" class="${!admin ? 'on' : ''}">حجز موعد</button><button role="tab" data-act="mode" data-v="admin" class="${admin ? 'on' : ''}">الإدارة</button></div>`}
  ${BB.installEv ? `<button class="btn sm accent" data-act="install">تثبيت التطبيق</button>` : ''}
  ${admin && adminOK ? `<button class="btn sm" data-act="logout">خروج</button>` : ''}
  <button class="icon-btn" data-act="theme" aria-label="تبديل الوضع الليلي" title="الوضع الليلي">${ICO.moon}</button>`;
}

const ICO = {
  phone: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 20.5l1.7-5.4A8.4 8.4 0 1 1 21 11.5z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  moon: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
};
BB.ICO = ICO;
try { const _i = new Image(); _i.onload = () => { document.documentElement.style.setProperty('--hero-img', 'url(hero.jpg)'); document.body.classList.add('has-hero'); }; _i.src = 'hero.jpg'; } catch (e) {}
const HERO_ART = `<svg class="art" viewBox="0 0 250 190" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"> <defs> <clipPath id="hp"><rect x="30" y="34" width="36" height="128" rx="6"/></clipPath> <linearGradient id="hs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8f9bb0"/><stop offset=".5" stop-color="#e8edf5"/><stop offset="1" stop-color="#9aa6ba"/></linearGradient> <linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1cf7a"/><stop offset="1" stop-color="#b98a2b"/></linearGradient> </defs> <circle cx="132" cy="96" r="84" fill="none" stroke="#e2b04a" stroke-opacity=".28" stroke-width="1.5"/> <circle cx="132" cy="96" r="70" fill="#ffffff" fill-opacity=".05"/> <!-- barber pole --> <g> <rect x="30" y="34" width="36" height="128" rx="6" fill="#f6f2ea"/> <g clip-path="url(#hp)"> <g transform="rotate(-35 48 98)"> <rect x="-20" y="16" width="140" height="12" fill="#d64545"/><rect x="-20" y="40" width="140" height="12" fill="#2f5fc9"/> <rect x="-20" y="64" width="140" height="12" fill="#d64545"/><rect x="-20" y="88" width="140" height="12" fill="#2f5fc9"/> <rect x="-20" y="112" width="140" height="12" fill="#d64545"/><rect x="-20" y="136" width="140" height="12" fill="#2f5fc9"/> <rect x="-20" y="160" width="140" height="12" fill="#d64545"/> </g> <rect x="30" y="34" width="10" height="128" fill="#fff" fill-opacity=".22"/> </g> <rect x="25" y="26" width="46" height="14" rx="7" fill="url(#hg)"/> <rect x="25" y="156" width="46" height="14" rx="7" fill="url(#hg)"/> <rect x="42" y="14" width="12" height="14" rx="3" fill="url(#hg)"/> <circle cx="48" cy="12" r="6" fill="url(#hg)"/> </g> <!-- straight razor --> <g transform="translate(138 100) rotate(32)"> <path d="M-9 -78 L9 -78 Q13 -78 13 -72 L13 6 L-13 6 L-13 -72 Q-13 -78 -9 -78 Z" fill="url(#hs)"/> <path d="M13 -72 L13 6 L8 6 L8 -76 Z" fill="#7d8aa0" fill-opacity=".55"/> <rect x="-13" y="-70" width="3" height="70" fill="#fff" fill-opacity=".7"/> <path d="M-14 6 L14 6 L17 62 Q17 70 9 70 L-9 70 Q-17 70 -17 62 Z" fill="#1d2b4a" stroke="#e2b04a" stroke-width="2"/> <path d="M-8 20 L8 20 M-8 32 L8 32 M-8 44 L8 44" stroke="#e2b04a" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/> <circle cx="0" cy="6" r="5.5" fill="url(#hg)"/><circle cx="0" cy="6" r="2" fill="#7a5410"/> </g> <!-- comb --> <g transform="translate(196 132) rotate(-24)"> <rect x="-34" y="-8" width="68" height="16" rx="5" fill="url(#hg)"/> <g stroke="#e2b04a" stroke-width="3" stroke-linecap="round"> <path d="M-28 8 V26 M-21 8 V28 M-14 8 V26 M-7 8 V28 M0 8 V26 M7 8 V28 M14 8 V26 M21 8 V28 M28 8 V26"/> </g> <rect x="-30" y="-4" width="60" height="3" rx="1.5" fill="#fff" fill-opacity=".45"/> </g> <!-- sparkles --> <g fill="#f1cf7a"><path d="M214 40 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z"/><path d="M100 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z" opacity=".8"/></g> </svg> `;
function heroHTML() {
  const s = S(); const w = salonWindow(today());
  const wa = s.whatsapp ? waLink(s.whatsapp, 'مرحباً، عندي استفسار بخصوص الحجز') : '';
  const tel = s.phone ? 'tel:' + String(s.phone).replace(/[^\d+]/g, '') : '';
  return `<section class="hero"><div class="container narrow"><div class="hero-art">${HERO_ART}</div><span class="eyebrow">حلاقة رجالية</span><h1>${esc(s.name)}</h1><p>${esc(s.tagline)}</p>
  <div class="meta"><span class="open"><i class="dot ${w ? '' : 'off'}"></i>${w ? 'مفتوح اليوم ' + m2h(w[0]) + ' – ' + m2h(w[1]) : 'مغلق اليوم'}</span>
  ${s.address ? `<span class="loc">${ICO.pin}${esc(s.address)}</span>` : ''}</div>
  ${tel || wa ? `<div class="cta">${tel ? `<a class="hbtn" href="${tel}">${ICO.phone}اتصل بنا</a>` : ''}${wa ? `<a class="hbtn" href="${wa}" target="_blank" rel="noopener">${ICO.chat}واتساب</a>` : ''}</div>` : ''}</div></section>`;
}

function viewBook() {
  return `${heroHTML()}<div class="container narrow">
  <div class="seg" style="margin-bottom:16px"><button data-act="btab" data-v="new" class="${book.tab === 'new' ? 'on' : ''}">حجز جديد</button><button data-act="btab" data-v="mine" class="${book.tab === 'mine' ? 'on' : ''}">حجوزاتي</button></div>
  ${book.tab === 'mine' ? viewMine() : book.done ? viewDone() : viewWizard()}</div>`;
}

function viewWizard() {
  const labels = SINGLE ? [[1, 'الخدمات'], [3, 'الموعد'], [4, 'بياناتك']] : [[1, 'الخدمات'], [2, 'الحلاق'], [3, 'الموعد'], [4, 'بياناتك']];
  const steps = `<ol class="steps">${labels.map(([k, l], i) => `<li class="${book.step === k ? 'on' : book.step > k ? 'done' : ''}"><i>${book.step > k ? '✓' : i + 1}</i><span>${l}</span></li>`).join('')}</ol>`;
  const sel = selSvcs(); const dur = sumD(sel), price = sumP(sel);
  const body = [stepSvcs, stepBarber, stepTime, stepInfo][book.step - 1]();
  let can = book.step === 1 ? sel.length > 0 : book.step === 2 ? true : book.step === 3 ? !!(book.date && book.time) : true;
  const info = sel.length ? `<b>${money(price)}</b><br><span class="muted">${sel.length} خدمة · ${dur} دقيقة</span>` : `<span class="muted">اختر خدمة واحدة على الأقل</span>`;
  return `${steps}${body}
  <div class="sumbar"><div class="in">${book.step > 1 ? `<button class="btn" data-act="wback">رجوع</button>` : ''}<div class="info">${info}</div>
  <button class="btn ${book.step === 4 ? 'accent' : 'primary'}" data-act="wnext" ${can && !book.busy ? '' : 'disabled'}>${book.busy ? 'جاري الإرسال...' : book.step === 4 ? 'تأكيد الحجز' : 'التالي'}</button></div></div>`;
}

function stepSvcs() {
  const list = activeServices(); if (!list.length) return `<div class="card empty">لا توجد خدمات متاحة حالياً.</div>`;
  const cats = [...new Set(list.map(s => s.cat || 'خدمات'))];
  return `<div class="card"><h3>ماذا تريد أن تحجز؟</h3>${cats.map(c => `<div class="cat-h">${esc(c)}</div><div class="opts">${list.filter(s => (s.cat || 'خدمات') === c).map(s => {
    const on = book.svcs.includes(s.id);
    return `<button class="opt ${on ? 'on' : ''}" data-act="svc" data-id="${s.id}" aria-pressed="${on}"><span class="tick">✓</span><span class="grow"><b>${esc(s.name)}</b><br><small class="muted">${s.dur} دقيقة</small></span><span class="price">${money(s.price)}</span></button>`;
  }).join('')}</div>`).join('')}</div>`;
}

function stepBarber() {
  const bs = activeBarbers();
  return `<div class="card"><h3>مع من تفضّل؟</h3><div class="opts">
  ${bs.length > 1 ? `<button class="opt ${book.barber === 'any' ? 'on' : ''}" data-act="barber" data-id="any"><span class="avatar" style="--c:var(--brand)">★</span><span class="grow"><b>أي حلاق متاح</b><br><small class="muted">أسرع موعد وتوزيع تلقائي</small></span></button>` : ''}
  ${bs.map(b => `<button class="opt ${book.barber === b.id ? 'on' : ''}" data-act="barber" data-id="${b.id}"><span class="avatar" style="--c:${esc(b.color)}">${esc(b.name.trim()[0] || '؟')}</span><span class="grow"><b>${esc(b.name)}</b><br><small class="muted">${esc(b.title)}</small></span></button>`).join('')}</div></div>`;
}

function stepTime() {
  const t = today(); const dates = [];
  for (let i = 0; i < S().horizon; i++) dates.push(addDays(t, i));
  const st = Object.fromEntries(dates.map(d => [d, dateStatus(d)]));
  if (!book.date || st[book.date] !== 'ok') { book.date = dates.find(d => st[d] === 'ok') || null; book.time = null; }
  const strip = dates.map(d => { const dt = parse(d); const s = st[d]; return `<button class="dchip ${book.date === d ? 'on' : ''}" data-act="date" data-d="${d}" ${s !== 'ok' ? 'disabled' : ''}><small>${i2(d)}</small><b>${dt.getDate()}</b><small>${MONTHS[dt.getMonth()]}</small>${s === 'closed' ? '<em>مغلق</em>' : s === 'full' ? '<em>ممتلئ</em>' : ''}</button>`; }).join('');
  if (book.time && book.date && !availFor(book.date).map.has(book.time)) { book.time = null; book.lost = true; }
  let slots = `<div class="empty">لا توجد مواعيد متاحة في الأيام القادمة لهذه الخدمة. جرّب حلاقاً آخر أو تواصل مع الصالون.</div>`;
  if (book.date) {
    const keys = [...availFor(book.date).map.keys()].sort((a, b) => a - b);
    const grp = [['صباحاً', 0, 12 * 60], ['بعد الظهر', 12 * 60, 17 * 60], ['مساءً', 17 * 60, 1441]];
    slots = grp.map(([n, a, z]) => { const l = keys.filter(k => k >= a && k < z); return l.length ? `<div class="cat-h">${n}</div><div class="slots">${l.map(k => `<button class="slot ${book.time === k ? 'on' : ''}" data-act="time" data-m="${k}">${m2h(k)}</button>`).join('')}</div>` : ''; }).join('');
  }
  return `<div class="card"><h3>اختر اليوم والوقت</h3><div class="dates">${strip}</div>${book.lost ? '<p class="err" role="alert" style="margin-bottom:8px">هذا الوقت انحجز قبل لحظات. اختر وقتاً آخر.</p>' : ''}${book.date ? `<p class="muted small" style="margin-bottom:6px">${fmtD(book.date)} · مدة الموعد ${totalDur()} دقيقة</p>` : ''}${slots}</div>`;
}
const i2 = d => DAYS[parse(d).getDay()];

function stepInfo() {
  const sel = selSvcs(); const bid = pickBarber(book.date, book.time); const b = barberOf(bid);
  return `<div class="card"><h3>بياناتك</h3><div class="stack">
  <div class="field"><label for="c-name">الاسم</label><input id="c-name" type="text" autocomplete="name" value="${esc(book.name)}" data-bk="name" placeholder="الاسم الثلاثي"></div>
  <div class="field"><label for="c-phone">رقم الموبايل</label><input id="c-phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" style="text-align:right" value="${esc(book.phone)}" data-bk="phone" placeholder="07XXXXXXXXX"><span class="hint">نرسل لك التأكيد والتذكير على هذا الرقم.</span></div>
  <div class="field"><label for="c-notes">ملاحظات (اختياري)</label><textarea id="c-notes" data-bk="notes" placeholder="مثال: تدريج رقم 1 من الجوانب">${esc(book.notes)}</textarea></div>
  ${book.err ? `<p class="err" role="alert">${esc(book.err)}</p>` : ''}</div></div>
  <div class="card"><h3>ملخص الحجز</h3><dl class="kv"><dt>الموعد</dt><dd>${fmtD(book.date)} الساعة ${m2h(book.time)}</dd>${SINGLE ? '' : `<dt>الحلاق</dt><dd>${esc(b ? b.name : '')}</dd>`}<dt>الخدمات</dt><dd>${sel.map(s => esc(s.name)).join(' + ')}</dd><dt>المدة</dt><dd>${sumD(sel)} دقيقة</dd><dt>المبلغ</dt><dd>${money(sumP(sel))} <span class="muted small">(الدفع في الصالون)</span></dd></dl></div>`;
}

function viewDone() {
  const b = book.result || BB.DB.bookings.find(x => x.id === book.done); if (!b) { book.done = null; return viewWizard(); }
  const wa = !BB.net && S().whatsapp ? waLink(S().whatsapp, `مرحباً، أنا ${b.name}. حجزت موعداً: ${fmtD(b.date)} الساعة ${m2h(b.start)}.`) : '';
  return `<div class="card" style="text-align:center"><div class="check-ico">✓</div><h2>${b.status === 'confirmed' ? 'تم تأكيد حجزك' : 'تم استلام طلب الحجز'}</h2>
  <p class="muted" style="margin:6px 0 16px">${b.status === 'confirmed' ? 'بانتظارك في الموعد المحدد.' : 'سيتواصل معك الصالون لتأكيد الموعد.'}</p>
  <div class="ticket" style="text-align:start">
  <dl class="kv"><dt>الاسم</dt><dd>${esc(b.name)}</dd><dt>الموعد</dt><dd class="when"><span>${DAYS[parse(b.date).getDay()]}</span><span>${parse(b.date).getDate()} ${MONTHS[parse(b.date).getMonth()]} ${parse(b.date).getFullYear()}</span><b>الساعة ${m2h(b.start)}</b></dd>${SINGLE ? '' : `<dt>الحلاق</dt><dd>${esc(b.barberName)}</dd>`}<dt>الخدمات</dt><dd>${b.svcs.map(s => esc(s.name)).join(' + ')}</dd><dt>المبلغ</dt><dd>${money(b.price)}</dd>${S().address ? `<dt>العنوان</dt><dd>${esc(S().address)}</dd>` : ''}</dl></div>
  <p class="hint" style="margin-top:12px">تجد موعدك دائماً في «حجوزاتي» من هذا الجهاز، ومنها يمكنك إلغاؤه.</p>
  <div class="row" style="justify-content:center;margin-top:14px">${wa ? `<a class="btn primary" href="${wa}" target="_blank" rel="noopener">أرسل التفاصيل للصالون واتساب</a>` : ''}<button class="btn" data-act="newbook">حجز موعد آخر</button></div></div>`;
}

function mineCard(b, now) {
  const [lbl, cls] = ST[b.status]; const dt = parse(b.date);
  const future = bookingTime(b) > now && ['pending', 'confirmed'].includes(b.status);
  const can = bookingTime(b) - now >= S().cancelHours * 3600000;
  return `<div class="bk ${future ? 'up' : 'past'} s-${b.status}">
    <div class="bk-date"><small>${DAYS[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${MONTHS[dt.getMonth()]}</small></div>
    <div class="bk-body">
      <div class="bk-top"><span class="bk-time">${m2h(b.start)}</span><span class="pill ${cls}">${lbl}</span></div>
      <div class="bk-svc">${b.svcs.map(s => esc(s.name)).join(' + ')}</div>
      <div class="bk-meta"><span>${money(b.price)}</span><span>${b.dur} دقيقة</span></div>
      ${future ? (can ? `<button class="btn danger sm" style="margin-top:12px" data-act="cancelmine" data-id="${b.id}">إلغاء الحجز</button>` : `<p class="hint" style="margin-top:10px">الإلغاء غير متاح قبل الموعد بأقل من ${S().cancelHours} ساعة. تواصل مع الصالون.</p>`) : ''}
    </div></div>`;
}
function mineList(phone) {
  const now = Date.now();
  const list = (BB.net ? (book.mine.list || []) : BB.DB.bookings.filter(b => b.phone === phone)).slice();
  if (!list.length) return `<div class="mine-empty"><div class="ico">${ICO.clock}</div><b>لا توجد حجوزات بعد</b><p class="muted small">حجوزاتك تظهر هنا تلقائياً بعد الحجز من هذا الجهاز.</p><button class="btn primary" data-act="btab" data-v="new">احجز موعدك</button></div>`;
  const up = list.filter(b => bookingTime(b) > now && ['pending', 'confirmed'].includes(b.status)).sort((a, b) => bookingTime(a) - bookingTime(b));
  const past = list.filter(b => !up.includes(b)).sort((a, b) => bookingTime(b) - bookingTime(a));
  const done = list.filter(b => b.status === 'done').length; const every = S().loyaltyEvery;
  const left = every - (done % every);
  const loy = every > 0 ? `<div class="loy"><div class="loy-top"><b>بطاقة الولاء</b><span>${done % every} / ${every}</span></div><div class="bar-in"><i style="width:${(done % every) / every * 100}%"></i></div><p class="muted small">${left === 1 ? 'زيارتك القادمة مجانية!' : `باقي ${left} زيارات لتحصل على زيارة مجانية`}</p></div>` : '';
  return (up.length ? `<h4 class="sec-t">مواعيدك القادمة</h4>${up.map(b => mineCard(b, now)).join('')}` : '') + loy + (past.length ? `<h4 class="sec-t">السجل</h4>${past.map(b => mineCard(b, now)).join('')}` : '');
}
function viewMine() {
  const m = book.mine;
  if (BB.net && BB.net.fb) {
    if (m.loading) return '<div class="mine-empty"><div class="spin"></div><p class="muted small">جاري تحميل حجوزاتك…</p></div>';
    return `<h3 class="mine-h">حجوزاتي</h3>${m.err ? `<p class="err">${esc(m.err)}</p>` : ''}${mineList(m.phone)}`;
  }
  return `<div class="card"><h3>حجوزاتي</h3><form data-form="mine" class="row" style="align-items:end"><div class="field" style="flex:1;min-width:200px"><label for="m-phone">رقم الموبايل</label><input id="m-phone" type="tel" inputmode="tel" dir="ltr" style="text-align:right" value="${esc(m.phone)}" placeholder="07XXXXXXXXX"></div><button class="btn primary" type="submit">عرض</button></form>${m.err ? `<p class="err" style="margin-top:8px">${esc(m.err)}</p>` : ''}</div>${m.searched ? mineList(m.phone) : ''}`;
}
function loadMine() {
  const m = book.mine; m.loading = true; m.err = ''; render(true);
  BB.net.mine().then(l => { m.list = l; }).catch(() => { m.err = 'تعذّر تحميل الحجوزات. تحقق من الاتصال.'; }).finally(() => { m.loading = false; render(true); });
}

/* إرسال الحجز */
function checkInfo() {
  const name = book.name.trim(); const phone = normPhone(book.phone);
  if (name.length < 2) return book.err = 'اكتب اسمك من فضلك.', null;
  if (!validPhone(phone)) return book.err = 'رقم الموبايل غير صحيح. مثال: 07701234567', null;
  return { name, phone };
}
function submitBooking() {
  const info = checkInfo(); if (!info) return false;
  if (BB.net) return BB.net.book(info);
  const { name, phone } = info; const sel = selSvcs();
  if (custInfo(phone).blocked) return book.err = 'تعذّر إكمال الحجز عبر الموقع. يرجى الاتصال بالصالون.', false;
  const future = BB.DB.bookings.filter(b => b.phone === phone && ['pending', 'confirmed'].includes(b.status) && bookingTime(b) > Date.now()).length;
  if (future >= S().maxActive) return book.err = `لديك ${future} حجوزات قادمة. يرجى الاتصال بالصالون لحجز المزيد.`, false;
  const bid = pickBarber(book.date, book.time);
  if (!bid) { book.err = 'عذراً، هذا الموعد لم يعد متاحاً. اختر وقتاً آخر.'; book.step = 3; book.time = null; return false; }
  const bk = createBooking({ date: book.date, start: book.time, dur: sumD(sel), barberId: bid, svcs: sel, name, phone, notes: book.notes.trim(), status: S().autoConfirm ? 'confirmed' : 'pending', source: 'online' });
  book.done = bk.id; book.result = bk; book.err = ''; return true;
}

/* ---------- توجيه وعرض ---------- */
BB.render = function render(keep) {
  const y = window.scrollY;
  $('#nav').innerHTML = navHTML();
  document.title = ui.mode === 'admin' ? 'إدارة ' + S().name : S().name + ' - حجز المواعيد';
  const v = $('#view');
  v.innerHTML = ui.mode === 'admin' ? (adminOK ? BB.viewAdmin() : BB.viewLogin()) : viewBook();
  if (ui.mode === 'admin' && adminOK && BB.afterAdmin) BB.afterAdmin();
  if (keep) window.scrollTo(0, y); else window.scrollTo(0, 0);
};
const render = BB.render;

const A = BB.A = {
  close: closeModal, askyes: () => BB.runYes(),
  mode: t => { ui.mode = t.dataset.v; try { history.replaceState(null, '', '#' + (ui.mode === 'admin' ? 'admin' : 'book')); } catch (e) {} render(); },
  theme: () => { const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'); const n = cur === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('bb_theme', n); } catch (e) {} },
  btab: t => { book.tab = t.dataset.v; render(); if (book.tab === 'mine' && BB.net && BB.net.fb) loadMine(); },
  svc: t => {
    const id = t.dataset.id;
    if (book.svcs.includes(id)) book.svcs = book.svcs.filter(x => x !== id);
    else {
      const me = allServices().find(x => x.id === id); const g = me ? grpOf(me) : '';
      const drop = g ? book.svcs.filter(x => { const o = allServices().find(v => v.id === x); return o && grpOf(o) === g; }) : [];
      book.svcs = [...book.svcs.filter(x => !drop.includes(x)), id];
      if (drop.length) toast('تم استبدال الخيار السابق، يمكنك اختيار نوع حلاقة واحد فقط');
    }
    book.time = null; render(true);
  },
  barber: t => { book.barber = t.dataset.id; book.time = null; render(true); },
  date: t => { book.date = t.dataset.d; book.time = null; render(true); },
  time: t => { book.time = +t.dataset.m; book.lost = false; render(true); },
  wback: () => { book.step = Math.max(1, book.step - 1); if (SINGLE && book.step === 2) book.step = 1; book.err = ''; render(); },
  wnext: () => {
    if (book.step < 4) { book.step++; if (SINGLE && book.step === 2) book.step = 3; book.err = ''; render(); return; }
    if (BB.net && BB.net.fb && NOTI.perm() === 'default') NOTI.ask();
    const r = submitBooking();
    if (r && r.then) { book.busy = true; render(true); r.then(() => { book.busy = false; render(); }); return; }
    if (r) toast('تم تسجيل الحجز'); render();
  },
  newbook: () => { BB.resetBook(); render(); },
  install: () => { const e = BB.installEv; if (!e) return; e.prompt(); e.userChoice.finally(() => { BB.installEv = null; render(true); }); },
  enablenotify: () => NOTI.ask().then(p => { toast(p === 'granted' ? 'تم تفعيل التنبيهات' : p === 'denied' ? 'التنبيهات محظورة، فعّلها من إعدادات المتصفح' : p === 'unsupported' ? 'جهازك لا يدعم الإشعارات، سنستخدم الصوت فقط' : 'لم يتم التفعيل', p !== 'granted' && p !== 'unsupported'); render(true); }),
  testsound: () => { NOTI.beep(); },
  togglesnd: t => { NOTI.setSound(t.checked); if (t.checked) NOTI.beep(); },
  cancelmine: t => ask('هل تريد إلغاء هذا الحجز؟', 'نعم، إلغاء الحجز', () => {
    if (BB.net) { const bk = (book.mine.list || []).find(x => x.id === t.dataset.id); BB.net.cancelMine(t.dataset.id, bk && bk.phone).then(() => { toast('تم إلغاء الحجز'); loadMine(); }).catch(e => toast(e.message, true)); return; }
    const b = BB.DB.bookings.find(x => x.id === t.dataset.id); if (b) { b.status = 'cancelled'; save(); toast('تم إلغاء الحجز'); render(true); } })
};
const F = BB.F = {
  mine: () => {
    const p = normPhone($('#m-phone').value); const m = book.mine; m.phone = p; m.err = '';
    if (!validPhone(p)) { m.err = 'رقم الموبايل غير صحيح.'; m.searched = false; render(true); }
    else if (BB.net) BB.net.mine(p).then(l => { m.list = l; m.searched = true; render(true); }).catch(e => { m.err = e.message; m.searched = false; render(true); });
    else { m.searched = true; render(true); }
  }
};

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const f = A[t.dataset.act]; if (f) { f(t, e); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); const fn = F[f.dataset.form]; fn && fn(f); });
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.bk; if (k) book[k] = e.target.value; });
window.addEventListener('hashchange', () => { if (ROLE) return; ui.mode = location.hash === '#admin' ? 'admin' : 'book'; render(); });
BB.viewBook = viewBook;
})();
