/* الطبقة الأونلاين على Firebase (Firestore + Auth) - تحديث لحظي بدون خادم */
const B = window.BB;
const { $, today, addDays } = B;
const V = '10.14.1', base = `https://www.gstatic.com/firebasejs/${V}/`;
let M = null;
try {
  M = window.__FB_MOCK ? { app: window.__FB_MOCK, fs: window.__FB_MOCK, au: window.__FB_MOCK }
    : { app: await import(base + 'firebase-app.js'), fs: await import(base + 'firebase-firestore.js'), au: await import(base + 'firebase-auth.js') };
} catch (e) { M = null; }

const showMsg = html => { $('#nav').innerHTML = ''; $('#view').innerHTML = `<div class="container narrow"><div class="card">${html}</div></div>`; };
const cfg = window.FIREBASE_CONFIG;

if (!M) {
  B.net = { fb: true, boot() { showMsg('<h3>تعذّر تحميل Firebase</h3><p>تأكد من اتصال الإنترنت ثم أعد فتح الصفحة.</p>'); } };
} else if (!cfg || !cfg.apiKey || /PUT_/.test(cfg.apiKey + cfg.projectId)) {
  B.net = { fb: true, boot() { showMsg('<h3>إعدادات Firebase ناقصة</h3><p>افتح ملف <b>firebase-config.js</b> وضع فيه إعدادات مشروعك من Firebase (الشرح في ملف README).</p>'); } };
} else {
  const { fs, au } = M; const ACTIVE = B.ACTIVE;
  const app = M.app.initializeApp(cfg), db = fs.getFirestore(app), auth = au.getAuth(app);
  const HIST_DAYS = 60; const winStart = () => addDays(today(), -HIST_DAYS);
  const parts = { cfg: null, customers: {}, bk: new Map(), hist: new Map(), histLoaded: false };
  let unsubs = [], snapBk = new Map(), snapCfg = '', snapCust = '', syncing = false, again = false, dirty = false, pending = false;
  let prevIds = null, ready = false, authReady = false, cfgReady = false, histP = null, attachDay = '', onReady = null;
  const D_ = (c, i) => fs.doc(db, c, i);
  const cfgOf = D => JSON.stringify([D.settings, D.barbers, D.services]);

  function build() {
    const c = parts.cfg || {}; const S = Object.assign(B.defaults(), c.settings || {});
    S.msgs = Object.assign({}, B.defaults().msgs, S.msgs); delete S.pin;
    return { v: 1, settings: S, barbers: c.barbers || [], services: c.services || [], customers: parts.customers, bookings: [...parts.bk.values(), ...parts.hist.values()] };
  }
  let migrated = false;
  /* ترحيل مرة واحدة: تحويل البيانات الأولية القديمة إلى مصطفى الحلاق وحذف الأرقام التجريبية */
  function migrate() {
    if (migrated || !B.isAdmin() || !parts.cfg) return; migrated = true;
    const D = B.DB, S = D.settings; let ch = false; const set = (o, k, v) => { if (o[k] !== v) { o[k] = v; ch = true; } };
    if (S.name === 'صالون الأصالة') set(S, 'name', 'مصطفى الحلاق');
    if (S.tagline === 'حلاقة رجالية، عناية بالشعر واللحية') set(S, 'tagline', 'حلاقة رجالية · عناية بالشعر واللحية');
    if (S.phone === '07701234567') set(S, 'phone', '');
    if (S.whatsapp === '07701234567') set(S, 'whatsapp', '');
    if (S.address === 'بغداد، شارع الحلاقين') set(S, 'address', '');
    if (S.msgs) Object.keys(S.msgs).forEach(k => { const v = String(S.msgs[k]).replace('\nالحلاق: {barber}', '').replace(' مع {barber}.', '.').replace('\nرقم الحجز: {code}', '').replace(' (رقم الحجز {code})', ''); set(S.msgs, k, v); });
    if (S.msgs && typeof S.msgs.freed === 'string' && S.msgs.freed.includes('{yes}') && /[✅❌]/.test(S.msgs.freed)) set(S.msgs, 'freed', B.defaults().msgs.freed);
    if (S.msgs && S.msgs.freed === 'مرحباً {name}، تحرر موعد مبكر في {salon} الساعة {time}. إذا تحب تحضر بهذا الوقت أخبرنا، وإذا ما يناسبك فموعدك الأصلي يبقى كما هو.') set(S.msgs, 'freed', B.defaults().msgs.freed);
    const b = D.barbers[0]; if (b && b.name === 'الحلاق الأول') set(b, 'name', 'مصطفى الحلاق');
    if (ch) B.save();
  }
  function commit() {
    const D = B.DB = build();
    if (B.isAdmin()) {
      const oldSnap = snapBk;
      snapBk = new Map(D.bookings.map(b => [b.id, JSON.stringify(b)])); snapCfg = cfgOf(D); snapCust = JSON.stringify(D.customers);
      const ids = new Set(D.bookings.map(b => b.id));
      if (prevIds) {
        const fresh = D.bookings.filter(b => !prevIds.has(b.id) && b.source === 'online' && b.date >= today());
        fresh.slice(0, 3).forEach(b => { B.toast('حجز جديد: ' + b.name + ' · ' + B.fmtD(b.date) + ' ' + B.m2h(b.start)); B.notify.show('حجز جديد', b.name + ' · ' + B.fmtD(b.date) + ' الساعة ' + B.m2h(b.start), b.id); });
        D.bookings.forEach(b => { const o = oldSnap.get(b.id); if (o && b.status === 'cancelled' && JSON.parse(o).status !== 'cancelled' && b.date >= today()) { B.toast('ألغى الزبون حجزه: ' + b.name, true); B.notify.show('إلغاء حجز', b.name + ' · ' + B.fmtD(b.date) + ' ' + B.m2h(b.start), 'c' + b.id); } });
        if (fresh.length) document.title = '(' + fresh.length + ') حجز جديد';
      }
      prevIds = ids;
      migrate();
    }
  }
  function busyUI() {
    if ($('.modal-wrap')) return true;
    const a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('#view') && a.type !== 'checkbox' && a.type !== 'radio');
  }
  function refreshView() {
    if (!ready) { if (authReady && cfgReady) { ready = true; commit(); B.render(); onReady && onReady(); } return; }
    if (dirty || syncing || busyUI()) { pending = true; return; }
    pending = false; commit(); B.render(true);
  }
  const fail = e => { B.toast(e && e.code === 'permission-denied' ? 'هذا الحساب غير مصرّح له بالإدارة. راجع قواعد الأمان.' : 'انقطع الاتصال بقاعدة البيانات', true); };

  async function seedDefaults() {
    const S = B.defaults(); delete S.pin;
    await fs.setDoc(D_('config', 'main'), {
      settings: S,
      barbers: [{ id: 'b1', name: 'مصطفى الحلاق', title: 'حلاقة رجالية', color: '#c62f2f', active: true, days: [true, true, true, true, true, true, true], start: '', end: '', bfrom: '', bto: '', off: [] }],
      services: [{ id: 's1', name: 'حلاقة شعر', cat: 'الشعر', dur: 30, price: 8000, active: true }, { id: 's2', name: 'حلاقة أطفال', cat: 'الشعر', dur: 20, price: 6000, active: true }, { id: 's3', name: 'تحديد لحية', cat: 'اللحية', dur: 15, price: 5000, active: true }, { id: 's4', name: 'حلاقة شعر + لحية', cat: 'باقات', dur: 45, price: 12000, active: true }]
    }).catch(fail);
  }
  function detach() { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; }
  function attach() {
    detach(); const adm = B.isAdmin(); attachDay = today(); parts.bk = new Map(); watchMine();
    unsubs.push(fs.onSnapshot(D_('config', 'main'), s => { parts.cfg = s.exists() ? s.data() : null; cfgReady = true; if (!s.exists() && B.isAdmin()) seedDefaults(); refreshView(); }, fail));
    if (adm) {
      unsubs.push(fs.onSnapshot(D_('private', 'customers'), s => { parts.customers = s.exists() ? (s.data().map || {}) : {}; refreshView(); }, fail));
      let offerPrev = null;
      unsubs.push(fs.onSnapshot(fs.collection(db, 'offers'), qs => {
        const cur = new Map(); qs.docs.forEach(d => cur.set(d.id, d.data()));
        if (offerPrev) cur.forEach((o, id) => { const p = offerPrev.get(id); if (o.used && !(p && p.used)) { const t = o.res === 'yes' ? o.name + ' وافق على الحضور الساعة ' + B.m2h(o.to) : o.name + ' فضّل إبقاء موعده الأصلي'; B.toast(t); B.notify.show('رد على عرض الموعد', t, 'o' + id); } });
        offerPrev = cur;
      }, () => {}));
      unsubs.push(fs.onSnapshot(fs.query(fs.collection(db, 'bookings'), fs.where('date', '>=', winStart())), qs => { parts.bk = new Map(); qs.docs.forEach(d => parts.bk.set(d.id, Object.assign({}, d.data(), { id: d.id }))); refreshView(); }, fail));
    } else {
      const a = today();
      unsubs.push(fs.onSnapshot(fs.query(fs.collection(db, 'days'), fs.where(fs.documentId(), '>=', a), fs.where(fs.documentId(), '<=', addDays(a, 90))), qs => {
        parts.bk = new Map();
        qs.docs.forEach(d => (d.data().busy || []).forEach(e => parts.bk.set(e.id, { id: e.id, code: '', date: d.id, start: e.start, dur: e.dur, barberId: e.barberId, barberName: '', svcs: [], price: 0, name: '', phone: '', notes: '', status: e.status || 'confirmed', created: 0, source: 'online' })));
        refreshView();
      }, fail));
    }
  }

  /* مزامنة تغييرات الإدارة إلى Firestore */
  B.hookSave = () => { dirty = true; clearTimeout(B.hookSave.t); B.hookSave.t = setTimeout(sync, 120); };
  const busyFor = (D, d) => D.bookings.filter(b => b.date === d && ACTIVE.includes(b.status)).map(b => ({ id: b.id, start: b.start, dur: b.dur, barberId: b.barberId, status: b.status }));
  async function sync() {
    if (syncing) { again = true; return; }
    syncing = true;
    try {
      const D = B.DB; const ops = [];
      const c = cfgOf(D); if (c !== snapCfg) { ops.push(b => b.set(D_('config', 'main'), JSON.parse(JSON.stringify({ settings: D.settings, barbers: D.barbers, services: D.services })))); snapCfg = c; }
      const cs = JSON.stringify(D.customers); if (cs !== snapCust) { ops.push(b => b.set(D_('private', 'customers'), { map: JSON.parse(cs) })); snapCust = cs; }
      const cur = new Map(D.bookings.map(b => [b.id, JSON.stringify(b)])); const dates = new Set();
      for (const [id, js] of cur) if (snapBk.get(id) !== js) { const o = snapBk.get(id); if (o) dates.add(JSON.parse(o).date); const bk = JSON.parse(js); dates.add(bk.date); ops.push(b => b.set(D_('bookings', id), bk)); }
      for (const id of snapBk.keys()) if (!cur.has(id)) { dates.add(JSON.parse(snapBk.get(id)).date); ops.push(b => b.delete(D_('bookings', id))); }
      dates.forEach(d => { if (d >= today()) { const busy = busyFor(D, d); ops.push(b => b.set(D_('days', d), { busy })); } });
      snapBk = cur;
      for (let i = 0; i < ops.length; i += 400) { const batch = fs.writeBatch(db); ops.slice(i, i + 400).forEach(f => f(batch)); await batch.commit(); }
      dirty = false;
    } catch (e) {
      dirty = false; B.toast(e && e.code === 'permission-denied' ? 'تعذّر الحفظ: الحساب غير مصرّح له.' : 'تعذّر الحفظ. تحقق من الاتصال.', true); pending = true;
    } finally {
      syncing = false;
      if (again) { again = false; dirty = true; sync(); } else if (pending) refreshView();
    }
  }
  setInterval(() => { if (pending && !dirty && !syncing && !busyUI()) refreshView(); if (attachDay && attachDay !== today()) attach(); }, 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = document.title.replace(/^\(\d+\)\s*/, ''); });

  /* الزبون: تنبيه عند تغيير موعده أو إلغائه أو تأكيده من الصالون */
  const watching = new Map(), selfCancel = new Set();
  function watchMine() {
    if (B.isAdmin()) { watching.forEach(u => { try { u(); } catch (e) {} }); watching.clear(); return; }
    mineIds().slice(0, 6).forEach(id => {
      if (watching.has(id)) return; let last = null;
      watching.set(id, fs.onSnapshot(D_('bookings', id), s => {
        if (!s.exists()) return; const d = s.data(); const cur = { date: d.date, start: d.start, status: d.status };
        if (last && !B.isAdmin()) {
          const when = B.fmtD(d.date) + ' الساعة ' + B.m2h(d.start);
          if (cur.status === 'cancelled' && last.status !== 'cancelled') { if (!selfCancel.has(id)) { B.toast('تم إلغاء موعدك. تواصل مع الصالون.', true); B.notify.show(B.S().name, 'تم إلغاء موعدك ' + when, id); } }
          else if (cur.date !== last.date || cur.start !== last.start) { B.toast('تم تغيير موعدك إلى ' + when); B.notify.show(B.S().name, 'تم تغيير موعدك إلى ' + when, id); }
          else if (cur.status === 'confirmed' && last.status === 'pending') { B.toast('تم تأكيد حجزك'); B.notify.show(B.S().name, 'تم تأكيد حجزك ' + when, id); }
        }
        last = cur;
      }, () => {}));
    });
  }
  const mineIds = () => { try { return JSON.parse(localStorage.getItem('bb_mine') || '[]'); } catch (e) { return []; } };
  const saveMine = id => { try { const l = mineIds().filter(x => x !== id); l.unshift(id); localStorage.setItem('bb_mine', JSON.stringify(l.slice(0, 30))); } catch (e) {} };
  function newCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const r = new Uint8Array(8); (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(r) : r.forEach((_, i) => r[i] = Math.random() * 256); return [...r].map(x => a[x % 32]).join(''); }

  B.net = {
    fb: true,
    async boot() {
      B.DB = { v: 1, settings: B.defaults(), barbers: [], services: [], bookings: [], customers: {} };
      $('#nav').innerHTML = ''; $('#view').innerHTML = '<div class="container"><p class="empty">جاري التحميل...</p></div>';
      await new Promise(res => {
        onReady = res; setTimeout(() => { if (!ready) { ready = true; commit(); B.render(); res(); } }, 9000);
        au.onAuthStateChanged(auth, u => { const was = B.isAdmin(); B.setAdmin(!!u); const first = !authReady; authReady = true; if (first || was !== !!u) { prevIds = null; if (!u) { parts.hist = new Map(); parts.histLoaded = false; } attach(); if (!first) B.render(); } });
      });
    },
    async login(email, pw) {
      try { await au.signInWithEmailAndPassword(auth, String(email || '').trim(), String(pw || '')); return true; }
      catch (e) { if (/invalid|wrong|user-not-found|credential|email/i.test(e.code || '')) return false; throw new Error('تعذّر تسجيل الدخول. تحقق من الاتصال.'); }
    },
    async logout() { await au.signOut(auth); },
    async resetPassword() { const u = auth.currentUser; if (!u || !u.email) throw new Error('لا يوجد حساب'); await au.sendPasswordResetEmail(auth, u.email); return u.email; },
    ensureHistory() {
      if (parts.histLoaded) return null; if (histP) return histP;
      histP = fs.getDocs(fs.query(fs.collection(db, 'bookings'), fs.where('date', '<', winStart()))).then(qs => {
        qs.docs.forEach(d => parts.hist.set(d.id, Object.assign({}, d.data(), { id: d.id }))); parts.histLoaded = true; histP = null; refreshView();
      }).catch(e => { histP = null; fail(e); });
      return histP;
    },
    async book(info) {
      const b = B.book; const sel = b.svcs.map(id => B.allServices().find(s => s.id === id)).filter(Boolean);
      const dur = sel.reduce((a, s) => a + (+s.dur || 0), 0), price = sel.reduce((a, s) => a + (+s.price || 0), 0);
      const S = B.S(); const buf = Math.max(0, +S.buffer || 0); const date = b.date, start = b.time;
      const cands = b.barber === 'any' ? B.activeBarbers() : B.activeBarbers().filter(x => x.id === b.barber);
      const id = newCode();
      try {
        const booking = await fs.runTransaction(db, async tx => {
          const dref = D_('days', date); const snap = await tx.get(dref); const busy = snap.exists() ? (snap.data().busy || []) : [];
          const ok = cands.filter(bar => {
            const w = B.barberWindow(bar, date); if (!w || start < w[0] || start + dur > w[1]) return false;
            if (B.inBreak(bar, start, dur)) return false;
            return !busy.some(x => x.barberId === bar.id && start < x.start + x.dur + buf && start + dur + buf > x.start);
          });
          if (!ok.length) { const er = new Error('taken'); er.taken = true; throw er; }
          const load = bar => busy.filter(x => x.barberId === bar.id).reduce((a, x) => a + x.dur, 0);
          ok.sort((p, q) => load(p) - load(q)); const bar = ok[0];
          const bk = { id, code: id, date, start, dur, barberId: bar.id, barberName: bar.name, svcs: sel.map(s => ({ id: s.id, name: s.name, price: +s.price, dur: +s.dur })), price, name: info.name, phone: info.phone, notes: b.notes.trim().slice(0, 300), status: S.autoConfirm ? 'confirmed' : 'pending', created: Date.now(), source: 'online' };
          tx.set(D_('bookings', id), bk);
          tx.set(dref, { busy: [...busy, { id, start, dur, barberId: bar.id, status: bk.status }] });
          return bk;
        });
        saveMine(id); watchMine(); b.result = booking; b.done = id; b.err = ''; B.toast('تم تسجيل الحجز');
      } catch (e) {
        if (e && e.taken) { b.step = 3; b.time = null; b.lost = true; b.err = ''; }
        else b.err = 'تعذّر إتمام الحجز. تحقق من الاتصال وحاول مرة ثانية.';
      }
    },
    async mine(phone) {
      const ids = new Set(mineIds());
      const out = [];
      await Promise.all([...ids].map(async id => { try { const s = await fs.getDoc(D_('bookings', id)); if (s.exists() && (!phone || s.data().phone === phone)) { out.push(Object.assign({}, s.data(), { id: s.id })); saveMine(s.id); } } catch (e) {} }));
      return out;
    },
    async makeOffer(b, to) {
      try { await fs.setDoc(D_('offers', b.id), { bid: b.id, name: b.name, date: b.date, orig: b.start, to, dur: b.dur, barberId: b.barberId, st: b.status, used: false, exp: Math.min(Date.now() + 2 * 3600000, B.parse(b.date).getTime() + b.start * 60000) }); return true; } catch (e) { return false; }
    },
    async cancelMine(id, phone) {
      selfCancel.add(id);
      await fs.runTransaction(db, async tx => {
        const bref = D_('bookings', id); const s = await tx.get(bref);
        if (!s.exists() || (phone && s.data().phone !== phone)) throw new Error('الحجز غير موجود.');
        const d = s.data(); if (!['pending', 'confirmed'].includes(d.status)) throw new Error('لا يمكن إلغاء هذا الحجز.');
        const at = B.parse(d.date).getTime() + d.start * 60000;
        if (at - Date.now() < B.S().cancelHours * 3600000) throw new Error('لا يمكن الإلغاء قبل الموعد بأقل من ' + B.S().cancelHours + ' ساعة. تواصل مع الصالون.');
        const dref = D_('days', d.date); const ds = await tx.get(dref);
        tx.update(bref, { status: 'cancelled' });
        if (ds.exists()) tx.update(dref, { busy: (ds.data().busy || []).filter(x => x.id !== id) });
      });
    },
    async importAll(d) {
      const [bs, ds] = await Promise.all([fs.getDocs(fs.collection(db, 'bookings')), fs.getDocs(fs.collection(db, 'days'))]);
      const ops = []; bs.docs.forEach(x => ops.push(b => b.delete(x.ref || D_('bookings', x.id)))); ds.docs.forEach(x => ops.push(b => b.delete(x.ref || D_('days', x.id))));
      const S = Object.assign(B.defaults(), d.settings); delete S.pin;
      ops.push(b => b.set(D_('config', 'main'), JSON.parse(JSON.stringify({ settings: S, barbers: d.barbers, services: d.services }))));
      ops.push(b => b.set(D_('private', 'customers'), { map: d.customers || {} }));
      const byDay = {};
      (d.bookings || []).forEach(x => { const bk = JSON.parse(JSON.stringify(x)); delete bk.demo; ops.push(b => b.set(D_('bookings', bk.id), bk)); if (bk.date >= today() && ACTIVE.includes(bk.status)) (byDay[bk.date] = byDay[bk.date] || []).push({ id: bk.id, start: bk.start, dur: bk.dur, barberId: bk.barberId, status: bk.status }); });
      Object.entries(byDay).forEach(([k, busy]) => ops.push(b => b.set(D_('days', k), { busy })));
      for (let i = 0; i < ops.length; i += 400) { const batch = fs.writeBatch(db); ops.slice(i, i + 400).forEach(f => f(batch)); await batch.commit(); }
      parts.hist = new Map(); parts.histLoaded = false; dirty = false; pending = true; refreshView();
    }
  };
}
