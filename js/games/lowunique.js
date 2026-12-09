// 최저 유일 숫자: 1~10 중 비밀리에 선택, 다른 사람과 겹치지 않는 숫자 중 가장 작은 수를 고른 사람이 라운드 승리.
// 한 번 시작하면 10라운드. 마지막에 승리 횟수 순위로 점수를 주고 최다 승리자에게 칭호.
Games.lowunique = (() => {
  const DUR = 15000, ROUNDS = 10, TITLE = '장동민';

  function reveal(s, ctx) {
    if (s.phase !== 'pick') return;
    s.phase = 'result';
    const g = {};
    for (const [id, n] of Object.entries(s.picks)) (g[n] = g[n] || []).push(id);
    const uniq = Object.keys(g).map(Number).filter(n => g[n].length === 1).sort((a, b) => a - b);
    s.winner = uniq.length ? { id: g[uniq[0]][0], n: uniq[0] } : null;
    if (s.winner) s.wins[s.winner.id] = (s.wins[s.winner.id] || 0) + 1;
  }
  function begin(s, ctx) {
    s.phase = 'pick'; s.rid++; s.picks = {}; s.winner = null; s.endAt = Date.now() + DUR;
    const rid = s.rid;
    setTimeout(() => { if (s.rid === rid && s.phase === 'pick') { reveal(s, ctx); ctx.push(); } }, DUR + 300);
  }
  function conclude(s, ctx) {
    s.phase = 'final';
    const ids = [...new Set([...s.ids, ...Object.keys(s.wins)])];
    const list = ids.map(id => [id, s.wins[id] || 0]).sort((a, b) => b[1] - a[1]);
    s.pts = U.rankPts(list, U.RANK_PTS_HI);
    for (const [id, n] of list) if (!n) s.pts[id] = 0; // 한 번도 못 얻은 사람은 점수 없음
    for (const [id] of list) ctx.addScore(id, s.pts[id]);
    s.winners = list.length && list[0][1] > 0 ? list.filter(([, n]) => n === list[0][1]).map(([id]) => id) : [];
    for (const id of s.winners) ctx.addTitle(id, TITLE);
    s.rank = list;
  }

  return {
    id: 'lowunique', title: '최저 유일 숫자', emoji: '🔢', desc: '1~10 중 나만 고른 숫자 가운데 가장 작은 수가 승리! (10라운드)', min: 3,
    init() { return { phase: 'ready', rid: 0, picks: {}, endAt: 0, winner: null, round: 0, wins: {}, ids: [], rank: [], pts: {}, winners: [] }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && (s.phase === 'ready' || s.phase === 'final')) {
        s.round = 1; s.wins = {}; s.ids = ctx.online(); s.winners = []; begin(s, ctx);
      } else if (a.a === 'next' && host && s.phase === 'result' && s.round < ROUNDS) {
        s.round++; begin(s, ctx);
      } else if (a.a === 'final' && host && s.phase === 'result' && s.round >= ROUNDS) conclude(s, ctx);
      else if (a.a === 'pick' && s.phase === 'pick') {
        const n = Math.round(+a.v);
        if (n >= 1 && n <= 10) {
          s.picks[pid] = n;
          if (ctx.online().every(id => id in s.picks)) reveal(s, ctx);
        }
      } else if (a.a === 'reveal' && host) reveal(s, ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, rid: s.rid, round: s.round, rounds: ROUNDS, left: Math.max(0, s.endAt - Date.now()), my: s.picks[pid] || null, done: Object.keys(s.picks).length, total: ctx.online().length };
      if (s.phase === 'result') {
        const g = {};
        for (const [id, n] of Object.entries(s.picks)) (g[n] = g[n] || []).push(U.name(players, id));
        v.rows = Object.keys(g).map(Number).sort((a, b) => a - b).map(n => ({ n, names: g[n] }));
        v.winner = s.winner ? { name: U.name(players, s.winner.id), n: s.winner.n } : null;
        v.notPicked = ctx.online().filter(id => !(id in s.picks)).map(id => U.name(players, id));
      }
      if (s.phase === 'final') {
        v.rank = s.rank.map(([id, n]) => ({ name: U.name(players, id), wins: n, pts: s.pts[id] }));
        v.winners = s.winners.map(id => U.name(players, id)); v.title = TITLE;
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
      if (v.phase === 'final') {
        U.set(el, `<h2>🔢 최저 유일 숫자 · 최종 결산</h2>
          ${v.winners.length ? U.winBox('🏆 최다 승리', v.winners, v.title, `${v.rank[0].wins}승`) : '<p class="muted">라운드 승자가 한 명도 없었어요 😢</p>'}
          <h3 class="mt">🏅 승리 횟수 순위</h3>
          <ul class="list">${v.rank.map((r, i) => `<li>${i + 1}위 <b>${E(r.name)}</b> — ${r.wins}승 <span class="tag ok">+${r.pts}점</span></li>`).join('')}</ul>
          ${ui.isHost ? '<button class="btn mt" data-a="start">한 판 더 (10라운드)</button>' : ''}`);
        return;
      }
      let body;
      if (v.phase === 'ready') body = `<p>1~10 중 하나를 <b>비밀리에</b> 고르세요. 다른 사람과 <b>겹치지 않는 숫자 중 가장 작은 수</b>를 고른 사람이 그 라운드 승리! 총 <b>${v.rounds}라운드</b>이고, 승리 횟수는 마지막에 공개돼요.</p>`;
      else if (v.phase === 'pick') {
        body = `<div class="big-q" id="cd">⏳ ${Math.ceil(v.left / 1000)}초</div>
          <div class="num-grid">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<button class="pick ${v.my === n ? 'sel' : ''}" data-a="pick" data-v="${n}">${n}</button>`).join('')}</div>
          <p class="muted mt">${v.my ? `내 선택: <b>${v.my}</b> (시간 안에는 바꿀 수 있어요)` : '숫자를 선택하세요'} · 제출 ${v.done} / ${v.total}명</p>
          ${ui.isHost ? '<button class="btn alt" data-a="reveal">지금 공개</button>' : ''}`;
      } else {
        body = `<div class="role ${v.winner ? '' : 'liar'}">${v.winner ? `🏆 이번 라운드 <b>${E(v.winner.name)}</b> 님 승리!<div class="w">${v.winner.n}</div>` : '유일한 숫자가 없어요 😢<div class="w">승자 없음</div>'}</div>
          <ul class="list">${v.rows.map(r => `<li><span class="tag ${r.names.length === 1 ? 'ok' : 'bad'}">${r.n}</span> ${r.names.map(E).join(', ')} ${r.names.length === 1 ? '' : '<span class="muted">(중복)</span>'}</li>`).join('')}</ul>
          ${v.notPicked.length ? `<p class="muted">미선택: ${v.notPicked.map(E).join(', ')}</p>` : ''}`;
      }
      const last = v.round >= v.rounds;
      const btn = v.phase === 'ready' ? (ui.isHost ? '<button class="btn mt" data-a="start">게임 시작</button>' : '')
        : v.phase === 'result' && ui.isHost ? `<button class="btn mt" data-a="${last ? 'final' : 'next'}">${last ? '🏁 최종 결산 보기' : '다음 라운드'}</button>` : '';
      U.set(el, `<h2>🔢 최저 유일 숫자</h2>${v.phase === 'ready' ? '' : `<span class="tag">${v.round} / ${v.rounds} 라운드</span>`}${body}${btn}`);
    },
  };
})();
