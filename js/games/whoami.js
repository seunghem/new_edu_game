Games.whoami = (() => {
  const TITLE = '명탐정 코난', TITLE_DESC = '당신은 너무 많은 것을 알고 있습니다';

  return {
    id: 'whoami', title: '누구게?', emoji: '🕵️', desc: '"나의 의외의 사실" 한 줄을 보고 주인을 맞혀요.', min: 2,
    init() { return { phase: 'collect', facts: {}, order: [], idx: 0, votes: {}, ok: {}, tries: {}, winners: [] }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'submit' && s.phase === 'collect') {
        s.facts[pid] = String(a.v || '').slice(0, 80);
      } else if (a.a === 'begin' && host && s.phase === 'collect' && Object.keys(s.facts).length >= 2) {
        s.order = U.shuffle(Object.keys(s.facts)); s.f = U.scaleFor(s.order.length); s.idx = 0; s.votes = {}; s.phase = 'guess';
      } else if (a.a === 'vote' && s.phase === 'guess') {
        if (pid !== s.order[s.idx] && a.v !== pid) s.votes[pid] = a.v;
      } else if (a.a === 'reveal' && host && s.phase === 'guess') {
        const author = s.order[s.idx];
        for (const [id, g] of Object.entries(s.votes)) {
          s.tries[id] = (s.tries[id] || 0) + 1;
          if (g === author) { ctx.addScore(id, U.sc(30, s.f)); s.ok[id] = (s.ok[id] || 0) + 1; } else ctx.addScore(author, U.sc(5, s.f));
        }
        s.phase = 'reveal';
      } else if (a.a === 'next' && host && s.phase === 'reveal') {
        s.idx++; s.votes = {};
        s.phase = s.idx >= s.order.length ? 'end' : 'guess';
        if (s.phase === 'end') {
          // 가장 많이 맞힌 사람(동점이면 모두)에게 칭호 부여
          const max = Math.max(0, ...Object.values(s.ok));
          s.winners = max ? Object.keys(s.ok).filter(id => s.ok[id] === max) : [];
          for (const id of s.winners) ctx.addTitle(id, TITLE);
        }
      }
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase };
      if (s.phase === 'collect') {
        v.submitted = Object.keys(s.facts); v.mine = s.facts[pid] || '';
      } else if (s.phase === 'end') {
        v.n = s.order.length; v.title = TITLE; v.desc = TITLE_DESC;
        v.winners = s.winners.map(id => U.name(players, id));
        v.rank = Object.keys(s.tries).map(id => ({ name: U.name(players, id), ok: s.ok[id] || 0, n: s.tries[id] }))
          .sort((a, b) => b.ok - a.ok || a.n - b.n);
      } else {
        const author = s.order[s.idx];
        v.fact = s.facts[author]; v.i = s.idx + 1; v.n = s.order.length;
        v.isAuthor = pid === author; v.my = s.votes[pid] || null;
        v.voted = Object.keys(s.votes).length; v.expect = ctx.online().filter(id => id !== author).length;
        if (s.phase === 'reveal') {
          v.author = U.name(players, author);
          v.right = Object.entries(s.votes).filter(([, g]) => g === author).map(([id]) => U.name(players, id));
          v.wrong = Object.entries(s.votes).filter(([, g]) => g !== author).map(([id, g]) => `${U.name(players, id)}→${U.name(players, g)}`);
        }
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      if (v.phase === 'collect') {
        const names = v.submitted.map(id => E(U.name(ui.players, id)));
        U.set(el, `<h2>🕵️ 누구게?</h2><p>나만 아는 <b>의외의 사실</b>을 한 줄로 적어 주세요. 익명으로 공개돼요.</p>
          <p class="muted">예) 어릴 때 꿈이 개그맨이었다 / 라면을 하루 세 끼 먹은 적 있다</p>
          <div class="row-flex"><input id="fact" maxlength="80" data-enter="#fact-btn" placeholder="나의 의외의 사실" value="${E(v.mine)}">
            <button id="fact-btn" class="btn" data-a="submit" data-input="#fact">${v.mine ? '수정' : '제출'}</button></div>
          ${v.mine ? `<p class="mt"><span class="tag ok">제출 완료</span> ${E(v.mine)}</p>` : ''}
          <p class="muted">제출한 사람: ${names.join(', ') || '아직 없음'} (${v.submitted.length}/${ui.players.filter(p => p.online && !p.watch).length})</p>
          ${ui.isHost ? `<button class="btn" data-a="begin" ${v.submitted.length >= 2 ? '' : 'disabled'}>게임 시작</button>` : ''}`);
        return;
      }
      if (v.phase === 'end') { U.set(el, `<h2>🎉 누구게? · 최종 결산</h2><p class="muted">${v.n}개의 사실을 모두 확인했어요.</p>
        ${v.winners.length ? `<div class="role"><div class="title-badge big">${E(v.title)}</div><div class="w">${v.winners.map(E).join(' · ')}</div><div class="muted">“${E(v.desc)}”</div></div>` : '<p class="muted">아무도 맞히지 못했어요 😅</p>'}
        <h3 class="mt">🎯 맞힌 개수</h3>
        <ul class="list">${v.rank.map((r, i) => `<li>${i + 1}. <b>${E(r.name)}</b> ${r.ok} / ${r.n}개</li>`).join('')}</ul>`); return; }
      const cands = ui.players.filter(p => p.id !== ui.me && p.online && !p.watch).map(p =>
        `<button class="pick ${v.my === p.id ? 'sel' : ''}" data-a="vote" data-v="${p.id}" ${v.phase === 'reveal' || v.isAuthor ? 'disabled' : ''}>${E(p.name)}</button>`).join('');
      U.set(el, `<span class="tag">${v.i} / ${v.n}</span><span class="muted">투표 ${v.voted} / ${v.expect}</span>
        <div class="quote">“${E(v.fact)}”</div>
        ${v.phase === 'guess' ? (v.isAuthor ? '<p>👀 이 문장은 <b>내 것</b>이에요. 티 내지 마세요!</p>' : '<p>누가 쓴 문장일까요?</p>') : ''}
        ${v.isAuthor && v.phase === 'guess' ? '' : `<div class="pick-grid">${cands}</div>`}
        ${v.phase === 'reveal' ? `<div class="mt"><p>정답은 <span class="tag ok">${E(v.author)}</span></p>
          <p>🎯 맞힌 사람: ${v.right.map(E).join(', ') || '없음'}</p>
          <p class="muted">❌ ${v.wrong.map(E).join(' / ') || '-'}</p></div>` : ''}
        ${ui.isHost ? `<div class="mt">${v.phase === 'guess' ? '<button class="btn" data-a="reveal">정답 공개</button>' : '<button class="btn" data-a="next">다음</button>'}</div>` : ''}`);
    },
  };
})();
