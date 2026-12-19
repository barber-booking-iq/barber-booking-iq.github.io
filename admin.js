/* منظومة حجز مواعيد الحلاقة - لوحة الإدارة */
(() => {
'use strict';
const B = window.BB;
const { $, $$, esc, pad, iso, parse, today, addDays, nowMin, t2m, m2t, m2h, DAYS, MONTHS, fmtD, uid, ST, ACTIVE, COLORS } = B;
const { S, allBarbers, activeBarbers, allServices, salonWindow, barberWindow, clash, bookingsOn, sumP, sumD, money, bookingTime, custInfo, barberOf, colorOf, normPhone, validPhone, waLink, waCust, createBooking, toast, modal, closeModal, ask, copyText, ui, A, F } = B;
const save = () => B.save();
const find = id => B.DB.bookings.find(b => b.id === id);
const sumB = l => l.reduce((a, b) => a + (+b.price || 0), 0);
const rerender = () => B.render(true);
const TABS = [['home', 'الرئيسية'], ['bookings', 'الحجوزات'], ['day', 'الجدول اليومي'], ['barbers', 'الحلاقين'], ['services', 'الخدمات'], ['customers', 'الزبائن'], ['reports', 'التقارير'], ['settings', 'الإعدادات']].filter(t => !(B.SINGLE && t[0] === 'barbers'));
const pill = st => `<span class="pill ${ST[st][1]}">${ST[st][0]}</span>`;
const days7 = d => DAYS.map((n, i) => `<span class="${d[i] ? 'on' : ''}">${n}</span>`).join('');

/* ---------- الدخول ---------- */
B.viewLogin = () => `<div class="container"><div class="card login"><h2>لوحة إدارة الصالون</h2><p class="muted" style="margin-top:6px">${B.net && B.net.fb ? 'ادخل بريدك وكلمة المرور.' : 'أدخل الرمز السري للدخول.'}</p>
<form data-form="login">${B.net && B.net.fb ? '<div class="field"><label for="em">البريد الإلكتروني</label><input id="em" type="text" inputmode="email" dir="ltr" style="text-align:right" autocomplete="username"></div>' : ''}<div class="field"><label for="pin">${B.net && B.net.fb ? 'كلمة المرور' : 'الرمز السري'}</label><input id="pin" type="password" dir="ltr" style="text-align:right" autocomplete="current-password"></div><p class="err" id="login-err" role="alert"></p><button class="btn primary block" type="submit" style="margin-top:8px">دخول</button></form>
${B.net && B.net.fb ? '' : '<p class="hint" style="margin-top:14px">الرمز الافتراضي 1234. غيّره من الإعدادات.</p>'}</div></div>`;
F.login = () => {
  if (B.net) return B.net.login($('#em') ? $('#em').value : '', $('#pin').value).then(ok => { if (ok) B.render(); else { $('#login-err').textContent = B.net.fb ? 'البريد أو كلمة المرور غير صحيحة.' : 'الرمز غير صحيح.'; $('#pin').value = ''; $('#pin').focus(); } }).catch(e => { $('#login-err').textContent = e.message; });
  if ($('#pin').value === String(S().pin)) { B.setAdmin(true); B.render(); }
  else { $('#login-err').textContent = 'الرمز غير صحيح.'; $('#pin').value = ''; $('#pin').focus(); }
};
A.logout = () => { if (B.net) return B.net.logout().then(() => B.render()); B.setAdmin(false); B.render(); };
A.atab = t => { ui.tab = t.dataset.v; B.render(); };

/* ---------- الإطار ---------- */
B.viewAdmin = () => {
  const t = today(); const pend = B.DB.bookings.filter(b => b.status === 'pending' && b.date >= t).length;
  const tabs = TABS.map(([k, l]) => `<button role="tab" data-act="atab" data-v="${k}" class="${ui.tab === k ? 'on' : ''}">${l}${k === 'bookings' && pend ? `<span class="badge">${pend}</span>` : ''}</button>`).join('');
  let ban = '';
  if (B.DB.demo && B.DB.bookings.some(b => b.demo)) ban += `<div class="banner"><span>تعرض المنظومة بيانات تجريبية للتعرّف على الإمكانيات.</span><button class="btn sm" data-act="rmdemo">حذف الحجوزات التجريبية</button></div>`;
  if (B.DB.weakPin || S().pin === '1234') ban += `<div class="banner"><span>الرمز السري ما زال الافتراضي (1234). غيّره لحماية الإدارة.</span><button class="btn sm" data-act="atab" data-v="settings">الإعدادات</button></div>`;
  if (B.net && B.net.fb && B.notify.perm() === 'default') ban += `<div class="banner"><span>فعّل التنبيهات ليصلك صوت وإشعار عند كل حجز جديد.</span><button class="btn sm" data-act="enablenotify">تفعيل التنبيهات</button></div>`;
  if (!B.storageOK()) ban += `<div class="banner"><span>تعذّر الحفظ على هذا المتصفح، قد تضيع البيانات عند الإغلاق. انسخ نسخة احتياطية من الإعدادات.</span></div>`;
  if (!activeBarbers().length) ban += `<div class="banner"><span>لا يوجد حلاق فعّال. أضف حلاقاً حتى يتمكن الزبائن من الحجز.</span><button class="btn sm" data-act="atab" data-v="barbers">الحلاقين</button></div>`;
  const body = { home: tHome, bookings: tBookings, day: tDay, barbers: tBarbers, services: tServices, customers: tCustomers, reports: tReports, settings: tSettings }[ui.tab]();
  return `<div class="container">${ban}<div class="tabs" role="tablist">${tabs}</div>${body}</div>`;
};
B.afterAdmin = () => {
  if (ui.tab === 'bookings') fillBookings(); if (ui.tab === 'customers') fillCustomers();
  if (B.net && B.net.ensureHistory && (ui.tab === 'customers' || ui.tab === 'reports' || (ui.tab === 'bookings' && ['past', 'all'].includes(ui.bf.range)))) { const p = B.net.ensureHistory(); if (p) toast('جاري تحميل سجل الحجوزات القديمة...'); }
};

/* ---------- صفوف الحجز ---------- */
function quick(b) {
  const a = [];
  if (b.status === 'pending') a.push(`<button class="btn sm primary" data-act="st" data-id="${b.id}" data-v="confirmed">تأكيد</button>`);
  if (b.status === 'confirmed') a.push(`<button class="btn sm primary" data-act="st" data-id="${b.id}" data-v="arrived">وصل</button>`);
  if (b.status === 'arrived') a.push(`<button class="btn sm primary" data-act="st" data-id="${b.id}" data-v="done">إتمام</button>`);
  if (['pending', 'confirmed', 'arrived'].includes(b.status)) a.push(`<button class="btn sm" data-act="st" data-id="${b.id}" data-v="noshow">لم يحضر</button>`);
  return a.length ? `<div class="bk-act">${a.join('')}</div>` : '';
}
function row(b, q) {
  return `<div class="bk" role="button" tabindex="0" data-act="open" data-id="${b.id}" style="--c:${esc(colorOf(b.barberId))}">
  <div class="bk-time"><b>${m2h(b.start)}</b><small class="muted">${b.dur} د</small></div>
  <div class="bk-main"><b>${esc(b.name)}${custInfo(b.phone).vip ? ' ★' : ''}</b><small>${b.svcs.map(s => esc(s.name)).join(' + ')}</small><small>${esc(b.barberName)} · <span class="num">${esc(b.phone)}</span></small>${q ? quick(b) : ''}</div>
  <div class="bk-side">${pill(b.status)}<span>${money(b.price)}</span></div></div>`;
}

/* ---------- الرئيسية ---------- */
function tHome() {
  const t = today(); const day = bookingsOn(t); const act = day.filter(b => ACTIVE.includes(b.status));
  const done = act.filter(b => b.status === 'done');
  const pend = B.DB.bookings.filter(b => b.status === 'pending' && b.date >= t).sort((a, b) => bookingTime(a) - bookingTime(b));
  const upcoming = day.filter(b => ['pending', 'confirmed', 'arrived'].includes(b.status));
  const tm = addDays(t, 1); const tmr = bookingsOn(tm).filter(b => ['pending', 'confirmed'].includes(b.status));
  const load = activeBarbers().map(b => {
    const w = barberWindow(b, t); const mine = act.filter(x => x.barberId === b.id);
    const booked = sumD(mine); const cap = w ? (w[1] - w[0]) - (b.bfrom && b.bto ? t2m(b.bto) - t2m(b.bfrom) : 0) : 0;
    const p = cap ? Math.min(100, Math.round(booked / cap * 100)) : 0;
    return `<div style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><b><span class="avatar" style="--c:${esc(b.color)};width:26px;height:26px;font-size:.8rem;display:inline-grid;vertical-align:middle;margin-inline-end:6px">${esc(b.name.trim()[0] || '؟')}</span>${esc(b.name)}</b><span class="muted small">${w ? mine.length + ' حجز · ' + p + '%' : 'إجازة اليوم'}</span></div><div class="bar-in" style="margin-top:6px"><i style="width:${p}%;background:${esc(b.color)}"></i></div></div>`;
  }).join('') || '<div class="empty">لا يوجد حلاقون.</div>';
  return `<div class="sec-h"><h2>${fmtD(t)}</h2><button class="btn primary" data-act="newbk">+ حجز جديد</button></div>
  <div class="tiles"><div class="tile"><small>حجوزات اليوم</small><b>${act.length}</b></div><div class="tile"><small>مكتملة</small><b>${done.length}</b></div>
  <div class="tile"><small>الإيراد المتوقع</small><b>${money(sumB(act))}</b></div><div class="tile"><small>الإيراد المحقق</small><b>${money(sumB(done))}</b></div>
  <div class="tile ${pend.length ? 'warn' : ''}"><small>بانتظار التأكيد</small><b>${pend.length}</b></div></div>
  <div class="two"><div class="stack">
    <div class="card"><h3>مواعيد اليوم القادمة</h3>${upcoming.length ? upcoming.map(b => row(b, true)).join('') : '<div class="empty">لا توجد مواعيد متبقية اليوم.</div>'}</div>
    <div class="card"><h3>غداً (${fmtD(tm)}): ${tmr.length} حجز</h3>${tmr.length ? tmr.map(b => `<div class="bk" role="button" tabindex="0" data-act="open" data-id="${b.id}" style="--c:${esc(colorOf(b.barberId))}"><div class="bk-time"><b>${m2h(b.start)}</b></div><div class="bk-main"><b>${esc(b.name)}</b><small>${esc(b.barberName)} · ${b.svcs.map(s => esc(s.name)).join(' + ')}</small></div><a class="btn sm" href="${waCust(b, 'reminder')}" target="_blank" rel="noopener">تذكير واتساب</a></div>`).join('') : '<div class="empty">لا توجد حجوزات غداً.</div>'}</div></div>
  <div class="stack"><div class="card"><h3>طلبات تحتاج تأكيد</h3>${pend.length ? pend.slice(0, 8).map(b => `<div class="bk" role="button" tabindex="0" data-act="open" data-id="${b.id}" style="--c:${esc(colorOf(b.barberId))}"><div class="bk-main"><b>${esc(b.name)}</b><small>${fmtD(b.date)} · ${m2h(b.start)} · ${esc(b.barberName)}</small></div><button class="btn sm primary" data-act="st" data-id="${b.id}" data-v="confirmed">تأكيد</button></div>`).join('') : '<div class="empty">لا توجد طلبات معلّقة.</div>'}</div>
  <div class="card"><h3>${B.SINGLE ? 'انشغال اليوم' : 'انشغال الحلاقين اليوم'}</h3>${load}</div></div></div>`;
}

/* ---------- الحجوزات ---------- */
const RANGES = [['today', 'اليوم'], ['tomorrow', 'غداً'], ['week', '7 أيام'], ['upcoming', 'القادمة'], ['past', 'السابقة'], ['all', 'الكل'], ['date', 'تاريخ']];
function tBookings() {
  const f = ui.bf;
  return `<div class="sec-h"><h3>الحجوزات <span class="muted small" id="bk-count"></span></h3><div class="row"><button class="btn" data-act="copyday">نسخ جدول اليوم</button><button class="btn primary" data-act="newbk">+ حجز جديد</button></div></div>
  <div class="seg" style="flex-wrap:wrap">${RANGES.map(([k, l]) => `<button data-act="brange" data-v="${k}" class="${f.range === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div class="filters" style="margin-top:14px">
  ${f.range === 'date' ? `<div class="field"><label for="bf-date">التاريخ</label><input id="bf-date" type="date" data-bf="date" value="${f.date}"></div>` : ''}
  <div class="field"><label for="bf-status">الحالة</label><select id="bf-status" data-bf="status"><option value="all">كل الحالات</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div>
  ${B.SINGLE ? '' : `<div class="field"><label for="bf-barber">الحلاق</label><select id="bf-barber" data-bf="barber"><option value="all">كل الحلاقين</option>${allBarbers().map(b => `<option value="${b.id}" ${f.barber === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>`}
  <div class="field" style="flex:2"><label for="bf-q">بحث</label><input id="bf-q" type="text" data-bf="q" value="${esc(f.q)}" placeholder="اسم، رقم موبايل، رقم حجز"></div></div>
  <div id="bk-list"></div>`;
}
function filterBookings() {
  const f = ui.bf, t = today(); let l = B.DB.bookings.slice();
  if (f.range === 'today') l = l.filter(b => b.date === t);
  else if (f.range === 'tomorrow') l = l.filter(b => b.date === addDays(t, 1));
  else if (f.range === 'week') l = l.filter(b => b.date >= t && b.date <= addDays(t, 6));
  else if (f.range === 'upcoming') l = l.filter(b => b.date >= t);
  else if (f.range === 'past') l = l.filter(b => b.date < t);
  else if (f.range === 'date') l = l.filter(b => b.date === f.date);
  if (f.status !== 'all') l = l.filter(b => b.status === f.status);
  if (f.barber !== 'all') l = l.filter(b => b.barberId === f.barber);
  const q = f.q.trim().toLowerCase();
  if (q) { const qd = normPhone(q); l = l.filter(b => b.name.toLowerCase().includes(q) || b.code.toLowerCase() === q || (qd.length > 2 && b.phone.includes(qd)) || b.svcs.some(s => s.name.includes(q))); }
  const dir = f.range === 'past' ? -1 : 1;
  return l.sort((a, b) => dir * (bookingTime(a) - bookingTime(b)));
}
function fillBookings() {
  const l = filterBookings(); const box = $('#bk-list'); if (!box) return;
  const cnt = $('#bk-count'); if (cnt) cnt.textContent = '(' + l.length + ')';
  if (!l.length) { box.innerHTML = '<div class="card empty">لا توجد حجوزات مطابقة.</div>'; return; }
  let html = '', last = '';
  l.slice(0, 300).forEach(b => { if (b.date !== last) { last = b.date; html += `<div class="date-h">${fmtD(b.date)}${b.date === today() ? ' · اليوم' : ''}</div>`; } html += row(b, b.date >= today()); });
  if (l.length > 300) html += `<p class="muted small" style="text-align:center;margin-top:10px">عرض أول 300 حجز. ضيّق البحث لرؤية الباقي.</p>`;
  box.innerHTML = html;
}
A.brange = t => { ui.bf.range = t.dataset.v; rerender(); };
A.copyday = () => {
  const d = ui.tab === 'day' ? ui.day : today(); let txt = S().name + ' - جدول ' + fmtD(d) + '\n';
  allBarbers().forEach(b => { const l = bookingsOn(d).filter(x => x.barberId === b.id && ACTIVE.includes(x.status)); if (!l.length) return; txt += '\n' + b.name + ':\n' + l.map(x => `${m2h(x.start)} - ${x.name} (${x.svcs.map(s => s.name).join(' + ')})`).join('\n') + '\n'; });
  copyText(txt, 'تم نسخ الجدول');
};
A.st = t => {
  const b = find(t.dataset.id); if (!b) return; const v = t.dataset.v; let early = false;
  if (v === 'done' && b.date === today()) { const n = nowMin(); if (n > b.start && n < b.start + b.dur - 4) { b.dur = Math.max(5, n - b.start); early = true; } }
  b.status = v; save(); closeModal();
  toast(ST[b.status][0] + ': ' + b.name + (early ? ' (انتهى مبكراً، تحرر الوقت)' : '')); rerender();
  if (early) suggestAdvance(b);
  else if (v === 'noshow' && b.date === today()) suggestFreed(b);
};
function suggestAdvance(b) {
  const f = Math.max(0, +S().buffer || 0); const n = nowMin();
  const next = bookingsOn(b.date).filter(x => x.barberId === b.barberId && ['pending', 'confirmed'].includes(x.status) && x.start > b.start).sort((a, z) => a.start - z.start)[0];
  if (!next) return;
  const to = Math.ceil((Math.max(n, b.start + b.dur) + f) / 5) * 5;
  if (to > next.start - 5) return;
  const msg = B.fillMsg(S().msgs.advance || '', Object.assign({}, next, { start: to }));
  modal('تقديم موعد الزبون التالي؟', `<p>انتهى <b>${esc(b.name)}</b> مبكراً. الزبون التالي عند <b>${esc(b.barberName)}</b> هو <b>${esc(next.name)}</b>، موعده ${m2h(next.start)}.</p><p>تقدر تقدّم موعده إلى <b>${m2h(to)}</b> فيستفيد الصالون من الوقت المتاح.</p>`,
    `<button class="btn primary" data-act="advance" data-id="${next.id}" data-to="${to}">تقديم الموعد</button><a class="btn" href="${waLink(next.phone, msg)}" target="_blank" rel="noopener" data-act="advance" data-id="${next.id}" data-to="${to}">تقديم وإرسال واتساب</a><button class="btn" data-act="close">إبقاء كما هو</button>`, { nofocus: true });
}
/* الزبون لم يحضر: نعرض على الزبون التالي موعداً أبكر (بدون إجباره) */
function suggestFreed(b) {
  const n = nowMin();
  const next = bookingsOn(b.date).filter(x => x.barberId === b.barberId && ['pending', 'confirmed'].includes(x.status) && x.start > b.start).sort((a, z) => a.start - z.start)[0];
  if (!next) return;
  const to = Math.ceil(Math.max(n, b.start) / 5) * 5;
  if (to > next.start - 10) return;
  const hasWa = !!(B.net && B.net.fb) || B.validPhone(B.normPhone(S().whatsapp || S().phone || ''));
  if (B.net && B.net.makeOffer) B.net.makeOffer(next, to);
  let tpl = S().msgs.freed || 'مرحباً {name}، تحرر موعد مبكر في {salon} الساعة {time}.';
  if (!hasWa) tpl = tpl.replace(/\n*[^\n]*اضغط هنا:\n\{(yes|no)\}/g, '');
  const msg = B.fillMsg(tpl, Object.assign({}, next, { start: to, _orig: next.start }));
  modal('عرض موعد أبكر على الزبون التالي؟', `<p><b>${esc(b.name)}</b> لم يحضر. الزبون التالي هو <b>${esc(next.name)}</b>، موعده ${m2h(next.start)}.</p><p>تقدر ترسل له رسالة واتساب أن الوقت <b>${m2h(to)}</b> متاح. ${B.net && B.net.fb ? 'إذا ضغط الزبون «للحضور» في الرسالة يتغيّر موعده تلقائياً داخل التطبيق وتصلك إشعار، وإذا لم يردّ يبقى موعده الأصلي.' : 'موعده الأصلي يبقى كما هو حتى يردّ عليك. وإذا اتفقتم، اضغط «تقديم موعده».'}</p>`,
    `<a class="btn primary" href="${waLink(next.phone, msg)}" target="_blank" rel="noopener">أرسل له واتساب</a><button class="btn" data-act="advance" data-id="${next.id}" data-to="${to}">تقديم موعده إلى ${m2h(to)}</button><button class="btn" data-act="close">لا شكراً</button>`, { nofocus: true });
}
A.advance = t => {
  const b = find(t.dataset.id); if (!b) return; b.start = +t.dataset.to; save(); setTimeout(closeModal, 60); toast('تم تقديم موعد ' + b.name + ' إلى ' + m2h(b.start)); rerender();
};
A.rmdemo = () => ask('سيتم حذف كل الحجوزات التجريبية فقط. حجوزاتك الحقيقية لا تتأثر.', 'حذف التجريبية', () => { B.DB.bookings = B.DB.bookings.filter(b => !b.demo); B.DB.demo = false; save(); toast('تم الحذف'); rerender(); });

/* ---------- نافذة تفاصيل الحجز ---------- */
A.open = t => bookingModal(t.dataset.id);
function bookingModal(id) {
  const b = find(id); if (!b) return; const ci = custInfo(b.phone);
  const sts = Object.keys(ST).filter(k => k !== b.status).map(k => `<button class="btn sm" data-act="st" data-id="${b.id}" data-v="${k}">${ST[k][0]}</button>`).join('');
  modal('تفاصيل الحجز', `<div class="row" style="justify-content:space-between">${pill(b.status)}<span class="muted small">رقم ${esc(b.code)} · ${b.source === 'online' ? 'حجز إلكتروني' : 'أضافه الصالون'}</span></div>
  <dl class="kv"><dt>الزبون</dt><dd>${esc(b.name)} ${ci.vip ? '<span class="pill violet">مميّز</span>' : ''} ${ci.blocked ? '<span class="pill bad">محظور</span>' : ''}</dd>
  <dt>الموبايل</dt><dd><span class="num">${esc(b.phone)}</span></dd><dt>الموعد</dt><dd>${fmtD(b.date)} · ${m2h(b.start)} - ${m2h(b.start + b.dur)}</dd>
  <dt>الحلاق</dt><dd>${esc(b.barberName)}</dd><dt>الخدمات</dt><dd>${b.svcs.map(s => esc(s.name)).join(' + ')}</dd><dt>المدة</dt><dd>${b.dur} دقيقة</dd><dt>المبلغ</dt><dd>${money(b.price)}</dd>
  ${b.notes ? `<dt>ملاحظات</dt><dd>${esc(b.notes)}</dd>` : ''}${ci.note ? `<dt>ملاحظة الزبون</dt><dd>${esc(ci.note)}</dd>` : ''}</dl>
  <div><div class="lbl" style="margin-bottom:6px">تغيير الحالة</div><div class="row" style="gap:6px">${sts}</div></div>`,
  `<button class="btn primary" data-act="editbk" data-id="${b.id}">تعديل / تغيير الموعد</button>
  <a class="btn" href="${waCust(b, 'confirm')}" target="_blank" rel="noopener">واتساب: تأكيد</a><a class="btn" href="${waCust(b, 'reminder')}" target="_blank" rel="noopener">واتساب: تذكير</a>
  <button class="btn" data-act="opencust" data-p="${esc(b.phone)}">ملف الزبون</button><button class="btn danger" data-act="delbk" data-id="${b.id}">حذف</button>`, { wide: true, nofocus: true });
}
A.delbk = t => ask('حذف هذا الحجز نهائياً؟ لا يمكن التراجع. (للإلغاء مع الإبقاء في السجل غيّر الحالة إلى ملغي.)', 'حذف نهائي', () => { B.DB.bookings = B.DB.bookings.filter(b => b.id !== t.dataset.id); save(); toast('تم حذف الحجز'); rerender(); });

/* ---------- نموذج حجز (جديد / تعديل) ---------- */
let bfAuto = { price: true, dur: true };
function nextStart() { const n = nowMin() + 15, s = S().slot; return Math.ceil(n / s) * s; }
A.newbk = () => bookingForm(null, { date: ui.tab === 'day' ? ui.day : today() });
A.editbk = t => bookingForm(find(t.dataset.id));
function bookingForm(bk, pre = {}) {
  const d = bk ? bk.date : (pre.date || today());
  const start = bk ? bk.start : (pre.start != null ? pre.start : nextStart());
  const bid = bk ? bk.barberId : (pre.barberId || (activeBarbers()[0] || {}).id || '');
  const chosen = bk ? bk.svcs.map(s => s.id) : [];
  const live = allServices().filter(s => s.active || chosen.includes(s.id));
  const gone = bk ? bk.svcs.filter(s => !allServices().some(x => x.id === s.id)) : [];
  const list = [...live, ...gone];
  const barbs = allBarbers().filter(b => b.active || b.id === bid);
  bfAuto = { price: !bk || bk.price === sumP(bk.svcs), dur: !bk || bk.dur === sumD(bk.svcs) };
  const selected = list.filter(s => chosen.includes(s.id));
  modal(bk ? 'تعديل الحجز' : 'حجز جديد', `<input type="hidden" id="f-id" value="${bk ? bk.id : ''}">
  <div class="grid2"><div class="field"><label for="f-date">التاريخ</label><input id="f-date" type="date" value="${d}"></div>
  <div class="field"><label for="f-time">الوقت</label><input id="f-time" type="time" step="${S().slot * 60}" value="${m2t(start)}"></div>
  <div class="field" ${B.SINGLE ? 'style="display:none"' : ''}><label for="f-barber">الحلاق</label><select id="f-barber">${barbs.map(b => `<option value="${b.id}" ${b.id === bid ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
  <div class="field"><label for="f-status">الحالة</label><select id="f-status">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${(bk ? bk.status : 'confirmed') === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div></div>
  <div class="field"><span class="lbl">الخدمات</span><div class="svc-pick" id="f-svcs">${list.map(s => `<label><input type="checkbox" value="${esc(s.id)}" data-price="${s.price}" data-dur="${s.dur}" ${chosen.includes(s.id) ? 'checked' : ''}><span>${esc(s.name)} <span class="muted small">· ${s.dur}د · ${Number(s.price).toLocaleString('en-US')}</span></span></label>`).join('')}</div></div>
  <div class="grid2"><div class="field"><label for="f-dur">المدة (دقيقة)</label><input id="f-dur" type="number" min="5" step="5" value="${bk ? bk.dur : sumD(selected) || ''}"></div>
  <div class="field"><label for="f-price">المبلغ (${esc(S().currency)})</label><input id="f-price" type="number" min="0" step="250" value="${bk ? bk.price : sumP(selected) || ''}"><span class="hint">عدّله لإضافة خصم أو سعر خاص.</span></div></div>
  <div class="grid2"><div class="field"><label for="f-phone">رقم الموبايل</label><input id="f-phone" type="tel" dir="ltr" style="text-align:right" value="${bk ? esc(bk.phone) : ''}" placeholder="07XXXXXXXXX"></div>
  <div class="field"><label for="f-name">الاسم</label><input id="f-name" type="text" value="${bk ? esc(bk.name) : ''}"></div></div>
  <div class="field"><label for="f-notes">ملاحظات</label><textarea id="f-notes">${bk ? esc(bk.notes) : ''}</textarea></div><p class="err" id="f-err" role="alert"></p>`,
  `<button class="btn primary" data-act="savebk">حفظ</button><button class="btn" data-act="close">إلغاء</button>`, { wide: true });
  window.__bkList = list;
}
document.addEventListener('change', e => {
  const el = e.target;
  if (el.closest && el.closest('#f-svcs')) {
    const sel = $$('#f-svcs input:checked');
    if (bfAuto.price) $('#f-price').value = sel.reduce((a, i) => a + +i.dataset.price, 0) || '';
    if (bfAuto.dur) $('#f-dur').value = sel.reduce((a, i) => a + +i.dataset.dur, 0) || '';
  }
  if (el.id === 'f-phone') {
    const p = normPhone(el.value); el.value = p; const n = $('#f-name');
    if (n && !n.value.trim()) { const prev = B.DB.bookings.filter(b => b.phone === p).sort((a, b) => b.created - a.created)[0]; if (prev) n.value = prev.name; }
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'f-price') bfAuto.price = false;
  if (e.target.id === 'f-dur') bfAuto.dur = false;
  const k = e.target.dataset && e.target.dataset.bf;
  if (k) { ui.bf[k] = e.target.value; if (k !== 'q') { fillBookings(); } else fillBookings(); }
  if (e.target.id === 'cu-q') { ui.cq = e.target.value; fillCustomers(); }
});
A.savebk = () => {
  const err = m => { $('#f-err').textContent = m; return false; };
  const id = $('#f-id').value; const date = $('#f-date').value; const tv = $('#f-time').value;
  const bid = $('#f-barber').value; const status = $('#f-status').value;
  const dur = +$('#f-dur').value; const price = +$('#f-price').value;
  const name = $('#f-name').value.trim(); const phone = normPhone($('#f-phone').value);
  const svcs = window.__bkList.filter(s => $$('#f-svcs input:checked').some(i => i.value === s.id));
  if (!date) return err('اختر التاريخ.'); if (!tv) return err('اختر الوقت.'); if (!bid) return err('اختر الحلاق.');
  if (!svcs.length) return err('اختر خدمة واحدة على الأقل.');
  if (!(dur >= 5)) return err('المدة غير صحيحة.'); if (!(price >= 0) || $('#f-price').value === '') return err('المبلغ غير صحيح.');
  if (name.length < 2) return err('اكتب اسم الزبون.'); if (!validPhone(phone)) return err('رقم الموبايل غير صحيح. مثال: 07701234567');
  const start = t2m(tv);
  if (ACTIVE.includes(status)) {
    const c = clash(bid, date, start, dur, id || null);
    if (c) return err(`يتعارض مع حجز ${c.name} (${m2h(c.start)} - ${m2h(c.start + c.dur)}).`);
    const b = barberOf(bid); const w = b && barberWindow(b, date);
    if (b && B.inBreak(b, start, dur) && !confirmedOnce('break')) return err('الموعد يقع داخل استراحة الحلاق. اضغط حفظ مرة ثانية للتأكيد.');
    if (!w && !confirmedOnce('off')) return err('الحلاق غير متاح في هذا اليوم حسب الدوام. اضغط حفظ مرة ثانية للتأكيد.');
    else if (w && (start < w[0] || start + dur > w[1]) && !confirmedOnce('hours')) return err('الموعد خارج ساعات دوام الحلاق. اضغط حفظ مرة ثانية للتأكيد.');
  }
  const barber = barberOf(bid);
  const snap = svcs.map(s => ({ id: s.id, name: s.name, price: s.price, dur: s.dur }));
  if (id) {
    const b = find(id); Object.assign(b, { date, start, dur, barberId: bid, barberName: barber.name, svcs: snap, price, name, phone, notes: $('#f-notes').value.trim(), status });
  } else {
    createBooking({ date, start, dur, barberId: bid, svcs, name, phone, notes: $('#f-notes').value.trim(), status, price, source: 'admin' });
  }
  save(); closeModal(); toast(id ? 'تم تحديث الحجز' : 'تمت إضافة الحجز'); rerender();
};
let onceKey = '';
function confirmedOnce(k) { if (onceKey === k) { onceKey = ''; return true; } onceKey = k; return false; }

/* ---------- الجدول اليومي ---------- */
function tDay() {
  const d = ui.day; const bs = allBarbers().filter(b => b.active || bookingsOn(d).some(x => x.barberId === b.id));
  const nav = `<div class="sec-h"><h3>الجدول اليومي</h3><div class="row"><button class="btn sm" data-act="dayshift" data-n="-1">اليوم السابق</button><button class="btn sm" data-act="dayshift" data-n="0">اليوم</button><button class="btn sm" data-act="dayshift" data-n="1">اليوم التالي</button><input type="date" id="day-pick" value="${d}" style="width:auto" aria-label="اختر تاريخ"><button class="btn sm" data-act="copyday">نسخ</button><button class="btn sm primary" data-act="newbk">+ حجز</button></div></div><p class="muted" style="margin-bottom:12px"><b style="color:var(--ink)">${fmtD(d)}</b>${B.isClosedDate(d) ? ' · عطلة: ' + esc(S().closedDates.find(c => c.date === d).reason || 'مغلق') : ''}. اضغط على خانة فارغة لإضافة حجز.</p>`;
  if (!bs.length) return nav + '<div class="card empty">لا يوجد حلاقون. أضف حلاقاً من تبويب الحلاقين.</div>';
  let lo = 1440, hi = 0; bs.forEach(b => { const w = barberWindow(b, d); if (w) { lo = Math.min(lo, w[0]); hi = Math.max(hi, w[1]); } });
  bookingsOn(d).forEach(x => { lo = Math.min(lo, x.start); hi = Math.max(hi, x.start + x.dur); });
  if (hi <= lo) { lo = 9 * 60; hi = 22 * 60; }
  const rs = Math.floor(lo / 60) * 60, re = Math.min(1440, Math.ceil(hi / 60) * 60), HH = 76, H = (re - rs) / 60 * HH, px = m => (m - rs) / 60 * HH;
  const heads = bs.map(b => `<div class="tl-h" style="--c:${esc(b.color)}"><i></i>${esc(b.name)}</div>`).join('');
  let times = ''; for (let m = rs; m < re; m += 60) times += `<span style="top:${px(m)}px">${m2h(m)}</span>`;
  const nowLine = d === today() && nowMin() >= rs && nowMin() <= re ? `<div class="now" style="top:${px(nowMin())}px"></div>` : '';
  const cols = bs.map(b => {
    const w = barberWindow(b, d); let inner = '';
    if (!w) inner += `<div class="off" style="top:0;height:${H}px"></div>`;
    else { if (w[0] > rs) inner += `<div class="off" style="top:0;height:${px(w[0])}px"></div>`; if (w[1] < re) inner += `<div class="off" style="top:${px(w[1])}px;height:${H - px(w[1])}px"></div>`; if (b.bfrom && b.bto) inner += `<div class="off brk" title="استراحة" style="top:${px(t2m(b.bfrom))}px;height:${(t2m(b.bto) - t2m(b.bfrom)) / 60 * HH}px"></div>`; }
    bookingsOn(d).filter(x => x.barberId === b.id).forEach(x => {
      inner += `<div class="blk ${x.status}" role="button" tabindex="0" data-act="open" data-id="${x.id}" style="--c:${esc(b.color)};top:${px(x.start)}px;height:${Math.max(30, x.dur / 60 * HH - 2)}px"><b>${m2h(x.start)} ${esc(x.name)}</b><span>${x.svcs.map(s => esc(s.name)).join(' + ')}</span></div>`;
    });
    return `<div class="tl-col" data-act="tcol" data-b="${b.id}" data-rs="${rs}" data-hh="${HH}" style="height:${H}px;background-size:100% ${HH}px">${inner}${nowLine}</div>`;
  }).join('');
  return `${nav}<div class="tl-wrap"><div class="tl" style="grid-template-columns:58px repeat(${bs.length},minmax(170px,1fr))"><div class="tl-h"></div>${heads}<div class="tl-time" style="height:${H}px">${times}</div>${cols}</div></div>`;
}
A.dayshift = t => { const n = +t.dataset.n; ui.day = n === 0 ? today() : addDays(ui.day, n); B.render(true); };
A.tcol = (t, e) => {
  const r = t.getBoundingClientRect(); const y = e.clientY - r.top; const s = S().slot;
  const m = Math.floor((+t.dataset.rs + y / +t.dataset.hh * 60) / s) * s;
  bookingForm(null, { date: ui.day, barberId: t.dataset.b, start: m });
};
document.addEventListener('change', e => { if (e.target.id === 'day-pick' && e.target.value) { ui.day = e.target.value; B.render(true); } });

/* ---------- الحلاقين ---------- */
function tBarbers() {
  const t = today();
  const cards = allBarbers().map(b => {
    const w = barberWindow(b, t); const wk = B.DB.bookings.filter(x => x.barberId === b.id && x.date >= t && x.date <= addDays(t, 6) && ['pending', 'confirmed', 'arrived'].includes(x.status)).length;
    return `<div class="mini ${b.active ? '' : 'off'}"><div class="row"><span class="avatar" style="--c:${esc(b.color)}">${esc(b.name.trim()[0] || '؟')}</span><div style="flex:1;min-width:0"><b>${esc(b.name)}</b><div class="muted small">${esc(b.title)}</div></div>${b.active ? '' : '<span class="pill mute">موقوف</span>'}</div>
    <div class="days-row">${days7(b.days)}</div>
    <div class="small muted">الدوام: ${b.start || b.end ? (b.start ? m2h(t2m(b.start)) : 'حسب الصالون') + ' - ' + (b.end ? m2h(t2m(b.end)) : 'حسب الصالون') : 'حسب دوام الصالون'}${b.bfrom && b.bto ? ' · استراحة ' + m2h(t2m(b.bfrom)) + ' - ' + m2h(t2m(b.bto)) : ''}</div>
    <div class="small">اليوم: ${w ? '<b style="color:var(--ok)">متاح</b>' : '<b class="muted">غير متاح</b>'} · حجوزات قادمة (7 أيام): <b>${wk}</b>${(b.off || []).filter(x => x >= t).length ? ' · إجازات: ' + (b.off || []).filter(x => x >= t).length : ''}</div>
    <div class="row" style="gap:6px"><button class="btn sm primary" data-act="editbarber" data-id="${b.id}">تعديل</button><button class="btn sm" data-act="togglebarber" data-id="${b.id}">${b.active ? 'إيقاف' : 'تفعيل'}</button><button class="btn sm danger" data-act="delbarber" data-id="${b.id}">حذف</button></div></div>`;
  }).join('');
  return `<div class="sec-h"><h3>الحلاقين</h3><button class="btn primary" data-act="newbarber">+ حلاق جديد</button></div><div class="cards">${cards || '<div class="card empty">لا يوجد حلاقون بعد.</div>'}</div>`;
}
let tmpOff = [];
A.newbarber = () => barberForm(null);
A.editbarber = t => barberForm(barberOf(t.dataset.id));
function offChips() { return tmpOff.length ? tmpOff.sort().map(d => `<span class="chip">${fmtD(d)}<button data-act="deloff" data-d="${d}" aria-label="حذف">×</button></span>`).join('') : '<span class="muted small">لا توجد إجازات.</span>'; }
function barberForm(b) {
  const x = b || { id: '', name: '', title: '', color: COLORS[allBarbers().length % COLORS.length], active: true, days: [true, true, true, true, true, true, true], start: '', end: '', bfrom: '', bto: '', off: [] };
  tmpOff = (x.off || []).filter(d => d >= today());
  modal(b ? 'تعديل حلاق' : 'حلاق جديد', `<input type="hidden" id="f-id" value="${x.id}">
  <div class="grid2"><div class="field"><label for="f-name">الاسم</label><input id="f-name" type="text" value="${esc(x.name)}"></div><div class="field"><label for="f-title">التخصص</label><input id="f-title" type="text" value="${esc(x.title)}" placeholder="مثال: قصّات عصرية"></div></div>
  <div class="field"><span class="lbl">اللون في الجدول</span><div class="swatches">${COLORS.map(c => `<label style="--c:${c}"><input type="radio" name="f-color" value="${c}" ${x.color === c ? 'checked' : ''}><span></span></label>`).join('')}</div></div>
  <div class="field"><span class="lbl">أيام العمل</span><div class="daychecks">${DAYS.map((n, i) => `<label><input type="checkbox" name="f-day" value="${i}" ${x.days[i] ? 'checked' : ''}>${n}</label>`).join('')}</div></div>
  <div class="grid2"><div class="field"><label for="f-start">بداية الدوام</label><input id="f-start" type="time" value="${x.start}"><span class="hint">اتركه فارغاً ليتبع دوام الصالون.</span></div><div class="field"><label for="f-end">نهاية الدوام</label><input id="f-end" type="time" value="${x.end}"></div>
  <div class="field"><label for="f-bfrom">بداية الاستراحة</label><input id="f-bfrom" type="time" value="${x.bfrom}"></div><div class="field"><label for="f-bto">نهاية الاستراحة</label><input id="f-bto" type="time" value="${x.bto}"></div></div>
  <div class="field"><span class="lbl">إجازات خاصة بهذا الحلاق</span><div class="row"><input id="f-offd" type="date" style="width:auto;flex:1"><button class="btn sm" data-act="addoff">إضافة</button></div><div class="row" id="off-list" style="gap:6px">${offChips()}</div></div>
  <label class="check"><input type="checkbox" id="f-active" ${x.active ? 'checked' : ''}> فعّال ويظهر للزبائن</label><p class="err" id="f-err" role="alert"></p>`,
  `<button class="btn primary" data-act="savebarber">حفظ</button><button class="btn" data-act="close">إلغاء</button>`, { wide: true });
}
A.addoff = () => { const v = $('#f-offd').value; if (!v) return; if (!tmpOff.includes(v)) tmpOff.push(v); $('#off-list').innerHTML = offChips(); $('#f-offd').value = ''; };
A.deloff = t => { tmpOff = tmpOff.filter(d => d !== t.dataset.d); $('#off-list').innerHTML = offChips(); };
A.savebarber = () => {
  const err = m => { $('#f-err').textContent = m; };
  const name = $('#f-name').value.trim(); if (name.length < 2) return err('اكتب اسم الحلاق.');
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => !!$(`input[name=f-day][value="${i}"]`).checked);
  if (!days.some(Boolean)) return err('اختر يوم عمل واحداً على الأقل.');
  const st = $('#f-start').value, en = $('#f-end').value, bf = $('#f-bfrom').value, bt = $('#f-bto').value;
  if (st && en && t2m(en) <= t2m(st)) return err('نهاية الدوام يجب أن تكون بعد بدايته.');
  if ((bf && !bt) || (!bf && bt) || (bf && bt && t2m(bt) <= t2m(bf))) return err('الاستراحة غير صحيحة: حدّد البداية والنهاية.');
  const c = $('input[name=f-color]:checked'); const id = $('#f-id').value;
  const data = { name, title: $('#f-title').value.trim(), color: c ? c.value : COLORS[0], active: $('#f-active').checked, days, start: st, end: en, bfrom: bf, bto: bt, off: tmpOff.slice() };
  if (id) Object.assign(barberOf(id), data); else B.DB.barbers.push({ id: uid(), ...data });
  save(); closeModal(); toast('تم الحفظ'); rerender();
};
A.togglebarber = t => { const b = barberOf(t.dataset.id); b.active = !b.active; save(); rerender(); };
A.delbarber = t => {
  const b = barberOf(t.dataset.id); const fut = B.DB.bookings.filter(x => x.barberId === b.id && x.date >= today() && ['pending', 'confirmed', 'arrived'].includes(x.status)).length;
  if (fut) return toast(`لدى ${b.name} ${fut} حجز قادم. انقلها أو ألغِها أولاً، أو اختر إيقاف بدل الحذف.`, true);
  ask(`حذف الحلاق ${b.name}؟ تبقى حجوزاته السابقة في التقارير.`, 'حذف', () => { b.deleted = true; b.active = false; save(); rerender(); });
};

/* ---------- الخدمات ---------- */
function tServices() {
  const l = allServices(); const cats = [...new Set(l.map(s => s.cat || 'خدمات'))];
  return `<div class="sec-h"><h3>الخدمات والأسعار</h3><button class="btn primary" data-act="newsvc">+ خدمة جديدة</button></div>
  ${l.length ? cats.map(c => `<div class="card"><h3>${esc(c)}</h3><div class="scroll-x"><table class="tbl"><thead><tr><th>الخدمة</th><th>المدة</th><th>السعر</th><th>الحالة</th><th></th></tr></thead><tbody>${l.filter(s => (s.cat || 'خدمات') === c).map(s => `<tr><td><b>${esc(s.name)}</b></td><td class="n">${s.dur} د</td><td class="n">${money(s.price)}</td><td>${s.active ? '<span class="pill ok">فعّالة</span>' : '<span class="pill mute">موقوفة</span>'}</td><td class="n"><button class="btn sm" data-act="editsvc" data-id="${s.id}">تعديل</button> <button class="btn sm" data-act="togglesvc" data-id="${s.id}">${s.active ? 'إيقاف' : 'تفعيل'}</button> <button class="btn sm danger" data-act="delsvc" data-id="${s.id}">حذف</button></td></tr>`).join('')}</tbody></table></div></div>`).join('') : '<div class="card empty">لا توجد خدمات بعد.</div>'}`;
}
const svcOf = id => B.DB.services.find(s => s.id === id);
A.newsvc = () => svcForm(null);
A.editsvc = t => svcForm(svcOf(t.dataset.id));
function svcForm(s) {
  const x = s || { id: '', name: '', cat: '', dur: 30, price: 0, active: true };
  const gv = s ? B.grpOf(s) : '';
  const cats = [...new Set(allServices().map(v => v.cat).filter(Boolean))];
  modal(s ? 'تعديل خدمة' : 'خدمة جديدة', `<input type="hidden" id="f-id" value="${x.id}">
  <div class="field"><label for="f-name">اسم الخدمة</label><input id="f-name" type="text" value="${esc(x.name)}"></div>
  <div class="field"><label for="f-cat">التصنيف</label><input id="f-cat" type="text" list="cat-list" value="${esc(x.cat)}" placeholder="مثال: الشعر، اللحية، باقات"><datalist id="cat-list">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
  <div class="grid2"><div class="field"><label for="f-dur">المدة (دقيقة)</label><input id="f-dur" type="number" min="5" step="5" value="${x.dur}"></div><div class="field"><label for="f-price">السعر (${esc(S().currency)})</label><input id="f-price" type="number" min="0" step="250" value="${x.price}"></div></div>
  <div class="field"><label for="f-grp">مجموعة الاختيار الواحد (اختياري)</label><input id="f-grp" type="text" value="${esc(gv)}" placeholder="مثال: حلاقة"><small class="muted">الخدمات التي لها نفس اسم المجموعة لا يستطيع الزبون اختيار أكثر من واحدة منها. اتركها فارغة للسماح بالجمع.</small></div>
  <label class="check"><input type="checkbox" id="f-active" ${x.active ? 'checked' : ''}> فعّالة وتظهر للزبائن</label><p class="err" id="f-err" role="alert"></p>`,
  `<button class="btn primary" data-act="savesvc">حفظ</button><button class="btn" data-act="close">إلغاء</button>`);
}
A.savesvc = () => {
  const err = m => { $('#f-err').textContent = m; };
  const name = $('#f-name').value.trim(); const dur = +$('#f-dur').value; const price = +$('#f-price').value;
  if (name.length < 2) return err('اكتب اسم الخدمة.'); if (!(dur >= 5)) return err('المدة غير صحيحة.'); if (!(price >= 0) || $('#f-price').value === '') return err('السعر غير صحيح.');
  const data = { name, cat: $('#f-cat').value.trim(), grp: $('#f-grp').value.trim(), dur, price, active: $('#f-active').checked }; const id = $('#f-id').value;
  if (id) Object.assign(svcOf(id), data); else B.DB.services.push({ id: uid(), ...data });
  save(); closeModal(); toast('تم الحفظ'); rerender();
};
A.togglesvc = t => { const s = svcOf(t.dataset.id); s.active = !s.active; save(); rerender(); };
A.delsvc = t => { const s = svcOf(t.dataset.id); ask(`حذف خدمة «${s.name}»؟ تبقى في الحجوزات السابقة.`, 'حذف', () => { s.deleted = true; s.active = false; save(); rerender(); }); };

/* ---------- الزبائن ---------- */
function custList() {
  const m = {}; const t = today();
  B.DB.bookings.slice().sort((a, b) => bookingTime(a) - bookingTime(b)).forEach(b => {
    const c = m[b.phone] || (m[b.phone] = { phone: b.phone, name: b.name, count: 0, done: 0, noshow: 0, cancel: 0, total: 0, last: '', next: '', first: b.date });
    c.name = b.name; if (b.status !== 'cancelled') c.count++;
    if (b.status === 'done') { c.done++; c.total += +b.price || 0; c.last = b.date; }
    if (b.status === 'noshow') c.noshow++; if (b.status === 'cancelled') c.cancel++;
    if (b.date >= t && ['pending', 'confirmed', 'arrived'].includes(b.status) && !c.next) c.next = b.date;
  });
  Object.keys(B.DB.customers).forEach(p => { if (!m[p]) m[p] = { phone: p, name: '—', count: 0, done: 0, noshow: 0, cancel: 0, total: 0, last: '', next: '', first: '' }; });
  return Object.values(m);
}
function tCustomers() {
  const l = custList(); const t = today();
  return `<div class="sec-h"><h3>الزبائن <span class="muted small" id="cu-count"></span></h3></div>
  <div class="tiles"><div class="tile"><small>إجمالي الزبائن</small><b>${l.length}</b></div><div class="tile"><small>زبائن متكررون (3 زيارات فأكثر)</small><b>${l.filter(c => c.done >= 3).length}</b></div><div class="tile"><small>مميّزون</small><b>${l.filter(c => custInfo(c.phone).vip).length}</b></div><div class="tile"><small>محظورون</small><b>${l.filter(c => custInfo(c.phone).blocked).length}</b></div></div>
  <div class="field" style="margin-bottom:14px"><label for="cu-q">بحث</label><input id="cu-q" type="text" value="${esc(ui.cq)}" placeholder="اسم أو رقم موبايل"></div><div id="cu-list"></div>`;
}
function fillCustomers() {
  const box = $('#cu-list'); if (!box) return; const q = ui.cq.trim().toLowerCase(); const qd = normPhone(q);
  let l = custList().filter(c => !q || c.name.toLowerCase().includes(q) || (qd.length > 2 && c.phone.includes(qd))).sort((a, b) => b.total - a.total || b.count - a.count);
  const cnt = $('#cu-count'); if (cnt) cnt.textContent = '(' + l.length + ')';
  if (!l.length) { box.innerHTML = '<div class="card empty">لا يوجد زبائن مطابقون.</div>'; return; }
  box.innerHTML = `<div class="card scroll-x"><table class="tbl"><thead><tr><th>الزبون</th><th>الموبايل</th><th>زيارات</th><th>الإنفاق</th><th>آخر زيارة</th><th>القادم</th><th>لم يحضر</th><th></th></tr></thead><tbody>${l.slice(0, 300).map(c => { const i = custInfo(c.phone); return `<tr><td><b>${esc(c.name)}</b> ${i.vip ? '<span class="pill violet">مميّز</span>' : ''}${i.blocked ? '<span class="pill bad">محظور</span>' : ''}</td><td class="n"><span class="num">${esc(c.phone)}</span></td><td class="n">${c.done}</td><td class="n">${money(c.total)}</td><td class="n">${c.last ? fmtD(c.last) : '—'}</td><td class="n">${c.next ? fmtD(c.next) : '—'}</td><td class="n">${c.noshow || '—'}</td><td><button class="btn sm" data-act="opencust" data-p="${esc(c.phone)}">فتح</button></td></tr>`; }).join('')}</tbody></table></div>`;
}
A.opencust = t => {
  const p = t.dataset.p; const c = custList().find(x => x.phone === p) || { phone: p, name: '—', done: 0, total: 0, noshow: 0, cancel: 0, count: 0 }; const i = custInfo(p);
  const hist = B.DB.bookings.filter(b => b.phone === p).sort((a, b) => bookingTime(b) - bookingTime(a)).slice(0, 12);
  const ev = S().loyaltyEvery; const prog = ev > 0 ? `<div><div class="lbl">برنامج الولاء: ${c.done % ev} من ${ev}</div><div class="bar-in" style="margin-top:6px"><i style="width:${(c.done % ev) / ev * 100}%"></i></div>${c.done > 0 && c.done % ev === 0 ? '<p class="hint" style="margin-top:6px">أكمل ' + ev + ' زيارات: الزيارة القادمة مجانية.</p>' : ''}</div>` : '';
  modal('ملف الزبون', `<input type="hidden" id="f-phone" value="${esc(p)}">
  <div class="row" style="justify-content:space-between"><div><b style="font-size:1.15rem">${esc(c.name)}</b><div class="num muted">${esc(p)}</div></div><a class="btn sm" href="${waLink(p, 'مرحباً ' + (c.name === '—' ? '' : c.name) + '، معك ' + S().name)}" target="_blank" rel="noopener">واتساب</a></div>
  <div class="tiles" style="margin:0"><div class="tile"><small>زيارات مكتملة</small><b>${c.done}</b></div><div class="tile"><small>إجمالي الإنفاق</small><b style="font-size:1.1rem">${money(c.total)}</b></div><div class="tile"><small>لم يحضر / ألغى</small><b>${c.noshow} / ${c.cancel}</b></div></div>${prog}
  <div class="field"><label for="f-note">ملاحظات عن الزبون</label><textarea id="f-note" placeholder="تفضيلات، حساسية، رقم الماكينة...">${esc(i.note || '')}</textarea></div>
  <div class="row"><label class="check"><input type="checkbox" id="f-vip" ${i.vip ? 'checked' : ''}> زبون مميّز</label><label class="check"><input type="checkbox" id="f-blocked" ${i.blocked ? 'checked' : ''}> منع الحجز الإلكتروني</label></div>
  <div><div class="lbl" style="margin-bottom:6px">آخر الحجوزات</div>${hist.length ? hist.map(b => `<div class="bk" role="button" tabindex="0" data-act="open" data-id="${b.id}" style="--c:${esc(colorOf(b.barberId))}"><div class="bk-main"><b>${fmtD(b.date)} · ${m2h(b.start)}</b><small>${b.svcs.map(s => esc(s.name)).join(' + ')}</small></div><div class="bk-side">${pill(b.status)}<span>${money(b.price)}</span></div></div>`).join('') : '<span class="muted">لا توجد حجوزات.</span>'}</div>`,
  `<button class="btn primary" data-act="savecust">حفظ</button><button class="btn" data-act="close">إغلاق</button>`, { wide: true, nofocus: true });
};
A.savecust = () => {
  const p = $('#f-phone').value; const v = { note: $('#f-note').value.trim(), vip: $('#f-vip').checked, blocked: $('#f-blocked').checked };
  if (v.note || v.vip || v.blocked) B.DB.customers[p] = v; else delete B.DB.customers[p];
  save(); closeModal(); toast('تم الحفظ'); rerender();
};

/* ---------- التقارير ---------- */
const RR = [['7', '7 أيام'], ['30', '30 يوم'], ['month', 'هذا الشهر'], ['lastmonth', 'الشهر الماضي'], ['90', '90 يوم'], ['year', 'سنة'], ['all', 'الكل']];
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
function rrange() {
  const t = today(), r = ui.rr, d = parse(t);
  if (/^\d+$/.test(r)) return [addDays(t, -(+r - 1)), t];
  if (r === 'month') return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), t];
  if (r === 'lastmonth') return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), iso(new Date(d.getFullYear(), d.getMonth(), 0))];
  if (r === 'year') return [addDays(t, -364), t];
  const first = B.DB.bookings.map(b => b.date).sort()[0]; return [first && first < t ? first : t, t];
}
function buckets(from, to) {
  const n = diffDays(from, to) + 1, out = [];
  if (n <= 45) { for (let d = from; d <= to; d = addDays(d, 1)) { const p = parse(d); out.push({ a: d, b: d, label: p.getDate() + '/' + (p.getMonth() + 1) }); } }
  else if (n <= 200) { for (let d = from; d <= to; d = addDays(d, 7)) { const e = addDays(d, 6) > to ? to : addDays(d, 6); const p = parse(d); out.push({ a: d, b: e, label: p.getDate() + '/' + (p.getMonth() + 1) }); } }
  else { const s = parse(from), e = parse(to); for (let y = s.getFullYear(), m = s.getMonth(); y < e.getFullYear() || (y === e.getFullYear() && m <= e.getMonth()); m++) { if (m > 11) { m = 0; y++; } const a = iso(new Date(y, m, 1)), z = iso(new Date(y, m + 1, 0)); out.push({ a: a < from ? from : a, b: z > to ? to : z, label: (m + 1) + '/' + String(y).slice(2) }); } }
  return out;
}
const compact = v => v >= 1e6 ? +(v / 1e6).toFixed(1) + 'م' : v >= 1000 ? Math.round(v / 1000) + 'ألف' : String(Math.round(v));
function niceMax(m) { const p = Math.pow(10, Math.floor(Math.log10(m))); for (const k of [1, 2, 2.5, 5, 10]) if (k * p >= m) return k * p; return 10 * p; }
function barChart(data, fmt = compact) {
  const W = 640, Hh = 210, pl = 46, pr = 8, pt = 10, pb = 26; const max = niceMax(Math.max(1, ...data.map(d => d.v)));
  const bw = (W - pl - pr) / data.length; const step = Math.ceil(data.length / 12); const top = Math.max(...data.map(d => d.v));
  let g = ''; for (let i = 0; i <= 4; i++) { const y = pt + (Hh - pt - pb) * (1 - i / 4); g += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="ax" x="${pl - 6}" y="${y + 4}" text-anchor="end">${fmt(max * i / 4)}</text>`; }
  data.forEach((d, i) => { const h = (Hh - pt - pb) * d.v / max; const x = pl + i * bw + bw * .15; g += `<rect class="bar ${d.v === top && top > 0 ? 'hi' : ''}" x="${x}" y="${Hh - pb - h}" width="${Math.max(2, bw * .7)}" height="${h}" rx="3"><title>${esc(d.label)}: ${esc(d.t || d.v)}</title></rect>`; if (i % step === 0) g += `<text class="ax" x="${x + bw * .35}" y="${Hh - 8}" text-anchor="middle">${esc(d.label)}</text>`; });
  return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="رسم بياني">${g}</svg>`;
}
function hbars(rows, fmt) { const mx = Math.max(1, ...rows.map(r => r.v)); return rows.length ? rows.map(r => `<div class="hbar"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.l)}</span><div class="bar-in"><i style="width:${r.v / mx * 100}%;${r.c ? 'background:' + esc(r.c) : ''}"></i></div><b class="n">${fmt(r)}</b></div>`).join('') : '<div class="empty">لا توجد بيانات.</div>'; }
function tReports() {
  const [from, to] = rrange(); const all = B.DB.bookings.filter(b => b.date >= from && b.date <= to);
  const done = all.filter(b => b.status === 'done'), live = all.filter(b => b.status !== 'cancelled'), ns = all.filter(b => b.status === 'noshow');
  const rev = sumB(done); const avg = done.length ? rev / done.length : 0; const nsr = done.length + ns.length ? ns.length / (done.length + ns.length) * 100 : 0;
  const firsts = {}; B.DB.bookings.forEach(b => { if (!firsts[b.phone] || b.date < firsts[b.phone]) firsts[b.phone] = b.date; });
  const newC = Object.values(firsts).filter(d => d >= from && d <= to).length;
  const bk = buckets(from, to); const series = bk.map(x => { const v = sumB(done.filter(b => b.date >= x.a && b.date <= x.b)); return { label: x.label, v, t: money(v) }; });
  const byB = allBarbers().concat(B.DB.barbers.filter(b => b.deleted)).map(b => ({ l: b.name, c: b.color, v: sumB(done.filter(x => x.barberId === b.id)), n: done.filter(x => x.barberId === b.id).length })).filter(r => r.n || !B.DB.barbers.find(b => b.name === r.l && b.deleted)).sort((a, b) => b.v - a.v);
  const sv = {}; done.forEach(b => b.svcs.forEach(s => { const e = sv[s.name] || (sv[s.name] = { l: s.name, v: 0, n: 0 }); e.v += +s.price || 0; e.n++; }));
  const bySv = Object.values(sv).sort((a, b) => b.v - a.v).slice(0, 8);
  const wd = DAYS.map((n, i) => ({ l: n, v: live.filter(b => parse(b.date).getDay() === i).length }));
  const hrs = {}; live.forEach(b => { const h = Math.floor(b.start / 60); hrs[h] = (hrs[h] || 0) + 1; }); const hk = Object.keys(hrs).map(Number).sort((a, b) => a - b); const hmax = Math.max(1, ...Object.values(hrs));
  const cs = {}; done.forEach(b => { const e = cs[b.phone] || (cs[b.phone] = { l: b.name, v: 0, n: 0 }); e.v += +b.price || 0; e.n++; });
  const topC = Object.values(cs).sort((a, b) => b.v - a.v).slice(0, 5);
  return `<div class="sec-h"><h3>التقارير <span class="muted small">${fmtD(from)} – ${fmtD(to)}</span></h3></div>
  <div class="seg" style="flex-wrap:wrap;margin-bottom:16px">${RR.map(([k, l]) => `<button data-act="rr" data-v="${k}" class="${ui.rr === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div class="tiles"><div class="tile"><small>الإيراد المحقق</small><b>${money(rev)}</b></div><div class="tile"><small>الحجوزات (بدون الملغاة)</small><b>${live.length}</b></div><div class="tile"><small>المكتملة</small><b>${done.length}</b></div><div class="tile"><small>متوسط الفاتورة</small><b>${money(Math.round(avg))}</b></div><div class="tile"><small>نسبة عدم الحضور</small><b>${nsr.toFixed(1)}%</b></div><div class="tile"><small>زبائن جدد</small><b>${newC}</b></div></div>
  <div class="card"><h3>الإيراد ${bk.length && diffDays(from, to) + 1 > 45 ? (diffDays(from, to) + 1 <= 200 ? '(أسبوعياً)' : '(شهرياً)') : '(يومياً)'}</h3>${barChart(series)}</div>
  ${B.SINGLE ? `<div class="card"><h3>أكثر الخدمات إيراداً</h3>${hbars(bySv, r => money(r.v) + ' · ' + r.n)}</div>` : `<div class="two"><div class="card"><h3>إيراد كل حلاق</h3>${hbars(byB, r => money(r.v) + ' · ' + r.n)}</div><div class="card"><h3>أكثر الخدمات إيراداً</h3>${hbars(bySv, r => money(r.v) + ' · ' + r.n)}</div></div>`}
  <div class="two"><div class="card"><h3>الحجوزات حسب اليوم</h3>${hbars(wd, r => r.v)}</div><div class="card"><h3>أوقات الذروة</h3>${hk.length ? `<div class="heat">${hk.map(h => `<div style="--p:${Math.round(hrs[h] / hmax * 70)}"><b>${hrs[h]}</b>${m2h(h * 60)}</div>`).join('')}</div>` : '<div class="empty">لا توجد بيانات.</div>'}</div></div>
  <div class="card"><h3>أفضل الزبائن</h3>${hbars(topC, r => money(r.v) + ' · ' + r.n + ' زيارة')}</div>`;
}
A.rr = t => { ui.rr = t.dataset.v; rerender(); };

/* ---------- الإعدادات ---------- */
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
const setP = (o, p, v) => { const ks = p.split('.'), l = ks.pop(); ks.reduce((a, k) => a[k], o)[l] = v; };
const fld = (label, path, type = 'text', o = {}) => `<div class="field"><label for="st-${path}">${label}</label><input id="st-${path}" type="${type}" data-path="${path}" data-type="${type === 'number' ? 'num' : 'text'}" value="${esc(getP(S(), path))}" ${o.min != null ? `min="${o.min}"` : ''} ${o.ltr ? 'dir="ltr" style="text-align:right"' : ''}>${o.hint ? `<span class="hint">${o.hint}</span>` : ''}</div>`;
const chk = (label, path) => `<label class="check"><input type="checkbox" data-path="${path}" data-type="bool" ${getP(S(), path) ? 'checked' : ''}> ${label}</label>`;
const sel = (label, path, opts) => `<div class="field"><label for="st-${path}">${label}</label><select id="st-${path}" data-path="${path}" data-type="num">${opts.map(([v, l]) => `<option value="${v}" ${+getP(S(), path) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
function tSettings() {
  const s = S();
  return `<div class="sec-h"><h3>الإعدادات</h3><span class="muted small">تُحفظ التغييرات تلقائياً</span></div>
  <div class="card"><h3>معلومات الصالون</h3><div class="grid2">${fld('اسم الصالون', 'name')}${fld('الشعار النصي', 'tagline')}${fld('رقم الهاتف', 'phone', 'tel', { ltr: 1 })}${fld('رقم واتساب (للتواصل)', 'whatsapp', 'tel', { ltr: 1, hint: 'يظهر للزبائن وتُرسل له تفاصيل الحجز.' })}${fld('العنوان', 'address')}${fld('رمز العملة', 'currency')}</div></div>
  ${B.SINGLE ? `<div class="card"><h3>دوام مصطفى</h3><p class="hint" style="margin-bottom:10px">الاستراحة، أيام الإجازة، وأوقات الدوام الخاصة بك (إن اختلفت عن ساعات الصالون).</p><button class="btn primary" data-act="editbarber" data-id="${((activeBarbers()[0] || allBarbers()[0]) || {}).id || ''}">تعديل الدوام والاستراحة</button></div>` : ''}
  <div class="card"><h3>التنبيهات والتطبيق</h3><div class="stack">
  <label class="check"><input type="checkbox" data-act="togglesnd" ${B.notify.soundOn() ? 'checked' : ''}> صوت عند وصول حجز جديد</label>
  <div class="row"><button class="btn" data-act="testsound">تجربة الصوت</button><button class="btn primary" data-act="enablenotify">تفعيل إشعارات الجهاز${B.notify.perm() === 'granted' ? ' ✓' : ''}</button>${B.installEv ? '<button class="btn accent" data-act="install">تثبيت التطبيق على هذا الجهاز</button>' : ''}</div>
  <p class="hint">الصوت والإشعار يعملان والتطبيق مفتوح أو في الخلفية. لتثبيت التطبيق: من متصفح أندرويد اضغط «تثبيت التطبيق»، ومن آيفون اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».</p></div></div>
  <div class="card"><h3>ساعات العمل</h3><div class="stack">${s.hours.map((h, i) => `<div class="row"><label class="check" style="width:130px"><input type="checkbox" data-path="hours.${i}.open" data-type="bool" ${h.open ? 'checked' : ''}> ${DAYS[i]}</label><input type="time" data-path="hours.${i}.from" data-type="text" value="${h.from}" style="width:auto" aria-label="من ${DAYS[i]}"><span class="muted">إلى</span><input type="time" data-path="hours.${i}.to" data-type="text" value="${h.to}" style="width:auto" aria-label="إلى ${DAYS[i]}"></div>`).join('')}</div></div>
  <div class="card"><h3>قواعد الحجز</h3><div class="grid2">${sel('الفاصل بين المواعيد', 'slot', [[10, '10 دقائق'], [15, '15 دقيقة'], [20, '20 دقيقة'], [30, '30 دقيقة'], [60, 'ساعة']])}${fld('وقت تنظيف بين الزبائن (دقيقة)', 'buffer', 'number', { min: 0, hint: 'يُضاف بعد كل حجز قبل الذي يليه.' })}${fld('الحجز مسموح قبل (أيام)', 'horizon', 'number', { min: 1, hint: 'كم يوماً قدّام يستطيع الزبون الحجز.' })}${fld('أقل مدة قبل الموعد (دقيقة)', 'minNotice', 'number', { min: 0, hint: 'لا يحجز الزبون موعداً أقرب من هذه المدة.' })}${fld('الإلغاء مسموح قبل (ساعة)', 'cancelHours', 'number', { min: 0 })}${fld('أقصى حجوزات قادمة لكل رقم', 'maxActive', 'number', { min: 1, hint: 'يمنع الحجز العشوائي المتكرر.' })}${fld('الزيارة المجانية كل (زيارة)', 'loyaltyEvery', 'number', { min: 0, hint: '0 لإيقاف برنامج الولاء.' })}</div>${chk('ترتيب ذكي للمواعيد: تبدأ الأوقات المعروضة بعد نهاية آخر حجز مباشرة، وتُخفى الأوقات التي تترك فراغاً أقصر من أقصر خدمة', 'smart')}${chk('تأكيد الحجوزات الإلكترونية تلقائياً (بدون موافقتي)', 'autoConfirm')}</div>
  <div class="card"><h3>العطل وأيام الإغلاق</h3><div class="row"><input id="cl-date" type="date" style="width:auto"><input id="cl-reason" type="text" placeholder="السبب (اختياري)" style="flex:1;min-width:140px"><button class="btn primary" data-act="addclosed">إضافة</button></div><div class="row" style="gap:6px;margin-top:12px">${s.closedDates.slice().sort((a, b) => a.date.localeCompare(b.date)).map(c => `<span class="chip">${fmtD(c.date)}${c.reason ? ' · ' + esc(c.reason) : ''}<button data-act="delclosed" data-d="${c.date}" aria-label="حذف">×</button></span>`).join('') || '<span class="muted small">لا توجد عطل مسجلة.</span>'}</div></div>
  <div class="card"><h3>رسائل واتساب</h3><p class="hint" style="margin-bottom:10px">المتغيرات: {name} {date} {time} {barber} {services} {price} {code} {salon} (لرسالة الموعد الأبكر: {yes} {no} {orig})</p><div class="stack">${[['confirm', 'رسالة التأكيد'], ['reminder', 'رسالة التذكير'], ['cancel', 'رسالة الإلغاء'], ['advance', 'رسالة تقديم الموعد'], ['freed', 'رسالة عرض موعد أبكر']].map(([k, l]) => `<div class="field"><label for="st-msgs.${k}">${l}</label><textarea id="st-msgs.${k}" rows="4" data-path="msgs.${k}" data-type="text">${esc(s.msgs[k])}</textarea></div>`).join('')}</div></div>
  ${B.net && B.net.fb ? '<div class="card"><h3>كلمة المرور</h3><p class="hint" style="margin-bottom:10px">نرسل رابط تغيير كلمة المرور إلى بريد حسابك الحالي.</p><button class="btn primary" data-act="resetpw">إرسال رابط تغيير كلمة المرور</button></div>' : ''}
  <div class="card ${B.net && B.net.fb ? 'hide' : ''}"><h3>الرمز السري</h3><div class="grid3"><div class="field"><label for="pn-old">الرمز الحالي</label><input id="pn-old" type="password" inputmode="numeric" autocomplete="off"></div><div class="field"><label for="pn-new">الرمز الجديد (4 أرقام فأكثر)</label><input id="pn-new" type="password" inputmode="numeric" autocomplete="off" maxlength="12"></div><div class="field"><label for="pn-new2">تأكيد الرمز الجديد</label><input id="pn-new2" type="password" inputmode="numeric" autocomplete="off" maxlength="12"></div></div><button class="btn primary" style="margin-top:12px" data-act="savepin">تغيير الرمز</button><p class="err" id="pn-err" role="alert"></p></div>
  <div class="card"><h3>النسخ الاحتياطي والبيانات</h3><p class="hint" style="margin-bottom:12px">${B.net ? 'البيانات محفوظة على الخادم. خذ نسخة احتياطية بشكل دوري للاحتياط.' : 'البيانات محفوظة في هذا المتصفح فقط. خذ نسخة احتياطية بشكل دوري، واستخدمها لنقل البيانات لجهاز آخر.'}</p>
  <div class="row"><button class="btn" data-act="bkcopy">نسخ النسخة الاحتياطية</button><button class="btn" data-act="bkdl">تنزيل ملف</button><label class="btn" for="bk-file" style="cursor:pointer">استيراد من ملف</label><input id="bk-file" type="file" accept=".json,application/json" class="hide"></div>
  <div class="field" style="margin-top:14px"><label for="bk-paste">أو الصق النسخة الاحتياطية هنا</label><textarea id="bk-paste" rows="3" dir="ltr"></textarea><button class="btn sm" style="align-self:flex-start" data-act="bkimport">استيراد</button></div>
  <hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><div class="row">${B.net ? '' : '<button class="btn" data-act="rmdemo">حذف الحجوزات التجريبية</button><button class="btn" data-act="restoredemo">استعادة البيانات التجريبية</button>'}<button class="btn danger" data-act="wipe">مسح كل البيانات</button></div></div>`;
}
document.addEventListener('change', e => {
  const el = e.target; const p = el.dataset && el.dataset.path; if (!p) return;
  let v; const ty = el.dataset.type;
  if (ty === 'bool') v = el.checked; else if (ty === 'num') { v = +el.value; const mn = el.min !== '' ? +el.min : -Infinity; if (el.value === '' || isNaN(v) || v < mn) { el.value = getP(S(), p); return toast('القيمة غير صحيحة', true); } } else v = el.value;
  if (/hours\.\d\.(from|to)$/.test(p) && !v) { el.value = getP(S(), p); return; }
  setP(S(), p, v); save(); toast('تم الحفظ');
  if (p === 'name' || p === 'tagline') B.render(true);
});
A.addclosed = () => { const d = $('#cl-date').value; if (!d) return toast('اختر التاريخ', true); if (S().closedDates.some(c => c.date === d)) return toast('التاريخ مضاف مسبقاً', true); S().closedDates.push({ date: d, reason: $('#cl-reason').value.trim() }); save(); rerender(); };
A.delclosed = t => { S().closedDates = S().closedDates.filter(c => c.date !== t.dataset.d); save(); rerender(); };
A.savepin = async () => {
  const o = $('#pn-old').value, n = $('#pn-new').value, n2 = $('#pn-new2').value; const e = $('#pn-err');
  if (!B.net && o !== String(S().pin)) return e.textContent = 'الرمز الحالي غير صحيح.';
  if (!/^\d{4,12}$/.test(n)) return e.textContent = 'الرمز الجديد: 4 إلى 12 رقماً.';
  if (n !== n2) return e.textContent = 'تأكيد الرمز غير مطابق.';
  if (B.net) { try { await B.net.setPin(o, n); B.DB.weakPin = false; toast('تم تغيير الرمز'); rerender(); } catch (er) { e.textContent = er.message; } return; }
  S().pin = n; save(); toast('تم تغيير الرمز'); rerender();
};
const backupText = () => JSON.stringify(B.DB);
A.bkcopy = async () => { if (B.net && B.net.ensureHistory) { const p = B.net.ensureHistory(); if (p) await p; } copyText(backupText(), 'تم نسخ النسخة الاحتياطية'); };
A.resetpw = () => B.net.resetPassword().then(m => toast('أُرسل الرابط إلى ' + m)).catch(e => toast(e.message, true));
A.bkdl = async () => {
  try { if (B.net && B.net.ensureHistory) { const p = B.net.ensureHistory(); if (p) await p; } const dl = await (window.claude && window.claude.use ? window.claude.use('downloads') : null); if (!dl) return toast('التنزيل غير متاح هنا. استخدم زر النسخ ثم الصقه في ملف.', true); await dl.save({ filename: 'barber-backup-' + today() + '.json', data: backupText() }); toast('تم حفظ الملف'); }
  catch (e) { if (!e || e.code !== 'declined') toast('تعذّر التنزيل. استخدم زر النسخ.', true); }
};
function importData(text) {
  let d; try { d = JSON.parse(text); } catch (e) { return toast('النص ليس نسخة احتياطية صحيحة', true); }
  if (!d || !d.settings || !Array.isArray(d.bookings) || !Array.isArray(d.barbers) || !Array.isArray(d.services)) return toast('النسخة الاحتياطية غير مكتملة', true);
  ask('سيتم استبدال كل البيانات الحالية بالنسخة المستوردة.', 'استيراد', () => { if (B.net) return B.net.importAll(d).then(() => { toast('تم الاستيراد'); B.render(); }).catch(e => toast(e.message, true)); d.customers = d.customers || {}; d.settings = Object.assign(B.defaults(), d.settings); B.DB = d; save(); toast('تم الاستيراد'); B.render(); }, false);
}
A.bkimport = () => importData($('#bk-paste').value.trim());
document.addEventListener('change', e => { if (e.target.id === 'bk-file' && e.target.files[0]) { const r = new FileReader(); r.onload = () => importData(String(r.result)); r.readAsText(e.target.files[0]); e.target.value = ''; } });
A.restoredemo = () => ask('سيتم استبدال كل البيانات الحالية ببيانات تجريبية جديدة.', 'استعادة', () => { B.DB = B.seed(); save(); toast('تمت الاستعادة'); B.render(); });
A.wipe = () => ask('سيتم حذف كل الحلاقين والخدمات والحجوزات والإعدادات نهائياً. تأكد أنك أخذت نسخة احتياطية.', 'مسح كل شيء', () => { const pin = S().pin; if (B.net) { const blank = { v: 1, settings: B.defaults(), barbers: [], services: [], bookings: [], customers: {} }; return B.net.importAll(blank).then(() => { toast('تم المسح. ابدأ بإضافة الحلاقين والخدمات.'); ui.tab = 'barbers'; B.render(); }).catch(e => toast(e.message, true)); } B.DB = { v: 1, demo: false, settings: Object.assign(B.defaults(), { pin }), barbers: [], services: [], bookings: [], customers: {} }; save(); toast('تم المسح. ابدأ بإضافة الحلاقين والخدمات.'); ui.tab = 'barbers'; B.render(); });

/* ---------- تشغيل ---------- */
function start(d) {
  if (window.BB_ONLINE) { const go = () => B.net ? B.net.boot() : setTimeout(go, 30); return go(); }
  try { const th = localStorage.getItem('bb_theme'); if (th) document.documentElement.dataset.theme = th; } catch (e) {}
  B.DB = B.load() || B.seed(); B.DB.settings = Object.assign(B.defaults(), B.DB.settings); B.DB.settings.msgs = Object.assign({}, B.defaults().msgs, B.DB.settings.msgs); B.save();
  if (d && d.book) { Object.assign(B.book, d.book); B.book.done = null; }
  if (d && d.tab) ui.tab = d.tab;
  B.render();
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ book: Object.assign({}, B.book, { done: null }), tab: ui.tab }));
if (hot && hot.ready) hot.ready(d => start(d || {})); else start({});
})();
