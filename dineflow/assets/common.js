// أدوات مشتركة لكل الصفحات
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const iqd = (n) => fmt(n) + ' د.ع';
const TZ = 'Asia/Baghdad';
const fDate = (t) => (t ? new Date(t).toLocaleDateString('en-GB', { timeZone: TZ }) : '—');
const fTime = (t) => (t ? new Date(t).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : '—');
const fDT = (t) => (t ? fDate(t) + ' ' + fTime(t) : '—');
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const mins = (t) => Math.max(0, Math.round((Date.now() - t) / 60000));
const ago = (t) => { const m = mins(t); return m < 1 ? 'الآن' : m < 60 ? `${m} د` : `${Math.floor(m / 60)} س ${m % 60} د`; };

async function api(url, opts = {}) {
  const o = { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: {} };
  if (opts.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
  const r = await fetch(url, o);
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.text();
  if (!r.ok) {
    if (r.status === 401 && !opts.noRedirect) { location.href = 'login.html'; throw new Error('401'); }
    const e = new Error((data && data.error) || 'حدث خطأ'); e.status = r.status; throw e;
  }
  return data;
}
function toast(msg, isErr) {
  let box = $('#toast'); if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast' + (isErr ? ' err' : ''); t.textContent = msg;
  box.appendChild(t); setTimeout(() => t.remove(), 3200);
}
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { if (e.message !== '401') toast(e.message, true); throw e; }
}
function modal(html, { wide } = {}) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal${wide ? ' wide' : ''}">${html}</div>`;
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) bg.remove(); });
  document.body.appendChild(bg);
  $$('[data-close]', bg).forEach((b) => (b.onclick = () => bg.remove()));
  const f = $('input,select,textarea', bg); if (f && window.innerWidth > 700) f.focus();
  return bg;
}
function confirmBox(msg, okText = 'تأكيد', danger = true) {
  return new Promise((res) => {
    const m = modal(`<h2>${esc(msg)}</h2><div class="acts"><button class="btn ${danger ? 'bad' : ''}" id="cfy">${esc(okText)}</button><button class="btn ghost" data-close>رجوع</button></div>`);
    $('#cfy', m).onclick = () => { m.remove(); res(true); };
    $$('[data-close]', m).forEach((b) => b.addEventListener('click', () => res(false)));
  });
}
const formData = (form) => Object.fromEntries(new FormData(form).entries());
function waLink(phone, text) {
  let p = String(phone || '').replace(/[^\d]/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('07')) p = '964' + p.slice(1);
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}
// شعار شركة الذكاء الرسمي (المربع الكامل مع الاسم، أو العلامة فقط للأحجام الصغيرة)
function logoSVG(size = 44, withText = false) {
  return `<img src="assets/${withText ? 'logo-full' : 'logo-mark'}.png" alt="شعار شركة الذكاء للحلول البرمجية" width="${size}" height="${size}" style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.22)}px;display:block;flex-shrink:0">`;
}
function bars(values, labels, { color = '', fmtV = fmt } = {}) {
  const max = Math.max(1, ...values);
  return `<div class="bars">${values.map((v) => `<div class="b"><em>${v ? fmtV(v) : ''}</em><i class="${color}" style="height:${(v / max) * 100}%"></i></div>`).join('')}</div>
  <div class="bars-x">${labels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>`;
}
const STATE = { active: ['فعّال', 'b-ok'], trial: ['تجريبي', 'b-cyan'], expired: ['منتهي', 'b-bad'], suspended: ['موقوف', 'b-warn'] };
const stateBadge = (s) => `<span class="badge ${STATE[s]?.[1] || ''}">${STATE[s]?.[0] || s}</span>`;
// عارض إعلانات يتقلب تلقائياً (سحب باليد + نقاط + إيقاف مؤقت عند اللمس)
function adCarousel(el, ads, { interval = 4500, tv = false } = {}) {
  if (el._adTimer) clearInterval(el._adTimer);
  if (!ads || !ads.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
  el.style.display = '';
  el.className = 'ads' + (tv ? ' tv' : '');
  const slide = (a) => {
    const bg = a.image ? `background-image:url('${encodeURI(a.image)}')` : `background-color:${a.color || '#1a1e2b'}`;
    const inner = `${a.title ? `<h4>${esc(a.title)}</h4>` : ''}${a.subtitle ? `<p>${esc(a.subtitle)}</p>` : ''}${a.link ? '<span class="go">التفاصيل ←</span>' : ''}`;
    return a.link ? `<a class="slide ${a.image ? 'img' : 'txt'}" style="${bg}" href="${esc(a.link)}" rel="noopener">${inner}</a>`
      : `<div class="slide ${a.image ? 'img' : 'txt'}" style="${bg}">${inner}</div>`;
  };
  el.innerHTML = `<div class="track">${ads.map(slide).join('')}</div>${tv ? '' : '<span class="tagad">عروض</span>'}${ads.length > 1 ? `<div class="dots">${ads.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div>` : ''}`;
  const track = el.querySelector('.track'), dots = [...el.querySelectorAll('.dots i')];
  let i = 0, paused = false;
  const go = (n) => { i = (n + ads.length) % ads.length; track.style.transform = `translateX(${i * 100}%)`; dots.forEach((d, k) => d.classList.toggle('on', k === i)); };
  go(0);
  if (ads.length < 2) return;
  dots.forEach((d) => (d.onclick = () => go(+d.dataset.i)));
  el._adTimer = setInterval(() => { if (!paused && !document.hidden) go(i + 1); }, interval);
  let x0 = null;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; paused = true; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 !== null) { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(i + (dx > 0 ? 1 : -1)); }
    x0 = null; setTimeout(() => (paused = false), 2500);
  });
  el.addEventListener('mouseenter', () => (paused = true));
  el.addEventListener('mouseleave', () => (paused = false));
}
