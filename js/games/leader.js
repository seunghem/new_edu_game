Games.leader = (() => {
  const QS = [
    '가장 무서워 보이는 사람은?',
    '알고 보면 가장 허당일 것 같은 사람은?',
    '학창 시절 가장 잘 놀았을 것 같은 사람은?',
    '학창 시절 선생님께 가장 많이 혼났을 것 같은 사람은?',
    '신입사원 시절 가장 사고를 많이 쳤을 것 같은 사람은?',
    '퇴근 5분 전에 업무를 주실 것 같은 사람은?',
    "'편하게 이야기하세요'라는 말이 가장 믿기 어려운 사람은?",
    '회식비를 개인 카드로 긁어주실 것 같은 사람은?',
    '무인도에 떨어져도 업무 분장을 하실 것 같은 사람은?',
    '업무 중 몰래 딴짓을 해도 가장 늦게 알아차릴 것 같은 사람은?',
    '본인이 꼰대가 아니라고 생각하실 것 같은 사람은?',
    '신입사원을 잘 감싸주거나 고민을 잘 들어주실 것 같은 사람은?',
  ];

  function tally(votes) {
    const c = {};
    for (const t of Object.values(votes)) c[t] = (c[t] || 0) + 1;
    return c;
  }
  function accHtml(E, h) {
    const top = h.top.length ? h.top.map(E).join(' · ') : '투표 없음';
    return `<details class="acc"><summary><span class="acc-q">${E(h.q)}</span><span class="acc-top">${top}</span></summary>
      <ul class="list">${h.rows.length ? h.rows.map(r => `<li>${E(r.name)} <b>${'🟦'.repeat(r.n)}</b> ${r.n}표</li>`).join('') : '<li class="muted">투표가 없었어요</li>'}</ul></details>`;
  }

  function reveal(s) {
    s.phase = 'reveal';
    const c = tally(s.votes);
    s.hist.push({ tally: c }); // 질문별 득표 기록 (최종 결산용)
  }

  return {
    id: 'leader', title: '팀장님 첫인상 어때', emoji: '🕶️', desc: '방장이 정한 팀장님들 중 첫인상을 익명으로 지목하고 웃어 봐요.', min: 2,
    init() { return { i: 0, votes: {}, hist: [], phase: 'setup', cands: [], seq: 0 }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (s.phase === 'setup') {
        if (!host) return;
        if (a.a === 'custom') {
          const nm = String(a.v || '').trim().slice(0, 12);
          if (nm && s.cands.length < 30 && !s.cands.some(c => c.name === nm)) s.cands.push({ id: 'c' + (++s.seq), name: nm });
        } else if (a.a === 'skip') s.cands = s.cands.filter(c => c.id !== a.v);
        else if (a.a === 'start' && s.cands.length) s.phase = 'vote';
        return;
      }
      if (a.a === 'vote' && s.phase === 'vote' && s.cands.some(c => c.id === a.v)) {
        s.votes[pid] = a.v;
        if (ctx.online().every(id => id in s.votes)) reveal(s);
      } else if (a.a === 'reveal' && host && s.phase === 'vote' && Object.keys(s.votes).length) reveal(s);
      else if (a.a === 'finish' && host && s.phase === 'reveal' && s.i === QS.length - 1) s.phase = 'final';
      else if (a.a === 'next' && host && s.phase === 'reveal' && s.i < QS.length - 1) { s.i++; s.votes = {}; s.phase = 'vote'; }
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const cname = id => (s.cands.find(c => c.id === id) || {}).name || '?';
      const rows = c => Object.entries(c).map(([id, n]) => ({ name: cname(id), n })).sort((a, b) => b.n - a.n);
      const topOf = r => r.length ? r.filter(x => x.n === r[0].n).map(x => x.name) : [];
      const v = {
        phase: s.phase, q: QS[s.i], i: s.i + 1, n: QS.length, last: s.i === QS.length - 1, my: s.votes[pid] || null,
        done: Object.keys(s.votes).length, total: ctx.online().length,
        cands: s.cands.map(c => ({ id: c.id, name: c.name })),
      };
      if (s.phase === 'reveal') { v.result = rows(tally(s.votes)); v.top = topOf(v.result); }
      if (s.phase === 'final') {
        v.hist = s.hist.map((h, k) => { const r = rows(h.tally); return { q: QS[k], top: topOf(r), rows: r }; });
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      if (v.phase === 'final') {
        U.set(el, `<h2>🕶️ 팀장님 첫인상 어때 · 최종 결산</h2><p class="muted">질문을 누르면 투표 현황을 볼 수 있어요</p>
          <div class="acc-list">${v.hist.map(h => accHtml(E, h)).join('')}</div>`);
        return;
      }
      if (v.phase === 'setup') {
        const chips = v.cands.length ? v.cands.map(p => `<span class="tag">${E(p.name)}${ui.isHost ? ` <button class="btn small alt" data-a="skip" data-v="${p.id}">✕</button>` : ''}</span>`).join(' ') : '<span class="muted">아직 추가된 사람이 없어요</span>';
        U.set(el, `<h2>🕶️ 팀장님 첫인상 어때</h2><p class="muted">${ui.isHost ? '투표 대상(팀장님)을 이름으로 추가하세요' : '방장이 투표 대상을 정하는 중이에요…'}</p><div class="mt">${chips}</div>
          ${ui.isHost ? `<div class="row-flex mt"><input id="ld-add" maxlength="12" data-enter="#ld-add-btn" placeholder="이름 입력"><button id="ld-add-btn" class="btn alt" data-a="custom" data-input="#ld-add">추가</button></div><button class="btn mt" data-a="start" ${v.cands.length ? '' : 'disabled'}>투표 시작 (${v.cands.length}명)</button>` : ''}`);
        return;
      }
      let body;
      if (v.phase === 'vote') {
        body = `<div class="pick-grid">${v.cands.map(p => `<button class="pick ${v.my === p.id ? 'sel' : ''}" data-a="vote" data-v="${p.id}">${E(p.name)}</button>`).join('')}</div>
          <p class="muted mt">투표 ${v.done} / ${v.total}명 · 익명이에요 · 모두 투표하면 자동 공개돼요</p>
          ${ui.isHost ? '<button class="btn alt" data-a="reveal">지금 공개</button>' : ''}`;
      } else {
        body = `<div class="role"><div>🕶️ 오늘의 주인공</div><div class="w">${v.top.map(E).join(' · ')}</div></div>
          <ul class="list">${v.result.map(r => `<li>${E(r.name)} <b>${'🟦'.repeat(r.n)}</b> ${r.n}표</li>`).join('')}</ul>
          ${ui.isHost && !v.last ? '<button class="btn mt" data-a="next">다음 질문</button>' : ''}${v.last && ui.isHost ? '<button class="btn mt" data-a="finish">🎉 최종 결산 보기</button>' : ''}${v.last && !ui.isHost ? '<p class="muted mt">마지막 질문이었어요! 🎉</p>' : ''}`;
      }
      U.set(el, `<h2>🕶️ 팀장님 첫인상 어때</h2><span class="tag">${v.i} / ${v.n}</span><div class="big-q">${E(v.q)}</div>${body}`);
    },
  };
})();
