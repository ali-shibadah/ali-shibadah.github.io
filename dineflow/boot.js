// تشغيل النسخة التجريبية: الخادم يعمل داخل المتصفح وتُحفظ البيانات على هذا الجهاز
(function () {
  globalThis.process = { env: {} }; globalThis.__dirname = '/';
  globalThis.Buffer = { from: (s) => ({ toString: () => String(s), length: String(s).length }) };
  const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load ' + src)); document.head.appendChild(s); });
  const ready = (async () => {
    await load('sql-asm.js');
    globalThis.__SQL = await initSqlJs();
    await load('backend.js');
  })();
  let mem = null;
  const C = {
    get() { try { return localStorage.getItem('df_demo_cookie'); } catch (e) { return mem; } },
    set(v) { try { v ? localStorage.setItem('df_demo_cookie', v) : localStorage.removeItem('df_demo_cookie'); } catch (e) { mem = v; } },
  };
  const ofetch = window.fetch.bind(window);
  window.fetch = async function (input, opts = {}) {
    const url = new URL(String(input), location.href);
    if (!url.pathname.includes('/api/')) return ofetch(input, opts);
    await ready;
    const path = url.pathname.slice(url.pathname.indexOf('/api/'));
    const method = (opts.method || 'GET').toUpperCase();
    let body = {}; try { body = opts.body ? JSON.parse(opts.body) : {}; } catch (e) {}
    const ck = C.get();
    const req = { method, path, url: path + url.search, body, query: Object.fromEntries(url.searchParams), params: {},
      headers: { cookie: ck ? 'df_s=' + ck : '' }, ip: 'demo', protocol: 'https', get: () => location.host };
    return new Promise((resolve) => {
      const hdr = { 'content-type': 'application/json' };
      const res = { statusCode: 200, _sent: false,
        status(c) { this.statusCode = c; return this; },
        setHeader(k, v) { if (k.toLowerCase() === 'set-cookie') { const m = /^df_s=([^;]*)/.exec(v); C.set(m && m[1] && !/Max-Age=0/.test(v) ? m[1] : null); } else hdr[k.toLowerCase()] = v; return this; },
        type(t) { hdr['content-type'] = t.includes('/') ? t : 'text/' + t; return this; },
        json(o) { hdr['content-type'] = 'application/json'; return this.send(JSON.stringify(o)); },
        send(x) { if (this._sent) return; this._sent = true; resolve(new Response(x, { status: this.statusCode, headers: hdr })); if (method !== 'GET') globalThis.__DB.save(); return this; },
        sendFile() { this.status(404).send('not found'); },
      };
      globalThis.__APP.handle(req, res, (err) => { if (err) console.error(err); res.status(err ? 500 : 404).json({ error: err ? 'خطأ في النسخة التجريبية' : 'غير موجود' }); });
    });
  };
  // شريط النسخة التجريبية
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;bottom:84px;left:8px;z-index:9999;background:linear-gradient(135deg,#f6e3a1,#d4af37 45%,#a37d22);color:#1e1b4a;font:700 12px Tajawal,sans-serif;padding:6px 10px;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.25);direction:rtl;cursor:pointer;max-width:calc(100vw - 16px)';
    bar.innerHTML = '🧪 نسخة تجريبية';
    let open = false;
    bar.onclick = () => {
      open = !open;
      bar.innerHTML = open ? '🧪 <b>نسخة تجريبية</b><div style="font-weight:500;line-height:1.9;margin-top:4px">الأدمن: <b dir="ltr">admin / Admin@12345</b><br>مطعم: <b dir="ltr">alreef / 123456</b><br><a href="customer.html?r=alreef" style="text-decoration:underline">صفحة الزبون</a> • <a href="display.html?r=alreef" style="text-decoration:underline">شاشة الأدوار</a> • <a href="login.html" style="text-decoration:underline">الدخول</a><br><a href="#" id="dfreset" style="text-decoration:underline">↺ إعادة ضبط البيانات</a></div>' : '🧪 نسخة تجريبية';
      const r = document.getElementById('dfreset');
      if (r) r.onclick = (e) => { e.preventDefault(); e.stopPropagation(); try { localStorage.removeItem('df_demo_db_v2'); localStorage.removeItem('df_demo_cookie'); } catch (x) {} location.href = 'index.html'; };
    };
    document.body.appendChild(bar);
  });
})();
