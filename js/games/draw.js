Games.draw = (() => {
  const WORDS = ['사과', '기린', '우산', '자동차', '피자', '노트북', '무지개', '로켓', '고양이', '안경', '치킨', '커피', '기타', '눈사람', '시계',
    '비행기', '나무', '집', '자전거', '공룡', '달', '하트', '햄버거', '선풍기', '열쇠', '카메라', '펭귄', '케이크'];
  const COLORS = ['#111111', '#e5484d', '#4f6bff', '#1fa971', '#f08c00', '#ffffff'];

  function newRound(s, ctx) {
    s.drawer = s.order[s.ri]; s.word = s.words[s.ri % s.words.length];
    s.strokes = []; s.guesses = []; s.solved = []; s.phase = 'draw'; s.deadline = 0;
  }
  const SOLVE_WINDOW = 10000; // 첫 정답자가 나온 뒤 남은 사람에게 주어지는 시간
  function allSolved(s, ctx) {
    const guessers = ctx.online().filter(id => id !== s.drawer);
    return guessers.length > 0 && guessers.every(id => s.solved.includes(id));
  }

  function line(c, x0, y0, x1, y1, color, w) {
    const W = c.width, Hh = c.height, g = c.getContext('2d');
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x0 * W, y0 * Hh); g.lineTo(x1 * W, y1 * Hh); g.stroke();
  }
  function redraw(c, strokes) {
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    for (const st of strokes) for (let i = 1; i < st.p.length; i++) line(c, st.p[i - 1][0], st.p[i - 1][1], st.p[i][0], st.p[i][1], st.c, st.w);
    for (const st of strokes) if (st.p.length === 1) line(c, st.p[0][0], st.p[0][1], st.p[0][0] + 0.001, st.p[0][1], st.c, st.w);
  }

  function setup(el, ui) {
    const st = el._st;
    el.innerHTML = '<div id="dinfo"></div><canvas id="dcv" width="900" height="600"></canvas><div id="dtools"></div><div id="dchat"></div>';
    for (const k of ['dinfo', 'dtools', 'dchat']) el.querySelector('#' + k)._last = undefined;
    const c = el.querySelector('#dcv');
    st.color = COLORS[0]; st.width = 5; st.n = 0; st.round = -1; st.cur = null;
    const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    c.addEventListener('pointerdown', e => {
      if (!st.canDraw) return;
      c.setPointerCapture(e.pointerId);
      const p = pos(e), w = st.color === '#ffffff' ? 22 : st.width;
      st.cur = { c: st.color, w, p: [p] }; st.last = p;
      line(c, p[0], p[1], p[0] + 0.001, p[1], st.color, w);
      st.ui.send({ a: 'seg', c: st.color, w, x0: p[0], y0: p[1], x1: p[0] + 0.001, y1: p[1] });
    });
    c.addEventListener('pointermove', e => {
      if (!st.cur) return;
      const p = pos(e);
      if (Math.hypot(p[0] - st.last[0], p[1] - st.last[1]) < 0.004) return;
      line(c, st.last[0], st.last[1], p[0], p[1], st.cur.c, st.cur.w);
      st.ui.send({ a: 'seg', c: st.cur.c, w: st.cur.w, x0: st.last[0], y0: st.last[1], x1: p[0], y1: p[1] });
      st.cur.p.push(p); st.last = p;
    });
    const end = () => {
      if (!st.cur) return;
      const s = st.cur; st.cur = null; st.n++;
      if (s.p.length > 1500) s.p = s.p.filter((_, i) => i % 2 === 0);
      st.ui.send({ a: 'end', stroke: s });
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    el.addEventListener('click', e => {
      const sw = e.target.closest('[data-color]');
      if (sw) { st.color = sw.dataset.color; el.querySelectorAll('[data-color]').forEach(b => b.classList.toggle('sel', b === sw)); }
    });
    st.init = true;
  }

  return {
    id: 'draw', title: '그림 맞히기', emoji: '🎨', desc: '한 명이 그리고 나머지가 채팅으로 정답을 맞혀요.', min: 2,
    init(ctx) {
      const order = U.shuffle(ctx.online());
      const s = { order, words: U.shuffle(WORDS), ri: 0, f: U.scaleFor(order.length) }; // f: 인원 보정(6명 기준)
      newRound(s, ctx); return s;
    },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'seg' && s.phase === 'draw' && pid === s.drawer) {
        ctx.quiet(); ctx.relay({ type: 'seg', c: a.c, w: a.w, x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1 }, pid);
      } else if (a.a === 'end' && s.phase === 'draw' && pid === s.drawer && a.stroke && Array.isArray(a.stroke.p)) {
        ctx.quiet(); s.strokes.push({ c: a.stroke.c, w: a.stroke.w, p: a.stroke.p.slice(0, 1500) });
        ctx.relay({ type: 'end' }, pid);
      } else if (a.a === 'clear' && s.phase === 'draw' && pid === s.drawer) {
        s.strokes = [];
      } else if (a.a === 'guess' && s.phase === 'draw' && pid !== s.drawer && !s.solved.includes(pid) && a.v && (!s.deadline || Date.now() <= s.deadline + 600)) {
        const ok = U.norm(a.v) === U.norm(s.word);
        s.guesses.push({ pid, text: ok ? '' : String(a.v).slice(0, 40), ok });
        if (ok) {
          // 첫 정답자: 30점 + 10초 타이머 시작. 이후엔 남은 시간에 비례(최소 3점)
          if (!s.deadline) {
            s.deadline = Date.now() + SOLVE_WINDOW;
            const ri = s.ri;
            setTimeout(() => { if (s.ri === ri && s.phase === 'draw') { s.phase = 'reveal'; ctx.push(); } }, SOLVE_WINDOW + 700);
            ctx.addScore(pid, U.sc(30, s.f));
          } else ctx.addScore(pid, U.sc(Math.max(3, Math.round(30 * (s.deadline - Date.now()) / SOLVE_WINDOW)), s.f));
          s.solved.push(pid); ctx.addScore(s.drawer, U.sc(5, s.f));
          if (allSolved(s, ctx)) s.phase = 'reveal';
        }
      } else if (a.a === 'reveal' && (host || pid === s.drawer) && s.phase === 'draw') {
        s.phase = 'reveal';
      } else if (a.a === 'next' && host && s.phase === 'reveal') {
        s.ri++;
        if (s.ri >= s.order.length) s.phase = 'end'; else newRound(s, ctx);
      }
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const showWord = pid === s.drawer || s.phase !== 'draw';
      return {
        phase: s.phase, ri: s.ri, n: s.order.length, drawer: s.drawer, drawerName: U.name(players, s.drawer),
        isDrawer: pid === s.drawer, word: showWord ? s.word : null, len: s.word ? [...s.word].length : 0,
        strokes: s.strokes, solved: s.solved.includes(pid), solvedCnt: s.solved.length, left: s.deadline ? Math.max(0, s.deadline - Date.now()) : null,
        guesses: s.guesses.slice(-30).map(g => ({ name: U.name(players, g.pid), text: g.text, ok: g.ok })),
      };
    },
    onEv(el, ev) {
      const st = el._st, c = el.querySelector('#dcv');
      if (!st || !st.init || !c) return;
      if (ev.type === 'seg') line(c, ev.x0, ev.y0, ev.x1, ev.y1, ev.c, ev.w);
      else if (ev.type === 'end') st.n++;
    },
    render(el, v, ui) {
      const st = el._st;
      if (!st.init) setup(el, ui);
      st.ui = ui;
      const c = el.querySelector('#dcv');
      if (st.round !== v.ri) { c.getContext('2d').clearRect(0, 0, c.width, c.height); st.n = 0; st.round = v.ri; }
      if (v.strokes.length !== st.n) { redraw(c, v.strokes); st.n = v.strokes.length; }
      st.canDraw = v.isDrawer && v.phase === 'draw';
      const E = U.esc, q = k => el.querySelector('#' + k);

      let info;
      if (v.phase === 'end') info = '<h2>🎉 모든 라운드 종료!</h2><p>점수판을 확인하세요.</p>';
      else info = `<span class="tag">${v.ri + 1} / ${v.n} 라운드</span> 🖌️ 출제자 <b>${E(v.drawerName)}</b>
        <div class="big-q">${v.phase === 'reveal' ? `정답: ${E(v.word)}`
          : v.isDrawer ? `제시어: ${E(v.word)} <span class="muted">(그림으로만 설명!)</span>` : `${'○ '.repeat(v.len)}<span class="muted">(${v.len}글자)</span>`}</div>
        ${v.phase === 'draw' && v.left !== null ? '<div class="big-q" id="cd" style="color:var(--bad)"></div><p class="muted">첫 정답자가 나왔어요! 빨리 맞힐수록 점수가 높아요</p>' : ''}`;
      U.set(q('dinfo'), info);
      U.countdown(el, st, v.ri, v.left || 0, v.phase === 'draw' && v.left !== null);

      const tools = st.canDraw
        ? `<div class="tools">${COLORS.map(col => `<button class="sw ${st.color === col ? 'sel' : ''}" data-color="${col}" style="background:${col}" title="${col === '#ffffff' ? '지우개' : ''}"></button>`).join('')}
          <button class="btn small alt" data-a="clear">전체 지우기</button><button class="btn small" data-a="reveal">정답 공개</button></div>`
        : (ui.isHost && v.phase === 'draw' ? '<div class="tools"><button class="btn small alt" data-a="reveal">정답 공개</button></div>' : '');
      U.set(q('dtools'), tools);

      const chat = `<div class="chat">${v.guesses.map(g => g.ok ? `<div class="ok">✅ ${E(g.name)} 정답!</div>` : `<div><b>${E(g.name)}</b>: ${E(g.text)}</div>`).join('')}</div>`
        + (v.phase === 'draw' && !v.isDrawer && !v.solved
          ? `<div class="row-flex"><input id="gs" maxlength="40" data-enter="#gs-btn" placeholder="정답 입력"><button id="gs-btn" class="btn" data-a="guess" data-input="#gs">제출</button></div>`
          : (v.solved && v.phase === 'draw' ? '<p class="tag ok">정답을 맞혔어요! 다른 사람을 기다려요</p>' : ''))
        + (ui.isHost && v.phase === 'reveal' ? '<button class="btn mt" data-a="next">다음 라운드</button>' : '');
      U.set(q('dchat'), chat);
    },
  };
})();
