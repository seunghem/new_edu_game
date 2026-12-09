// 내 뒤에 칼을 꽂아?: 1:1 협력/배신 게임. 라운드마다 상대가 바뀌지만(라운드 로빈) 누구인지는 비밀.
// 상대, 선택, 점수는 모든 라운드가 끝난 뒤에야 한꺼번에 공개한다.
// 협력+협력: 각 +2 / 배신+협력: 배신 +3, 협력 0 / 배신+배신: 각 -2
Games.betray = (() => {
  const MAX_ROUNDS = 5, TITLE = '냉혹한 승부사';

  function schedule(ids) {
    const a = U.shuffle(ids);
    if (a.length % 2) a.push(null); // 홀수면 부전승(null)
    const n = a.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) pairs.push([a[i], a[n - 1 - i]]);
      rounds.push(pairs);
      a.splice(1, 0, a.pop()); // 첫 칸을 고정하고 나머지를 회전
    }
    return U.shuffle(rounds).slice(0, MAX_ROUNDS);
  }
  const oppOf = (s, pid) => {
    for (const [a, b] of s.sched[s.r]) { if (a === pid) return b; if (b === pid) return a; }
    return undefined; // 이번 판 참가자가 아님
  };
  const delta = (me, op) => me === 'C' ? (op === 'C' ? 2 : 0) : (op === 'C' ? 3 : -2);
  // 이번 라운드에서 아직 선택하지 않은 (상대가 있는) 접속자
  const pending = (s, ctx) => s.sched[s.r].filter(([a, b]) => a && b).flat().filter(id => ctx.online().includes(id) && !(id in s.ch));

  // 한 라운드를 기록하고 다음으로. 마지막이면 전체 점수를 계산해 공개한다.
  function closeRound(s, ctx) {
    s.rec.push({ ...s.ch }); s.ch = {}; s.r++;
    if (s.r < s.sched.length) return;
    s.phase = 'end';
    s.sched.forEach((pairs, r) => {
      for (const [a, b] of pairs) {
        if (a && b) {
          const ca = s.rec[r][a] || 'C', cb = s.rec[r][b] || 'C'; // 미선택은 협력 처리
          const da = delta(ca, cb), db = delta(cb, ca);
          s.hist[a][r] = { opp: b, me: ca, d: da }; s.hist[b][r] = { opp: a, me: cb, d: db };
        } else { const x = a || b; if (x) s.hist[x][r] = { opp: null, me: null, d: 0 }; }
      }
    });
    // 합계 점수 순위대로 점수 반영(동점이면 같은 점수) + 1등에게 칭호
    const list = s.ids.map(id => [id, s.hist[id].reduce((t, x) => t + x.d, 0)]).sort((a, b) => b[1] - a[1]);
    s.pts = U.rankPts(list, U.RANK_PTS_HI);
    for (const [id] of list) ctx.addScore(id, s.pts[id]);
    s.winners = list.length ? list.filter(([, t]) => t === list[0][1]).map(([id]) => id) : [];
    for (const id of s.winners) ctx.addTitle(id, TITLE);
    // 협력 최다 / 배신 최다 칭호 (동률이면 모두, 0회면 없음)
    const cnt = (id, c) => s.hist[id].filter(x => x.me === c).length;
    for (const [c, t] of [['C', '협력의 대가'], ['D', '통수의 제왕']]) {
      const mx = Math.max(0, ...s.ids.map(id => cnt(id, c)));
      if (mx > 0) for (const id of s.ids) if (cnt(id, c) === mx) ctx.addTitle(id, t);
    }
  }

  return {
    id: 'betray', title: '내 뒤에 칼을 꽂아?', emoji: '🗡️', desc: '상대는 비밀! 협력할까, 배신할까? 결과는 마지막에 한꺼번에.', min: 2,
    init(ctx) {
      const ids = ctx.online(), hist = {};
      ids.forEach(id => { hist[id] = []; });
      return { phase: 'choose', sched: schedule(ids), r: 0, ch: {}, rec: [], hist, ids, pts: {}, winners: [] };
    },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'choose' && s.phase === 'choose' && (a.v === 'C' || a.v === 'D') && oppOf(s, pid) && !(pid in s.ch)) {
        s.ch[pid] = a.v;
        if (!pending(s, ctx).length) closeRound(s, ctx);
      } else if (a.a === 'force' && host && s.phase === 'choose') closeRound(s, ctx);
      else if (a.a === 'again' && host && s.phase === 'end') return Games.betray.init(ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players(), nm = id => id ? U.name(players, id) : null;
      const v = { phase: s.phase, round: Math.min(s.r + 1, s.sched.length), total: s.sched.length, inGame: s.ids.includes(pid) };
      if (s.phase === 'choose') {
        const o = oppOf(s, pid);
        v.hasMatch = o !== undefined; v.bye = o === null; // 상대 이름은 절대 보내지 않는다
        v.my = s.ch[pid] || null;
        v.waiting = pending(s, ctx).length;
      } else {
        const rows = s.ids.map(id => {
          const h = s.hist[id];
          return { name: nm(id), pts: s.pts[id], cells: h.map(x => ({ opp: nm(x.opp), me: x.me, d: x.d })), total: h.reduce((t, x) => t + x.d, 0),
            coop: h.filter(x => x.me === 'C').length, betray: h.filter(x => x.me === 'D').length };
        });
        rows.sort((a, b) => b.total - a.total); // 최종 점수가 높은 순
        const mc = Math.max(...rows.map(r => r.coop)), mb = Math.max(...rows.map(r => r.betray));
        v.rows = rows; v.rounds = s.sched.length;
        v.masterCoop = mc > 0 ? rows.filter(r => r.coop === mc).map(r => r.name) : [];
        v.kingBetray = mb > 0 ? rows.filter(r => r.betray === mb).map(r => r.name) : [];
        v.maxCoop = mc; v.maxBetray = mb;
        v.winners = s.winners.map(nm); v.title = TITLE;
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc, ic = c => c === 'C' ? '🤝' : c === 'D' ? '🗡️' : '–', sg = d => (d > 0 ? '+' : '') + d;
      let body;
      if (v.phase === 'choose') {
        if (!v.inGame) body = '<p>이번 판은 관전 중이에요.</p>';
        else if (!v.hasMatch) body = '<p>이번 라운드는 참가자가 아니에요.</p>';
        else if (v.bye) body = '<div class="role">이번 라운드는 <b>부전승</b>이에요 (쉬어가요)</div>';
        else body = `<div class="role">이번 상대<div class="w">🙈 비밀!</div><div class="muted">누구인지는 마지막에 공개돼요</div></div>
          ${v.my ? `<p><span class="tag ok">선택 완료</span> ${ic(v.my)} ${v.my === 'C' ? '협력' : '배신'} · 다른 사람들을 기다려요…</p>`
            : `<div class="vs"><button class="opt" data-a="choose" data-v="C">🤝 협력<small>둘 다 협력 +2</small></button><button class="opt" data-a="choose" data-v="D">🗡️ 배신<small>혼자 배신 +3</small></button></div>`}
          <p class="muted mt">🤝+🤝 각 +2 · 🗡️+🤝 배신 +3 / 협력 0 · 🗡️+🗡️ 각 -2</p>`;
        body += `<p class="muted">아직 선택 안 한 사람 ${v.waiting}명 · 점수와 결과는 마지막에 한꺼번에 공개돼요</p>${ui.isHost ? '<button class="btn alt" data-a="force">이번 라운드 강제 마감 (미선택=협력)</button>' : ''}`;
      } else {
        const head = Array.from({ length: v.rounds }, (_, i) => `<th>${i + 1}R</th>`).join('');
        const titles = (arr, n) => arr.length ? arr.map(E).join(', ') + ` (${n}회)` : '해당 없음';
        body = `${v.winners.length ? U.winBox('🏆 최종 1위', v.winners, v.title) : ''}<div class="cards"><div class="card"><div class="emoji">🤝</div><h3>협력의 대가</h3><p><b>${titles(v.masterCoop, v.maxCoop)}</b></p></div>
          <div class="card"><div class="emoji">👑🗡️</div><h3>통수의 제왕</h3><p><b>${titles(v.kingBetray, v.maxBetray)}</b></p></div></div>
          <div class="tbl-wrap"><table class="tbl"><tr><th>순위</th><th>이름</th>${head}<th>합계</th><th>점수</th></tr>
          ${v.rows.map((r, i) => `<tr><td>${i + 1}위</td><td><b>${E(r.name)}</b>${v.masterCoop.includes(r.name) ? ' 🤝' : ''}${v.kingBetray.includes(r.name) ? ' 👑' : ''}</td>
            ${r.cells.map(c => c.opp ? `<td>${E(c.opp)}<br>${ic(c.me)} <span class="${c.d < 0 ? 'neg' : c.d > 0 ? 'pos' : ''}">${sg(c.d)}</span></td>` : '<td class="muted">부전승</td>').join('')}
            <td><b>${sg(r.total)}</b></td><td><b>+${r.pts}</b></td></tr>`).join('')}</table></div>
          ${ui.isHost ? '<button class="btn mt" data-a="again">한 판 더</button>' : ''}`;
      }
      const title = v.phase === 'end' ? '🏁 최종 결산' : `${v.round} / ${v.total} 라운드`;
      U.set(el, `<h2>🗡️ 내 뒤에 칼을 꽂아?</h2><span class="tag">${title}</span>${body}`);
    },
  };
})();
