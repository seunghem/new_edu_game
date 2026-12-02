Games.superlative = (() => {
  const QS = [
    '첫인상이 가장 친절해 보였던 사람', '첫인상이 가장 무뚝뚝해 보였던 사람', '첫인상이 가장 똑똑해 보였던 사람', '첫인상이 가장 장난기 많아 보였던 사람',
    '첫인상이 가장 말이 많을 것 같았던 사람', '첫인상이 가장 조용해 보였던 사람', '첫인상이 가장 리더처럼 보였던 사람', '첫인상이 가장 운동 잘할 것 같았던 사람',
    '첫인상이 가장 요리 잘할 것 같았던 사람', '첫인상이 가장 연예인 같았던 사람', '첫인상이 가장 부지런해 보였던 사람', '첫인상이 가장 다재다능해 보였던 사람',
    '첫인상이 가장 술이 셀 것 같았던 사람', '첫인상이 가장 낯을 가릴 것 같았던 사람', '첫인상이 가장 먼저 친해지고 싶었던 사람',
  ];

  function reveal(s) { s.phase = 'reveal'; }

  return {
    id: 'superlative', title: '내 첫인상 어때', emoji: '🏅', desc: '익명으로 서로의 첫인상을 지목하고 웃어 봐요.', min: 2,
    init() { return { qs: U.shuffle(QS), i: 0, votes: {}, phase: 'vote' }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'vote' && s.phase === 'vote' && a.v !== pid && ctx.online().includes(a.v)) {
        s.votes[pid] = a.v;
        if (ctx.online().every(id => id in s.votes)) reveal(s);
      } else if (a.a === 'reveal' && host && s.phase === 'vote' && Object.keys(s.votes).length) reveal(s);
      else if (a.a === 'next' && host && s.phase === 'reveal') { s.i = (s.i + 1) % s.qs.length; s.votes = {}; s.phase = 'vote'; }
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = {
        phase: s.phase, q: s.qs[s.i], i: s.i + 1, my: s.votes[pid] || null, done: Object.keys(s.votes).length, total: ctx.online().length,
        cands: players.filter(p => ctx.online().includes(p.id) && p.id !== pid).map(p => ({ id: p.id, name: p.name })),
      };
      if (s.phase === 'reveal') {
        const c = {};
        for (const t of Object.values(s.votes)) c[t] = (c[t] || 0) + 1;
        v.result = Object.entries(c).map(([id, n]) => ({ name: U.name(players, id), n })).sort((a, b) => b.n - a.n);
        v.top = v.result.filter(r => r.n === v.result[0].n).map(r => r.name);
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      let body;
      if (v.phase === 'vote') {
        body = `<div class="pick-grid">${v.cands.map(p => `<button class="pick ${v.my === p.id ? 'sel' : ''}" data-a="vote" data-v="${p.id}">${E(p.name)}</button>`).join('')}</div>
          <p class="muted mt">투표 ${v.done} / ${v.total}명 · 익명이에요 · 모두 투표하면 자동 공개돼요</p>
          ${ui.isHost ? '<button class="btn alt" data-a="reveal">지금 공개</button>' : ''}`;
      } else {
        body = `<div class="role"><div>🏅 오늘의 주인공</div><div class="w">${v.top.map(E).join(' · ')}</div></div>
          <ul class="list">${v.result.map(r => `<li>${E(r.name)} <b>${'🟦'.repeat(r.n)}</b> ${r.n}표</li>`).join('')}</ul>
          ${ui.isHost ? '<button class="btn mt" data-a="next">다음 질문</button>' : ''}`;
      }
      U.set(el, `<h2>🏅 내 첫인상 어때</h2><span class="tag">${v.i}번째</span><div class="big-q">${E(v.q)}</div>${body}`);
    },
  };
})();
