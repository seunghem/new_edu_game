// 귤 주세요: 칸마다 귤이 1~5개. 한 칸을 고르고, 나 혼자 고른 칸이면 그 칸의 귤 개수만큼 득점.
Games.tangerine = (() => {
  const TITLE = '눈치력 99999';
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
    s.top = null;
    for (const [c, ids] of Object.entries(g)) if (ids.length === 1) {
      ctx.addScore(ids[0], s.grid[c]);
      // 이번 라운드 단독 선택자 중 귤이 가장 많은 사람이 우승 → 칭호
      if (!s.top || s.grid[c] > s.top.n) s.top = { id: ids[0], n: s.grid[c] };
    }
    if (s.top) ctx.addTitle(s.top.id, TITLE);
  }

  return {
    id: 'tangerine', title: '귤 주세요', emoji: '🍊', desc: '귤이 많은 칸을 노리되, 나 혼자 골라야 득점!', min: 2,
    init() { return { phase: 'setup', size: 3, grid: [], picks: {}, round: 0, top: null }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && s.phase !== 'pick' && (a.v === '3' || a.v === '4')) {
        s.size = +a.v; s.grid = makeGrid(s.size); s.picks = {}; s.round++; s.phase = 'pick';
      } else if (a.a === 'pick' && s.phase === 'pick') {
        const c = Math.round(+a.v);
        if (c >= 0 && c < s.grid.length) {
          s.picks[pid] = c;
          if (ctx.online().every(id => id in s.picks)) reveal(s, ctx);
        }
      } else if (a.a === 'reveal' && host && Object.keys(s.picks).length) reveal(s, ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, size: s.size, grid: s.grid, round: s.round, my: pid in s.picks ? s.picks[pid] : null, done: Object.keys(s.picks).length, total: ctx.online().length };
      if (s.phase === 'result') {
        v.top = s.top ? { name: U.name(players, s.top.id), n: s.top.n } : null; v.title = TITLE;
        v.who = {};
        for (const [id, c] of Object.entries(s.picks)) (v.who[c] = v.who[c] || []).push(U.name(players, id));
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      const menu = ui.isHost && v.phase !== 'pick'
        ? `<div class="row-flex mt"><button class="btn" data-a="start" data-v="3">3×3로 ${v.phase === 'setup' ? '시작' : '다음 라운드'}</button><button class="btn" data-a="start" data-v="4">4×4로 ${v.phase === 'setup' ? '시작' : '다음 라운드'}</button></div>` : '';
      if (v.phase === 'setup') {
        U.set(el, `<h2>🍊 귤 주세요</h2><p>칸마다 귤이 1~5개 들어 있어요. 한 칸을 고르고, <b>나 혼자 고른 칸</b>이면 귤 개수만큼 점수를 얻어요. 겹치면 0점!</p>
          <p class="muted">${ui.isHost ? '판 크기를 골라 시작하세요.' : '진행자가 판 크기를 고르는 중…'}</p>${menu}`);
        return;
      }
      const cells = v.grid.map((n, i) => {
        const who = v.phase === 'result' ? (v.who[i] || []) : [];
        const cls = v.phase === 'result' ? (who.length === 1 ? 'win' : who.length > 1 ? 'clash' : '') : (v.my === i ? 'sel' : '');
        return `<button class="cell ${cls}" data-a="pick" data-v="${i}" ${v.phase === 'result' ? 'disabled' : ''}>
          <span class="oj">${'🍊'.repeat(n)}</span>${who.length ? `<small>${who.map(E).join(', ')}${who.length === 1 ? ` +${n}` : ' ✖'}</small>` : ''}</button>`;
      }).join('');
      U.set(el, `<h2>🍊 귤 주세요</h2><span class="tag">${v.round}라운드 · ${v.size}×${v.size}</span>
        <div class="tgrid" style="grid-template-columns:repeat(${v.size},1fr)">${cells}</div>
        ${v.phase === 'result' ? (v.top ? `<div class="role"><div>🏆 이번 라운드 우승</div><div class="w">${E(v.top.name)} <small>+${v.top.n}</small></div><div class="title-badge big mt">${E(v.title)}</div><div class="muted">칭호 획득!</div></div>` : '<p class="muted mt">혼자 고른 칸이 없어서 우승자가 없어요 😢</p>') : ''}
        <p class="muted mt">${v.phase === 'pick' ? `${v.my !== null ? '선택 완료 (바꿀 수 있어요)' : '칸을 선택하세요'} · 제출 ${v.done} / ${v.total}명 · 모두 고르면 자동 공개` : '🟩 혼자 고른 칸 = 득점 / ✖ 겹침 = 0점'}</p>
        ${ui.isHost && v.phase === 'pick' ? '<button class="btn alt" data-a="reveal">지금 공개</button>' : ''}${menu}`);
    },
  };
})();
