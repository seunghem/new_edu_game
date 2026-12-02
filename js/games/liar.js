Games.liar = (() => {
  const CATS = {
    '음식': ['김치찌개', '피자', '떡볶이', '초밥', '라면', '삼겹살'],
    '동물': ['기린', '펭귄', '고양이', '코끼리', '돌고래', '판다'],
    '장소': ['도서관', '놀이공원', '공항', '편의점', '찜질방', '영화관'],
    '직업': ['소방관', '의사', '요리사', '개발자', '경찰', '선생님'],
    '사물': ['우산', '냉장고', '스마트폰', '안경', '자전거', '텀블러'],
    '회사생활': ['회의', '월급날', '점심시간', '야근', '출근길', '워크숍'],
  };

  function finish(s, ctx) {
    s.phase = 'result';
    if (!s.caught) ctx.addScore(s.liar, 200);
    else if (s.liarOk) ctx.addScore(s.liar, 150);
    else for (const [id, t] of Object.entries(s.votes)) if (t === s.liar) ctx.addScore(id, 100);
  }
  function tally(s, ctx) {
    const cnt = {};
    for (const t of Object.values(s.votes)) cnt[t] = (cnt[t] || 0) + 1;
    const top = Math.max(0, ...Object.values(cnt));
    const tops = Object.keys(cnt).filter(k => cnt[k] === top);
    s.caught = tops.length === 1 && tops[0] === s.liar;
    if (s.caught) s.phase = 'liarGuess'; else finish(s, ctx);
  }
  const LAPS = 2; // 힌트는 두 바퀴 돈다
  function advance(s) { s.turn++; if (s.turn >= s.order.length * LAPS) s.phase = 'vote'; }

  return {
    id: 'liar', title: '라이어 게임', emoji: '🤥', desc: '한 명만 제시어를 몰라요. 설명을 듣고 라이어를 찾아라!', min: 3,
    init(ctx) {
      const cat = U.pick(Object.keys(CATS));
      const order = U.shuffle(ctx.online());
      return { phase: 'clue', cat, word: U.pick(CATS[cat]), order, liar: U.pick(order), turn: 0, clues: [], votes: {}, caught: null, liarOk: null, liarGuess: '' };
    },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'clue' && s.phase === 'clue' && pid === s.order[s.turn % s.order.length] && a.v) {
        s.clues.push({ pid, text: String(a.v).slice(0, 60) }); advance(s);
      } else if (a.a === 'skip' && host && s.phase === 'clue') {
        s.clues.push({ pid: s.order[s.turn % s.order.length], text: '(건너뜀)' }); advance(s);
      } else if (a.a === 'vote' && s.phase === 'vote' && s.order.includes(pid) && s.order.includes(a.v) && a.v !== pid) {
        s.votes[pid] = a.v;
        const need = s.order.filter(id => ctx.online().includes(id)).length;
        if (Object.keys(s.votes).length >= need) tally(s, ctx);
      } else if (a.a === 'tally' && host && s.phase === 'vote') {
        tally(s, ctx);
      } else if (a.a === 'guessWord' && s.phase === 'liarGuess' && pid === s.liar) {
        s.liarGuess = String(a.v).slice(0, 30);
        s.liarOk = U.norm(a.v) === U.norm(s.word);
        finish(s, ctx);
      } else if (a.a === 'again' && host && s.phase === 'result') {
        return Games.liar.init(ctx);
      }
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const nm = id => U.name(players, id);
      const inGame = s.order.includes(pid);
      const v = {
        phase: s.phase, cat: s.cat, inGame, isLiar: pid === s.liar,
        word: (inGame && pid !== s.liar) || s.phase === 'result' ? s.word : null,
        order: s.order.map(id => ({ id, name: nm(id) })), turn: s.turn, laps: LAPS,
        clues: s.clues.map(c => ({ id: c.pid, name: nm(c.pid), text: c.text })),
        my: s.votes[pid] || null, voted: Object.keys(s.votes).length,
      };
      if (s.phase === 'liarGuess') v.wordLen = [...s.word].length;
      if (s.phase === 'result') {
        v.liarName = nm(s.liar); v.caught = s.caught; v.liarOk = s.liarOk; v.liarGuess = s.liarGuess;
        v.tally = Object.entries(s.votes).map(([id, t]) => `${nm(id)}→${nm(t)}`);
      }
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      const role = v.inGame ? (v.isLiar
        ? `<div class="role liar">당신은 <b>🤥 라이어</b>예요!<div class="w">제시어를 몰라요</div><div>카테고리: ${E(v.cat)}</div></div>`
        : `<div class="role">제시어<div class="w">${E(v.word)}</div><div>카테고리: ${E(v.cat)}</div></div>`)
        : `<div class="role">이번 판은 관전 중이에요 (카테고리: ${E(v.cat)})</div>`;
      const n = v.order.length || 1;
      const clues = `<ul class="list">${v.clues.map((c, i) => `${i % n === 0 ? `<li class="muted">— ${Math.floor(i / n) + 1}바퀴 —</li>` : ''}<li><b>${E(c.name)}</b> : ${E(c.text)}</li>`).join('')}</ul>`;
      let body = '';
      if (v.phase === 'clue') {
        const cur = v.order[v.turn % n];
        const myTurn = cur && cur.id === ui.me;
        body = `${clues}<p>${cur ? `🎤 지금은 <b>${E(cur.name)}</b> 차례 (${Math.floor(v.turn / n) + 1}바퀴 · ${v.turn % n + 1}/${n})` : ''}</p>
          <p class="muted">제시어를 직접 말하지 말고, 힌트를 한 문장으로 설명하세요. 라이어는 눈치껏 맞춰 보세요!</p>
          ${myTurn ? `<div class="row-flex"><input id="clue" maxlength="60" data-enter="#clue-btn" placeholder="힌트 한 줄"><button id="clue-btn" class="btn" data-a="clue" data-input="#clue">제출</button></div>` : ''}
          ${ui.isHost ? '<button class="btn alt mt" data-a="skip">이 차례 건너뛰기</button>' : ''}`;
      } else if (v.phase === 'vote') {
        const cands = v.order.filter(p => p.id !== ui.me).map(p =>
          `<button class="pick ${v.my === p.id ? 'sel' : ''}" data-a="vote" data-v="${p.id}" ${v.inGame ? '' : 'disabled'}>${E(p.name)}</button>`).join('');
        body = `${clues}<h3>🗳️ 라이어는 누구? <span class="muted">(${v.voted}명 투표)</span></h3><div class="pick-grid">${cands}</div>
          ${ui.isHost ? '<button class="btn alt mt" data-a="tally">투표 마감</button>' : ''}`;
      } else if (v.phase === 'liarGuess') {
        body = `${clues}<h3>🎯 라이어가 잡혔어요!</h3>
          ${v.isLiar ? `<p>마지막 기회! 제시어를 맞히면 역전이에요.</p><div class="role">제시어는 <b>${v.wordLen}글자</b>예요<div class="w">${'○ '.repeat(v.wordLen)}</div><div class="muted">카테고리: ${E(v.cat)}</div></div><div class="row-flex"><input id="lg" maxlength="30" data-enter="#lg-btn" placeholder="제시어는…"><button id="lg-btn" class="btn" data-a="guessWord" data-input="#lg">제출</button></div>`
            : `<p>라이어가 제시어(${v.wordLen}글자)를 추측하는 중…</p>`}`;
      } else {
        body = `${clues}<h3>결과</h3>
          <p>라이어는 <span class="tag bad">${E(v.liarName)}</span> · 제시어 <span class="tag ok">${E(v.word)}</span></p>
          <p>${v.caught ? (v.liarOk ? `라이어가 잡혔지만 제시어를 맞혔어요 (“${E(v.liarGuess)}”) → 라이어 승리!` : `라이어 검거 성공 + 제시어 추측 실패 (“${E(v.liarGuess)}”) → 시민 승리! 🎉`) : '라이어를 놓쳤어요 → 라이어 승리!'}</p>
          <p class="muted">투표: ${v.tally.map(E).join(' / ')}</p>
          ${ui.isHost ? '<button class="btn" data-a="again">한 판 더</button>' : ''}`;
      }
      U.set(el, `<h2>🤥 라이어 게임</h2>${role}${body}`);
    },
  };
})();
