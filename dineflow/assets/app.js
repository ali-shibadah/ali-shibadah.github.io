// لوحة المطعم
let ME = null, POLL = null, LAST = null, seenIds = new Set(), LASTORD = null;
const isOwner = () => ME.user.role === 'owner';
const live = () => ['active', 'trial'].includes(ME.account.state);
const NAV = () => [
  ['home', '🏠', 'التشغيل'], ...(ME.plan.ordering ? [['orders', '🧾', 'الطلبات']] : []), ['reservations', '📅', 'الحجوزات'],
  ...(ME.plan.ordering ? [['menu', '📋', 'المنيو']] : []), ...(ME.plan.loyalty ? [['customers', '⭐', 'الزبائن']] : []), ['reports', '📊', 'التقارير'],
  ...(isOwner() ? [['staff', '👥', 'الموظفين'], ['settings', '⚙️', 'الإعدادات'], ['billing', '💳', 'الاشتراك']] : []),
];

async function boot() {
  ME = await api('/api/me');
  if (ME.user.role === 'superadmin') return (location.href = 'admin.html');
  $('#lg').innerHTML = logoSVG(38);
  $('#sb-name').textContent = ME.restaurant.name;
  $('#sb-user').innerHTML = `👤 ${esc(ME.user.name)} <span class="badge" style="background:rgba(255,255,255,.1);color:var(--mut2)">${isOwner() ? 'صاحب المطعم' : 'موظف'}</span>`;
  const items = NAV();
  $('#nav').innerHTML = items.map(([k, i, l]) => `<a class="nav" href="#${k}" data-k="${k}">${i} ${l}</a>`).join('') +
    (ME.branches.length > 1 ? `<div style="margin-top:14px;padding:0 8px"><label style="color:var(--mut2)">الفرع</label><select id="br">${ME.branches.map((b) => `<option value="${b.id}" ${b.id === ME.restaurant.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>` : '');
  $('#bnav').innerHTML = items.slice(0, 5).map(([k, i, l]) => `<a href="#${k}" data-k="${k}"><span class="i">${i}</span>${l}</a>`).join('');
  $('#br') && ($('#br').onchange = async (e) => { await api('/api/r/switch/' + e.target.value, { body: {} }); location.reload(); });
  $('#lo').onclick = $('#mlo').onclick = async (e) => { e.preventDefault(); await api('/api/auth/logout', { body: {} }); location.href = 'login.html'; };
  $('#mlg').innerHTML = logoSVG(32); $('#mname').textContent = ME.restaurant.name; if (!isOwner()) $('#mb').remove();
  banner();
  if (new URLSearchParams(location.search).get('welcome')) {
    history.replaceState(null, '', 'app.html#settings');
    modal(`<h2>أهلاً بك في DineFlow 🎉</h2><p class="mut">حسابك جاهز وتجربتك المجانية بدأت (${ME.account.days_left} يوم).</p>
      <ol style="margin:14px 20px 0;line-height:2">
      <li>راجع الطاولات من الإعدادات (أضفنا لك 6 طاولات كبداية)</li><li>اطبع رمز الـQR وضعه على باب المطعم</li><li>ابدأ استقبال الزبائن من صفحة التشغيل</li></ol>
      <div class="acts"><button class="btn cyan" data-close>يلا نبدأ</button></div>`);
  }
  window.onhashchange = route; route();
}
function banner() {
  const a = ME.account; let h = '';
  if (a.state === 'trial') h = `<div class="banner ${a.days_left <= 3 ? 'warn' : 'info'}"><span>🎁 أنت في الفترة التجريبية — متبقي <b>${a.days_left}</b> يوم</span>${isOwner() ? '<a class="btn sm" href="#billing">اشترك الآن</a>' : ''}</div>`;
  else if (a.state === 'active' && a.days_left <= 5) h = `<div class="banner warn"><span>⏰ اشتراكك ينتهي خلال <b>${a.days_left}</b> يوم</span>${isOwner() ? '<a class="btn sm" href="#billing">جدّد الآن</a>' : ''}</div>`;
  else if (a.state === 'expired') h = `<div class="banner bad"><span>⛔ انتهى الاشتراك — النظام متوقف للزبائن ولا يمكن إضافة بيانات جديدة.</span>${isOwner() ? '<a class="btn sm bad" href="#billing">جدّد الاشتراك</a>' : ''}</div>`;
  else if (a.state === 'suspended') h = `<div class="banner bad"><span>⛔ الحساب موقوف. تواصل مع الدعم: <b class="ltr">${esc(ME.support.phone)}</b></span></div>`;
  $('#banner').innerHTML = h;
}
function route() {
  $$('.modal-bg').forEach((m) => m.remove());
  clearInterval(POLL);
  const k = (location.hash || '#home').slice(1);
  const ok = NAV().some((n) => n[0] === k) ? k : 'home';
  $$('[data-k]').forEach((a) => a.classList.toggle('on', a.dataset.k === ok));
  $('#view').innerHTML = '<div class="spin"></div>';
  window.scrollTo(0, 0);
  VIEWS[ok]().catch((e) => ($('#view').innerHTML = `<div class="card empty">${esc(e.message)}</div>`));
}
const topbar = (title, right = '') => `<div class="top"><h1>${title}</h1><div class="row">${right}</div></div>`;
const lockMsg = (e) => (e.status === 403 ? `<div class="card empty">🔒 ${esc(e.message)}<br>${isOwner() ? '<a class="btn" style="margin-top:12px" href="#billing">ترقية الباقة</a>' : ''}</div>` : `<div class="card empty">${esc(e.message)}</div>`);

// ===== التشغيل =====
function chime() { try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 740; o.connect(g); g.connect(c.destination); g.gain.value = .15; o.start(); o.stop(c.currentTime + .25); } catch (e) {} }
const VIEWS = {};
VIEWS.home = async () => {
  await loadHome(true);
  POLL = setInterval(() => !document.querySelector('.modal-bg') && loadHome(), 6000);
};
async function loadHome(first) {
  const d = await api('/api/r/overview'); LAST = d;
  const fresh = d.queue.filter((x) => !seenIds.has(x.id) && x.source === 'online');
  if (!first && fresh.length) { chime(); toast(`🎫 زبون جديد بالانتظار: ${fresh[0].name}`); }
  if (!first && LASTORD !== null && d.stats.orders > LASTORD) { chime(); toast('🧾 طلب جديد — افتح الطلبات'); }
  LASTORD = d.stats.orders;
  d.queue.forEach((x) => seenIds.add(x.id));
  const s = d.stats;
  $('#view').innerHTML = topbar('التشغيل المباشر', `<a class="btn ghost sm" href="${esc(ME.restaurant.url)}">صفحة الزبون ↗</a>${ME.plan.display ? `<a class="btn ghost sm" href="${esc(ME.restaurant.display_url)}">📺 شاشة الأدوار</a>` : ''}${ME.plan.ordering ? `<a class="btn ${s.orders ? '' : 'ghost'} sm" href="#orders">🧾 الطلبات النشطة (${s.orders})</a>` : ''}<button class="btn cyan" id="add" ${live() ? '' : 'disabled'}>+ زبون حضوري</button>`) + `
  <div class="grid g4" style="margin-bottom:18px">
    <div class="stat"><div class="v">${s.waiting}</div><div class="l">بالانتظار الآن</div></div>
    <div class="stat"><div class="v">${s.free}<span class="mut" style="font-size:16px"> / ${s.tables}</span></div><div class="l">طاولات فارغة</div></div>
    <div class="stat"><div class="v">${s.reservations}</div><div class="l">حجوزات اليوم</div></div>
    <div class="stat"><div class="v">${s.seated}</div><div class="l">تم إجلاسهم اليوم</div><div class="d mut">متوسط الانتظار ${s.avg_wait} د • غادروا ${s.left}</div></div>
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px" id="cols">
    <div class="card"><div class="row between"><h3>🎫 قائمة الانتظار</h3><a class="small accent bold" href="#" id="hist">سجل اليوم</a></div><div id="ql"></div></div>
    <div>
      <div class="card"><h3>🪑 الطاولات</h3><div class="tgrid" id="tg"></div>
        <div class="row small mut" style="margin-top:10px"><span>🟢 فارغة</span><span>🔴 مشغولة</span><span>🟠 محجوزة</span><span>— اضغط على الطاولة لتغيير حالتها</span></div></div>
      <div class="card" style="margin-top:18px"><h3>📅 حجوزات اليوم</h3><div id="rl"></div></div>
    </div>
  </div>`;
  if (window.innerWidth < 1000) $('#cols').style.gridTemplateColumns = '1fr';
  $('#ql').innerHTML = d.queue.length ? d.queue.map(qItem).join('') : '<div class="empty">لا يوجد أحد بالانتظار 👌</div>';
  $('#tg').innerHTML = d.tables.map((t) => `<div class="tcell ${t.status}" data-t="${t.id}"><b>${esc(t.name)}</b><span>${t.seats} مقاعد${t.status !== 'free' && t.since ? ' • ' + ago(t.since) : ''}</span></div>`).join('') || '<div class="empty">أضف الطاولات من الإعدادات</div>';
  $('#rl').innerHTML = d.reservations.length ? d.reservations.map(rItem).join('') : '<div class="empty">لا توجد حجوزات اليوم</div>';
  $('#add').onclick = walkIn;
  $('#hist').onclick = (e) => { e.preventDefault(); history_(); };
  $$('[data-q]').forEach((b) => (b.onclick = () => qAction(+b.dataset.q, b.dataset.a)));
  $$('[data-t]').forEach((c) => (c.onclick = () => tableMenu(d.tables.find((t) => t.id === +c.dataset.t))));
  $$('[data-rv]').forEach((b) => (b.onclick = () => resAction(d.reservations.find((r) => r.id === +b.dataset.rv), b.dataset.a)));
}
function qItem(x) {
  const n = x.status === 'notified';
  const msg = `مرحباً ${x.name} 👋\nطاولتك صارت جاهزة في ${ME.restaurant.name}، تفضل للاستقبال. رقمك: ${x.ticket}`;
  return `<div class="qitem ${n ? 'notified' : ''}"><div class="tk">${esc(x.ticket)}</div>
    <div class="grow"><b>${esc(x.name)}</b> <span class="badge">${x.party} 👤</span> ${x.source === 'walkin' ? '<span class="badge">حضوري</span>' : ''}
      <div class="small mut">${x.phone ? `<span class="ltr">${esc(x.phone)}</span> • ` : ''}ينتظر منذ ${ago(x.created_at)}${n ? ' • 🔔 تم النداء ' + ago(x.notified_at) : ''}${x.note ? ' • ' + esc(x.note) : ''}</div></div>
    <div class="acts">
      ${n ? '' : `<button class="btn cyan sm" data-q="${x.id}" data-a="notify">🔔 نداء</button>`}
      ${ME.plan.whatsapp && x.phone ? `<a class="btn sm" style="background:#25d366" rel="noopener" href="${waLink(x.phone, msg)}" title="واتساب">💬</a>` : ''}
      <button class="btn ok sm" data-q="${x.id}" data-a="seat">أجلس</button>
      <button class="btn ghost sm" data-q="${x.id}" data-a="left" title="غادر">✕</button></div></div>`;
}
function rItem(r) {
  const st = { pending: ['بانتظار التأكيد', 'b-warn'], confirmed: ['مؤكد', 'b-cyan'], arrived: ['وصل', 'b-ok'], noshow: ['لم يحضر', 'b-bad'], cancelled: ['ملغي', 'b-bad'] }[r.status];
  return `<div class="qitem"><div class="tk" style="font-size:14px;background:var(--cyan-l);color:var(--strong)">${fTime(r.at)}</div>
    <div class="grow">${r.kind === 'event' ? `<span class="badge b-navy">🎉 ${esc(r.occasion)}</span> ` : ''}<b>${esc(r.name)}</b> <span class="badge">${r.party} 👤</span> <span class="badge ${st[1]}">${st[0]}</span>
    ${r.kind === 'event' && r.deposit ? `<span class="badge ${r.deposit_status === 'paid' ? 'b-ok' : r.deposit_status === 'refunded' ? '' : 'b-warn'}">عربون ${iqd(r.deposit)}: ${{ paid: 'مدفوع', unpaid: 'غير مدفوع', refunded: 'مسترجع', none: '—' }[r.deposit_status]}</span>` : ''}
    <div class="small mut"><span class="ltr">${esc(r.phone || '')}</span>${r.note ? ' • ' + esc(r.note) : ''}</div></div>
    <div class="acts">${r.status === 'pending' ? `<button class="btn cyan sm" data-rv="${r.id}" data-a="confirmed">تأكيد</button>` : ''}
    ${['pending', 'confirmed'].includes(r.status) ? `<button class="btn ok sm" data-rv="${r.id}" data-a="arrived">وصل</button><button class="btn ghost sm" data-rv="${r.id}" data-a="more">⋯</button>` : ''}</div></div>`;
}
function walkIn() {
  const m = modal(`<h2>إضافة زبون حضوري</h2><form id="f">
    <label>الاسم</label><input name="name" required>
    <label>رقم الموبايل (اختياري)</label><input name="phone" type="tel" dir="ltr" inputmode="tel">
    <label>عدد الأشخاص</label><input name="party" type="number" min="1" value="2" required>
    <label>ملاحظة</label><input name="note" placeholder="قسم عائلي، كرسي أطفال...">
    <div class="acts"><button class="btn cyan">إضافة للانتظار</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
  $('#f', m).onsubmit = async (e) => {
    e.preventDefault();
    const r = await act(() => api('/api/r/queue', { body: formData(e.target) }));
    m.remove(); toast('تمت الإضافة — الرقم ' + r.ticket); loadHome();
  };
}
function pickTable(party, title) {
  return new Promise((res) => {
    const free = LAST.tables.filter((t) => t.status !== 'busy').sort((a, b) => (a.seats >= party) - (b.seats >= party) || a.seats - b.seats).reverse();
    const fit = free.filter((t) => t.seats >= party).sort((a, b) => a.seats - b.seats);
    const rest = free.filter((t) => t.seats < party);
    const btn = (t, best) => `<button class="tcell ${t.status}" data-p="${t.id}" style="border:${best ? '3px solid var(--navy)' : '0'}"><b>${esc(t.name)}</b><span>${t.seats} مقاعد${best ? ' ⭐ مناسبة' : ''}</span></button>`;
    const m = modal(`<h2>${title}</h2><p class="mut">عدد الأشخاص: ${party} — اختر الطاولة</p>
      <div class="tgrid" style="margin-top:12px">${fit.map((t, i) => btn(t, i === 0)).join('')}${rest.map((t) => btn(t)).join('')}</div>
      ${!free.length ? '<div class="empty">لا توجد طاولات فارغة حالياً</div>' : ''}
      <div class="acts"><button class="btn ghost" id="nt">بدون تحديد طاولة</button><button class="btn ghost" data-close>إلغاء</button></div>`);
    $$('[data-p]', m).forEach((b) => (b.onclick = () => { m.remove(); res(+b.dataset.p); }));
    $('#nt', m).onclick = () => { m.remove(); res(0); };
  });
}
async function qAction(id, a) {
  const x = LAST.queue.find((q) => q.id === id);
  let body = {};
  if (a === 'seat') { const t = await pickTable(x.party, 'إجلاس ' + x.name); if (t === undefined) return; body.table_id = t; }
  if (a === 'left' && !(await confirmBox(`تسجيل ${x.name} كـ "غادر"؟`, 'نعم'))) return;
  await act(() => api(`/api/r/queue/${id}/${a}`, { body }), { notify: 'تم النداء 🔔', seat: 'تم الإجلاس ✅', left: 'تم التسجيل' }[a]);
  loadHome();
}
async function resAction(r, a) {
  if (a === 'more') {
    const m = modal(`<h2>${esc(r.name)} — ${fTime(r.at)}</h2><div class="acts" style="flex-wrap:wrap">
      ${r.kind === 'event' && r.deposit ? (r.deposit_status === 'paid' ? '<button class="btn ghost" data-dp="refunded">↩ استرجاع العربون</button>' : '<button class="btn ok" data-dp="paid">💰 تم استلام العربون</button>') : ''}
      <button class="btn warn" data-s="noshow">لم يحضر</button><button class="btn bad" data-s="cancelled">إلغاء الحجز</button>
      ${r.phone ? `<a class="btn" style="background:#25d366" href="${waLink(r.phone, `مرحباً ${r.name}، نذكّرك بحجزك في ${ME.restaurant.name} الساعة ${fTime(r.at)} لـ ${r.party} أشخاص. بانتظارك 🌹`)}">💬 تذكير واتساب</a>` : ''}
      <button class="btn ghost" data-close>رجوع</button></div>`);
    $$('[data-s]', m).forEach((b) => (b.onclick = async () => { m.remove(); await act(() => api('/api/r/reservations/' + r.id, { method: 'PUT', body: { status: b.dataset.s } }), 'تم التحديث'); route(); }));
    $$('[data-dp]', m).forEach((b) => (b.onclick = async () => { m.remove(); await act(() => api('/api/r/reservations/' + r.id, { method: 'PUT', body: { deposit_status: b.dataset.dp } }), 'تم تحديث العربون'); route(); }));
    return;
  }
  const body = { status: a };
  if (a === 'arrived') { const t = await pickTable(r.party, 'وصول ' + r.name); if (t === undefined) return; body.table_id = t; }
  await act(() => api('/api/r/reservations/' + r.id, { method: 'PUT', body }), 'تم التحديث');
  location.hash === '#home' || !location.hash ? loadHome() : route();
}
function tableMenu(t) {
  const m = modal(`<h2>${esc(t.name)} <span class="mut" style="font-size:15px">(${t.seats} مقاعد)</span></h2><p class="mut">اختر الحالة الجديدة</p>
    <div class="grid g3" style="margin-top:14px">
      <button class="tcell free" data-s="free"><b>فارغة</b></button><button class="tcell busy" data-s="busy"><b>مشغولة</b></button><button class="tcell reserved" data-s="reserved"><b>محجوزة</b></button></div>
    <div class="acts"><button class="btn ghost" data-close>إغلاق</button></div>`);
  $$('[data-s]', m).forEach((b) => (b.onclick = async () => { m.remove(); await act(() => api('/api/r/tables/' + t.id, { method: 'PUT', body: { status: b.dataset.s } })); loadHome(); }));
}
async function history_() {
  const h = await api('/api/r/history');
  const st = { seated: ['جلس', 'b-ok'], left: ['غادر', 'b-bad'], cancelled: ['ألغى', 'b-warn'] };
  const m = modal(`<h2>سجل اليوم</h2><div class="tscroll"><table class="t"><tr><th>الرقم</th><th>الاسم</th><th>👤</th><th>الحالة</th><th>الانتظار</th><th></th></tr>
    ${h.map((x) => `<tr><td class="ltr bold">${esc(x.ticket)}</td><td>${esc(x.name)}</td><td>${x.party}</td><td><span class="badge ${st[x.status]?.[1]}">${st[x.status]?.[0]}</span></td><td>${x.done_at ? Math.round((x.done_at - x.created_at) / 60000) + ' د' : '—'}</td>
    <td><button class="btn ghost sm" data-r="${x.id}">إرجاع</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">لا يوجد</td></tr>'}</table></div>
    <div class="acts"><button class="btn ghost" data-close>إغلاق</button></div>`, { wide: true });
  $$('[data-r]', m).forEach((b) => (b.onclick = async () => { await act(() => api(`/api/r/queue/${b.dataset.r}/restore`, { body: {} }), 'أُعيد للانتظار'); m.remove(); loadHome(); }));
}

// ===== الحجوزات =====
VIEWS.reservations = async () => {
  const date = sessionStorage.getItem('rdate') || todayStr();
  const list = await api('/api/r/reservations?date=' + date);
  LAST = LAST || (await api('/api/r/overview'));
  $('#view').innerHTML = topbar('الحجوزات', `<input type="date" id="d" value="${date}" style="width:auto"><button class="btn cyan" id="add" ${live() ? '' : 'disabled'}>+ حجز جديد</button>`) +
    `<div class="card">${list.length ? list.map(rItem).join('') : '<div class="empty">لا توجد حجوزات في هذا اليوم</div>'}</div>`;
  $('#d').onchange = (e) => { sessionStorage.setItem('rdate', e.target.value); route(); };
  $$('[data-rv]').forEach((b) => (b.onclick = () => resAction(list.find((r) => r.id === +b.dataset.rv), b.dataset.a)));
  $('#add').onclick = () => {
    const m = modal(`<h2>حجز جديد</h2><form id="f">
      <label>الاسم</label><input name="name" required><label>رقم الموبايل</label><input name="phone" type="tel" dir="ltr">
      <div class="grid g3" style="gap:10px"><div><label>الأشخاص</label><input name="party" type="number" min="1" value="4"></div>
      <div><label>التاريخ</label><input name="date" type="date" value="${date}" required></div><div><label>الوقت</label><input name="time" type="time" value="20:00" required></div></div>
      <label>ملاحظة</label><input name="note"><div class="acts"><button class="btn cyan">حفظ الحجز</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', m).onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/r/reservations', { body: formData(e.target) }), 'تم حفظ الحجز'); m.remove(); route(); };
  };
};

// ===== التقارير =====
VIEWS.reports = async () => {
  const days = +(sessionStorage.getItem('rdays') || 7);
  let d; try { d = await api('/api/r/reports?days=' + days); } catch (e) { $('#view').innerHTML = topbar('التقارير') + lockMsg(e); return; }
  const t = d.totals, keys = Object.keys(d.daily), vals = Object.values(d.daily);
  const hrs = [...Array(14)].map((_, i) => 10 + i).concat([0, 1, 2]).map((h) => [h, d.hours[h]]);
  const peak = d.hours.indexOf(Math.max(...d.hours));
  $('#view').innerHTML = topbar('التقارير', `<div class="tabs">${[[1, 'اليوم'], [7, '7 أيام'], [30, '30 يوم'], [90, '90 يوم']].map(([n, l]) => `<button class="${n === days ? 'on' : ''}" data-d="${n}">${l}</button>`).join('')}</div>`) + `
  <div class="grid g4">
    <div class="stat"><div class="v">${fmt(t.guests)}</div><div class="l">عدد الضيوف</div></div>
    <div class="stat"><div class="v">${t.avg_wait} <span style="font-size:15px">د</span></div><div class="l">متوسط الانتظار</div></div>
    <div class="stat"><div class="v">${t.left_rate}%</div><div class="l">نسبة المغادرة</div><div class="d mut">${t.left} من ${t.joined}</div></div>
    <div class="stat"><div class="v">${t.rating ?? '—'} ${t.rating ? '⭐' : ''}</div><div class="l">تقييم الزبائن</div><div class="d mut">${t.ratings} تقييم</div></div>
    <div class="stat"><div class="v">${fmt(t.joined)}</div><div class="l">دخلوا الانتظار</div><div class="d mut">${t.online} أونلاين • ${t.joined - t.online} حضوري</div></div>
    <div class="stat"><div class="v">${fmt(t.seated)}</div><div class="l">تم إجلاسهم</div></div>
    <div class="stat"><div class="v">${fmt(t.reservations)}</div><div class="l">الحجوزات</div><div class="d mut">لم يحضر: ${t.noshow}</div></div>
    <div class="stat"><div class="v ltr">${d.hours.some(Boolean) ? (peak % 12 || 12) + (peak < 12 ? ' AM' : ' PM') : '—'}</div><div class="l">ساعة الذروة</div></div>
  </div>
  <div class="grid g2" style="margin-top:18px">
    <div class="card"><h3>الضيوف يومياً</h3>${bars(vals.map((v) => v.guests), keys.map((k) => days > 14 ? k.slice(8) : k.slice(5)))}</div>
    <div class="card"><h3>الزحمة حسب الساعة</h3>${bars(hrs.map(([, v]) => v), hrs.map(([h]) => (h % 12 || 12) + ''), { color: 'n' })}</div>
  </div>
  ${ME.plan.ordering ? `<h2 style="font-size:19px;margin:22px 0 12px">🧾 الطلبات والمبيعات</h2>
  <div class="grid g4"><div class="stat"><div class="v">${fmt(d.orders.revenue)}</div><div class="l">مبيعات الطلبات (د.ع)</div></div>
    <div class="stat"><div class="v">${fmt(d.orders.count)}</div><div class="l">طلبات مكتملة</div></div>
    <div class="stat"><div class="v">${fmt(d.orders.avg)}</div><div class="l">متوسط الطلب (د.ع)</div></div>
    <div class="stat"><div class="l" style="margin-bottom:4px">حسب النوع</div><div class="small">🍽️ طاولة ${d.orders.byType.table || 0} • 🏃 استلام ${d.orders.byType.pickup || 0} • 🛵 توصيل ${d.orders.byType.delivery || 0}</div></div></div>
  <div class="grid g2" style="margin-top:18px"><div class="card"><h3>المبيعات يومياً</h3>${bars(vals.map((v) => v.revenue || 0), keys.map((k) => days > 14 ? k.slice(8) : k.slice(5)), { fmtV: (v) => (v >= 1000 ? Math.round(v / 1000) + 'K' : v) })}</div>
    <div class="card"><h3>الأصناف الأكثر طلباً</h3>${d.orders.top.map((x) => `<div class="hbar"><span style="width:130px">${esc(x.name)}</span><div class="tr"><i style="width:${(x.qty / d.orders.top[0].qty) * 100}%"></i></div><b>${x.qty}</b></div>`).join('') || '<div class="empty">لا توجد طلبات بعد</div>'}</div></div>` : ''}
  <div class="card" style="margin-top:18px" id="fb"></div>`;
  $$('[data-d]').forEach((b) => (b.onclick = () => { sessionStorage.setItem('rdays', b.dataset.d); route(); }));
  if (ME.plan.feedback) {
    const f = await api('/api/r/feedback');
    $('#fb').innerHTML = `<h3>آخر تقييمات الزبائن</h3>` + (f.length ? f.slice(0, 20).map((x) => `<div class="qitem"><div style="font-size:18px">${'⭐'.repeat(x.rating)}</div><div class="grow"><b>${esc(x.name || '')}</b> <span class="mut small">${fDT(x.created_at)}</span><div>${esc(x.comment || '')}</div></div></div>`).join('') : '<div class="empty">لا توجد تقييمات بعد</div>');
  } else $('#fb').innerHTML = '<div class="empty">⭐ تقييم الزبائن متاح في باقة Premium</div>';
};

// ===== الموظفين =====
VIEWS.staff = async () => {
  const list = await api('/api/r/staff');
  const n = list.filter((u) => u.role === 'staff').length, max = ME.plan.max_staff;
  $('#view').innerHTML = topbar('الموظفين', `<span class="mut">${n} / ${max || '∞'}</span><button class="btn cyan" id="add">+ موظف</button>`) + `<div class="card tscroll"><table class="t">
    <tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الفرع</th><th>الحالة</th><th></th></tr>
    ${list.map((u) => `<tr><td class="bold">${esc(u.name)}</td><td class="ltr">${esc(u.login)}</td><td>${u.role === 'owner' ? 'صاحب المطعم' : 'استقبال'}</td><td>${esc(u.branch || 'كل الفروع')}</td>
    <td>${u.active ? '<span class="badge b-ok">فعّال</span>' : '<span class="badge b-bad">معطّل</span>'}</td>
    <td>${u.role === 'staff' ? `<div class="row" style="gap:6px"><button class="btn ghost sm" data-p="${u.id}">كلمة مرور</button><button class="btn ghost sm" data-t="${u.id}" data-v="${u.active ? 0 : 1}">${u.active ? 'تعطيل' : 'تفعيل'}</button><button class="btn ghost sm" data-x="${u.id}">🗑</button></div>` : ''}</td></tr>`).join('')}</table></div>
    <p class="mut small" style="margin-top:10px">حساب الموظف يستطيع: إدارة الانتظار والطاولات والحجوزات ومشاهدة التقارير. لا يستطيع تعديل الإعدادات أو الاشتراك.</p>`;
  $('#add').onclick = () => {
    const m = modal(`<h2>إضافة موظف</h2><form id="f"><label>الاسم</label><input name="name" required>
      <label>اسم المستخدم (إنجليزي)</label><input name="login" required dir="ltr"><label>كلمة المرور</label><input name="pass" required minlength="6" dir="ltr">
      ${ME.branches.length > 1 ? `<label>الفرع</label><select name="restaurant_id">${ME.branches.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>` : ''}
      <div class="acts"><button class="btn cyan">إضافة</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', m).onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/r/staff', { body: formData(e.target) }), 'تمت الإضافة'); m.remove(); route(); };
  };
  $$('[data-t]').forEach((b) => (b.onclick = async () => { await act(() => api('/api/r/staff/' + b.dataset.t, { method: 'PUT', body: { active: +b.dataset.v } })); route(); }));
  $$('[data-x]').forEach((b) => (b.onclick = async () => { if (await confirmBox('حذف هذا الموظف؟', 'حذف')) { await act(() => api('/api/r/staff/' + b.dataset.x, { method: 'DELETE' })); route(); } }));
  $$('[data-p]').forEach((b) => (b.onclick = () => {
    const m = modal(`<h2>كلمة مرور جديدة</h2><form id="f"><input name="pass" minlength="6" required dir="ltr"><div class="acts"><button class="btn">حفظ</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', m).onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/r/staff/' + b.dataset.p, { method: 'PUT', body: formData(e.target) }), 'تم التغيير'); m.remove(); };
  }));
};

// ===== الإعدادات =====
VIEWS.settings = async () => {
  const r = (await api('/api/me')).restaurant; const ov = await api('/api/r/overview');
  $('#view').innerHTML = topbar('الإعدادات') + `
  <div class="grid g2" style="align-items:start">
    <div class="card"><h3>🔳 رابط ورمز QR للزبائن</h3>
      <p class="mut small">اطبع الرمز وضعه على باب المطعم والطاولات والمنيو.</p>
      <div style="text-align:center;margin:12px 0"><img id="qrimg" style="width:200px;height:200px;border-radius:12px;border:1px solid var(--line)"></div>
      <div class="row"><input readonly value="${esc(r.url)}" dir="ltr" class="grow" id="u" style="flex:1"><button class="btn sm" id="cp">نسخ</button></div>
      <div class="row" style="margin-top:10px"><button class="btn ghost sm" id="pr">🖨 طباعة ملصق</button>
      ${ME.plan.display ? `<a class="btn ghost sm" href="${esc(r.display_url)}">📺 شاشة الأدوار</a>` : ''}</div></div>
    <form class="card" id="sf"><h3>🏪 بيانات المطعم</h3>
      <label>اسم المطعم</label><input name="name" value="${esc(r.name)}">
      <div class="grid g2" style="gap:10px"><div><label>الهاتف</label><input name="phone" value="${esc(r.phone || '')}" dir="ltr"></div><div><label>بادئة أرقام الانتظار</label><input name="ticket_prefix" value="${esc(r.ticket_prefix)}" maxlength="2" dir="ltr"></div></div>
      <label>العنوان</label><input name="address" value="${esc(r.address || '')}">
      <label>رسالة ترحيب للزبائن</label><input name="welcome" value="${esc(r.welcome || '')}" placeholder="مثلاً: يوجد قسم عائلي">
      <label>متوسط الدقائق لكل دور (لحساب وقت الانتظار المتوقع)</label><input name="minutes_per_party" type="number" min="1" value="${r.minutes_per_party}">
      <div class="row between" style="margin-top:14px"><span class="bold">استقبال قائمة الانتظار أونلاين</span><label class="switch" style="margin:0"><input type="checkbox" name="queue_open" ${r.queue_open ? 'checked' : ''}><span></span></label></div>
      <div class="row between" style="margin-top:10px"><span class="bold">استقبال الحجوزات أونلاين</span><label class="switch" style="margin:0"><input type="checkbox" name="booking_open" ${r.booking_open ? 'checked' : ''}><span></span></label></div>
      <button class="btn block" style="margin-top:16px">حفظ</button></form>
  </div>
  ${ME.plan.ordering || ME.plan.events || ME.plan.loyalty ? `<form class="card" id="sf2" style="margin-top:18px"><h3>🛍️ الطلبات والمناسبات والولاء</h3><div class="grid g3" style="align-items:start">
    ${ME.plan.ordering ? `<div><div class="row between"><b>الطلب من الطاولة (QR)</b><label class="switch" style="margin:0"><input type="checkbox" name="ordering_open" ${r.ordering_open ? 'checked' : ''}><span></span></label></div>
      ${ME.plan.delivery ? `<div class="row between" style="margin-top:10px"><b>طلبات الاستلام</b><label class="switch" style="margin:0"><input type="checkbox" name="pickup_open" ${r.pickup_open ? 'checked' : ''}><span></span></label></div>
      <div class="row between" style="margin-top:10px"><b>التوصيل</b><label class="switch" style="margin:0"><input type="checkbox" name="delivery_open" ${r.delivery_open ? 'checked' : ''}><span></span></label></div>
      <div class="grid g2" style="gap:8px"><div><label>أجور التوصيل</label><input name="delivery_fee" type="number" step="250" value="${r.delivery_fee}"></div><div><label>الحد الأدنى</label><input name="delivery_min" type="number" step="1000" value="${r.delivery_min}"></div></div>
      <label>مناطق التوصيل</label><input name="delivery_area" value="${esc(r.delivery_area || '')}">` : ''}</div>` : ''}
    ${ME.plan.events ? `<div><div class="row between"><b>حجز المناسبات</b><label class="switch" style="margin:0"><input type="checkbox" name="events_open" ${r.events_open ? 'checked' : ''}><span></span></label></div>
      <div class="grid g2" style="gap:8px"><div><label>العربون (د.ع)</label><input name="event_deposit" type="number" step="5000" value="${r.event_deposit}"></div><div><label>أقل عدد ضيوف</label><input name="event_min_guests" type="number" value="${r.event_min_guests}"></div></div>
      <label>طريقة دفع العربون (تظهر للزبون)</label><input name="deposit_note" value="${esc(r.deposit_note || '')}" placeholder="في المطعم أو زين كاش على رقم..."></div>` : ''}
    ${ME.plan.loyalty ? `<div><div class="row between"><b>بطاقة الولاء</b><label class="switch" style="margin:0"><input type="checkbox" name="loyalty_on" ${r.loyalty_on ? 'checked' : ''}><span></span></label></div>
      <label>عدد الأختام للمكافأة</label><input name="loyalty_stamps" type="number" min="2" max="30" value="${r.loyalty_stamps}">
      <label>المكافأة</label><input name="loyalty_reward" value="${esc(r.loyalty_reward)}"><p class="small mut" style="margin-top:6px">ختم لكل زيارة أو طلب مكتمل برقم الموبايل.</p></div>` : ''}
    </div><button class="btn" style="margin-top:14px">حفظ</button></form>` : ''}
  ${ME.plan.ordering ? `<div class="card" style="margin-top:18px"><div class="row between"><div><h3 style="margin:0">🔳 QR لكل طاولة (للطلب من الطاولة)</h3><p class="mut small">اطبعها وحطها على الطاولات. الزبون يمسح ويطلب، والطلب يوصل باسم الطاولة.</p></div><button class="btn ghost sm" id="tqr">عرض رموز الطاولات</button></div><div id="tqrl"></div></div>` : ''}
  <div class="card" style="margin-top:18px"><div class="row between"><div><h3 style="margin:0">📢 الإعلانات والعروض</h3><p class="mut small">تظهر للزبون في صفحة المطعم وأثناء انتظاره، وتتقلب تلقائياً${ME.plan.display ? '، وتظهر أيضاً على شاشة الأدوار' : ''}.</p></div><button class="btn cyan sm" id="aad">+ إعلان</button></div>
    <div id="adl" style="margin-top:12px"></div></div>
  <div class="card" style="margin-top:18px"><div class="row between"><h3>🪑 الطاولات (${ov.tables.length}${ME.plan.max_tables ? ' / ' + ME.plan.max_tables : ''})</h3><button class="btn cyan sm" id="at">+ طاولة</button></div>
    <div class="tscroll"><table class="t"><tr><th>الاسم</th><th>المقاعد</th><th></th></tr>${ov.tables.map((t) => `<tr><td><input value="${esc(t.name)}" data-n="${t.id}" style="max-width:220px"></td><td><input type="number" min="1" value="${t.seats}" data-s="${t.id}" style="max-width:90px"></td><td><button class="btn ghost sm" data-del="${t.id}">🗑</button></td></tr>`).join('')}</table></div></div>
  <div class="grid g2" style="margin-top:18px;align-items:start">
    <div class="card"><h3>🏢 الفروع</h3>${ME.branches.map((b) => `<div class="qitem"><b class="grow">${esc(b.name)}</b>${b.id === ME.restaurant.id ? '<span class="badge b-cyan">الحالي</span>' : ''}</div>`).join('')}
      ${ME.plan.max_branches > 1 ? `<button class="btn ghost sm" id="ab">+ إضافة فرع</button>` : '<p class="mut small">إضافة الفروع متاحة في باقة Premium</p>'}</div>
    <form class="card" id="pf"><h3>🔑 تغيير كلمة المرور</h3><label>الحالية</label><input type="password" name="old" required dir="ltr"><label>الجديدة</label><input type="password" name="pass" minlength="6" required dir="ltr"><button class="btn block" style="margin-top:14px">تغيير</button></form>
  </div>`;
  loadAds();
  globalThis.__QR.toDataURL(location.href.replace(/app\.html.*$/, r.url), { width: 400, margin: 2, color: { dark: '#1e1b4a' } }).then((u) => ($('#qrimg').src = u));
  $('#aad').onclick = adForm;
  $('#cp').onclick = () => { navigator.clipboard?.writeText(r.url); toast('تم النسخ'); };
  $('#pr').onclick = () => { const w = window.open(''); if (!w) return toast('الطباعة متاحة في النسخة الكاملة على السيرفر', true); w.document.write(`<html dir="rtl"><body style="font-family:Tajawal,sans-serif;text-align:center;padding:40px"><h1 style="font-size:40px;margin:0">${esc(r.name)}</h1><h2 style="color:#555">امسح الرمز لأخذ رقم انتظار أو حجز طاولة</h2><img src="/api/r/qr.png" style="width:420px"><p style="font-size:22px">بدون تحميل أي تطبيق</p><p style="color:#888">DineFlow by AL-THAKAA</p><script>setTimeout(()=>print(),600)<\/script></body></html>`); };
  $('#sf2') && ($('#sf2').onsubmit = async (e) => { e.preventDefault(); const b = formData(e.target); ['ordering_open', 'pickup_open', 'delivery_open', 'events_open', 'loyalty_on'].forEach((k) => { if ($(`[name=${k}]`, e.target)) b[k] = !!b[k]; }); await act(() => api('/api/r/settings2', { method: 'PUT', body: b }), 'تم الحفظ ✅'); ME = await api('/api/me'); });
  $('#tqr') && ($('#tqr').onclick = async () => { const l = await act(() => api('/api/r/tables-qr')); $('#tqrl').innerHTML = `<div class="tgrid" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr));margin-top:12px">${l.map((t) => `<div style="text-align:center;border:1px solid var(--line);border-radius:12px;padding:10px"><img src="${t.qr}" style="width:100%;max-width:150px"><b>${esc(t.name)}</b></div>`).join('')}</div>`; });
  $('#sf').onsubmit = async (e) => { e.preventDefault(); const b = formData(e.target); b.queue_open = !!b.queue_open; b.booking_open = !!b.booking_open; await act(() => api('/api/r/settings', { method: 'PUT', body: b }), 'تم الحفظ ✅'); ME = await api('/api/me'); };
  $('#pf').onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/auth/password', { method: 'PUT', body: formData(e.target) }), 'تم تغيير كلمة المرور'); e.target.reset(); };
  $('#at').onclick = async () => { await act(() => api('/api/r/tables', { body: { seats: 4 } }), 'أضيفت طاولة'); route(); };
  $$('[data-n],[data-s]').forEach((i) => (i.onchange = () => { const id = i.dataset.n || i.dataset.s; act(() => api('/api/r/tables/' + id, { method: 'PUT', body: i.dataset.n ? { name: i.value } : { seats: i.value } }), 'تم الحفظ'); }));
  $$('[data-del]').forEach((b) => (b.onclick = async () => { if (await confirmBox('حذف الطاولة؟', 'حذف')) { await act(() => api('/api/r/tables/' + b.dataset.del, { method: 'DELETE' })); route(); } }));
  $('#ab') && ($('#ab').onclick = () => {
    const m = modal(`<h2>فرع جديد</h2><form id="f"><label>اسم الفرع</label><input name="name" required><label>الهاتف</label><input name="phone" dir="ltr"><label>العنوان</label><input name="address"><div class="acts"><button class="btn cyan">إضافة</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', m).onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/r/branches', { body: formData(e.target) }), 'أضيف الفرع'); location.reload(); };
  });
};


// ===== الطلبات =====
let seenOrders = null;
const OTYPE = { table: '🍽️ طاولة', pickup: '🏃 استلام', delivery: '🛵 توصيل' };
VIEWS.orders = async () => {
  if (!ME.plan.ordering) { $('#view').innerHTML = topbar('الطلبات') + lockMsg({ status: 403, message: 'المنيو والطلبات متاحة في باقة Business وما فوق' }); return; }
  await loadOrders(true);
  POLL = setInterval(() => !document.querySelector('.modal-bg') && loadOrders(), 6000);
};
async function loadOrders(first) {
  const scope = sessionStorage.getItem('oscope') || 'active';
  const list = await api('/api/r/orders' + (scope === 'today' ? '?scope=today' : ''));
  const ids = new Set(list.filter((o) => o.status === 'new').map((o) => o.id));
  if (!first && seenOrders && [...ids].some((i) => !seenOrders.has(i))) { chime(); setTimeout(chime, 350); toast('🧾 طلب جديد!'); }
  seenOrders = new Set([...(seenOrders || []), ...ids]);
  const col = (title, sts, cls) => { const o = list.filter((x) => sts.includes(x.status)); return `<div class="card" style="background:${cls}"><h3>${title} <span class="badge">${o.length}</span></h3>${o.map(oCard).join('') || '<div class="empty">—</div>'}</div>`; };
  $('#view').innerHTML = topbar('الطلبات', `<div class="tabs"><button data-sc="active" class="${scope === 'active' ? 'on' : ''}">النشطة</button><button data-sc="today" class="${scope === 'today' ? 'on' : ''}">كل طلبات اليوم</button></div><a class="btn ghost sm" href="#menu">📋 المنيو</a>`) +
    (scope === 'active' ? `<div class="grid g3" style="align-items:start">${col('🆕 جديدة', ['new'], '#fff')}${col('👨‍🍳 قيد التحضير', ['preparing'], '#fff')}${col('✅ جاهزة / بالطريق', ['ready', 'out'], '#fff')}</div>`
      : `<div class="card tscroll"><table class="t"><tr><th>#</th><th>الوقت</th><th>النوع</th><th>الزبون</th><th>الأصناف</th><th>الإجمالي</th><th>الحالة</th></tr>${list.map((o) => `<tr><td class="bold ltr">#${esc(o.number)}</td><td>${fTime(o.created_at)}</td><td>${OTYPE[o.type]}${o.table_name ? ' • ' + esc(o.table_name) : ''}</td><td>${esc(o.name || '—')}</td><td class="small">${o.items.map((l) => l.qty + '× ' + esc(l.name)).join('، ')}</td><td class="bold">${iqd(o.total)}</td><td>${ostBadge(o.status)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">لا توجد طلبات اليوم</td></tr>'}</table></div>`);
  $$('[data-sc]').forEach((b) => (b.onclick = () => { sessionStorage.setItem('oscope', b.dataset.sc); route(); }));
  $$('[data-os]').forEach((b) => (b.onclick = async () => {
    if (b.dataset.os === 'cancelled' && !(await confirmBox('إلغاء هذا الطلب؟', 'إلغاء الطلب'))) return;
    await act(() => api(`/api/r/orders/${b.dataset.o}/status`, { body: { status: b.dataset.os } })); loadOrders();
  }));
}
function ostBadge(s) { const m = { new: ['جديد', 'b-bad'], preparing: ['تحضير', 'b-warn'], ready: ['جاهز', 'b-cyan'], out: ['بالطريق', 'b-cyan'], done: ['مكتمل', 'b-ok'], cancelled: ['ملغي', ''] }[s]; return `<span class="badge ${m[1]}">${m[0]}</span>`; }
function oCard(o) {
  const next = { new: [['preparing', 'قبول وبدء التحضير', 'cyan']], preparing: [[o.type === 'delivery' ? 'out' : 'ready', o.type === 'delivery' ? '🛵 خرج للتوصيل' : '✅ جاهز', 'ok']], ready: [['done', o.type === 'table' ? 'تم التقديم' : 'تم التسليم', '']], out: [['done', 'تم التوصيل', '']] }[o.status] || [];
  const msg = o.status === 'ready' ? `مرحباً ${o.name}، طلبك رقم ${o.number} من ${ME.restaurant.name} جاهز للاستلام 🎉` : `مرحباً ${o.name}، طلبك رقم ${o.number} من ${ME.restaurant.name} بالطريق إليك 🛵`;
  return `<div class="qitem" style="flex-direction:column;align-items:stretch;gap:8px;${o.status === 'new' ? 'border-color:var(--bad);background:var(--card)7f7' : ''}">
    <div class="row between"><b class="ltr" style="font-size:20px">#${esc(o.number)}</b><span class="badge b-navy">${OTYPE[o.type]}${o.table_name ? ' • ' + esc(o.table_name) : ''}</span><span class="small mut">${ago(o.created_at)}</span></div>
    <div style="font-size:15px">${o.items.map((l) => `<div><b>${l.qty}×</b> ${esc(l.name)}${l.note ? ` <span class="small" style="color:var(--bad)">(${esc(l.note)})</span>` : ''}</div>`).join('')}</div>
    ${o.note ? `<div class="small" style="background:var(--warn-l);padding:6px 10px;border-radius:8px">📝 ${esc(o.note)}</div>` : ''}
    ${o.type !== 'table' ? `<div class="small mut">${esc(o.name)} • <span class="ltr">${esc(o.phone)}</span>${o.address ? '<br>📍 ' + esc(o.address) : ''}</div>` : ''}
    <div class="row between"><b>${iqd(o.total)}</b><div class="row" style="gap:6px">
      ${o.phone && ['ready', 'out'].includes(o.status) && o.type !== 'table' ? `<a class="btn sm" style="background:#25d366" rel="noopener" href="${waLink(o.phone, msg)}">💬</a>` : ''}
      ${next.map(([s, l, c]) => `<button class="btn ${c} sm" data-o="${o.id}" data-os="${s}">${l}</button>`).join('')}
      ${o.status === 'new' ? `<button class="btn ghost sm" data-o="${o.id}" data-os="cancelled">✕</button>` : ''}</div></div></div>`;
}

// ===== المنيو =====
VIEWS.menu = async () => {
  let m; try { m = await api('/api/r/menu'); } catch (e) { $('#view').innerHTML = topbar('المنيو') + lockMsg(e); return; }
  const own = isOwner();
  const groups = [...m.categories.map((c) => [c, m.items.filter((i) => i.category_id === c.id)]), [{ id: 0, name: 'بدون قسم' }, m.items.filter((i) => !m.categories.some((c) => c.id === i.category_id))]].filter(([c, l]) => c.id || l.length);
  $('#view').innerHTML = topbar('المنيو', own ? `<button class="btn ghost" id="ac">+ قسم</button><button class="btn cyan" id="ai">+ صنف</button>` : '') + `
  <p class="mut small" style="margin-top:-10px;margin-bottom:14px">يظهر للزبون من الـQR. ${own ? 'الموظف يقدر يغيّر «متوفر/نفد» فقط.' : 'تقدر تغيّر «متوفر/نفد» إذا خلص صنف.'}</p>
  ${groups.map(([c, list], gi) => `<div class="card" style="margin-bottom:14px"><div class="row between"><h3 style="margin:0">${esc(c.name)} <span class="badge">${list.length}</span></h3>
    ${own && c.id ? `<div class="row" style="gap:6px"><button class="btn ghost sm" data-cm="${c.id}" data-d="-1" ${gi === 0 ? 'disabled' : ''}>▲</button><button class="btn ghost sm" data-cm="${c.id}" data-d="1">▼</button><button class="btn ghost sm" data-cr="${c.id}">✏️</button><button class="btn ghost sm" data-cx="${c.id}">🗑</button></div>` : ''}</div>
    ${list.map((it) => `<div class="adrow ${it.available ? '' : 'off'}" style="margin-top:10px"><div class="pv" style="width:64px;aspect-ratio:1;${it.image ? `background-image:url('${encodeURI(it.image)}')` : 'background:var(--cyan-l);font-size:24px'}">${it.image ? '' : '🍽️'}</div>
      <div class="grow" style="min-width:0"><b>${esc(it.name)}</b> <span class="bold" style="color:var(--strong)">${iqd(it.price)}</span><div class="small mut">${esc(it.description || '')}</div></div>
      <div class="row" style="gap:6px"><span class="small mut">${it.available ? 'متوفر' : 'نفد'}</span><label class="switch" style="margin:0"><input type="checkbox" data-av="${it.id}" ${it.available ? 'checked' : ''}><span></span></label>
      ${own ? `<button class="btn ghost sm" data-im="${it.id}" data-d="-1">▲</button><button class="btn ghost sm" data-ie="${it.id}">✏️</button><button class="btn ghost sm" data-ix="${it.id}">🗑</button>` : ''}</div></div>`).join('') || '<div class="empty">لا توجد أصناف</div>'}</div>`).join('') || '<div class="card empty">ابدأ بإضافة قسم (مثل: المشويات، المشروبات) ثم أضف الأصناف.</div>'}`;
  const cat = (c) => { const x = modal(`<h2>${c ? 'تعديل القسم' : 'قسم جديد'}</h2><form id="f"><input name="name" required value="${esc(c?.name || '')}" placeholder="مثلاً: المشويات"><div class="acts"><button class="btn cyan">حفظ</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', x).onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/r/menu/categories' + (c ? '/' + c.id : ''), { method: c ? 'PUT' : 'POST', body: formData(e.target) }), 'تم الحفظ'); x.remove(); route(); }; };
  const item = (it) => {
    let image;
    const x = modal(`<h2>${it ? 'تعديل الصنف' : 'صنف جديد'}</h2><form id="f">
      <label>الاسم</label><input name="name" required value="${esc(it?.name || '')}">
      <div class="grid g2" style="gap:10px"><div><label>السعر (د.ع)</label><input name="price" type="number" min="0" step="250" required value="${it?.price ?? ''}"></div>
      <div><label>القسم</label><select name="category_id"><option value="">بدون قسم</option>${m.categories.map((c) => `<option value="${c.id}" ${it?.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div></div>
      <label>الوصف (اختياري)</label><input name="description" value="${esc(it?.description || '')}" placeholder="مثلاً: نص كيلو مع خبز وسلطة">
      <label>الصورة (اختياري)</label><input type="file" accept="image/*" id="img">${it?.image ? '<label class="chk"><input type="checkbox" id="rmimg"> حذف الصورة الحالية</label>' : ''}
      <div class="acts"><button class="btn cyan">حفظ</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#img', x).onchange = async (e) => { const f = e.target.files[0]; image = f ? await act(() => resizeImage(f, 900)) : undefined; };
    $('#f', x).onsubmit = async (e) => {
      e.preventDefault(); const b = formData(e.target);
      if (image) b.image = image; else if ($('#rmimg', x)?.checked) b.image = null;
      await act(() => api('/api/r/menu/items' + (it ? '/' + it.id : ''), { method: it ? 'PUT' : 'POST', body: b }), 'تم الحفظ ✅'); x.remove(); route();
    };
  };
  $('#ac') && ($('#ac').onclick = () => cat());
  $('#ai') && ($('#ai').onclick = () => item());
  $$('[data-cr]').forEach((b) => (b.onclick = () => cat(m.categories.find((c) => c.id === +b.dataset.cr))));
  $$('[data-cm]').forEach((b) => (b.onclick = async () => { await api('/api/r/menu/categories/' + b.dataset.cm, { method: 'PUT', body: { move: +b.dataset.d } }); route(); }));
  $$('[data-cx]').forEach((b) => (b.onclick = async () => { if (await confirmBox('حذف القسم؟', 'حذف')) { await act(() => api('/api/r/menu/categories/' + b.dataset.cx, { method: 'DELETE' }), 'تم الحذف'); route(); } }));
  $$('[data-ie]').forEach((b) => (b.onclick = () => item(m.items.find((i) => i.id === +b.dataset.ie))));
  $$('[data-im]').forEach((b) => (b.onclick = async () => { await api('/api/r/menu/items/' + b.dataset.im, { method: 'PUT', body: { move: -1 } }); route(); }));
  $$('[data-ix]').forEach((b) => (b.onclick = async () => { if (await confirmBox('حذف الصنف؟', 'حذف')) { await act(() => api('/api/r/menu/items/' + b.dataset.ix, { method: 'DELETE' })); route(); } }));
  $$('[data-av]').forEach((c) => (c.onchange = async () => { await act(() => api('/api/r/menu/items/' + c.dataset.av, { method: 'PUT', body: { available: c.checked } }), c.checked ? 'الصنف متوفر' : 'تم تعليم الصنف «نفد»'); route(); }));
};

// ===== الزبائن والولاء والحملات =====
VIEWS.customers = async () => {
  const qv = sessionStorage.getItem('cq') || '';
  let d; try { d = await api('/api/r/customers?q=' + encodeURIComponent(qv)); } catch (e) { $('#view').innerHTML = topbar('الزبائن والولاء') + lockMsg(e); return; }
  const need = ME.restaurant.loyalty_stamps || 8, t = d.totals;
  $('#view').innerHTML = topbar('الزبائن والولاء', `<button class="btn ghost" id="addc">+ زبون</button><button class="btn cyan" id="camp">📣 حملة عروض</button>`) + `
  <div class="grid g4" style="margin-bottom:16px">
    <div class="stat"><div class="v">${fmt(t.customers)}</div><div class="l">زبائن مسجّلين</div></div>
    <div class="stat"><div class="v">${fmt(t.returning)}</div><div class="l">زبائن رجعوا مرتين أو أكثر</div><div class="d mut">${t.customers ? Math.round((t.returning / t.customers) * 100) : 0}% نسبة الرجوع</div></div>
    <div class="stat"><div class="v">${fmt(t.opted)}</div><div class="l">وافقوا على العروض</div></div>
    <div class="stat"><div class="v">${fmt(t.rewards)}</div><div class="l">مكافآت مُستخدمة</div><div class="d mut">المكافأة: ${esc(ME.restaurant.loyalty_reward)} كل ${need} أختام</div></div>
  </div>
  <div class="card"><input id="q" placeholder="ابحث بالاسم أو الرقم..." value="${esc(qv)}" style="max-width:320px;margin-bottom:12px">
  <div class="tscroll"><table class="t"><tr><th>الزبون</th><th>الهاتف</th><th>الزيارات</th><th>الأختام</th><th>آخر زيارة</th><th></th></tr>
  ${d.list.map((c) => `<tr><td class="bold">${esc(c.name || '—')} ${c.opt_in ? '<span class="badge b-cyan">عروض ✓</span>' : ''}</td><td class="ltr">${esc(String(c.phone).replace(/^964/, '0'))}</td><td>${c.visits}</td>
    <td><div class="hbar" style="margin:0;min-width:110px"><div class="tr"><i style="width:${Math.min(100, (c.stamps / need) * 100)}%"></i></div><b>${c.stamps}/${need}</b></div></td>
    <td>${c.last_visit ? fDate(c.last_visit) : '—'}</td>
    <td><div class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn ghost sm" data-st="${c.id}">+ ختم</button>${c.stamps >= need ? `<button class="btn ok sm" data-rd="${c.id}">🎁 استخدام المكافأة</button>` : ''}<a class="btn sm" style="background:#25d366" rel="noopener" href="${waLink(c.phone, `مرحباً ${c.name || ''} 🌹`)}">💬</a></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">لا يوجد زبائن بعد — يُسجَّلون تلقائياً من الانتظار والحجز والطلبات</td></tr>'}</table></div></div>`;
  let tm; $('#q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { sessionStorage.setItem('cq', e.target.value); route(); }, 400); };
  $$('[data-st]').forEach((b) => (b.onclick = async () => { await act(() => api(`/api/r/customers/${b.dataset.st}/stamp`, { body: {} }), 'تمت إضافة ختم ⭐'); route(); }));
  $$('[data-rd]').forEach((b) => (b.onclick = async () => { if (await confirmBox(`تسليم المكافأة (${ME.restaurant.loyalty_reward}) لهذا الزبون؟`, 'تأكيد', false)) { await act(() => api(`/api/r/customers/${b.dataset.rd}/redeem`, { body: {} }), 'تم استخدام المكافأة 🎁'); route(); } }));
  $('#addc').onclick = () => { const x = modal(`<h2>إضافة زبون</h2><form id="f"><label>الاسم</label><input name="name"><label>الهاتف</label><input name="phone" required dir="ltr"><label class="chk"><input type="checkbox" name="opt_in" checked> وافق على استلام العروض</label><div class="acts"><button class="btn cyan">إضافة</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', x).onsubmit = async (e) => { e.preventDefault(); const b = formData(e.target); await act(() => api('/api/r/customers', { body: { ...b, opt_in: !!b.opt_in } }), 'تمت الإضافة'); x.remove(); route(); }; };
  $('#camp').onclick = campaign;
};
async function campaign() {
  const PRESETS = [`🔥 عرض خاص من ${ME.restaurant.name}: خصم 20% على المشويات هذا الخميس. ننتظرك!`, `اشتقنالك 🌹 مرّ علينا هالأسبوع وعندك هدية بانتظارك في ${ME.restaurant.name}`, `🎁 باقيلك ختمين وتحصل على ${ME.restaurant.loyalty_reward} من ${ME.restaurant.name}!`];
  const x = modal(`<h2>📣 حملة عروض</h2><p class="mut small">تُرسل فقط للزبائن اللي وافقوا على العروض. كل رسالة تنفتح بالواتساب وتضغط إرسال.</p>
    <label>الفئة</label><select id="seg"><option value="">كل الموافقين</option><option value="inactive">ما زارونا من 30 يوم</option><option value="loyal">الزبائن الدائمين (3 زيارات+)</option><option value="near">قريبين من المكافأة</option></select>
    <label>الرسالة</label><textarea id="msg" rows="3">${esc(PRESETS[0])}</textarea>
    <div class="row" style="gap:6px;margin-top:6px">${PRESETS.map((p, i) => `<button type="button" class="btn ghost sm" data-pr="${i}">نموذج ${i + 1}</button>`).join('')}<button type="button" class="btn ghost sm" id="cpy">نسخ الرسالة</button></div>
    <div id="cl" style="margin-top:14px;max-height:320px;overflow:auto"></div>
    <div class="acts"><button class="btn ghost" data-close>إغلاق</button></div>`, { wide: true });
  const load = async () => {
    const list = await api('/api/r/campaign?segment=' + $('#seg', x).value);
    $('#cl', x).innerHTML = `<b>${list.length} زبون</b>` + list.map((c) => `<div class="qitem" style="padding:8px"><div class="grow"><b>${esc(c.name || '—')}</b> <span class="small mut ltr">${esc(String(c.phone).replace(/^964/, '0'))}</span><div class="small mut">${c.visits} زيارات • ${c.stamps} أختام</div></div><a class="btn sm" style="background:#25d366" rel="noopener" data-wa="${esc(c.phone)}" href="#">💬 إرسال</a></div>`).join('');
    $$('[data-wa]', x).forEach((a) => (a.onclick = () => { a.href = waLink(a.dataset.wa, $('#msg', x).value); a.textContent = '✓ تم الفتح'; a.style.background = 'var(--mut)'; }));
  };
  $('#seg', x).onchange = load;
  $$('[data-pr]', x).forEach((b) => (b.onclick = () => ($('#msg', x).value = PRESETS[+b.dataset.pr])));
  $('#cpy', x).onclick = () => { try { navigator.clipboard.writeText($('#msg', x).value); toast('تم النسخ'); } catch (e) {} };
  load();
}

// ===== الإعلانات =====
async function loadAds() {
  const list = await api('/api/r/ads');
  $('#adl').innerHTML = list.length ? list.map((a, k) => `<div class="adrow ${a.active ? '' : 'off'}">
    <div class="pv" style="${a.image ? `background-image:url('${encodeURI(a.image)}')` : `background:${a.color}`}">${a.image ? '' : esc(a.title)}</div>
    <div class="grow"><b>${esc(a.title || 'إعلان بصورة')}</b><div class="small mut">${esc(a.subtitle || '')}</div>${a.link ? `<div class="small accent ltr">${esc(a.link)}</div>` : ''}</div>
    <div class="row" style="gap:6px">
      <button class="btn ghost sm" data-mv="${a.id}" data-d="-1" ${k === 0 ? 'disabled' : ''}>▲</button><button class="btn ghost sm" data-mv="${a.id}" data-d="1" ${k === list.length - 1 ? 'disabled' : ''}>▼</button>
      <label class="switch" style="margin:0" title="إظهار/إخفاء"><input type="checkbox" data-on="${a.id}" ${a.active ? 'checked' : ''}><span></span></label>
      <button class="btn ghost sm" data-adx="${a.id}">🗑</button></div></div>`).join('')
    + `<div class="small mut" style="margin-top:8px">معاينة كما يراها الزبون:</div><div id="adprev" style="max-width:420px;margin-top:8px"></div>`
    : '<div class="empty">لا توجد إعلانات بعد. أضف عروضك (وجبة اليوم، خصم، طبق جديد...) لتظهر للزبائن أثناء الانتظار.</div>';
  if (list.length) adCarousel($('#adprev'), list.filter((a) => a.active));
  $$('[data-mv]').forEach((b) => (b.onclick = async () => { await api('/api/r/ads/' + b.dataset.mv, { method: 'PUT', body: { move: +b.dataset.d } }); loadAds(); }));
  $$('[data-on]').forEach((c) => (c.onchange = async () => { await act(() => api('/api/r/ads/' + c.dataset.on, { method: 'PUT', body: { active: c.checked } }), c.checked ? 'الإعلان ظاهر' : 'تم إخفاء الإعلان'); loadAds(); }));
  $$('[data-adx]').forEach((b) => (b.onclick = async () => { if (await confirmBox('حذف هذا الإعلان؟', 'حذف')) { await act(() => api('/api/r/ads/' + b.dataset.adx, { method: 'DELETE' })); loadAds(); } }));
}
function resizeImage(file, max = 1280) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => rej(new Error('تعذر قراءة الصورة'));
    img.src = url;
  });
}
function adForm() {
  const COLORS = ['#1a1e2b', '#07b6d5', '#16a34a', '#dc2626', '#d97706', '#7c3aed', '#db2777', '#0f172a'];
  let color = COLORS[0], image = null;
  const m = modal(`<h2>إعلان جديد</h2><p class="mut small">صورة بمقاس عرضي (16:9) تعطي أفضل نتيجة. بدون صورة يظهر الإعلان كنص على لون.</p><form id="f">
    <label>الصورة (اختياري)</label><input type="file" accept="image/*" id="img">
    <label>العنوان</label><input name="title" maxlength="80" placeholder="مثلاً: خصم 20% على المشويات">
    <label>نص إضافي</label><input name="subtitle" maxlength="160" placeholder="كل يوم خميس من 8 إلى 11 مساءً">
    <label>لون الخلفية (إذا بدون صورة)</label><div class="swatches">${COLORS.map((c, i) => `<button type="button" data-c="${c}" class="${i ? '' : 'on'}" style="background:${c}"></button>`).join('')}</div>
    <label>رابط (اختياري)</label><input name="link" dir="ltr" placeholder="https://instagram.com/...">
    <label>معاينة</label><div id="pv"></div>
    <div class="acts"><button class="btn cyan">نشر الإعلان</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
  const preview = () => { const b = formData($('#f', m)); adCarousel($('#pv', m), [{ title: b.title || (image ? '' : 'عنوان الإعلان'), subtitle: b.subtitle, color, image, link: b.link }]); };
  $$('[data-c]', m).forEach((b) => (b.onclick = () => { color = b.dataset.c; $$('[data-c]', m).forEach((x) => x.classList.toggle('on', x === b)); preview(); }));
  $$('input[name]', m).forEach((i) => (i.oninput = preview));
  $('#img', m).onchange = async (e) => { const f = e.target.files[0]; image = f ? await act(() => resizeImage(f)) : null; preview(); };
  preview();
  $('#f', m).onsubmit = async (e) => {
    e.preventDefault();
    await act(() => api('/api/r/ads', { body: { ...formData(e.target), color, image } }), 'تم نشر الإعلان ✅');
    m.remove(); loadAds();
  };
}

// ===== الاشتراك =====
VIEWS.billing = async () => {
  const b = await api('/api/r/billing'), a = ME.account;
  const cur = b.plans.find((p) => p.code === a.plan);
  $('#view').innerHTML = topbar('الاشتراك والفوترة') + `
  <div class="card" style="margin-bottom:18px"><div class="row between">
    <div><div class="mut">باقتك الحالية</div><div style="font-size:24px;font-weight:800">${esc(cur?.name)} ${stateBadge(a.state)}</div>
    <div class="mut">${a.ends ? (a.state === 'expired' ? 'انتهى في ' : 'ينتهي في ') + fDate(a.ends) + (a.state !== 'expired' ? ` (${a.days_left} يوم)` : '') : ''}</div></div>
    ${b.pending ? `<div class="banner info" style="margin:0">⏳ لديك طلب قيد المراجعة — سنتواصل معك قريباً</div>` : ''}</div></div>
  <div class="grid g3">${b.plans.map((p) => `<div class="card" style="${p.code === a.plan ? 'border:2px solid var(--cyan)' : ''}">
    <div class="row between"><b style="font-size:19px">${esc(p.name)}</b>${p.code === a.plan ? '<span class="badge b-cyan">الحالية</span>' : ''}</div>
    <div style="font-size:28px;font-weight:800;color:var(--strong)">${fmt(p.price)} <span class="small mut">د.ع/شهر</span></div>
    <div class="small mut" style="margin:8px 0 14px;line-height:1.9">${p.max_branches > 1 ? p.max_branches + ' فروع' : 'فرع واحد'} • ${p.max_tables ? p.max_tables + ' طاولة' : 'طاولات غير محدودة'} • ${p.max_staff ? p.max_staff + ' موظف' : 'موظفين غير محدود'}<br>
    ${['reports:التقارير', 'whatsapp:واتساب', 'display:شاشة الأدوار', 'ordering:المنيو والطلبات', 'delivery:الاستلام والتوصيل', 'events:المناسبات', 'loyalty:الولاء والحملات', 'feedback:التقييمات'].map((x) => { const [k, l] = x.split(':'); return (p[k] ? '✓ ' : '✕ ') + l; }).join(' • ')}</div>
    <button class="btn ${p.code === a.plan ? '' : 'cyan'} block" data-plan="${p.code}">${p.code === a.plan ? (a.state === 'active' ? 'تجديد' : 'اشترك') : 'اختر هذه الباقة'}</button></div>`).join('')}</div>
  <div class="grid g2" style="margin-top:18px;align-items:start">
    <div class="card"><h3>💵 طرق الدفع</h3><p style="white-space:pre-line">${esc(b.pay_info)}</p><p class="mut small" style="margin-top:8px">بعد الدفع يتم تفعيل اشتراكك فوراً من قبل فريق الذكاء. الدفع السنوي: ${b.annual_months_free} أشهر مجاناً.</p></div>
    <div class="card"><h3>🧾 سجل المدفوعات</h3>${b.payments.length ? `<table class="t"><tr><th>التاريخ</th><th>الباقة</th><th>المدة</th><th>المبلغ</th></tr>${b.payments.map((p) => `<tr><td>${fDate(p.created_at)}</td><td>${esc(p.plan)}</td><td>${p.months} شهر</td><td>${iqd(p.amount)}</td></tr>`).join('')}</table>` : '<div class="empty">لا توجد مدفوعات بعد</div>'}</div>
  </div>`;
  $$('[data-plan]').forEach((x) => (x.onclick = () => {
    const p = b.plans.find((y) => y.code === x.dataset.plan);
    const price = (m) => p.price * (m === 12 ? 12 - b.annual_months_free : m);
    const m = modal(`<h2>طلب اشتراك — ${esc(p.name)}</h2><form id="f"><label>المدة</label><select name="months" id="mo">${[1, 3, 6, 12].map((n) => `<option value="${n}">${n === 12 ? 'سنة' : n + ' شهر'} — ${iqd(price(n))}${n === 12 ? ' (وفّر ' + b.annual_months_free + ' أشهر)' : ''}</option>`).join('')}</select>
      <label>طريقة الدفع</label><select name="method"><option>زين كاش</option><option>نقداً في مقر الشركة</option><option>تحويل مصرفي</option></select>
      <p class="mut small" style="margin-top:10px;white-space:pre-line">${esc(b.pay_info)}</p>
      <div class="acts"><button class="btn cyan">إرسال الطلب</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', m).onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/r/billing/request', { body: { ...formData(e.target), plan: p.code } }), 'تم إرسال طلبك ✅ سنتواصل معك لتأكيد الدفع'); m.remove(); route(); };
  }));
};

boot();
