// 단어 구름: 칠판에 분필로 쓰듯, 입력된 단어가 빈 공간 아무 데나 랜덤하게 나타난다.
Games.wordcloud = (() => {
  const TOPICS = [
    '입사하고 가장 먼저 든 생각은?',
    '직장인이 된 나에게 필요한 것은?',
    '내가 생각하는 이상적인 회사는?',
    '회사에서 가장 기대되는 것은?',
    '회사에서 가장 걱정되는 것은?',
    '첫 월급을 받으면 가장 먼저 하고 싶은 것은?',
    '회사에서 가장 많이 하게 될 것 같은 말은?',
    '한 달 휴가가 있으면 하고 싶은 것은?',
    '올해 꼭 이루고 싶은 것은?',
    '나만의 스트레스 해소법은?',
    '쉬는 날 가장 많이 하는 것은?',
    '나를 고장 나게 만드는 것은?',
  ];
  const MAX = 5;
  const CHALK = ['#f4f1de', '#ffd6a5', '#bde0fe', '#caffbf', '#ffc6ff', '#fdffb6', '#ffadad'];

  // 칠판(#wcb)은 직접 DOM을 관리한다: 이미 쓴 글씨는 제자리에 두고, 새 단어만 빈 곳에 추가
  function sync(board, st, cloud) {
    const keys = new Set(cloud.map(x => U.norm(x.w)));
    for (const [k, span] of Object.entries(st.spans)) if (!keys.has(k)) { span.remove(); delete st.spans[k]; }
    const mx = Math.max(1, ...cloud.map(x => x.n));
    for (const x of cloud) {
      const k = U.norm(x.w);
      let span = st.spans[k];
      const size = 20 + Math.round(x.n / mx * 22) + Math.min(x.n - 1, 4) * 3;
      if (!span) {
        span = document.createElement('span');
        span.className = 'chalk'; span.textContent = x.w;
        span.style.color = CHALK[Math.floor(Math.random() * CHALK.length)];
        span.style.fontSize = size + 'px';
        span.style.visibility = 'hidden';
        board.appendChild(span);
        place(board, span, st);
        span.style.visibility = '';
        st.spans[k] = span;
      } else span.style.fontSize = size + 'px';
    }
  }
  function overlap(a, b) { return Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t)); }
  function place(board, span, st) {
    const W = board.clientWidth, Hh = board.clientHeight;
    const w = span.offsetWidth + 8, h = span.offsetHeight + 4;
    const others = Object.values(st.spans).map(s => ({ l: s.offsetLeft, t: s.offsetTop, r: s.offsetLeft + s.offsetWidth, b: s.offsetTop + s.offsetHeight }));
    let best = null;
    for (let i = 0; i < 80; i++) {
      const l = Math.random() * Math.max(1, W - w), t = Math.random() * Math.max(1, Hh - h);
      const box = { l, t, r: l + w, b: t + h };
      const cost = others.reduce((c, o) => c + overlap(box, o), 0);
      if (!best || cost < best.cost) best = { l, t, cost };
      if (cost === 0) break;
    }
    span.style.left = best.l + 'px'; span.style.top = best.t + 'px';
    span.style.transform = `rotate(${Math.round((Math.random() - .5) * 28)}deg)`;
  }

  return {
    id: 'wordcloud', title: '단어 구름', emoji: '☁️', desc: '칠판에 낙서하듯, 떠오르는 단어를 던져 보세요.', min: 1,
    init() { return { topics: U.shuffle(TOPICS), i: 0, words: {} }; },
    act(s, pid, a, ctx) {
      if (a.a === 'add') {
        const w = String(a.v || '').trim().slice(0, 12);
        const mine = s.words[pid] || (s.words[pid] = []);
        if (w && mine.length < MAX) mine.push(w);
      } else if (a.a === 'next' && ctx.isHost(pid)) {
        const custom = String(a.v || '').trim().slice(0, 40);
        // 직접 쓴 글이 있으면 그것을 다음 주제로 끼워 넣고, 없으면 저장된 주제로 넘어간다
        if (custom) s.topics.splice(s.i + 1, 0, custom);
        s.i = (s.i + 1) % s.topics.length; s.words = {};
      }
    },
    view(s, pid) {
      const cnt = {};
      for (const list of Object.values(s.words)) for (const w of list) { const k = U.norm(w); (cnt[k] = cnt[k] || { w, n: 0 }).n++; }
      return { topic: s.topics[s.i], cloud: Object.values(cnt), mine: (s.words[pid] || []).length, max: MAX };
    },
    render(el, v, ui) {
      const st = el._st;
      if (!st.init) {
        el.innerHTML = '<div id="wch"></div><div id="wcb" class="chalkboard"></div><div id="wcf"></div>';
        st.init = true; st.spans = {}; st.topic = null;
      }
      const board = el.querySelector('#wcb');
      if (st.topic !== v.topic) { board.innerHTML = ''; st.spans = {}; st.topic = v.topic; }
      U.set(el.querySelector('#wch'), `<span class="tag">주제</span><div class="big-q">${U.esc(v.topic)}</div>
        <div class="row-flex"><input id="wc" maxlength="12" data-enter="#wc-btn" placeholder="단어 입력 (${v.mine}/${v.max})" ${v.mine >= v.max ? 'disabled' : ''}>
          <button id="wc-btn" class="btn" data-a="add" data-input="#wc" ${v.mine >= v.max ? 'disabled' : ''}>칠판에 쓰기</button></div>`);
      U.set(el.querySelector('#wcf'), ui.isHost ? '<div class="row-flex mt"><input id="wc-next" maxlength="40" data-enter="#wc-next-btn" placeholder="다음 주제 직접 입력 (비우면 저장된 주제)"><button id="wc-next-btn" class="btn alt" data-a="next" data-input="#wc-next" data-opt="1">다음 주제</button></div>' : '');
      sync(board, st, v.cloud);
    },
  };
})();
