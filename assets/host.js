// Teacher page: log in with the teacher code, open a room, run quiz / racing / sticky board / poll, show it on screen.
(function () {
  const { api, store, el, toast, setBusy } = window.App;
  const L = window.Live;
  const main = document.getElementById('main');
  let token = store.sget('htoken');
  let code = store.get('hroom');
  let sets = [], st = null, poll = null, mode = 'lobby', stageKey = '';
  let sel = { quizSet: store.get('quizSet') || '', raceSet: store.get('raceSet') || '' };

  const ICON = {
    lobby: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.6c2.6.2 4.5 2 5.2 4.9"/></svg>',
    quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
    race: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/></svg>',
    board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h16v11l-5 5H4z"/><path d="M15 20v-5h5"/></svg>',
    poll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>'
  };
  const MODE_NAME = { lobby: 'Phòng chờ', quiz: 'Quiz', race: 'Racing', board: 'Bảng note', poll: 'Bình chọn' };

  const call = (action, data) => api(action, Object.assign({ token: token, code: code }, data || {}));
  function authFail(e) { if (e && e.code === 'auth') { token = null; store.sdel('htoken'); if (poll) poll.stop(); login(e.message); return true; } return false; }
  async function act(btn, action, data, okMsg) {
    setBusy(btn, true);
    try { const r = await call(action, data); if (okMsg) toast(okMsg); if (poll) poll.force(); return r; }
    catch (e) { if (!authFail(e)) toast(e.message); return null; }
    finally { setBusy(btn, false); }
  }

  /* ---------------- login */
  function login(msgText) {
    if (poll) poll.stop();
    main.innerHTML = '';
    const pin = el('input', { class: 'input code-in', type: 'password', inputmode: 'numeric', maxlength: '4', placeholder: '••••', id: 'pin', autocomplete: 'off' });
    const msg = el('div', { class: 'msg err', hidden: !msgText, text: msgText || '' });
    const go = el('button', { class: 'btn wide', type: 'submit', text: 'Vào trang giáo viên' });
    const f = el('form', { class: 'card join' }, [el('div', { class: 'kicker', text: 'Giáo viên' }), el('h1', { text: 'STUDY BOARD' }), el('p', { class: 'muted', style: 'margin:-4px 0 12px', text: 'by Ms. Tran Nha Tran' }), msg, el('label', { class: 'f', for: 'pin', text: 'Mã giáo viên' }), pin, el('div', { style: 'margin-top:18px' }, [go])]);
    f.addEventListener('submit', async e => {
      e.preventDefault(); setBusy(go, true);
      try { const r = await api('host_login', { pin: pin.value }); token = r.token; store.sset('htoken', token); await openRoom(); }
      catch (err) { setBusy(go, false); msg.textContent = err.message; msg.hidden = false; }
    });
    main.appendChild(f); pin.focus();
  }

  async function openRoom(fresh) {
    try {
      const r = await call('host_room', { code: fresh ? '' : code });
      code = r.code; store.set('hroom', code);
    } catch (e) {
      if (authFail(e)) return;
      if (e.code === 'noroom') { const r = await call('host_room', { code: '' }); code = r.code; store.set('hroom', code); }
      else { toast(e.message); return; }
    }
    try { sets = (await call('host_sets')).sets || []; } catch (e) { if (authFail(e)) return; toast('Không tải được bộ câu hỏi: ' + e.message); }
    dashboard();
  }

  /* ---------------- join link + QR (new link id for every activity, like a game id) */
  // GitHub Pages may show this page as …/host or …/host.html: the student page is the folder itself
  const BASE = location.origin + location.pathname.replace(/[^/]*$/, '');
  const pin = () => (st && st.pin) || code; // the join code changes with every activity
  const joinUrl = () => BASE + '?room=' + pin() + (st && st.game ? '&g=' + st.game : '');
  const shortUrl = () => joinUrl().replace(/^https?:\/\//, '');
  function copyLink() {
    const u = joinUrl();
    const fallback = () => {
      const t = el('textarea', { style: 'position:fixed;opacity:0;top:0;left:0' }); t.value = u; document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      t.remove(); toast(ok ? 'Đã copy link vào phòng' : u);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(u).then(() => toast('Đã copy link vào phòng'), fallback);
    else fallback();
  }
  const copyBtn = () => { const b = el('button', { class: 'btn ghost small', type: 'button', text: 'Copy link' }); b.addEventListener('click', copyLink); return b; };
  const qr = px => el('div', { class: 'qr', html: window.QR ? window.QR.svg(joinUrl(), px) : '' });

  /* ---------------- dashboard */
  let side, stage, playersBox, codeBox;
  function drawCodeBox() {
    codeBox.innerHTML = '';
    codeBox.appendChild(el('div', { class: 'kicker', text: 'Mã phòng' }));
    codeBox.appendChild(el('div', { class: 'bigcode', style: 'font-size:52px', text: pin() }));
    codeBox.appendChild(qr(150));
    codeBox.appendChild(el('div', { class: 'hint linkline', text: shortUrl() }));
  }
  function dashboard() {
    main.innerHTML = '';
    stageKey = '';
    codeBox = el('div');
    drawCodeBox();
    const copy = el('button', { class: 'btn ghost small', type: 'button', text: 'Copy link' });
    copy.addEventListener('click', copyLink);
    const openL = el('button', { class: 'btn ghost small', type: 'button', text: 'Mở link' });
    openL.addEventListener('click', () => window.open(joinUrl(), '_blank'));
    const newRoom = el('button', { class: 'btn ghost small', type: 'button', text: 'Phòng mới' });
    newRoom.addEventListener('click', () => { if (confirmTwice(newRoom, 'Chắc chưa? Bấm lần nữa')) openRoom(true); });
    playersBox = el('div', { class: 'players' });
    const modes = el('div', { class: 'modes' }, Object.keys(MODE_NAME).map(m => {
      const b = el('button', { class: 'mode m-' + m, type: 'button', 'data-m': m, html: ICON[m] + '<span>' + MODE_NAME[m] + '</span>' });
      b.addEventListener('click', () => { mode = m; markModes(); drawSettings(); if (m === 'lobby') call('host_mode', { mode: 'lobby' }).then(() => poll.force()); });
      return b;
    }));
    side = el('div', { class: 'panel', style: 'display:grid;gap:14px' }, [
      el('div', { style: 'text-align:center' }, [codeBox, el('div', { class: 'row', style: 'justify-content:center;margin-top:8px' }, [copy, openL, newRoom])]),
      el('div', {}, [el('h3', { text: 'Hoạt động' }), modes]),
      el('div', { id: 'settings' }),
      el('div', {}, [el('h3', { text: 'Học viên' }), playersBox])
    ]);
    const full = el('button', { class: 'chip-top', type: 'button', text: 'Toàn màn hình' });
    full.addEventListener('click', () => { const s = stage; (s.requestFullscreen ? s.requestFullscreen() : Promise.reject()).catch(() => toast('Trình duyệt không hỗ trợ toàn màn hình.')); });
    stage = el('div', { class: 'stage', id: 'stage' });
    main.appendChild(el('div', { class: 'host-grid' }, [side, el('div', {}, [el('div', { class: 'row', style: 'justify-content:flex-end;margin-bottom:8px' }, [full]), stage])]));
    if (poll) poll.stop();
    poll = L.poller(rev => call('host_state', { rev: rev }), onState, e => { if (authFail(e)) return false; if (e.code === 'noroom') { openRoom(true); return false; } }, 1200);
  }
  function confirmTwice(btn, text) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = text;
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = old; }, 3000);
    return false;
  }
  function markModes() { document.querySelectorAll('.mode').forEach(b => b.classList.toggle('on', b.dataset.m === mode)); }

  let lastGame = '', serverMode = '';
  function onState(s) {
    const first = !st; st = s;
    if (s.game !== lastGame) { lastGame = s.game; drawCodeBox(); stageKey = ''; }
    // Follow the server only when its mode actually changes (the teacher may be browsing another mode's settings).
    if (first) { mode = s.mode; markModes(); drawSettings(); }
    else if (s.mode !== serverMode && s.mode !== mode) { mode = s.mode; markModes(); drawSettings(); }
    serverMode = s.mode;
    // players
    playersBox.innerHTML = '';
    if (!s.players.length) playersBox.appendChild(el('span', { class: 'hint', text: 'Chưa có ai. Chiếu mã phòng cho cả lớp nhé.' }));
    s.players.forEach(p => {
      const x = el('button', { type: 'button', text: '×', title: 'Mời ra khỏi phòng' });
      x.addEventListener('click', () => { if (confirmTwice(x, '?')) call('host_kick', { pid: p.pid }).then(() => poll.force()); });
      playersBox.appendChild(el('span', { class: 'pchip' }, [el('span', { class: 'dot', style: 'background:' + L.COLORS[p.color % 8], text: L.initial(p.name) }), p.name, x]));
    });
    drawStage(s);
  }

  /* ---------------- settings per mode */
  // search without Vietnamese accents: "on buoi 5" finds "Ôn Buổi 5–8"
  const fold = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[–—-]/g, ' ');
  function setPicker(key) {
    const search = el('input', { class: 'input', placeholder: 'Tìm: fod, frs, buổi 5, grammar, từ vựng…', style: 'font-size:15px;padding:8px 12px' });
    const list = el('div', { class: 'setlist' });
    function draw() {
      list.innerHTML = '';
      const q = fold(search.value);
      const found = sets.filter(s => !q || q.split(/\s+/).every(w => fold(s.title + ' ' + s.id).indexOf(w) !== -1));
      if (!sets.length) list.appendChild(el('p', { class: 'hint', style: 'padding:8px', text: 'Chưa có bộ câu hỏi nào. Vào Apps Script, chọn hàm loadSeeds rồi bấm Run để nạp 62 bộ có sẵn, sau đó tải lại trang này.' }));
      else if (!found.length) list.appendChild(el('p', { class: 'hint', style: 'padding:8px', text: 'Không có bộ nào khớp. Thử gõ: fod, frs, buoi 5, grammar, tu vung…' }));
      found.forEach(s => {
        const it = el('div', { class: 'setitem' + (sel[key] === s.id ? ' on' : '') }, [el('span', { text: s.title }), el('em', { text: s.count + ' câu' })]);
        it.addEventListener('click', () => { sel[key] = s.id; store.set(key, s.id); draw(); });
        const ed = el('button', { class: 'btn ghost small', type: 'button', text: 'Sửa', style: 'padding:2px 8px;font-size:12px' });
        ed.addEventListener('click', e => { e.stopPropagation(); editor(s.id); });
        it.appendChild(ed);
        list.appendChild(it);
      });
    }
    search.addEventListener('input', draw); draw();
    const add = el('button', { class: 'btn sun small', type: 'button', text: '+ Bộ câu hỏi mới' });
    add.addEventListener('click', () => editor(null));
    return el('div', {}, [search, list, el('div', { style: 'margin-top:8px' }, [add])]);
  }

  function drawSettings() {
    const box = document.getElementById('settings'); box.innerHTML = '';
    if (mode === 'lobby') { box.appendChild(el('p', { class: 'hint', text: 'Màn hình chiếu đang hiện mã phòng để cả lớp vào.' })); return; }
    if (mode === 'quiz') {
      const limit = el('select', { class: 'input', style: 'font-size:15px;padding:8px' }, [10, 15, 20, 30, 45, 60].map(n => el('option', { value: n, text: n + ' giây / câu', selected: n === 20 })));
      const shuf = el('input', { type: 'checkbox', id: 'shuf', checked: true });
      const count = el('select', { class: 'input', style: 'font-size:15px;padding:8px' }, [[0, 'Tất cả câu trong bộ'], [10, '10 câu'], [15, '15 câu'], [20, '20 câu'], [25, '25 câu'], [30, '30 câu']].map(([v, t]) => el('option', { value: v, text: t, selected: v === 20 })));
      const load = el('button', { class: 'btn small', type: 'button', text: 'Mở quiz' });
      load.addEventListener('click', () => { if (!sel.quizSet) return toast('Chọn một bộ câu hỏi trước.'); act(load, 'host_quiz', { op: 'load', setId: sel.quizSet, limit: limit.value, shuffle: shuf.checked, count: count.value }); });
      box.appendChild(el('div', {}, [el('h3', { text: 'Quiz thi đua' }), setPicker('quizSet'), el('div', { class: 'row', style: 'margin-top:10px' }, [limit, count]), el('label', { class: 'hint', style: 'display:flex;gap:6px;align-items:center;margin:8px 0' }, [shuf, 'Xáo trộn thứ tự câu hỏi']), load]));
    }
    if (mode === 'race') {
      const target = el('input', { class: 'input', type: 'number', min: '3', max: '40', value: '10', style: 'font-size:15px;padding:8px' });
      const mins = el('select', { class: 'input', style: 'font-size:15px;padding:8px' }, [[0, 'Không giới hạn thời gian'], [3, '3 phút'], [5, '5 phút'], [8, '8 phút'], [10, '10 phút']].map(([v, t]) => el('option', { value: v, text: t })));
      const load = el('button', { class: 'btn sky small', type: 'button', text: 'Mở đường đua' });
      load.addEventListener('click', () => { if (!sel.raceSet) return toast('Chọn một bộ câu hỏi trước.'); act(load, 'host_race', { op: 'load', setId: sel.raceSet, target: target.value, minutes: mins.value }); });
      box.appendChild(el('div', {}, [el('h3', { text: 'Racing' }), el('p', { class: 'hint', text: 'Mỗi bạn tự trả lời theo tốc độ riêng. Đúng 1 câu tiến 1 chặng, ai đủ số câu đúng trước thì về đích.' }), setPicker('raceSet'),
        el('label', { class: 'f', text: 'Số câu đúng để về đích' }), target, el('label', { class: 'f', text: 'Thời gian' }), mins, el('div', { style: 'margin-top:10px' }, [load])]));
    }
    if (mode === 'board') {
      const pr = el('textarea', { class: 'input', rows: '2', placeholder: 'Ví dụ: What did you do last weekend?' });
      pr.value = st && st.board ? st.board.prompt : '';
      const anon = el('input', { type: 'checkbox', checked: !!(st && st.board && st.board.anon) });
      const go = el('button', { class: 'btn mint small', type: 'button', text: 'Mở bảng' });
      go.addEventListener('click', () => act(go, 'host_board', { op: 'new', prompt: pr.value, anon: anon.checked }));
      const upd = el('button', { class: 'btn ghost small', type: 'button', text: 'Đổi câu hỏi' });
      upd.addEventListener('click', () => act(upd, 'host_board', { prompt: pr.value, anon: anon.checked }));
      const clear = el('button', { class: 'btn ghost small', type: 'button', text: 'Xoá hết note' });
      clear.addEventListener('click', () => { if (confirmTwice(clear, 'Bấm lần nữa để xoá')) act(clear, 'host_board', { op: 'clear' }); });
      const save = el('button', { class: 'btn ghost small', type: 'button', text: 'Lưu vào Sheet' });
      save.addEventListener('click', () => act(save, 'host_board', { op: 'export' }, 'Đã lưu bảng vào Google Sheet (tab Boards)'));
      box.appendChild(el('div', {}, [el('h3', { text: 'Bảng note chung' }), el('label', { class: 'f', text: 'Câu hỏi / chủ đề' }), pr,
        el('label', { class: 'hint', style: 'display:flex;gap:6px;align-items:center;margin:8px 0' }, [anon, 'Ẩn tên học viên']), el('div', { class: 'row' }, [go, upd, clear, save])]));
    }
    if (mode === 'poll') {
      const q = el('input', { class: 'input', placeholder: 'Câu hỏi', style: 'font-size:15px;padding:8px 12px;text-align:left' });
      const type = el('select', { class: 'input', style: 'font-size:15px;padding:8px' }, [el('option', { value: 'choice', text: 'Chọn đáp án (biểu đồ)' }), el('option', { value: 'words', text: 'Word cloud (gõ 1 từ)' })]);
      const opts = el('textarea', { class: 'input', rows: '4', placeholder: 'Mỗi dòng 1 lựa chọn (2–6 dòng)' });
      type.addEventListener('change', () => { opts.hidden = type.value === 'words'; });
      const go = el('button', { class: 'btn grape small', type: 'button', text: 'Bắt đầu bình chọn' });
      go.addEventListener('click', () => act(go, 'host_poll', { op: 'new', q: q.value, type: type.value, options: opts.value.split('\n') }));
      const show = el('button', { class: 'btn ghost small', type: 'button', text: 'Hiện / ẩn kết quả cho học viên' });
      show.addEventListener('click', () => act(show, 'host_poll', { op: 'show', show: !(st && st.poll && st.poll.show) }));
      box.appendChild(el('div', {}, [el('h3', { text: 'Bình chọn nhanh' }), q, el('div', { style: 'margin-top:8px' }, [type]), el('div', { style: 'margin-top:8px' }, [opts]), el('div', { class: 'row', style: 'margin-top:10px' }, [go, show])]));
    }
  }

  /* ---------------- question set editor */
  function toText(qs) { return qs.map(q => [q.q].concat(q.options.map((o, i) => (i === q.answer ? '*' : '') + o)).join('\n')).join('\n\n'); }
  function fromText(t) {
    return t.split(/\n\s*\n/).map(b => b.split('\n').map(x => x.trim()).filter(Boolean)).filter(b => b.length >= 3).map(b => {
      const opts = b.slice(1, 5); const ans = Math.max(0, opts.findIndex(o => o.startsWith('*')));
      return { q: b[0], options: opts.map(o => o.replace(/^\*\s*/, '')), answer: ans };
    });
  }
  async function editor(id) {
    let set = { title: '', questions: [] };
    if (id) { try { set = (await call('host_set_get', { id })).set; } catch (e) { return toast(e.message); } }
    const title = el('input', { class: 'input', placeholder: 'Tên bộ câu hỏi', value: set.title, style: 'text-align:left' });
    const txt = el('textarea', { class: 'input', rows: '16', placeholder: 'Câu hỏi 1\n*Đáp án đúng\nĐáp án sai\nĐáp án sai\n\nCâu hỏi 2\n…' });
    txt.value = toText(set.questions);
    const info = el('div', { class: 'hint' });
    const save = el('button', { class: 'btn', type: 'button', text: 'Lưu' });
    const upd = () => { const n = fromText(txt.value).length; info.textContent = n + ' câu hợp lệ' + (n < 20 ? ' – cần ít nhất 20 câu' : ''); info.style.color = n < 20 ? 'var(--bad)' : 'var(--ok)'; save.disabled = n < 20; };
    txt.addEventListener('input', upd);
    upd();
    const cancel = el('button', { class: 'btn ghost', type: 'button', text: 'Đóng' });
    const del = id ? el('button', { class: 'btn ghost', type: 'button', text: 'Xoá bộ này' }) : null;
    const overlay = el('div', { style: 'position:fixed;inset:0;background:rgba(27,23,48,.45);z-index:50;display:grid;place-items:center;padding:16px' }, [
      el('div', { class: 'card', style: 'width:min(720px,100%);max-height:92vh;overflow:auto;text-align:left' }, [
        el('h2', { text: id ? 'Sửa bộ câu hỏi' : 'Bộ câu hỏi mới' }),
        el('p', { class: 'hint', text: 'Mỗi câu: dòng đầu là câu hỏi, các dòng sau là 2–4 đáp án, thêm dấu * trước đáp án đúng. Để 1 dòng trống giữa các câu. Mỗi bộ cần ít nhất 20 câu.' }),
        title, el('div', { style: 'margin-top:10px' }, [txt]), info,
        el('div', { class: 'row', style: 'margin-top:12px;justify-content:flex-end' }, [del, cancel, save])
      ])
    ]);
    cancel.addEventListener('click', () => overlay.remove());
    save.addEventListener('click', async () => {
      const r = await act(save, 'host_set_save', { id: id, title: title.value, questions: fromText(txt.value) }, 'Đã lưu bộ câu hỏi');
      if (r) { sets = (await call('host_sets')).sets; overlay.remove(); drawSettings(); }
    });
    if (del) del.addEventListener('click', async () => {
      if (!confirmTwice(del, 'Bấm lần nữa để xoá')) return;
      if (await act(del, 'host_set_delete', { id: id }, 'Đã xoá')) { sets = (await call('host_sets')).sets; overlay.remove(); drawSettings(); }
    });
    document.body.appendChild(overlay); title.focus();
  }

  /* ---------------- the projected stage */
  function drawStage(s) {
    let key = s.mode;
    if (s.quiz) key += ':' + s.quiz.phase + ':' + s.quiz.index;
    if (s.race) key += ':' + s.race.phase;
    if ((s.quiz && s.quiz.phase === 'lobby') || (s.race && s.race.phase === 'lobby' && s.mode === 'race')) key += ':' + s.count; // show new joiners
    const rebuild = key !== stageKey; stageKey = key;
    if (s.mode === 'quiz' && s.quiz) return stageQuiz(s, rebuild);
    if (s.mode === 'race' && s.race) return stageRace(s, rebuild);
    if (s.mode === 'board') return stageBoard(s, rebuild);
    if (s.mode === 'poll' && s.poll) return stagePoll(s, rebuild);
    return stageLobby(s);
  }
  function joinBanner(s) {
    return el('div', { class: 'joinbar' }, [qr(92), el('div', { style: 'text-align:left' }, [
      el('div', { class: 'linkline', text: shortUrl() }),
      el('div', { class: 'row', style: 'margin-top:6px' }, [el('span', { class: 'pill', style: 'font-size:20px', text: 'Mã ' + pin() }), el('span', { class: 'pill', text: s.count + ' bạn' }), copyBtn()])])]);
  }
  /** Big join card: QR + link + room code, shown before each activity starts. */
  function joinCard(title, sub) {
    return el('div', { class: 'joincard' }, [qr(260), el('div', { style: 'text-align:left' }, [
      title ? el('div', { class: 'kicker', text: title }) : null,
      sub ? el('h1', { style: 'font-size:34px;margin-bottom:6px', text: sub }) : null,
      el('div', { class: 'muted', text: 'Quét mã QR hoặc mở link:' }),
      el('div', { class: 'linkline big', text: shortUrl() }),
      el('div', { style: 'margin-top:8px' }, [copyBtn()]),
      el('div', { class: 'muted', style: 'margin-top:10px', text: 'Hoặc vào trang và nhập mã phòng' }),
      el('div', { class: 'bigcode' }, pin())])]);
  }
  function stageLobby(s) {
    stage.innerHTML = '';
    stage.appendChild(joinCard('Vào phòng', ''));
    stage.appendChild(el('div', { class: 'players', style: 'margin-top:18px' }, s.players.map(p => el('span', { class: 'pchip', style: 'font-size:20px' }, [el('span', { class: 'dot', style: 'width:34px;height:34px;background:' + L.COLORS[p.color % 8], text: L.initial(p.name) }), p.name]))));
  }

  function stageQuiz(s, rebuild) {
    const z = s.quiz;
    if (!rebuild && z.phase === 'question') { const a = stage.querySelector('.answered'); if (a) a.textContent = z.answeredCount + ' / ' + s.count + ' bạn đã trả lời'; return; }
    if (!rebuild && z.phase !== 'end' && z.phase !== 'reveal') return;
    stage.innerHTML = '';
    stage.appendChild(joinBanner(s));
    const ctr = el('div', { class: 'controls' });
    const btn = (text, cls, op) => { const b = el('button', { class: 'btn ' + cls, type: 'button', text }); b.addEventListener('click', () => act(b, 'host_quiz', { op })); ctr.appendChild(b); return b; };
    if (z.phase === 'lobby') {
      stage.innerHTML = '';
      stage.appendChild(joinCard('Quiz · ' + z.total + ' câu · ' + z.limit + ' giây mỗi câu', z.title));
      stage.appendChild(el('p', { class: 'answered', text: s.count + ' bạn đã vào' }));
      stage.appendChild(el('div', { class: 'players' }, s.players.map(p => el('span', { class: 'pchip' }, [el('span', { class: 'dot', style: 'background:' + L.COLORS[p.color % 8], text: L.initial(p.name) }), p.name]))));
      btn('Bắt đầu', 'mint', 'start');
    } else if (z.phase === 'question') {
      const timer = el('div', { class: 'timer' });
      stage.appendChild(el('div', { class: 'qhead' }, [el('span', { class: 'pill', text: 'Câu ' + (z.index + 1) + '/' + z.total }), timer, el('span', { class: 'answered', text: z.answeredCount + ' / ' + s.count + ' bạn đã trả lời' })]));
      stage.appendChild(el('div', { class: 'qtext', text: z.q }));
      stage.appendChild(L.tiles(z.options, z.order, null, { disabled: true }));
      L.countdown(timer, () => z.deadline, poll.now, () => setTimeout(() => poll.force(), 700));
      btn('Hiện đáp án', 'sun', 'reveal');
    } else if (z.phase === 'reveal') {
      stage.appendChild(el('div', { class: 'qhead' }, [el('span', { class: 'pill', text: 'Câu ' + (z.index + 1) + '/' + z.total }), el('span'), el('span')]));
      stage.appendChild(el('div', { class: 'qtext', text: z.q }));
      stage.appendChild(L.tiles(z.options, z.order, null, { disabled: true, counts: z.counts, answer: z.answer }));
      stage.appendChild(el('h3', { style: 'margin-top:22px', text: 'Bảng xếp hạng' }));
      stage.appendChild(L.leaderboard((s.top || []).slice(0, 5)));
      if (z.index + 1 < z.total) btn('Câu tiếp theo', 'mint', 'next'); else btn('Xem kết quả', 'grape', 'end');
      btn('Kết thúc sớm', 'ghost', 'end');
    } else if (z.phase === 'end') {
      stage.appendChild(el('div', { class: 'kicker', style: 'margin-top:10px', text: 'Kết quả' }));
      stage.appendChild(el('h1', { text: z.title }));
      stage.appendChild(L.podium((s.top || []).slice(0, 3).map(p => p.name)));
      stage.appendChild(L.leaderboard(s.top || []));
      stage.appendChild(el('p', { class: 'hint', text: 'Điểm đã được lưu vào Google Sheet (tab Results).' }));
      L.confetti();
    }
    stage.appendChild(ctr);
  }

  function stageRace(s, rebuild) {
    const r = s.race;
    if (rebuild) {
      stage.innerHTML = '';
      if (r.phase === 'lobby') stage.appendChild(joinCard('Racing', r.title));
      else { stage.appendChild(joinBanner(s)); stage.appendChild(el('div', { class: 'kicker', style: 'margin-top:10px', text: 'Racing' })); stage.appendChild(el('h1', { style: 'font-size:36px', text: r.title })); }
      stage.appendChild(el('p', { class: 'muted', id: 'raceinfo' }));
      stage.appendChild(el('div', { id: 'podium' }));
      stage.appendChild(el('div', { id: 'trackbox', style: 'margin-top:12px' }));
      const ctr = el('div', { class: 'controls' });
      if (r.phase === 'lobby' || r.phase === 'end') { const b = el('button', { class: 'btn mint', type: 'button', text: r.phase === 'end' ? 'Đua lại' : 'Xuất phát!' }); b.addEventListener('click', () => act(b, 'host_race', { op: 'start' })); ctr.appendChild(b); }
      if (r.phase === 'run') { const b = el('button', { class: 'btn ghost', type: 'button', text: 'Dừng cuộc đua' }); b.addEventListener('click', () => act(b, 'host_race', { op: 'stop' })); ctr.appendChild(b); }
      stage.appendChild(ctr);
      if (r.phase === 'end') L.confetti();
    }
    const info = stage.querySelector('#raceinfo');
    info.textContent = 'Về đích khi đúng ' + r.target + ' câu' + (r.phase === 'run' && r.endsAt ? ' · còn ' + Math.max(0, Math.ceil((r.endsAt - poll.now()) / 60000)) + ' phút' : '') + (r.phase === 'lobby' ? ' · bấm Xuất phát khi cả lớp đã vào' : '');
    const pod = stage.querySelector('#podium'); pod.innerHTML = '';
    if (r.finishers.length) pod.appendChild(L.podium(r.finishers.slice(0, 3)));
    const tb = stage.querySelector('#trackbox'); tb.innerHTML = '';
    const cars = r.cars.length ? r.cars : s.players.map(p => ({ name: p.name, pos: 0, color: p.color }));
    if (cars.length) tb.appendChild(L.track(cars, r.target, null, 40));
  }

  function stageBoard(s, rebuild) {
    stage.innerHTML = '';
    stage.appendChild(joinBanner(s));
    stage.appendChild(el('div', { class: 'prompt', style: 'margin-top:14px', text: s.board.prompt || 'Nhập câu hỏi ở khung bên trái rồi bấm Mở bảng.' }));
    stage.appendChild(el('p', { class: 'muted', text: s.board.notes.length + ' note' }));
    stage.appendChild(L.notes(s.board.notes.slice().reverse(), { all: true, onDelete: n => call('host_note_delete', { id: n.id }).then(() => poll.force()).catch(e => toast(e.message)) }));
  }

  function stagePoll(s) {
    const p = s.poll;
    stage.innerHTML = '';
    stage.appendChild(joinBanner(s));
    stage.appendChild(el('div', { class: 'kicker', style: 'margin-top:14px', text: p.type === 'words' ? 'Word cloud' : 'Bình chọn' }));
    stage.appendChild(el('div', { class: 'prompt', text: p.q }));
    stage.appendChild(el('p', { class: 'answered', text: p.total + ' / ' + s.count + ' bạn đã trả lời' + (p.show ? ' · học viên đang thấy kết quả' : '') }));
    stage.appendChild(p.type === 'choice' ? L.bars(p.options, p.results || []) : L.cloud(p.results || []));
  }

  if (token) openRoom(); else login();
})();
