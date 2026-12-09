Games.reflex = (() => {
  const PTS = [100, 70, 50, 30, 20, 10], TAP_MS = 10000, RT_ROUNDS = 3;
  const TITLES = { reaction: '인간 광센서', tap: '인간 매크로' };

  function begin(s, ctx) {
    s.phase = 'run'; s.rid++; s.res = {};
    const rid = s.rid, mode = s.mode;
    const delay = mode === 'reaction' ? 2000 + Math.random() * 3500 : 1800;
    setTimeout(() => { if (s.rid === rid && s.phase === 'run') ctx.relay({ type: mode === 'reaction' ? 'go' : 'tapstart', rid }); }, delay);
  }
  function finish(s, ctx) {
    const ent = Object.entries(s.res);
    const ok = s.mode === 'reaction' ? ent.filter(([, v]) => v > 0).sort((a, b) => a[1] - b[1]) : ent.sort((a, b) => b[1] - a[1]);
    // 라운드 순위점(100/70/…)을 합산해 두고, 마지막 라운드 뒤 합계 순위로 한 번만 점수를 지급한다
    ok.forEach(([id], i) => { s.tot[id] = (s.tot[id] || 0) + PTS[Math.min(i, PTS.length - 1)]; });
    s.hist.push({ ...s.res });
    if (s.round < s.rounds) { s.phase = 'result'; return; }
    // 마지막 라운드: 최종 결산 + 우승자 칭호 (반응속도=합계 점수, 연타=최다 연타)
    s.phase = 'final';
    const ids = [...new Set(s.hist.flatMap(h => Object.keys(h)))];
    const list = ids.map(id => [id, s.tot[id] || 0]).sort((a, b) => b[1] - a[1]);
    s.fin = U.rankPts(list);
    for (const [id, n] of list) { if (!n) s.fin[id] = 0; ctx.addScore(id, s.fin[id]); }
    const key = s.mode === 'reaction' ? Object.entries(s.tot) : Object.entries(s.res);
    const max = Math.max(0, ...key.map(([, v]) => v));
    s.winners = max ? key.filter(([, v]) => v === max).map(([id]) => id) : [];
    for (const id of s.winners) ctx.addTitle(id, TITLES[s.mode]);
  }

  const mineOf = (v, st) => v.mine !== null ? v.mine : (st.sentRid === v.rid ? st.local : null);

  function paint(el, st) {
    const pad = el.querySelector('#pad'), v = st.v;
    if (!pad || !v) return;
    const mine = mineOf(v, st);
    let cls = 'wait', txt;
    if (v.mode === 'reaction') {
      if (mine !== null) { cls = 'done'; txt = mine < 0 ? '너무 일찍 눌렀어요 ❌' : `${mine}ms ✅ 다른 사람을 기다려요`; }
      else if (st.goRid === v.rid) { cls = 'go'; txt = '지금 클릭!!'; }
      else txt = '빨간색일 땐 기다리세요…\n초록색이 되면 바로 클릭!';
    } else {
      if (mine !== null) { cls = 'done'; txt = `기록 ${mine}회 ✅ 다른 사람을 기다려요`; }
      else if (st.tapRid === v.rid) {
        cls = 'go'; txt = `${st.n}회\n남은 시간 ${Math.max(0, (st.tapEnd - performance.now()) / 1000).toFixed(1)}초`;
      } else txt = '곧 시작해요… 준비!\n시작하면 최대한 빠르게 연타!';
    }
    pad.className = 'pad ' + cls;
    pad.textContent = txt;
  }

  return {
    id: 'reflex', title: '반응속도 · 연타', emoji: '⚡', desc: '초록불에 번개처럼 클릭! 또는 10초 연타 대결.', min: 1,
    init() { return { phase: 'ready', mode: 'reaction', rid: 0, res: {}, round: 0, rounds: 1, tot: {}, fin: {}, hist: [], winners: [] }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && (s.phase === 'ready' || s.phase === 'final') && (a.v === 'reaction' || a.v === 'tap')) {
        s.mode = a.v; s.rounds = a.v === 'reaction' ? RT_ROUNDS : 1; s.round = 1; s.tot = {}; s.fin = {}; s.hist = []; s.winners = [];
        begin(s, ctx);
      } else if (a.a === 'next' && host && s.phase === 'result' && s.round < s.rounds) {
        s.round++; begin(s, ctx);
      } else if (s.phase === 'run' && !(pid in s.res) && ['early', 'react', 'tap'].includes(a.a)) {
        if (a.a === 'early' && s.mode === 'reaction') s.res[pid] = -1;
        else if (a.a === 'react' && s.mode === 'reaction') s.res[pid] = Math.max(1, Math.round(+a.v || 0));
        else if (a.a === 'tap' && s.mode === 'tap') s.res[pid] = Math.max(0, Math.min(500, Math.round(+a.v || 0)));
        else return;
        if (ctx.online().every(id => id in s.res)) finish(s, ctx);
      } else if (a.a === 'finish' && host && s.phase === 'run' && Object.keys(s.res).length) finish(s, ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, mode: s.mode, rid: s.rid, round: s.round, rounds: s.rounds, mine: pid in s.res ? s.res[pid] : null, done: Object.keys(s.res).length, total: ctx.online().length };
      if (s.phase === 'result') {
        v.board = Object.entries(s.res).map(([id, x]) => ({ name: U.name(players, id), v: x }))
          .sort((a, b) => s.mode === 'reaction' ? ((a.v < 0) - (b.v < 0)) || a.v - b.v : b.v - a.v);
      }
      if (s.phase === 'final') {
        const ids = [...new Set(s.hist.flatMap(h => Object.keys(h)))];
        v.rows = ids.map(id => ({ name: U.name(players, id), cells: s.hist.map(h => h[id]), tot: s.tot[id] || 0, pts: s.fin[id] || 0, best: Math.max(0, ...s.hist.map(h => h[id] || 0)) }))
          .sort((a, b) => s.mode === 'reaction' ? b.tot - a.tot : b.best - a.best);
        v.winners = s.winners.map(id => U.name(players, id)); v.title = TITLES[s.mode];
      }
      return v;
    },
    onEv(el, ev, ui) {
      const st = el._st || (el._st = {});
      st.ui = ui;
      if (ev.type === 'go') { st.goRid = ev.rid; st.goAt = performance.now(); }
      else if (ev.type === 'tapstart') {
        st.tapRid = ev.rid; st.n = 0; st.tapEnd = performance.now() + TAP_MS; st.sentRid = null;
        clearInterval(st.tick);
        st.tick = setInterval(() => {
          if (el._st !== st) { clearInterval(st.tick); return; }
          if (performance.now() >= st.tapEnd) {
            clearInterval(st.tick);
            if (st.sentRid !== ev.rid) { st.sentRid = ev.rid; st.local = st.n; st.ui.send({ a: 'tap', v: st.n }); }
          }
          paint(el, st);
        }, 100);
      }
      paint(el, st);
    },
    onPtr(el, key) {
      const st = el._st, v = st && st.v;
      if (key !== 'pad' || !v || v.phase !== 'run' || mineOf(v, st) !== null) return;
      if (v.mode === 'reaction') {
        st.sentRid = v.rid;
        if (st.goRid === v.rid) { st.local = Math.max(1, Math.round(performance.now() - st.goAt)); st.ui.send({ a: 'react', v: st.local }); }
        else { st.local = -1; st.ui.send({ a: 'early' }); }
      } else if (st.tapRid === v.rid && performance.now() < st.tapEnd) st.n++;
      paint(el, st);
    },
    render(el, v, ui) {
      const st = el._st, E = U.esc;
      st.ui = ui; st.v = v;
      const menu = ui.isHost && (v.phase === 'ready' || v.phase === 'final')
        ? `<div class="row-flex mt"><button class="btn" data-a="start" data-v="reaction">⚡ 반응속도 시작 (${RT_ROUNDS}라운드)</button><button class="btn" data-a="start" data-v="tap">👆 10초 연타 시작</button></div>` : '';
      const rtag = v.mode === 'reaction' && v.phase !== 'ready' && v.phase !== 'final' ? `<span class="tag">${v.round} / ${v.rounds} 라운드</span>` : '';
      let body = '';
      if (v.phase === 'ready') body = `<p>${ui.isHost ? '모드를 골라 시작하세요.' : '진행자가 시작하기를 기다려요.'}</p><p class="muted">반응속도는 한 번 시작하면 ${RT_ROUNDS}라운드, 연타는 1라운드예요.</p>`;
      else if (v.phase === 'run') body = `<div id="pad" class="pad wait" data-p="pad"></div>
        <p class="muted mt">제출 ${v.done} / ${v.total}명</p>
        ${ui.isHost ? '<button class="btn alt" data-a="finish">지금 결과 보기</button>' : ''}`;
      else if (v.phase === 'result') body = `<h3>⚡ ${v.round}라운드 결과</h3><ul class="list">${v.board.map((r, i) =>
        `<li>${i + 1}위 <b>${E(r.name)}</b> — ${r.v < 0 ? '부정 출발 ❌' : r.v + 'ms'}</li>`).join('')}</ul>
        ${ui.isHost ? '<button class="btn mt" data-a="next">다음 라운드</button>' : '<p class="muted mt">진행자가 다음 라운드를 시작해요…</p>'}`;
      else {
        const rt = v.mode === 'reaction';
        const head = rt ? Array.from({ length: v.rounds }, (_, i) => `<th>${i + 1}R</th>`).join('') + '<th>순위점 합</th>' : '<th>연타</th>';
        const cell = c => c === undefined ? '–' : rt ? (c < 0 ? '❌' : c + 'ms') : c + '회';
        body = `${v.winners.length ? U.winBox(rt ? '🏆 반응속도 우승' : '🏆 연타 우승', v.winners, v.title) : '<p class="muted">우승자가 없어요 😢</p>'}
          <div class="tbl-wrap"><table class="tbl"><tr><th>순위</th><th>이름</th>${head}<th>점수</th></tr>
          ${v.rows.map((r, i) => `<tr><td>${i + 1}위</td><td><b>${E(r.name)}</b></td>${r.cells.map(c => `<td>${cell(c)}</td>`).join('')}${rt ? `<td>${r.tot}</td>` : ''}<td><b>+${r.pts}</b></td></tr>`).join('')}</table></div>`;
      }
      U.set(el, `<h2>⚡ 반응속도 · 연타${v.phase === 'final' ? ' · 최종 결산' : ''}</h2>${rtag}${body}${menu}`);
      paint(el, st);
    },
  };
})();
