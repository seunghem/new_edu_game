// 최저 유일 숫자: 1~10 중 비밀리에 선택, 다른 사람과 겹치지 않는 숫자 중 가장 작은 수를 고른 사람이 승리.
Games.lowunique = (() => {
  const DUR = 15000, WIN = 100, TITLE = '장동민';

  function reveal(s, ctx) {
    if (s.phase !== 'pick') return;
    s.phase = 'result';
    const g = {};
    for (const [id, n] of Object.entries(s.picks)) (g[n] = g[n] || []).push(id);
    const uniq = Object.keys(g).map(Number).filter(n => g[n].length === 1).sort((a, b) => a - b);
    s.winner = uniq.length ? { id: g[uniq[0]][0], n: uniq[0] } : null;
    if (s.winner) { ctx.addScore(s.winner.id, WIN); ctx.addTitle(s.winner.id, TITLE); }
  }

  return {
    id: 'lowunique', title: '최저 유일 숫자', emoji: '🔢', desc: '1~10 중 나만 고른 숫자 가운데 가장 작은 수가 승리!', min: 3,
    init() { return { phase: 'ready', rid: 0, picks: {}, endAt: 0, winner: null }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && s.phase !== 'pick') {
        s.phase = 'pick'; s.rid++; s.picks = {}; s.winner = null; s.endAt = Date.now() + DUR;
        const rid = s.rid;
        setTimeout(() => { if (s.rid === rid && s.phase === 'pick') { reveal(s, ctx); ctx.push(); } }, DUR + 300);
      } else if (a.a === 'pick' && s.phase === 'pick') {
        const n = Math.round(+a.v);
        if (n >= 1 && n <= 10) {
          s.picks[pid] = n;
          if (ctx.online().every(id => id in s.picks)) reveal(s, ctx);
        }
      } else if (a.a === 'reveal' && host) reveal(s, ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, rid: s.rid, left: Math.max(0, s.endAt - Date.now()), my: s.picks[pid] || null, done: Object.keys(s.picks).length, total: ctx.online().length };
      if (s.phase === 'result') {
        const g = {};
        for (const [id, n] of Object.entries(s.picks)) (g[n] = g[n] || []).push(U.name(players, id));
        v.rows = Object.keys(g).map(Number).sort((a, b) => a - b).map(n => ({ n, names: g[n] }));
        v.winner = s.winner ? { name: U.name(players, s.winner.id), n: s.winner.n } : null;
        v.notPicked = ctx.online().filter(id => !(id in s.picks)).map(id => U.name(players, id));
      }
      return v;
    },
    render(el, v, ui) {
      const st = el._st, E = U.esc;
      if (st.rid !== v.rid || v.phase !== 'pick') {
        clearInterval(st.tick); st.rid = v.rid;
        if (v.phase === 'pick') {
          st.endAt = performance.now() + v.left;
          st.tick = setInterval(() => {
            if (el._st !== st) { clearInterval(st.tick); return; }
            const cd = el.querySelector('#cd'), left = st.endAt - performance.now();
            if (cd) cd.textContent = `⏳ ${Math.max(0, Math.ceil(left / 1000))}초`;
            if (left <= 0) clearInterval(st.tick);
          }, 200);
        }
      }
      let body;
      if (v.phase === 'ready') body = '<p>1~10 중 하나를 <b>비밀리에</b> 고르세요. 다른 사람과 <b>겹치지 않는 숫자 중 가장 작은 수</b>를 고른 사람이 승리해요!</p>';
      else if (v.phase === 'pick') {
        body = `<div class="big-q" id="cd">⏳ ${Math.ceil(v.left / 1000)}초</div>
          <div class="num-grid">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<button class="pick ${v.my === n ? 'sel' : ''}" data-a="pick" data-v="${n}">${n}</button>`).join('')}</div>
          <p class="muted mt">${v.my ? `내 선택: <b>${v.my}</b> (시간 안에는 바꿀 수 있어요)` : '숫자를 선택하세요'} · 제출 ${v.done} / ${v.total}명</p>
          ${ui.isHost ? '<button class="btn alt" data-a="reveal">지금 공개</button>' : ''}`;
      } else {
        body = `<div class="role ${v.winner ? '' : 'liar'}">${v.winner ? `🏆 <b>${E(v.winner.name)}</b> 님 승리!<div class="w">${v.winner.n}</div><div class="title-badge big mt">${TITLE}</div><div class="muted">칭호 획득!</div>` : '유일한 숫자가 없어요 😢<div class="w">승자 없음</div>'}</div>
          <ul class="list">${v.rows.map(r => `<li><span class="tag ${r.names.length === 1 ? 'ok' : 'bad'}">${r.n}</span> ${r.names.map(E).join(', ')} ${r.names.length === 1 ? '' : '<span class="muted">(중복)</span>'}</li>`).join('')}</ul>
          ${v.notPicked.length ? `<p class="muted">미선택: ${v.notPicked.map(E).join(', ')}</p>` : ''}`;
      }
      const btn = ui.isHost && v.phase !== 'pick' ? `<button class="btn mt" data-a="start">${v.phase === 'ready' ? '라운드 시작' : '다음 라운드'}</button>` : '';
      U.set(el, `<h2>🔢 최저 유일 숫자</h2>${body}${btn}`);
    },
  };
})();
