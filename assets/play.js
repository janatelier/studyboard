// Student page: join with room code + name, then follow whatever the teacher is running.
(function () {
  const { api, store, el, toast, setBusy } = window.App;
  const L = window.Live;
  const main = document.getElementById('main');
  const POLL = (window.APP_CONFIG || {}).POLL_MS || 1500;
  let me = store.get('me'); // {code, pid, name}
  // Opened from a QR / link for another room: start fresh with that room code.
  const urlRoom = new URLSearchParams(location.search).get('room');
  // Opened from a QR / link with another code: rejoin quietly (same player if it is the same room, new player otherwise).
  let rejoin = null;
  if (me && urlRoom && urlRoom !== me.pin && urlRoom !== me.code) { rejoin = me; me = null; store.del('me'); }
  let poll = null, view = null, viewKey = '', last = null;

  function header() {
    const who = document.getElementById('who');
    who.innerHTML = '';
    if (me) { who.appendChild(el('span', { class: 'pill' }, ['Phòng ' + (me.pin || me.code) + ' · ' + me.name])); }
    document.getElementById('leave').hidden = !me;
  }
  document.getElementById('leave').addEventListener('click', () => { if (poll) poll.stop(); me = null; store.del('me'); header(); showJoin(); });

  /* ---------------- join */
  function showJoin(msgText) {
    if (poll) poll.stop();
    view = null; viewKey = '';
    main.innerHTML = '';
    const params = new URLSearchParams(location.search);
    const code = el('input', { class: 'input code-in', id: 'code', inputmode: 'numeric', maxlength: '4', placeholder: '0000', autocomplete: 'off', value: params.get('room') || (store.get('lastCode') || '') });
    const name = el('input', { class: 'input', id: 'name', maxlength: '24', placeholder: 'Tên của bạn', autocomplete: 'nickname', value: store.get('lastName') || '' });
    const msg = el('div', { class: 'msg err', hidden: !msgText, text: msgText || '' });
    const go = el('button', { class: 'btn wide', type: 'submit', text: 'Vào phòng' });
    code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 4); });
    const form = el('form', { class: 'card join' }, [
      el('div', { class: 'kicker', text: 'STUDY BOARD' }), el('div', { style: 'font-weight:800;color:var(--coral);font-size:14px;margin:-2px 0 6px', text: 'by Ms. Tran Nha Tran' }), el('h1', { text: 'Vào lớp chơi nào!' }),
      el('p', { class: 'muted', text: 'Nhập mã phòng giáo viên đưa và tên của bạn.' }), msg,
      el('label', { class: 'f', for: 'code', text: 'Mã phòng' }), code,
      el('label', { class: 'f', for: 'name', text: 'Tên' }), name,
      el('div', { style: 'margin-top:18px' }, [go])
    ]);
    form.addEventListener('submit', async e => {
      e.preventDefault(); msg.hidden = true;
      if (!/^\d{4}$/.test(code.value)) { msg.textContent = 'Mã phòng gồm 4 chữ số.'; msg.hidden = false; return; }
      if (!name.value.trim()) { msg.textContent = 'Hãy nhập tên của bạn.'; msg.hidden = false; return; }
      setBusy(go, true, 'Đang vào…');
      try {
        const r = await api('join', { code: code.value, name: name.value, pid: prevPid(name.value) });
        me = { code: r.room, pin: r.pin, pid: r.pid, name: r.name };
        store.set('me', me); store.set('lastCode', code.value); store.set('lastName', r.name);
        header(); start();
      } catch (err) { setBusy(go, false); msg.textContent = err.message; msg.hidden = false; }
    });
    main.appendChild(form);
    (code.value ? name : code).focus();
  }

  /* ---------------- live loop */
  function start() {
    main.innerHTML = '';
    main.appendChild(waiting('Đang kết nối…'));
    poll = L.poller(rev => api('state', { code: me.code, pid: me.pid, rev: rev }), render, e => {
      if (e.code === 'nojoin' || e.code === 'noroom') { me = null; store.del('me'); header(); showJoin(e.message); return false; }
    }, POLL);
  }

  function waiting(text, sub) {
    return el('div', { class: 'card wait' }, [
      me ? L.avatar(me.name, (last && last.me ? last.me.color : 0), true) : null,
      el('h2', { style: 'margin-top:12px', text: text }),
      sub ? el('p', { class: 'muted', text: sub }) : null,
      el('div', { class: 'dots', style: 'margin-top:14px' }, [el('span'), el('span'), el('span')])
    ]);
  }

  function render(st) {
    if (me && st.pin && st.pin !== me.pin) { me.pin = st.pin; store.set('me', me); header(); }
    last = st;
    let key = st.mode;
    if (st.mode === 'quiz' && st.quiz) key += ':' + st.quiz.phase + ':' + st.quiz.index + ':' + (st.quiz.mine ? 'a' : '');
    if (st.mode === 'race' && st.race) key += ':' + st.race.phase;
    if (st.mode === 'poll' && st.poll) key += ':' + st.poll.q + ':' + st.poll.type + ':' + (st.poll.mine != null ? 'v' : '') + ':' + st.poll.show;
    if (key !== viewKey) {
      viewKey = key; main.innerHTML = '';
      view = build(st);
      if (view && view.node) main.appendChild(view.node);
    }
    if (view && view.update) view.update(st);
  }

  function build(st) {
    if (st.mode === 'quiz' && st.quiz) return quizView(st);
    if (st.mode === 'race' && st.race) return raceView(st);
    if (st.mode === 'board') return boardView(st);
    if (st.mode === 'poll' && st.poll) return pollView(st);
    return { node: waiting('Bạn đã vào phòng!', 'Chờ giáo viên bắt đầu hoạt động nhé.') };
  }

  /* ---------------- quiz */
  function quizView(st) {
    const z = st.quiz;
    if (z.phase === 'lobby') return { node: waiting('Sắp bắt đầu quiz', z.title) };
    if (z.phase === 'question' && !z.mine) {
      const timer = el('div', { class: 'timer', text: String(z.limit) });
      const node = el('div', {}, [
        el('div', { class: 'qhead' }, [el('span', { class: 'pill', text: 'Câu ' + (z.index + 1) + '/' + z.total }), timer, el('span', { class: 'pill', text: (st.me ? st.me.score : 0).toLocaleString('vi-VN') + ' điểm' })]),
        el('div', { class: 'qtext', text: z.q })
      ]);
      let sent = false;
      node.appendChild(L.tiles(z.options, z.order, async (idx, t) => {
        if (sent) return; sent = true;
        node.querySelectorAll('.tile').forEach(x => { if (x !== t) x.classList.add('dim'); });
        t.classList.add('picked');
        try { await api('answer', { code: me.code, pid: me.pid, index: z.index, choice: idx }); poll.force(); }
        catch (e) { toast(e.message); }
      }));
      L.countdown(timer, () => z.deadline, poll.now);
      return { node };
    }
    if (z.phase === 'question' && z.mine) return { node: el('div', { class: 'feedback wait2' }, [el('h2', { text: 'Đã chọn!' }), el('div', { class: 'pts', text: 'Chờ các bạn khác…' })]) };
    if (z.phase === 'reveal') {
      const m = z.mine;
      const box = !m ? el('div', { class: 'feedback bad' }, [el('h2', { text: 'Hết giờ!' }), el('div', { class: 'pts', text: 'Câu này bạn chưa trả lời.' })])
        : m.correct ? el('div', { class: 'feedback good' }, [el('h2', { text: 'Chính xác!' }), el('div', { class: 'pts', text: '+' + (m.points || 0) + ' điểm' })])
          : el('div', { class: 'feedback bad' }, [el('h2', { text: 'Chưa đúng' }), el('div', { class: 'pts', text: 'Đáp án: ' + z.options[z.answer] })]);
      return { node: el('div', {}, [box, el('p', { class: 'answered', style: 'margin-top:18px', text: 'Hạng ' + (st.rank || '–') + ' · ' + (st.me ? st.me.score : 0).toLocaleString('vi-VN') + ' điểm' })]) };
    }
    if (z.phase === 'end') {
      const top = st.top || [];
      if (st.rank && st.rank <= 3) setTimeout(L.confetti, 200);
      return { node: el('div', {}, [el('div', { class: 'kicker', text: 'Kết thúc' }), el('h1', { text: z.title }), L.podium(top.slice(0, 3).map(p => p.name)),
        el('p', { class: 'answered', text: 'Bạn xếp hạng ' + (st.rank || '–') + ' · ' + (st.me ? st.me.score : 0).toLocaleString('vi-VN') + ' điểm' })]) };
    }
    return { node: waiting('Chờ câu tiếp theo…') };
  }

  /* ---------------- racing */
  function raceView(st) {
    const r = st.race;
    if (r.phase === 'lobby') return { node: waiting('Chuẩn bị đua!', r.title + ' · về đích khi đúng ' + r.target + ' câu') };
    if (r.phase === 'end') {
      const mine = r.mine || {};
      if (mine.rank && mine.rank <= 3) setTimeout(L.confetti, 200);
      return { node: el('div', {}, [el('div', { class: 'kicker', text: 'Kết thúc cuộc đua' }), el('h1', { text: r.title }), L.podium(r.finishers.slice(0, 3)),
        el('p', { class: 'answered', text: mine.rank ? 'Bạn về đích thứ ' + mine.rank + '!' : 'Bạn đi được ' + (mine.pos || 0) + '/' + r.target + ' chặng.' }),
        L.track(r.cars, r.target, me.name, 10)]) };
    }
    const bar = el('i', { style: 'width:0' });
    const posText = el('div', { class: 'answered' });
    const area = el('div', { class: 'race-q' });
    const fb = el('div', { style: 'min-height:28px;margin-top:10px' });
    const mini = el('div', { style: 'margin-top:20px' });
    const node = el('div', { class: 'race-me' }, [el('div', { class: 'kicker', text: 'Racing · ' + r.title }), posText, el('div', { class: 'progress' }, bar), area, fb, mini]);
    let busy = false, done = false;
    function setPos(pos, target) { bar.style.width = Math.min(100, pos / target * 100) + '%'; posText.textContent = pos + ' / ' + target; }
    function showQ(q) {
      area.innerHTML = '';
      if (!q) return;
      area.appendChild(el('div', { class: 'qtext', style: 'font-size:clamp(20px,4.5vw,30px)', text: q.q }));
      area.appendChild(L.tiles(q.options, q.order, async (idx, t) => {
        if (busy) return; busy = true;
        try {
          const res = await api('race_answer', { code: me.code, pid: me.pid, k: q.k, choice: idx });
          if (res.phase !== 'run') { poll.force(); return; }
          if (res.stale) { setPos(res.pos, r.target); showQ(res.question); busy = false; return; }
          setPos(res.pos, r.target);
          if (res.right) { fb.className = 'flash-ok'; fb.textContent = 'Đúng rồi! Tăng tốc!'; }
          else { fb.className = 'flash-bad'; fb.textContent = 'Sai mất rồi – đáp án: ' + q.options[res.answer]; }
          if (res.finished || res.pos >= r.target) { done = true; area.innerHTML = ''; area.appendChild(el('div', { class: 'feedback good' }, [el('h2', { text: 'Về đích!' }), el('div', { class: 'pts', text: res.rank ? 'Hạng ' + res.rank : '' })])); L.confetti(); return; }
          setTimeout(() => { fb.textContent = ''; showQ(res.question); busy = false; }, res.right ? 450 : 1600);
        } catch (e) { toast(e.message); busy = false; }
      }));
    }
    api('race_next', { code: me.code, pid: me.pid }).then(res => {
      if (res.phase !== 'run') return;
      setPos(res.pos, res.target);
      if (res.pos >= res.target) { done = true; area.appendChild(el('div', { class: 'feedback good' }, [el('h2', { text: 'Về đích!' })])); return; }
      showQ(res.question);
    }).catch(e => toast(e.message));
    return {
      node, update(s) {
        if (!s.race) return;
        mini.innerHTML = '';
        mini.appendChild(L.track(s.race.cars, s.race.target, me.name, 6));
      }
    };
  }

  /* ---------------- sticky board */
  function boardView(st) {
    const prompt = el('div', { class: 'prompt' });
    const input = el('input', { class: 'input', maxlength: '220', placeholder: 'Viết câu trả lời của bạn…', 'aria-label': 'Câu trả lời' });
    const send = el('button', { class: 'btn mint', type: 'submit', text: 'Gửi' });
    const form = el('form', { class: 'compose' }, [input, send]);
    const list = el('div');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!input.value.trim()) return;
      setBusy(send, true, '…');
      try { await api('note_add', { code: me.code, pid: me.pid, text: input.value }); input.value = ''; poll.force(); }
      catch (err) { toast(err.message); }
      setBusy(send, false);
    });
    const node = el('div', {}, [el('div', { class: 'kicker', text: 'Bảng chung' }), prompt, form, list]);
    let sig = '';
    return {
      node, update(s) {
        prompt.textContent = s.board.prompt || 'Viết câu trả lời lên bảng nhé!';
        const ns = s.board.notes.slice().reverse();
        const nsig = JSON.stringify(ns.map(n => [n.id, n.likes, n.liked]));
        if (nsig === sig) return; sig = nsig;
        list.innerHTML = '';
        list.appendChild(L.notes(ns, {
          onLike: async n => { try { await api('note_like', { code: me.code, pid: me.pid, id: n.id }); poll.force(); } catch (e) { toast(e.message); } },
          onDelete: async n => { try { await api('note_like', { code: me.code, pid: me.pid, id: n.id, del: true }); poll.force(); } catch (e) { toast(e.message); } }
        }));
      }
    };
  }

  /* ---------------- poll / word cloud */
  function pollView(st) {
    const p = st.poll;
    const node = el('div', {}, [el('div', { class: 'kicker', text: p.type === 'words' ? 'Word cloud' : 'Bình chọn' }), el('div', { class: 'prompt', text: p.q })]);
    const res = el('div');
    if (p.mine == null) {
      if (p.type === 'choice') {
        node.appendChild(el('div', { class: 'choices' }, p.options.map((o, i) => {
          const b = el('button', { class: 'tile t' + (i % 4), type: 'button', text: o });
          b.addEventListener('click', async () => { try { await api('poll_vote', { code: me.code, pid: me.pid, value: i }); poll.force(); } catch (e) { toast(e.message); } });
          return b;
        })));
      } else {
        const inp = el('input', { class: 'input', maxlength: '30', placeholder: '1 từ hoặc cụm từ ngắn', 'aria-label': 'Câu trả lời' });
        const b = el('button', { class: 'btn grape', type: 'submit', text: 'Gửi' });
        const f = el('form', { class: 'compose' }, [inp, b]);
        f.addEventListener('submit', async e => { e.preventDefault(); if (!inp.value.trim()) return; setBusy(b, true, '…'); try { await api('poll_vote', { code: me.code, pid: me.pid, value: inp.value }); poll.force(); } catch (err) { toast(err.message); setBusy(b, false); } });
        node.appendChild(f);
      }
    } else {
      node.appendChild(el('div', { class: 'feedback wait2' }, [el('h2', { text: 'Đã gửi!' }), el('div', { class: 'pts', text: p.show ? 'Xem kết quả bên dưới' : 'Chờ giáo viên hiện kết quả…' })]));
    }
    node.appendChild(res);
    return {
      node, update(s) {
        res.innerHTML = '';
        if (s.poll && s.poll.show && s.poll.results) res.appendChild(s.poll.type === 'choice' ? L.bars(s.poll.options, s.poll.results) : L.cloud(s.poll.results));
      }
    };
  }

  header();
  function prevPid(nm) { return rejoin && rejoin.name.toLowerCase() === String(nm).trim().toLowerCase() ? rejoin.pid : undefined; }
  if (me) start();
  else if (rejoin) {
    api('join', { code: urlRoom, name: rejoin.name, pid: rejoin.pid }).then(r => {
      me = { code: r.room, pin: r.pin, pid: r.pid, name: r.name }; store.set('me', me); store.set('lastCode', urlRoom); header(); start();
    }).catch(e => showJoin(e.message));
  } else showJoin();
})();
