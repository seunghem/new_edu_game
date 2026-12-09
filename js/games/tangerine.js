// 귤 주세요: 칸마다 귤이 1~5개. 한 칸을 고르고, 나 혼자 고른 칸이면 그 칸의 귤 개수만큼 귤을 얻는다.
// 한 번 시작하면 10라운드. 라운드마다 귤 획득량을 실시간으로 보여주고, 마지막에 귤 순위로 점수 + 최다 획득자에게 칭호.
Games.tangerine = (() => {
  const ROUNDS = 10, TITLE = '눈치력 99999';
  // 귤이 많을수록 드물게(1개 38% … 5개 6%), 단 1~5개 칸이 각각 반드시 하나 이상 존재
  const WEIGHTS = [38, 27, 18, 11, 6]; // 1개 > 2개 > 3개 > 4개 > 5개 순으로 흔함
  function randCount() {
    let r = Math.random() * 100;
    for (let i = 0; i < 5; i++) { r -= WEIGHTS[i]; if (r < 0) return i + 1; }
    return 1;
  }
  function makeGrid(size) {
    const g = Array.from({ length: size * size }, randCount);
    const idx = U.shuffle(g.map((_, i) => i)).slice(0, 5);
    [5, 4, 3, 2, 1].forEach((n, k) => { g[idx[k]] = n; });
    return g;
  }

  function reveal(s, ctx) {
    if (s.phase !== 'pick') return;
    s.phase = 'result';
    const g = {};
    for (const [id, c] of Object.entries(s.picks)) (g[c] = g[c] || []).push(id);
    s.gain = {};
    for (const [c, ids] of Object.entries(g)) if (ids.length === 1) { s.gain[ids[0]] = s.grid[c]; s.tot[ids[0]] = (s.tot[ids[0]] || 0) + s.grid[c]; }
  }
  function newRound(s) { s.grid = makeGrid(s.size); s.picks = {}; s.gain = {}; s.phase = 'pick'; }
  function conclude(s, ctx) {
    s.phase = 'final';
    const ids = [...new Set([...s.ids, ...Object.keys(s.tot)])];
    const list = ids.map(id => [id, s.tot[id] || 0]).sort((a, b) => b[1] - a[1]);
    s.pts = U.rankPts(list, U.RANK_PTS_HI);
    for (const [id, n] of list) if (!n) s.pts[id] = 0; // 한 번도 못 얻은 사람은 점수 없음
    for (const [id] of list) ctx.addScore(id, s.pts[id]);
    s.winners = list.length && list[0][1] > 0 ? list.filter(([, n]) => n === list[0][1]).map(([id]) => id) : [];
    for (const id of s.winners) ctx.addTitle(id, TITLE);
    s.rank = list;
  }

  return {
    id: 'tangerine', title: '귤 주세요', emoji: '🍊', desc: '귤이 많은 칸을 노리되, 나 혼자 골라야 획득! (10라운드)', min: 2,
    init() { return { phase: 'setup', size: 3, grid: [], picks: {}, round: 0, tot: {}, gain: {}, ids: [], rank: [], pts: {}, winners: [] }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && (s.phase === 'setup' || s.phase === 'final') && (a.v === '3' || a.v === '4')) {
        s.size = +a.v; s.round = 1; s.tot = {}; s.ids = ctx.online(); s.winners = []; newRound(s);
      } else if (a.a === 'next' && host && s.phase === 'result' && s.round < ROUNDS) {
        s.round++; newRound(s);
      } else if (a.a === 'final' && host && s.phase === 'result' && s.round >= ROUNDS) conclude(s, ctx);
      else if (a.a === 'pick' && s.phase === 'pick') {
        const c = Math.round(+a.v);
        if (c >= 0 && c < s.grid.length) {
          s.picks[pid] = c;
          if (ctx.online().every(id => id in s.picks)) reveal(s, ctx);
        }
      } else if (a.a === 'reveal' && host && s.phase === 'pick' && Object.keys(s.picks).length) reveal(s, ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, size: s.size, grid: s.grid, round: s.round, rounds: ROUNDS, my: pid in s.picks ? s.picks[pid] : null, done: Object.keys(s.picks).length, total: ctx.online().length };
      if (s.phase === 'pick' || s.phase === 'result') {
        // 실시간 귤 획득 현황
        const ids = [...new Set([...s.ids, ...Object.keys(s.tot)])];
        v.board = ids.map(id => ({ name: U.name(players, id), n: s.tot[id] || 0, gain: s.phase === 'result' ? (s.gain[id] || 0) : 0 })).sort((a, b) => b.n - a.n);
      }
      if (s.phase === 'result') {
        v.who = {};
        for (const [id, c] of Object.entries(s.picks)) (v.who[c] = v.who[c] || []).push(U.name(players, id));
      }
      if (s.phase === 'final') {
        v.rank = s.rank.map(([id, n]) => ({ name: U.name(players, id), n, pts: s.pts[id] }));
        v.winners = s.winners.map(id => U.name(players, id)); v.title = TITLE;
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      const sizes = label => `<div class="row-flex mt"><button class="btn" data-a="start" data-v="3">3×3로 ${label}</button><button class="btn" data-a="start" data-v="4">4×4로 ${label}</button></div>`;
      if (v.phase === 'setup') {
        U.set(el, `<h2>🍊 귤 주세요</h2><p>칸마다 귤이 1~5개 들어 있어요. 한 칸을 고르고, <b>나 혼자 고른 칸</b>이면 그 귤을 모두 얻어요. 겹치면 0개! 총 <b>${v.rounds}라운드</b>를 하고 귤을 가장 많이 모은 순서대로 점수를 받아요.</p>
          <p class="muted">${ui.isHost ? '판 크기를 골라 시작하세요.' : '진행자가 판 크기를 고르는 중…'}</p>${ui.isHost ? sizes('시작') : ''}`);
        return;
      }
      if (v.phase === 'final') {
        U.set(el, `<h2>🍊 귤 주세요 · 최종 결산</h2>
          ${v.winners.length ? U.winBox('🏆 귤 최다 획득', v.winners, v.title, '🍊'.repeat(v.rank[0].n)) : '<p class="muted">귤을 얻은 사람이 없어요 😢</p>'}
          <h3 class="mt">🏅 귤 순위</h3>
          <ul class="list">${v.rank.map((r, i) => `<li>${i + 1}위 <b>${E(r.name)}</b> <span class="tag ok">+${r.pts}점</span><div class="tang">${r.n ? '🍊'.repeat(r.n) : '<span class="muted">0개</span>'}</div></li>`).join('')}</ul>
          ${ui.isHost ? sizes('한 판 더') : ''}`);
        return;
      }
      const cells = v.grid.map((n, i) => {
        const who = v.phase === 'result' ? (v.who[i] || []) : [];
        const cls = v.phase === 'result' ? (who.length === 1 ? 'win' : who.length > 1 ? 'clash' : '') : (v.my === i ? 'sel' : '');
        return `<button class="cell ${cls}" data-a="pick" data-v="${i}" ${v.phase === 'result' ? 'disabled' : ''}>
          <span class="oj">${'🍊'.repeat(n)}</span>${who.length ? `<small>${who.map(E).join(', ')}${who.length === 1 ? ` +${n}` : ' ✖'}</small>` : ''}</button>`;
      }).join('');
      const last = v.round >= v.rounds;
      const live = `<h3 class="mt">🍊 귤 획득 현황</h3><ul class="list">${v.board.map(r => `<li><b>${E(r.name)}</b> ${r.gain ? `<span class="tag ok">+${r.gain}</span>` : ''}<div class="tang">${r.n ? '🍊'.repeat(r.n) : '<span class="muted">아직 없어요</span>'}</div></li>`).join('')}</ul>`;
      const nextBtn = v.phase === 'result' && ui.isHost ? `<button class="btn mt" data-a="${last ? 'final' : 'next'}">${last ? '🏁 최종 결산 보기' : '다음 라운드'}</button>` : '';
      U.set(el, `<h2>🍊 귤 주세요</h2><span class="tag">${v.round} / ${v.rounds} 라운드 · ${v.size}×${v.size}</span>
        <div class="tgrid" style="grid-template-columns:repeat(${v.size},1fr)">${cells}</div>
        <p class="muted mt">${v.phase === 'pick' ? `${v.my !== null ? '선택 완료 (바꿀 수 있어요)' : '칸을 선택하세요'} · 제출 ${v.done} / ${v.total}명 · 모두 고르면 자동 공개` : '🟩 혼자 고른 칸 = 획득 / ✖ 겹침 = 0개'}</p>
        ${ui.isHost && v.phase === 'pick' ? '<button class="btn alt" data-a="reveal">지금 공개</button>' : ''}${nextBtn}${live}`);
    },
  };
})();
