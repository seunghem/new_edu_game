// 마음이 통해요: 라운드당 5초 안에 한 단어, 총 10라운드. 답이 겹치면 득점.
Games.telepathy = (() => {
  const QS = [
    '"라면" 하면 떠오르는 단어는?', '"여름" 하면 떠오르는 단어는?', '"월요일" 하면 떠오르는 단어는?', '"치킨" 하면 떠오르는 단어는?',
    '"회사" 하면 떠오르는 단어는?', '"주말" 하면 떠오르는 단어는?', '"여행" 하면 떠오르는 단어는?', '"점심" 하면 떠오르는 단어는?',
    '"커피" 하면 떠오르는 단어는?', '"퇴근" 하면 떠오르는 단어는?', '"신입사원" 하면 떠오르는 단어는?', '"비 오는 날" 하면 떠오르는 단어는?',
    '"빨간색" 하면 떠오르는 사물은?', '"바다" 하면 떠오르는 단어는?', '"겨울" 하면 떠오르는 음식은?', '"스트레스" 하면 떠오르는 단어는?',
  ];
  const ROUNDS = 10, DUR = 5000, GRACE = 700;

  function startRound(s, ctx) {
    s.phase = 'answer'; s.ans = {}; s.rid++; s.endAt = Date.now() + DUR;
    const rid = s.rid;
    setTimeout(() => { if (s.rid === rid && s.phase === 'answer') { reveal(s, ctx); ctx.push(); } }, DUR + GRACE);
  }
  function reveal(s, ctx) {
    if (s.phase !== 'answer') return;
    s.phase = 'reveal';
    const g = {};
    for (const [id, w] of Object.entries(s.ans)) (g[U.norm(w)] = g[U.norm(w)] || []).push(id);
    for (const ids of Object.values(g)) if (ids.length >= 2) for (const id of ids) ctx.addScore(id, 30 * ids.length);
  }

  return {
    id: 'telepathy', title: '마음이 통해요', emoji: '🔮', desc: '5초 안에 한 단어! 10라운드 동안 답이 겹치면 득점.', min: 2,
    init() { return { qs: U.shuffle(QS).slice(0, ROUNDS), i: 0, rid: 0, ans: {}, phase: 'ready', endAt: 0 }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && s.phase === 'ready') startRound(s, ctx);
      else if (a.a === 'ans' && s.phase === 'answer' && Date.now() <= s.endAt + GRACE) {
        const w = String(a.v || '').trim().slice(0, 20);
        if (!w) return;
        s.ans[pid] = w;
        if (ctx.online().every(id => id in s.ans)) reveal(s, ctx);
      } else if (a.a === 'next' && host && s.phase === 'reveal') {
        s.i++;
        if (s.i >= ROUNDS) s.phase = 'end'; else startRound(s, ctx);
      } else if (a.a === 'again' && host && s.phase === 'end') return Games.telepathy.init(ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, q: s.qs[s.i], i: s.i + 1, n: ROUNDS, rid: s.rid, left: Math.max(0, s.endAt - Date.now()), mine: s.ans[pid] || '', done: Object.keys(s.ans).length, total: ctx.online().length };
      if (s.phase === 'reveal') {
        const g = {};
        for (const [id, w] of Object.entries(s.ans)) { const k = U.norm(w); (g[k] = g[k] || { word: w, names: [] }).names.push(U.name(players, id)); }
        v.groups = Object.values(g).sort((a, b) => b.names.length - a.names.length);
        v.silent = ctx.online().filter(id => !(id in s.ans)).map(id => U.name(players, id));
      }
      return v;
    },
    render(el, v, ui) {
      const st = el._st, E = U.esc;
      let body;
      if (v.phase === 'ready') {
        body = `<p>같은 질문에 <b>5초 안에</b> 한 단어를 적어요. 다른 사람과 답이 같으면 득점! 총 ${v.n}라운드예요.</p>
          ${ui.isHost ? '<button class="btn" data-a="start">시작</button>' : '<p class="muted">진행자가 시작하기를 기다려요…</p>'}`;
      } else if (v.phase === 'end') {
        body = '<p>🎉 10라운드 끝! 점수판에서 누가 제일 잘 통했는지 확인하세요.</p>' + (ui.isHost ? '<button class="btn" data-a="again">한 판 더</button>' : '');
      } else {
        const head = `<span class="tag">${v.i} / ${v.n}</span><div class="big-q">${E(v.q)}</div>`;
        if (v.phase === 'answer') {
          body = `${head}<div class="big-q" id="cd" style="color:var(--bad)">⏳ 5초</div>
            <div class="row-flex"><input id="ta" maxlength="20" data-enter="#ta-btn" placeholder="떠오르는 단어 하나" value="${E(v.mine)}" autocomplete="off">
            <button id="ta-btn" class="btn" data-a="ans" data-input="#ta">${v.mine ? '수정' : '제출'}</button></div>
            ${v.mine ? `<p class="mt"><span class="tag ok">제출 완료</span> ${E(v.mine)}</p>` : ''}
            <p class="muted">제출 ${v.done} / ${v.total}명</p>`;
        } else {
          body = head + (v.groups.length ? v.groups.map(g => `<div class="quote ${g.names.length >= 2 ? '' : 'muted'}"><b>${E(g.word)}</b>
            <div class="muted">${g.names.map(E).join(', ')} ${g.names.length >= 2 ? `<span class="tag ok">통했다! +${30 * g.names.length}</span>` : ''}</div></div>`).join('') : '<p class="muted">아무도 제출하지 못했어요 😅</p>')
            + (v.silent.length ? `<p class="muted">미제출: ${v.silent.map(E).join(', ')}</p>` : '')
            + (ui.isHost ? `<button class="btn mt" data-a="next">${v.i >= v.n ? '결과 보기' : '다음 라운드'}</button>` : '');
        }
      }
      U.set(el, `<h2>🔮 마음이 통해요</h2>${body}`);
      U.countdown(el, st, v.rid, v.left, v.phase === 'answer');
      // 라운드가 시작되면 입력창에 바로 포커스
      if (v.phase === 'answer' && st.focusRid !== v.rid) { st.focusRid = v.rid; const i = el.querySelector('#ta'); if (i && !ui.watch) i.focus(); }
    },
  };
})();
