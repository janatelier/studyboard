// Shared helpers: API call, storage, small DOM utilities
(function () {
  const API = (window.APP_CONFIG || {}).API_URL;

  async function api(action, data) {
    if (!API || API.indexOf('PASTE_') === 0) throw new Error('Chưa cài API_URL trong config.js');
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action }, data || {}))
    });
    let out;
    try { out = await res.json(); } catch (e) { throw new Error('Máy chủ không phản hồi. Thử lại sau.'); }
    if (!out.ok) { const err = new Error(out.error || 'Có lỗi xảy ra.'); err.code = out.code; throw err; }
    return out;
  }

  // Prefix keeps this site's saved login separate from other class sites on the same GitHub account.
  const P = (window.APP_CONFIG || {}).STORE_PREFIX || '';
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(P + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(P + k); } catch (e) {} },
    sget(k) { try { return sessionStorage.getItem(P + k); } catch (e) { return null; } },
    sset(k, v) { try { sessionStorage.setItem(P + k, v); } catch (e) {} },
    sdel(k) { try { sessionStorage.removeItem(P + k); } catch (e) {} }
  };

  function el(tag, attrs, children) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    [].concat(children || []).forEach(c => { if (c == null || c === false) return; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  function toast(text) {
    const t = el('div', { class: 'toast', text: text, role: 'status' });
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  function setBusy(btn, busy, label) {
    if (!btn) return;
    if (busy) { btn.dataset.label = btn.textContent; btn.textContent = label || 'Đang xử lý…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }

  /** Static JSON shipped with the site (vocabulary, extra practice). */
  const jsonCache = {};
  async function loadJSON(path) {
    if (jsonCache[path]) return jsonCache[path];
    if (window.MOCK_JSON && window.MOCK_JSON[path]) return (jsonCache[path] = window.MOCK_JSON[path]);
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Không tải được ' + path);
    return (jsonCache[path] = await res.json());
  }

  /* Light mode by default; the moon / sun button switches and remembers the choice on this device. */
  const ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
    const b = document.getElementById('theme');
    if (b) { b.innerHTML = t === 'dark' ? ICON_SUN : ICON_MOON; b.title = t === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'; }
  }
  applyTheme(store.get('weset_theme') === 'dark' ? 'dark' : 'light');
  const themeBtn = document.getElementById('theme');
  if (themeBtn) themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    store.set('weset_theme', next); applyTheme(next);
  });

  window.App = { api, store, el, toast, setBusy, loadJSON };
})();
