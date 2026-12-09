Games.balance = (() => {
  const QS = [
    ['주 4일 근무(월요일 휴무)', '주 4일 근무(금요일 휴무)'],
    ['연봉 10% 인상', '평생 칼퇴 보장'],
    ['회식 주 1회', '회식 절대 없음'],
    ['1시간 늦게 출근', '1시간 일찍 퇴근'],
    ['연봉 20% 인상', '주 4일 근무'],
    ['평생 재택근무', '회사 도보 1분'],
    ['매일 같은 업무', '매일 새로운 업무'],
    ['업무 중 이어폰 금지', '업무 중 커피 금지'],
    ['일주일에 한 번 2시간 회의', '매일 20분 회의'],
    ['일잘러 무서운 선배와 일하기', '일못하는 착한 선배와 일하기'],
    ['매일 1시간씩 야근', '매일 칼퇴, 일주일 한 번 밤샘 근무'],
    ['출근 시간 자유', '퇴근 시간 자유'],
  ];
  const last = s => s.i >= s.qs.length - 1;

  return {
    id: 'balance', title: '밸런스 투표', emoji: '⚖️', desc: 'A vs B, 나는 어느 쪽? 다수의 선택은?', min: 1,
    init() { return { qs: U.shuffle(QS), i: 0, votes: {}, reveal: false }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'vote' && !s.reveal && (a.v === 'A' || a.v === 'B')) s.votes[pid] = a.v;
      else if (a.a === 'reveal' && host) s.reveal = true;
      else if (a.a === 'next' && host && !last(s)) { s.i++; s.votes = {}; s.reveal = false; }
      else if (a.a === 'custom' && host && a.v) {
        const [x, y] = String(a.v).split(/\s*(?:vs|VS|\||\/)\s*/);
        if (x && y) { s.qs.splice(s.i + 1, 0, [x.slice(0, 40), y.slice(0, 40)]); }
      }
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { q: s.qs[s.i], i: s.i, n: s.qs.length, reveal: s.reveal, my: s.votes[pid] || null, voted: Object.keys(s.votes).length, total: ctx.online().length, last: last(s) };
      if (s.reveal) {
        v.names = { A: [], B: [] };
        for (const [id, c] of Object.entries(s.votes)) v.names[c].push(U.name(players, id));
      }
      return v;
    },
    render(el, v, ui) {
      const side = (k, label) => {
        const cnt = v.reveal ? v.names[k].length : 0;
        const pct = v.reveal && v.voted ? Math.round(cnt / v.voted * 100) : 0;
        return `<button class="opt ${v.my === k ? 'sel' : ''}" data-a="vote" data-v="${k}" ${v.reveal ? 'disabled' : ''}>
          ${U.esc(label)}${v.reveal ? `<small>${cnt}명 (${pct}%) ${U.esc(v.names[k].join(', '))}</small><span class="bar" style="width:${pct}%"></span>` : ''}</button>`;
      };
      U.set(el, `<span class="tag">${v.i + 1} / ${v.n}</span><span class="muted">투표 ${v.voted} / ${v.total}명</span>
        <div class="big-q">둘 중 하나만 고른다면?</div>
        <div class="vs">${side('A', v.q[0])}${side('B', v.q[1])}</div>
        ${ui.isHost ? `<div class="mt row-flex">
          ${v.reveal ? '' : '<button class="btn" data-a="reveal">결과 공개</button>'}
          ${v.reveal && !v.last ? '<button class="btn" data-a="next">다음 질문</button>' : ''}
          ${v.reveal && v.last ? '<span class="muted">마지막 질문이었어요 🎉</span>' : ''}</div>
          <div class="mt row-flex"><input id="bcustom" data-enter="#bcustom-btn" placeholder="직접 질문 추가: 짜장 vs 짬뽕"><button id="bcustom-btn" class="btn alt" data-a="custom" data-input="#bcustom">다음에 추가</button></div>` : ''}`);
    },
  };
})();
