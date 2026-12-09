Games.superlative = (() => {
  // 질문 / 획득 칭호 / 최다 득표자 인터뷰 질문 (순서대로 진행)
  const QS = [
    { q: '가장 먼저 친해지고 싶은 사람은?', t: '인간 자석', iv: '친구들 사이에서 본인은 어떤 캐릭터인가요?' },
    { q: '알고 보면 가장 말이 많을 것 같은 사람은?', t: '봉인된 TMT', iv: '친한 친구들과 만나면 주로 말하는 편인가요, 듣는 편인가요?' },
    { q: '친해지면 첫인상과 가장 다를 것 같은 사람은?', t: '반전의 아이콘', iv: '첫인상과 다른 본인의 실제 성격은 어떤가요?' },
    { q: '단체 카톡방에서 가장 말을 많이 할 것 같은 사람은?', t: '카톡방 지박령', iv: '안 읽은 카톡이 쌓이는 편인가요, 바로 확인하는 편인가요?' },
    { q: '아무하고나 5분 만에 친해질 것 같은 사람은?', t: '인싸', iv: '처음 만난 사람과 친해지는 본인만의 방법이 있나요?' },
    { q: '가장 먼저 실장님과 친해질 것 같은 사람은?', t: '사내 외교관', iv: '실장님과 단둘이 식사한다면 무슨 이야기를 하실 건가요?' },
    { q: '10년 뒤 임원이 되어 있을 것 같은 사람은?', t: '차기 임원 내정자', iv: '본인이 생각하는 멋있는 상사의 모습은?' },
    { q: '10년 뒤에도 신입 동기 모임을 주최할 것 같은 사람은?', t: '종신 동기회장', iv: '첫 번째 동기 모임은 언제, 어디서 할까요?' },
    { q: '술을 가장 잘 마실 것 같은 사람은?', t: '인간 주류창고', iv: '실제 주량은 어느 정도인가요?' },
    { q: '회사 생활을 드라마로 만들면 주인공일 것 같은 사람은?', t: '오피스 스타', iv: '주인공으로 출연한다면 천재형 vs 노력형?' },
    { q: '칼퇴 못해서 화가 나면 가장 먼저 티 날 것 같은 사람은?', t: '칼퇴의 화신', iv: '1시간 늦게 출근하기 vs 1시간 일찍 퇴근하기?' },
  ];

  function reveal(s, ctx) {
    s.phase = 'reveal';
    // 최다 득표자(동점이면 모두)에게 칭호 부여 — 이후 점수판에 계속 유지된다
    const c = {};
    for (const t of Object.values(s.votes)) c[t] = (c[t] || 0) + 1;
    const max = Math.max(0, ...Object.values(c));
    s.winners = max ? Object.keys(c).filter(id => c[id] === max) : [];
    for (const id of s.winners) ctx.addTitle(id, QS[s.i].t);
    s.hist.push({ t: QS[s.i].t, ids: s.winners });
  }

  return {
    id: 'superlative', title: '내 첫인상 어때', emoji: '🏅', desc: '익명으로 서로의 첫인상을 지목하고 웃어 봐요.', min: 2,
    init() { return { i: 0, votes: {}, winners: [], hist: [], phase: 'vote' }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'vote' && s.phase === 'vote' && ctx.online().includes(a.v)) {
        s.votes[pid] = a.v;
        if (ctx.online().every(id => id in s.votes)) reveal(s, ctx);
      } else if (a.a === 'reveal' && host && s.phase === 'vote' && Object.keys(s.votes).length) reveal(s, ctx);
      else if (a.a === 'finish' && host && s.phase === 'reveal' && s.i === QS.length - 1) s.phase = 'final';
      else if (a.a === 'next' && host && s.phase === 'reveal' && s.i < QS.length - 1) { s.i++; s.votes = {}; s.winners = []; s.phase = 'vote'; }
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = {
        phase: s.phase, q: QS[s.i].q, i: s.i + 1, n: QS.length, last: s.i === QS.length - 1, my: s.votes[pid] || null, done: Object.keys(s.votes).length, total: ctx.online().length,
        cands: players.filter(p => ctx.online().includes(p.id)).map(p => ({ id: p.id, name: p.name })),
      };
      if (s.phase === 'final') {
        v.hist = s.hist.map(h => ({ t: h.t, names: h.ids.map(id => U.name(players, id)) }));
        v.rank = players.filter(p => !p.watch).map(p => ({ name: p.name, titles: p.titles || [] }))
          .sort((a, b) => b.titles.length - a.titles.length);
      }
      if (s.phase === 'reveal') {
        const c = {};
        for (const t of Object.values(s.votes)) c[t] = (c[t] || 0) + 1;
        v.result = Object.entries(c).map(([id, n]) => ({ name: U.name(players, id), n })).sort((a, b) => b.n - a.n);
        v.top = s.winners.map(id => U.name(players, id)); v.title = QS[s.i].t; v.iv = QS[s.i].iv;
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      if (v.phase === 'final') {
        const most = v.rank.length ? v.rank[0].titles.length : 0;
        U.set(el, `<h2>🏅 내 첫인상 어때 · 최종 결산</h2>
          ${most ? `<div class="role"><div>🎖 칭호 최다 보유</div><div class="w">${v.rank.filter(r => r.titles.length === most).map(r => E(r.name)).join(' · ')}</div><div class="muted">${most}개 획득</div></div>` : ''}
          <h3 class="mt">👤 참가자별 칭호</h3>
          <ul class="list">${v.rank.map(r => `<li><b>${E(r.name)}</b> ${r.titles.length ? r.titles.map(t => `<span class="title-badge">${E(t)}</span>`).join('') : '<span class="muted">칭호 없음</span>'}</li>`).join('')}</ul>
          <h3 class="mt">📜 칭호 수여 내역</h3>
          <ul class="list">${v.hist.map(h => `<li><span class="title-badge">${E(h.t)}</span> ${h.names.length ? h.names.map(E).join(' · ') : '<span class="muted">수상자 없음</span>'}</li>`).join('')}</ul>`);
        return;
      }
      let body;
      if (v.phase === 'vote') {
        body = `<div class="pick-grid">${v.cands.map(p => `<button class="pick ${v.my === p.id ? 'sel' : ''}" data-a="vote" data-v="${p.id}">${E(p.name)}</button>`).join('')}</div>
          <p class="muted mt">투표 ${v.done} / ${v.total}명 · 익명이에요 · 모두 투표하면 자동 공개돼요</p>
          ${ui.isHost ? '<button class="btn alt" data-a="reveal">지금 공개</button>' : ''}`;
      } else {
        body = `<div class="role"><div class="title-badge big">${E(v.title)}</div><div class="w">${v.top.map(E).join(' · ')}</div></div>
          <div class="iv-box"><b>🎤 인터뷰 질문</b><div>${E(v.iv)}</div></div>
          <ul class="list">${v.result.map(r => `<li>${E(r.name)} <b>${'🟦'.repeat(r.n)}</b> ${r.n}표</li>`).join('')}</ul>
          ${ui.isHost && !v.last ? '<button class="btn mt" data-a="next">다음 질문</button>' : ''}${v.last && ui.isHost ? '<button class="btn mt" data-a="finish">🎉 최종 결산 보기</button>' : ''}${v.last && !ui.isHost ? '<p class="muted mt">마지막 질문이었어요! 🎉</p>' : ''}`;
      }
      U.set(el, `<h2>🏅 내 첫인상 어때</h2><span class="tag">${v.i} / ${v.n}</span><div class="big-q">${E(v.q)}</div>${body}`);
    },
  };
})();
