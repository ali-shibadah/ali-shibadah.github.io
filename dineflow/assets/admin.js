// لوحة إدارة شركة الذكاء
const NAV = [['dash', '📊', 'الداشبورد'], ['accounts', '🏪', 'المطاعم'], ['payments', '💵', 'المدفوعات'], ['leads', '📥', 'الطلبات'], ['plans', '📦', 'الباقات'], ['settings', '⚙️', 'الإعدادات']];
let PLANS = [], ANNUAL_FREE = 2;
const topbar = (title, right = '') => `<div class="top"><h1>${title}</h1><div class="row">${right}</div></div>`;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : n);

async function boot() {
  const me = await api('/api/me');
  if (me.user.role !== 'superadmin') return (location.href = 'app.html');
  $('#lg').innerHTML = logoSVG(38);
  $('#nav').innerHTML = NAV.map(([k, i, l]) => `<a class="nav" href="#${k}" data-k="${k}">${i} ${l} <span class="badge b-bad" id="c-${k}" style="margin-inline-start:auto;display:none"></span></a>`).join('');
  $('#bnav').innerHTML = NAV.slice(0, 5).map(([k, i, l]) => `<a href="#${k}" data-k="${k}"><span class="i">${i}</span>${l}</a>`).join('');
  $('#mlg').innerHTML = logoSVG(32);
  $('#lo').onclick = $('#mlo').onclick = async (e) => { e.preventDefault(); await api('/api/auth/logout', { body: {} }); location.href = 'login.html'; };
  $('#pw').onclick = (e) => {
    e.preventDefault();
    const m = modal(`<h2>تغيير كلمة المرور</h2><form id="f"><label>الحالية</label><input type="password" name="old" required dir="ltr"><label>الجديدة</label><input type="password" name="pass" minlength="6" required dir="ltr"><div class="acts"><button class="btn">حفظ</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', m).onsubmit = async (ev) => { ev.preventDefault(); await act(() => api('/api/auth/password', { method: 'PUT', body: formData(ev.target) }), 'تم التغيير'); m.remove(); };
  };
  PLANS = await api('/api/admin/plans');
  ANNUAL_FREE = +(await api('/api/admin/settings')).annual_free_months || 0;
  window.onhashchange = route; route();
}
function route() {
  $$('.modal-bg').forEach((m) => m.remove());
  const k = (location.hash || '#dash').slice(1).split('/')[0];
  const ok = NAV.some((n) => n[0] === k) ? k : 'dash';
  $$('[data-k]').forEach((a) => a.classList.toggle('on', a.dataset.k === ok));
  $('#view').innerHTML = '<div class="spin"></div>'; window.scrollTo(0, 0);
  V[ok]().catch((e) => ($('#view').innerHTML = `<div class="card empty">${esc(e.message)}</div>`));
}
const V = {};

// ===== الداشبورد =====
V.dash = async () => {
  const s = await api('/api/admin/stats');
  const c = $('#c-leads'); if (c) { c.textContent = s.new_leads; c.style.display = s.new_leads ? '' : 'none'; }
  const mlabel = (k) => MONTHS[+k.slice(5) - 1];
  const totalSubs = s.plans.reduce((a, p) => a + p.active, 0) || 1;
  $('#view').innerHTML = topbar('الداشبورد', `<button class="btn cyan" id="na">+ مطعم جديد</button>`) + `
  <div class="grid g4">
    <div class="stat" style="background:var(--navy);color:#fff;border:0"><div class="v" style="color:#fff">${fmt(s.mrr)}</div><div class="l" style="color:var(--mut2)">الإيراد الشهري المتكرر (MRR) د.ع</div><div class="d" style="color:var(--cyan)">سنوياً: ${fmt(s.arr)} د.ع</div></div>
    <div class="stat"><div class="v">${fmt(s.revenue_month)}</div><div class="l">المحصّل هذا الشهر (د.ع)</div><div class="d mut">الإجمالي: ${fmt(s.revenue_total)}</div></div>
    <div class="stat"><div class="v">${s.counts.active}</div><div class="l">مطاعم مشتركة</div><div class="d mut">من أصل ${s.counts.total} حساب</div></div>
    <div class="stat"><div class="v">${s.conversion}%</div><div class="l">التحويل من تجربة إلى اشتراك</div></div>
  </div>
  <div class="grid g4" style="margin-top:16px">
    <a class="stat" href="#accounts/trial"><div class="v" style="color:var(--cyan-d)">${s.counts.trial}</div><div class="l">في الفترة التجريبية</div></a>
    <a class="stat" href="#accounts/expired"><div class="v" style="color:var(--bad)">${s.counts.expired}</div><div class="l">اشتراك منتهي</div></a>
    <a class="stat" href="#accounts/suspended"><div class="v" style="color:var(--warn)">${s.counts.suspended}</div><div class="l">موقوف</div></a>
    <a class="stat" href="#leads"><div class="v">${s.new_leads}</div><div class="l">طلبات جديدة</div></a>
  </div>
  <div class="grid g2" style="margin-top:18px">
    <div class="card"><h3>💵 الإيرادات (آخر 6 أشهر)</h3>${bars(s.months.map((m) => m.revenue), s.months.map((m) => mlabel(m.month)), { fmtV: short })}</div>
    <div class="card"><h3>🆕 تسجيلات جديدة</h3>${bars(s.months.map((m) => m.signups), s.months.map((m) => mlabel(m.month)), { color: 'n' })}</div>
  </div>
  <div class="grid g3" style="margin-top:18px;align-items:start">
    <div class="card"><h3>📦 توزيع الباقات</h3>${s.plans.map((p) => `<div class="hbar"><span style="width:80px" class="bold">${esc(p.name)}</span><div class="tr"><i style="width:${(p.active / totalSubs) * 100}%"></i></div><span>${p.active}</span></div><div class="small mut" style="margin:-4px 0 8px">+ ${p.trial} تجريبي • ${fmt(p.active * p.price)} د.ع/شهر</div>`).join('')}</div>
    <div class="card"><h3>📈 الاستخدام</h3>
      <div class="hbar"><span class="grow">زبائن بالانتظار اليوم</span><b>${fmt(s.usage.queue_today)}</b></div>
      <div class="hbar"><span class="grow">زبائن انتظار (30 يوم)</span><b>${fmt(s.usage.queue_30)}</b></div>
      <div class="hbar"><span class="grow">حجوزات (30 يوم)</span><b>${fmt(s.usage.reservations_30)}</b></div>
      <div class="hbar"><span class="grow">طلبات مكتملة (30 يوم)</span><b>${fmt(s.usage.orders_30)}</b></div>
      <div class="hbar"><span class="grow">مبيعات المطاعم عبر النظام (30 يوم)</span><b>${fmt(s.usage.gmv_30)}</b></div>
      <div class="hbar"><span class="grow">زبائن مسجلين بالولاء</span><b>${fmt(s.usage.customers)}</b></div>
      <div class="hbar"><span class="grow">عدد الفروع</span><b>${s.usage.restaurants}</b></div>
      <div class="hbar"><span class="grow">مستخدمي المطاعم</span><b>${s.usage.users}</b></div></div>
    <div class="card"><h3>🏆 الأكثر استخداماً (30 يوم)</h3>${s.top.map((t, i) => `<a class="hbar" href="#" data-acc="${t.id}"><b>${i + 1}.</b><span class="grow">${esc(t.name)}</span><span class="badge b-navy">${fmt(t.c)}</span></a>`).join('') || '<div class="empty">—</div>'}</div>
  </div>
  <div class="grid g2" style="margin-top:18px;align-items:start">
    <div class="card"><h3>⏰ يحتاجون متابعة (ينتهي خلال 5 أيام)</h3>${s.followup.length ? s.followup.map(accLine).join('') : '<div class="empty">لا يوجد ✅</div>'}</div>
    <div class="card"><h3>💤 مطاعم غير نشطة (7 أيام بدون استخدام)</h3><p class="mut small">مشتركين لا يستخدمون النظام — اتصل بهم قبل أن يلغوا</p>${s.inactive.length ? s.inactive.map(accLine).join('') : '<div class="empty">الكل نشط 👌</div>'}</div>
  </div>
  <div class="card" style="margin-top:18px"><h3>🧾 آخر المدفوعات</h3>${payTable(s.recent_payments)}</div>`;
  $('#na').onclick = newAccount;
  bindAcc();
};
function accLine(a) {
  return `<div class="qitem"><div class="grow"><a href="#" data-acc="${a.id}" class="bold">${esc(a.name)}</a> ${stateBadge(a.state)}<div class="small mut">${esc(a.plan_name)} • <span class="ltr">${esc(a.phone || '')}</span></div></div>
  <span class="badge ${a.days_left <= 1 ? 'b-bad' : 'b-warn'}">${a.days_left != null ? a.days_left + ' يوم' : ''}</span>
  ${a.phone ? `<a class="btn sm" style="background:#25d366" href="${waLink(a.phone, `مرحباً ${a.owner_name || ''}، معك فريق DineFlow من شركة الذكاء. نحب نطمئن على تجربتكم مع النظام في ${a.name} 🌹`)}">💬</a>` : ''}</div>`;
}
function payTable(list) {
  if (!list.length) return '<div class="empty">لا توجد مدفوعات</div>';
  return `<div class="tscroll"><table class="t"><tr><th>التاريخ</th><th>المطعم</th><th>الباقة</th><th>المدة</th><th>المبلغ</th><th>الطريقة</th><th>ينتهي</th></tr>
  ${list.map((p) => `<tr><td>${fDate(p.created_at)}</td><td><a href="#" data-acc="${p.account_id}" class="bold">${esc(p.name)}</a></td><td>${esc(p.plan)}</td><td>${p.months} شهر</td><td class="bold">${iqd(p.amount)}</td><td>${esc(p.method)}</td><td>${fDate(p.period_end)}</td></tr>`).join('')}</table></div>`;
}
function bindAcc() { $$('[data-acc]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); accountDetail(+a.dataset.acc); })); }

// ===== المطاعم =====
V.accounts = async () => {
  const st = (location.hash.split('/')[1]) || '';
  const qv = sessionStorage.getItem('aq') || '';
  const list = await api(`/api/admin/accounts?q=${encodeURIComponent(qv)}&state=${st}`);
  $('#view').innerHTML = topbar('المطاعم', `<button class="btn cyan" id="na">+ مطعم جديد</button>`) + `
  <div class="row" style="margin-bottom:14px"><input id="q" placeholder="بحث بالاسم أو الهاتف..." value="${esc(qv)}" style="max-width:300px">
  <div class="tabs">${[['', 'الكل'], ['active', 'فعّال'], ['trial', 'تجريبي'], ['expired', 'منتهي'], ['suspended', 'موقوف']].map(([k, l]) => `<button class="${k === st ? 'on' : ''}" data-st="${k}">${l}</button>`).join('')}</div></div>
  <div class="card tscroll"><table class="t"><tr><th>المطعم</th><th>صاحب المطعم</th><th>الهاتف</th><th>الباقة</th><th>الحالة</th><th>ينتهي</th><th>استخدام 30 يوم</th><th>تاريخ التسجيل</th></tr>
  ${list.map((a) => `<tr style="cursor:pointer" data-acc="${a.id}"><td class="bold">${esc(a.name)}${a.branches > 1 ? ` <span class="badge">${a.branches} فروع</span>` : ''}</td><td>${esc(a.owner_name || '')}</td><td class="ltr">${esc(a.phone || '')}</td>
  <td>${esc(a.plan_name)}</td><td>${stateBadge(a.state)}</td><td>${a.ends ? fDate(a.ends) + (a.days_left > 0 ? ` <span class="mut small">(${a.days_left} ي)</span>` : '') : '—'}</td><td>${fmt(a.usage_30)}</td><td>${fDate(a.created_at)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">لا توجد نتائج</td></tr>'}</table></div>`;
  let tm; $('#q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { sessionStorage.setItem('aq', e.target.value); route(); }, 400); };
  $$('[data-st]').forEach((b) => (b.onclick = () => (location.hash = 'accounts' + (b.dataset.st ? '/' + b.dataset.st : ''))));
  $('#na').onclick = newAccount;
  bindAcc();
};
function newAccount() {
  const m = modal(`<h2>إنشاء حساب مطعم</h2><p class="mut">للمطاعم التي تسجّلها بنفسك بعد الزيارة أو الاتصال</p><form id="f">
    <label>اسم المطعم</label><input name="name" required>
    <div class="grid g2" style="gap:10px"><div><label>صاحب المطعم</label><input name="owner_name"></div><div><label>الهاتف</label><input name="phone" dir="ltr"></div></div>
    <div class="grid g2" style="gap:10px"><div><label>المدينة</label><input name="city" value="النجف"></div><div><label>الباقة</label><select name="plan">${PLANS.map((p) => `<option value="${p.code}">${esc(p.name)}</option>`).join('')}</select></div></div>
    <div class="grid g3" style="gap:10px"><div><label>اسم المستخدم</label><input name="login" required dir="ltr"></div><div><label>كلمة المرور</label><input name="pass" required minlength="6" dir="ltr"></div><div><label>أيام التجربة</label><input name="trial_days" type="number" value="14"></div></div>
    <div class="acts"><button class="btn cyan">إنشاء</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
  $('#f', m).onsubmit = async (e) => {
    e.preventDefault(); const b = formData(e.target);
    const r = await act(() => api('/api/admin/accounts', { body: b }), 'تم إنشاء الحساب ✅');
    m.remove(); accountDetail(r.id, `اسم المستخدم: ${b.login}\nكلمة المرور: ${b.pass}`);
  };
}
async function accountDetail(id, creds) {
  const d = await api('/api/admin/accounts/' + id), a = d.account;
  const m = modal(`<div class="row between"><h2>${esc(a.name)} ${stateBadge(a.state)}</h2><button class="btn ghost sm" data-close>✕</button></div>
  ${creds ? `<div class="banner info" style="white-space:pre-line;margin-top:10px">🔑 بيانات الدخول لإرسالها للمطعم:\n${esc(creds)}</div>` : ''}
  <div class="grid g3" style="margin:14px 0">
    <div class="stat"><div class="l">الباقة</div><div class="v" style="font-size:20px">${esc(a.plan_name)}</div><div class="d mut">${iqd(a.price)}/شهر</div></div>
    <div class="stat"><div class="l">${a.state === 'trial' ? 'نهاية التجربة' : 'نهاية الاشتراك'}</div><div class="v" style="font-size:20px">${fDate(a.ends)}</div><div class="d mut">${a.days_left != null ? (a.days_left >= 0 ? 'متبقي ' + a.days_left + ' يوم' : 'منتهي منذ ' + -a.days_left + ' يوم') : ''}</div></div>
    <div class="stat"><div class="l">إجمالي المدفوع</div><div class="v" style="font-size:20px">${fmt(d.payments.reduce((s, p) => s + p.amount, 0))}</div><div class="d mut">${d.payments.length} دفعة</div></div>
  </div>
  <div class="row" style="gap:8px;flex-wrap:wrap">
    <button class="btn ok" id="pay">💵 تسجيل دفعة / تفعيل</button><button class="btn ghost" id="ext">+ تمديد التجربة</button>
    <button class="btn ghost" id="imp">👁 دخول كالمطعم</button>
    ${a.state === 'suspended' ? '<button class="btn ghost" id="sus" data-v="active">تفعيل الحساب</button>' : '<button class="btn warn" id="sus" data-v="suspended">إيقاف الحساب</button>'}
    ${a.phone ? `<a class="btn" style="background:#25d366" href="${waLink(a.phone, `مرحباً ${a.owner_name || ''}، معك فريق DineFlow من شركة الذكاء.`)}">💬 واتساب</a>` : ''}
  </div>
  <form id="ef" class="grid g2" style="gap:10px;margin-top:16px">
    <div><label>اسم المطعم</label><input name="name" value="${esc(a.name)}"></div><div><label>صاحب المطعم</label><input name="owner_name" value="${esc(a.owner_name || '')}"></div>
    <div><label>الهاتف</label><input name="phone" value="${esc(a.phone || '')}" dir="ltr"></div><div><label>المدينة</label><input name="city" value="${esc(a.city || '')}"></div>
    <div><label>الباقة</label><select name="plan">${PLANS.map((p) => `<option value="${p.code}" ${p.code === a.plan ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    <div><label>ملاحظات داخلية</label><input name="notes" value="${esc(a.notes || '')}"></div>
    <div><button class="btn">حفظ التعديلات</button></div></form>
  <h3 style="margin-top:18px">الفروع</h3>${d.restaurants.map((r) => `<div class="qitem"><b class="grow">${esc(r.name)}</b><a class="small accent ltr" href="${esc(r.url)}">/r/${esc(r.slug)}</a></div>`).join('')}
  <h3 style="margin-top:14px">المستخدمين</h3><table class="t">${d.users.map((u) => `<tr><td>${esc(u.name)}</td><td class="ltr">${esc(u.login)}</td><td>${u.role === 'owner' ? 'صاحب المطعم' : 'موظف'}</td><td><button class="btn ghost sm" data-rp="${u.id}">إعادة تعيين كلمة المرور</button></td></tr>`).join('')}</table>
  <h3 style="margin-top:14px">المدفوعات</h3>${d.payments.length ? `<table class="t">${d.payments.map((p) => `<tr><td>${fDate(p.created_at)}</td><td>${esc(p.plan)} • ${p.months} شهر</td><td class="bold">${iqd(p.amount)}</td><td>${esc(p.method)}</td><td><button class="btn ghost sm" data-dp="${p.id}">🗑</button></td></tr>`).join('')}</table>` : '<div class="empty">لا يوجد</div>'}
  <div style="margin-top:22px;border-top:1px solid var(--line);padding-top:14px"><button class="btn ghost sm" style="color:var(--bad)" id="del">حذف الحساب نهائياً</button></div>`, { wide: true });
  const reload = () => { m.remove(); accountDetail(id); if (!location.hash.startsWith('#dash')) route(); };
  $('#ef', m).onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/admin/accounts/' + id, { method: 'PUT', body: formData(e.target) }), 'تم الحفظ'); reload(); };
  $('#sus', m).onclick = async (e) => { if (await confirmBox(e.target.dataset.v === 'suspended' ? 'إيقاف الحساب؟ لن يتمكن المطعم من استخدام النظام.' : 'إعادة تفعيل الحساب؟', 'تأكيد', e.target.dataset.v === 'suspended')) { await act(() => api('/api/admin/accounts/' + id, { method: 'PUT', body: { status: e.target.dataset.v === 'active' ? (a.sub_ends > Date.now() ? 'active' : 'trial') : 'suspended' } }), 'تم'); reload(); } };
  $('#imp', m).onclick = async () => { if (await confirmBox('ستخرج من حساب الأدمن وتدخل كصاحب المطعم. متابعة؟', 'دخول', false)) { await api(`/api/admin/accounts/${id}/impersonate`, { body: {} }); location.href = 'app.html'; } };
  $('#ext', m).onclick = () => {
    const x = modal(`<h2>تمديد الفترة التجريبية</h2><form id="f"><label>عدد الأيام</label><input name="days" type="number" value="7" min="1"><div class="acts"><button class="btn">تمديد</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', x).onsubmit = async (e) => { e.preventDefault(); await act(() => api(`/api/admin/accounts/${id}/extend-trial`, { body: formData(e.target) }), 'تم التمديد'); x.remove(); reload(); };
  };
  $('#pay', m).onclick = () => {
    const x = modal(`<h2>تسجيل دفعة — ${esc(a.name)}</h2><p class="mut">يتم تمديد الاشتراك من تاريخ انتهائه الحالي (أو من اليوم إذا كان منتهياً).</p><form id="f">
      <div class="grid g2" style="gap:10px"><div><label>الباقة</label><select name="plan" id="pp">${PLANS.map((p) => `<option value="${p.code}" ${p.code === a.plan ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
      <div><label>عدد الأشهر</label><select name="months" id="pm">${[1, 2, 3, 6, 12].map((n) => `<option>${n}</option>`).join('')}</select></div></div>
      <label>المبلغ المستلم (د.ع)</label><input name="amount" id="pa" type="number" required>
      <label>طريقة الدفع</label><select name="method"><option>نقداً</option><option>زين كاش</option><option>تحويل مصرفي</option><option>أخرى</option></select>
      <label>ملاحظة</label><input name="note" placeholder="رقم الحوالة، اسم المستلم...">
      <div class="acts"><button class="btn ok">تسجيل وتفعيل</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    const calc = () => { const p = PLANS.find((y) => y.code === $('#pp', x).value), n = +$('#pm', x).value; $('#pa', x).value = p.price * (n === 12 ? 12 - ANNUAL_FREE : n); };
    $('#pp', x).onchange = calc; $('#pm', x).onchange = calc; calc();
    $('#f', x).onsubmit = async (e) => { e.preventDefault(); await act(() => api(`/api/admin/accounts/${id}/payment`, { body: formData(e.target) }), 'تم تسجيل الدفعة وتفعيل الاشتراك ✅'); x.remove(); reload(); };
  };
  $$('[data-rp]', m).forEach((b) => (b.onclick = () => {
    const x = modal(`<h2>كلمة مرور جديدة</h2><form id="f"><input name="pass" minlength="6" required dir="ltr"><div class="acts"><button class="btn">حفظ</button><button type="button" class="btn ghost" data-close>إلغاء</button></div></form>`);
    $('#f', x).onsubmit = async (e) => { e.preventDefault(); await act(() => api(`/api/admin/accounts/${id}/reset-password`, { body: { user_id: b.dataset.rp, ...formData(e.target) } }), 'تم التغيير'); x.remove(); };
  }));
  $$('[data-dp]', m).forEach((b) => (b.onclick = async () => { if (await confirmBox('حذف هذه الدفعة من السجل؟ (لا يغيّر تاريخ الاشتراك)', 'حذف')) { await act(() => api('/api/admin/payments/' + b.dataset.dp, { method: 'DELETE' })); reload(); } }));
  $('#del', m).onclick = async () => {
    if (!(await confirmBox(`حذف "${a.name}" وكل بياناته نهائياً؟ لا يمكن التراجع.`, 'حذف نهائي'))) return;
    await act(() => api('/api/admin/accounts/' + id, { method: 'DELETE', body: { confirm: 'DELETE' } }), 'تم الحذف'); m.remove(); route();
  };
}

// ===== المدفوعات =====
V.payments = async () => {
  const list = await api('/api/admin/payments');
  const byMethod = {}; list.forEach((p) => (byMethod[p.method] = (byMethod[p.method] || 0) + p.amount));
  $('#view').innerHTML = topbar('المدفوعات', ``) + `
  <div class="grid g4" style="margin-bottom:16px"><div class="stat"><div class="v">${fmt(list.reduce((s, p) => s + p.amount, 0))}</div><div class="l">الإجمالي (د.ع)</div></div>
  ${Object.entries(byMethod).slice(0, 3).map(([k, v]) => `<div class="stat"><div class="v">${fmt(v)}</div><div class="l">${esc(k)}</div></div>`).join('')}</div>
  <div class="card">${payTable(list)}</div>`;
  bindAcc();
};

// ===== الطلبات =====
V.leads = async () => {
  const list = await api('/api/admin/leads');
  const ST = { new: ['جديد', 'b-bad'], contacted: ['تم التواصل', 'b-warn'], done: ['تم', 'b-ok'], lost: ['لم يتم', ''] };
  $('#view').innerHTML = topbar('الطلبات', '<span class="mut">طلبات العرض التوضيحي من الموقع + طلبات الاشتراك من المطاعم</span>') + `<div class="card tscroll"><table class="t">
  <tr><th>التاريخ</th><th>النوع</th><th>الاسم</th><th>المطعم</th><th>الهاتف</th><th>التفاصيل</th><th>الحالة</th><th></th></tr>
  ${list.map((l) => `<tr><td>${fDT(l.created_at)}</td><td>${l.kind === 'upgrade' ? '<span class="badge b-cyan">اشتراك</span>' : '<span class="badge b-navy">عرض توضيحي</span>'}</td>
  <td class="bold">${esc(l.name)}</td><td>${l.account_id ? `<a href="#" data-acc="${l.account_id}" class="accent bold">${esc(l.restaurant)}</a>` : esc(l.restaurant || '')}${l.city ? ` <span class="mut small">${esc(l.city)}</span>` : ''}</td>
  <td class="ltr">${esc(l.phone)}</td><td style="max-width:280px">${esc(l.message || '')}</td>
  <td><select data-l="${l.id}" style="width:auto;padding:5px 8px">${Object.entries(ST).map(([k, [t]]) => `<option value="${k}" ${k === l.status ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
  <td>${l.phone ? `<a class="btn sm" style="background:#25d366" href="${waLink(l.phone, `مرحباً ${l.name}، معك فريق DineFlow من شركة الذكاء للحلول البرمجية بخصوص طلبك 🌹`)}">💬</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">لا توجد طلبات</td></tr>'}</table></div>`;
  $$('[data-l]').forEach((s) => (s.onchange = () => act(() => api('/api/admin/leads/' + s.dataset.l, { method: 'PUT', body: { status: s.value } }), 'تم التحديث')));
  bindAcc();
};

// ===== الباقات =====
V.plans = async () => {
  PLANS = await api('/api/admin/plans');
  $('#view').innerHTML = topbar('الباقات والأسعار', '<span class="mut">0 = غير محدود</span>') + `<div class="grid g3">${PLANS.map((p) => `<form class="card" data-pl="${p.code}">
    <label>اسم الباقة</label><input name="name" value="${esc(p.name)}">
    <label>السعر الشهري (د.ع)</label><input name="price" type="number" value="${p.price}">
    <div class="grid g3" style="gap:8px"><div><label>طاولات</label><input name="max_tables" type="number" value="${p.max_tables}"></div><div><label>موظفين</label><input name="max_staff" type="number" value="${p.max_staff}"></div><div><label>فروع</label><input name="max_branches" type="number" min="1" value="${p.max_branches}"></div></div>
    ${[['reports', 'التقارير'], ['whatsapp', 'تنبيه واتساب'], ['display', 'شاشة الأدوار'], ['ordering', 'المنيو والطلب من الطاولة'], ['delivery', 'الاستلام والتوصيل'], ['events', 'حجز المناسبات'], ['loyalty', 'الولاء والحملات'], ['feedback', 'تقييم الزبائن']].map(([k, l]) => `<div class="row between" style="margin-top:10px"><span>${l}</span><label class="switch" style="margin:0"><input type="checkbox" name="${k}" ${p[k] ? 'checked' : ''}><span></span></label></div>`).join('')}
    <button class="btn block" style="margin-top:16px">حفظ</button></form>`).join('')}</div>`;
  $$('[data-pl]').forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault(); const b = formData(f); ['reports', 'whatsapp', 'display', 'feedback', 'ordering', 'delivery', 'events', 'loyalty'].forEach((k) => (b[k] = !!b[k]));
    await act(() => api('/api/admin/plans/' + f.dataset.pl, { method: 'PUT', body: b }), 'تم حفظ الباقة'); PLANS = await api('/api/admin/plans');
  }));
};

// ===== الإعدادات =====
V.settings = async () => {
  const s = await api('/api/admin/settings');
  $('#view').innerHTML = topbar('الإعدادات') + `<form class="card" id="f" style="max-width:640px">
    <label>رقم الدعم الفني (يظهر للمطاعم)</label><input name="support_phone" value="${esc(s.support_phone)}" dir="ltr">
    <label>معلومات الدفع (تظهر في صفحة الاشتراك للمطاعم)</label><textarea name="pay_info" rows="4">${esc(s.pay_info)}</textarea>
    <label>أشهر مجانية عند الدفع السنوي</label><input name="annual_free_months" type="number" min="0" max="6" value="${esc(s.annual_free_months)}">
    <button class="btn" style="margin-top:16px">حفظ</button></form>`;
  $('#f').onsubmit = async (e) => { e.preventDefault(); await act(() => api('/api/admin/settings', { method: 'PUT', body: formData(e.target) }), 'تم الحفظ'); };
};

boot();
