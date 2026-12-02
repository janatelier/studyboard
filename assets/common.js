// Shared drawing helpers for the student and teacher pages.
(function () {
  const { el } = window.App;
  const COLORS = ['#FF6F59', '#4D8DFF', '#19C3A6', '#9B6BFF', '#FF9F1C', '#FF7EB6', '#2BB0D6', '#8CD13B'];
  const NOTE = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5'];
  const SHAPES = [
    '<svg class="shape" viewBox="0 0 20 20"><polygon points="10,1 19,18 1,18" fill="#fff"/></svg>',
    '<svg class="shape" viewBox="0 0 20 20"><rect x="2" y="2" width="16" height="16" rx="3" fill="#fff"/></svg>',
    '<svg class="shape" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5" fill="#fff"/></svg>',
    '<svg class="shape" viewBox="0 0 20 20"><polygon points="10,1 19,10 10,19 1,10" fill="#fff"/></svg>'
  ];
  const HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.5 1.1 4.2 2.3.7-1.2 2.1-2.3 4.2-2.3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>';
  const FLAG = '<svg class="flag" viewBox="0 0 34 34"><rect x="5" y="3" width="3" height="29" rx="1.5" fill="#857C99"/><g><rect x="8" y="4" width="22" height="15" fill="#fff" stroke="#2B2340" stroke-width="1.2"/>' +
    [0, 1, 2, 3].map(r => [0, 1, 2, 3, 4, 5].map(c => ((r + c) % 2 ? '' : `<rect x="${8 + c * 3.67}" y="${4 + r * 3.75}" width="3.67" height="3.75" fill="#2B2340"/>`)).join('')).join('') + '</g></svg>';

  function car(color) {
    return `<svg viewBox="0 0 64 34" aria-hidden="true"><path d="M6 22c0-4 2-6 6-7l8-7c2-2 4-3 7-3h12c3 0 5 1 7 3l6 6c5 1 8 3 8 8v3c0 2-1 3-3 3H9c-2 0-3-1-3-3z" fill="${color}"/>` +
      `<path d="M23 9h8v6H17zM34 9h6c2 0 3 1 4 2l3 4H34z" fill="#fff" opacity=".85"/>` +
      `<circle cx="18" cy="27" r="5.5" fill="#2B2340"/><circle cx="18" cy="27" r="2.2" fill="#fff"/><circle cx="48" cy="27" r="5.5" fill="#2B2340"/><circle cx="48" cy="27" r="2.2" fill="#fff"/>` +
      `<rect x="56" y="17" width="5" height="3" rx="1.5" fill="#FFE27A"/></svg>`;
  }
  const initial = n => (String(n || '?').trim()[0] || '?').toUpperCase();

  function avatar(name, color, big) {
    return el('span', { class: (big ? 'avatar ' : 'pchip-dot dot ') + 'c' + (color % 8), text: initial(name), style: big ? null : 'background:' + COLORS[color % 8] });
  }

  function leaderboard(list, opts) {
    opts = opts || {};
    return el('div', { class: 'board-list' }, list.map((p, i) => {
      const row = el('div', { class: 'lb', style: 'animation-delay:' + i * 60 + 'ms' + (opts.me === p.name ? ';border-color:var(--coral)' : '') }, [
        el('span', { class: 'rk', text: String(i + 1) }),
        el('span', { class: 'dot pchip-dot', style: 'width:30px;height:30px;border-radius:10px;display:grid;place-items:center;color:#fff;background:' + COLORS[(p.color || 0) % 8], text: initial(p.name) }),
        el('span', { class: 'nm', text: p.name }),
        el('span', { class: 'sc', text: (opts.unit === 'pos' ? p.pos : (p.score || 0).toLocaleString('vi-VN')) })
      ]);
      return row;
    }));
  }

  function podium(names) {
    const [a, b, c] = names;
    return el('div', { class: 'podium' }, [
      b ? el('div', { class: 'step p2' }, [el('b', { text: '2' }), b]) : el('div', { class: 'step', style: 'visibility:hidden' }),
      a ? el('div', { class: 'step p1' }, [el('b', { text: '1' }), a]) : null,
      c ? el('div', { class: 'step p3' }, [el('b', { text: '3' }), c]) : el('div', { class: 'step', style: 'visibility:hidden' })
    ]);
  }

  function track(cars, target, myName, max) {
    const list = cars.slice(0, max || 40);
    return el('div', { class: 'track' }, list.map(c => {
      const pct = Math.min(1, (c.pos || 0) / target);
      const lane = el('div', { class: 'lane' }, [el('span', { class: 'nm', text: c.name }), el('div', { class: 'road' }), el('span', { html: FLAG })]);
      const k = el('div', { class: 'car' + (c.name === myName ? ' me' : ''), html: car(COLORS[(c.color || 0) % 8]), style: 'left:' + (pct * 100) + '%' });
      lane.querySelector('.road').appendChild(k);
      return lane;
    }));
  }

  function tiles(options, order, onPick, opts) {
    opts = opts || {};
    const wrap = el('div', { class: 'tiles' });
    (order || options.map((o, i) => i)).forEach((idx, pos) => {
      const t = el('button', { class: 'tile t' + (pos % 4), type: 'button', 'data-i': idx, html: SHAPES[pos % 4] });
      t.appendChild(document.createTextNode(options[idx]));
      if (opts.counts) t.appendChild(el('span', { class: 'count', text: String(opts.counts[idx] || 0) }));
      if (opts.answer != null) { if (idx === opts.answer) t.classList.add('right'); else t.classList.add('dim'); }
      if (opts.picked != null && idx === opts.picked) t.classList.add('picked');
      if (onPick) t.addEventListener('click', () => onPick(idx, t)); else t.disabled = !!opts.disabled;
      wrap.appendChild(t);
    });
    return wrap;
  }

  function notes(list, opts) {
    opts = opts || {};
    const wrap = el('div', { class: 'notes' });
    list.forEach((n, i) => {
      const like = el('button', { class: 'like' + (n.liked ? ' on' : ''), type: 'button', html: HEART + '<span>' + (n.likes || 0) + '</span>', 'aria-label': 'Thích' });
      if (opts.onLike) like.addEventListener('click', () => opts.onLike(n)); else like.disabled = true;
      const box = el('div', { class: 'note ' + NOTE[(n.color || 0) % 6], style: 'animation-delay:' + Math.min(i * 30, 400) + 'ms' }, [
        el('div', { text: n.text }),
        el('div', { class: 'by' }, [el('span', { text: n.name || '' }), like])
      ]);
      if (opts.onDelete && (opts.all || n.mine)) {
        const x = el('button', { class: 'x', type: 'button', text: '×', 'aria-label': 'Xoá' });
        x.addEventListener('click', () => opts.onDelete(n));
        box.appendChild(x);
      }
      wrap.appendChild(box);
    });
    return wrap;
  }

  function bars(options, counts) {
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    return el('div', { class: 'bars' }, options.map((o, i) => {
      const b = el('div', { class: 'bar' }, [el('i', { style: 'width:0;background:' + COLORS[i % 8] }), el('span', { text: o }), el('b', { text: String(counts[i] || 0) })]);
      requestAnimationFrame(() => requestAnimationFrame(() => { b.querySelector('i').style.width = Math.round((counts[i] || 0) / total * 100) + '%'; }));
      return b;
    }));
  }

  function cloud(words) {
    const max = Math.max(1, ...words.map(w => w.n));
    return el('div', { class: 'cloud' }, words.length ? words.map((w, i) => el('span', {
      text: w.w, style: `font-size:${Math.round(18 + 42 * (w.n / max))}px;color:${COLORS[i % 8]};animation-delay:${Math.min(i * 40, 600)}ms`
    })) : [el('span', { class: 'muted', style: 'font-size:18px', text: 'Chưa có câu trả lời.' })]);
  }

  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = el('canvas', { id: 'confetti' }); document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); const W = cv.width = innerWidth, H = cv.height = innerHeight;
    const ps = Array.from({ length: 160 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * .5, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, r: 4 + Math.random() * 5, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: COLORS[Math.floor(Math.random() * 8)] }));
    let t = 0;
    (function frame() {
      ctx.clearRect(0, 0, W, H);
      ps.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .04; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); });
      if (++t < 220) requestAnimationFrame(frame); else cv.remove();
    })();
  }

  /** Polls a state function; calls onState only when the room changed. Server clock offset kept for timers. */
  function poller(fetchFn, onState, onError, ms) {
    let rev = 0, stop = false, timer = null, offset = 0;
    async function tick() {
      if (stop) return;
      try {
        const r = await fetchFn(rev);
        if (r.now) offset = r.now - Date.now();
        if (!r.same && r.state) { rev = r.state.rev; onState(r.state); }
      } catch (e) { if (onError && onError(e) === false) return; }
      if (!stop) timer = setTimeout(tick, document.hidden ? ms * 3 : ms);
    }
    tick();
    return { stop() { stop = true; clearTimeout(timer); }, now: () => Date.now() + offset, force() { rev = 0; clearTimeout(timer); tick(); } };
  }

  function countdown(node, deadlineFn, nowFn, onZero) {
    let fired = false;
    const id = setInterval(() => {
      if (!document.body.contains(node)) return clearInterval(id);
      const s = Math.max(0, Math.ceil((deadlineFn() - nowFn()) / 1000));
      node.textContent = String(s); node.classList.toggle('low', s <= 5);
      if (s === 0 && !fired) { fired = true; if (onZero) onZero(); }
    }, 200);
  }

  window.Live = { COLORS, car, avatar, leaderboard, podium, track, tiles, notes, bars, cloud, confetti, poller, countdown, initial, HEART };
})();
