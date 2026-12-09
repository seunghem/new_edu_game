// 시간 맞히기: 방장이 목표 시간을 정하고, 시작을 누른 뒤 목표 시간에 가장 가깝게 정지한 사람이 승리.
// 한 판 = 3라운드. 3라운드 오차 합계가 가장 작은 사람이 1등이고, 마지막 결산에서 순위대로 점수를 한 번만 지급한다.
// 목표가 3초 이하면 처음부터 타이머를 숨기고, 그보다 길면 3초 뒤에 숨긴다.
Games.stopwatch = (() => {
  const BLIND_AFTER = 3, ROUNDS = 3, TITLE = '칼퇴 감지 센서', PRESETS = [2, 3, 5, 7, 10, 15, 20, 30];
  const fmt = ms => (ms / 1000).toFixed(3);
  const diffOf = (ms, t) => Math.abs(ms - t * 1000);
  const blindFrom = v => v.target <= BLIND_AFTER ? 0 : (v.blind ? BLIND_AFTER * 1000 : Infinity);
  // 한 라운드의 오차(ms). 기록이 없으면 목표 시간만큼 틀린 것으로 본다.
  const errOf = (h, id) => id in h.res ? diffOf(h.res[id], h.target) : h.target * 1000;

  function reveal(s) {
    s.phase = 'reveal';
    s.hist.push({ target: s.target, res: { ...s.res } });
  }
  function conclude(s, ctx) {
    s.phase = 'final';
    const ids = [...new Set([...s.ids, ...s.hist.flatMap(h => Object.keys(h.res))])];
    const list = ids.map(id => [id, s.hist.reduce((t, h) => t + errOf(h, id), 0)]).sort((a, b) => a[1] - b[1]);
    s.pts = U.rankPts(list);
    for (const [id] of list) ctx.addScore(id, s.pts[id]);
    s.winners = list.length ? list.filter(([, e]) => e === list[0][1]).map(([id]) => id) : [];
    for (const id of s.winners) ctx.addTitle(id, TITLE);
    s.rank = list;
  }

  function paint(el, st) {
    const t = el.querySelector('#swt'), b = el.querySelector('#swb'), v = st.v;
    if (!t || !b || !v || v.phase === 'setup') return;
    const mine = v.mine !== null ? v.mine : (st.localRid === v.rid ? st.local : null);
    if (mine !== null) { t.textContent = fmt(mine) + '초'; b.textContent = '제출 완료'; b.disabled = true; return; }
    b.disabled = v.phase !== 'play';
    if (st.running) {
      const e = performance.now() - st.t0;
      t.textContent = e > blindFrom(v) ? '?.???' : fmt(e);
      b.textContent = '⏹ 정지!';
    } else { t.textContent = v.target <= BLIND_AFTER ? '?.???' : '0.000'; b.textContent = '▶ 시작'; }
  }

  return {
    id: 'stopwatch', title: '시간 맞히기', emoji: '⏱️', desc: '방장이 정한 시간에 정확히 정지! 3라운드 오차 합계가 가장 작은 사람이 1등.', min: 1,
    init() { return { phase: 'setup', rid: 0, target: 10, res: {}, blind: true, round: 0, hist: [], ids: [], rank: [], pts: {}, winners: [] }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && (s.phase === 'setup' || s.phase === 'reveal' || s.phase === 'final')) {
        const t = Math.round(+a.v * 10) / 10;
        if (!(t >= 0.5 && t <= 120)) return;
        if (s.phase === 'reveal') { if (s.round >= ROUNDS) return; s.round++; }
        else { s.round = 1; s.hist = []; s.ids = ctx.online(); s.winners = []; } // 새 판
        s.target = t; s.rid++; s.res = {}; s.phase = 'play';
      } else if (a.a === 'final' && host && s.phase === 'reveal' && s.round >= ROUNDS) conclude(s, ctx);
      else if (a.a === 'stop' && s.phase === 'play' && !(pid in s.res)) {
        s.res[pid] = Math.max(0, Math.min(300000, Math.round(+a.v || 0)));
        if (ctx.online().every(id => id in s.res)) reveal(s);
      } else if (a.a === 'reveal' && host && s.phase === 'play' && Object.keys(s.res).length) reveal(s);
      else if (a.a === 'blind' && host && s.phase === 'play' && !Object.keys(s.res).length) s.blind = !s.blind;
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, rid: s.rid, target: s.target, blind: s.blind, round: s.round, rounds: ROUNDS, mine: pid in s.res ? s.res[pid] : null, done: Object.keys(s.res).length, total: ctx.online().length };
      if (s.phase === 'reveal') {
        v.board = Object.entries(s.res).sort((a, b) => diffOf(a[1], s.target) - diffOf(b[1], s.target))
          .map(([id, ms]) => ({ name: U.name(players, id), ms, diff: ms - s.target * 1000 }));
      }
      if (s.phase === 'final') {
        v.targets = s.hist.map(h => h.target);
        v.rows = s.rank.map(([id, e]) => ({ name: U.name(players, id), sum: e, pts: s.pts[id], cells: s.hist.map(h => (id in h.res ? diffOf(h.res[id], h.target) : null)) }));
        v.winners = s.winners.map(id => U.name(players, id)); v.title = TITLE;
      }
      return v;
    },
    onPtr(el, key) {
      const st = el._st, v = st && st.v;
      if (key !== 'sw' || !v || v.phase !== 'play' || v.mine !== null || st.localRid === v.rid || st.ui.watch) return;
      if (!st.running) {
        st.running = true; st.t0 = performance.now();
        clearInterval(st.tick); st.tick = setInterval(() => { if (el._st !== st) clearInterval(st.tick); else paint(el, st); }, 30);
      } else {
        const ms = Math.round(performance.now() - st.t0);
        st.running = false; clearInterval(st.tick);
        st.local = ms; st.localRid = v.rid;
        st.ui.send({ a: 'stop', v: ms });
      }
      paint(el, st);
    },
    render(el, v, ui) {
      const st = el._st, E = U.esc;
      st.ui = ui;
      if (st.rid !== v.rid) { st.rid = v.rid; st.running = false; clearInterval(st.tick); }
      st.v = v;

      if (v.phase === 'setup' || v.phase === 'reveal' || v.phase === 'final') {
        // 방장이 목표 시간을 정한다 (결과 화면에서도 바로 다음 라운드를 고를 수 있다)
        const host = ui.isHost, last = v.phase === 'reveal' && v.round >= v.rounds;
        const label = v.phase === 'setup' ? '1라운드 목표 시간을 정하세요' : v.phase === 'final' ? '새 게임 · 1라운드 목표 시간' : `다음(${v.round + 1}/${v.rounds}) 라운드 목표 시간`;
        const chooser = last ? (host ? '<button class="btn mt" data-a="final">🏁 최종 결산 보기</button>' : '<p class="muted mt">진행자가 최종 결산을 여는 중…</p>')
          : host
            ? `<p class="mt">${label}</p>
             <div class="tools">${PRESETS.map(p => `<button class="btn alt" data-a="start" data-v="${p}">${p}초</button>`).join('')}</div>
             <div class="row-flex mt"><input id="swcustom" type="number" min="0.5" max="120" step="0.5" placeholder="직접 입력 (초)" data-enter="#swcustom-btn"><button id="swcustom-btn" class="btn" data-a="start" data-input="#swcustom">시작</button></div>`
            : `<p class="muted mt">${v.phase === 'reveal' ? '진행자가 다음 시간을 고르는 중…' : '진행자가 목표 시간을 정하는 중…'}</p>`;
        let res = '';
        if (v.phase === 'reveal') {
          res = `<span class="tag">${v.round} / ${v.rounds} 라운드</span><h3>🏁 목표 ${v.target}초 결과</h3><ul class="list">${v.board.map((r, i) => `<li>${i + 1}위 <b>${E(r.name)}</b> — ${fmt(r.ms)}초 <span class="tag">${r.diff >= 0 ? '+' : '-'}${fmt(Math.abs(r.diff))}</span></li>`).join('')}</ul>`;
        } else if (v.phase === 'final') {
          res = `${v.winners.length ? U.winBox('🏆 오차가 가장 적어요', v.winners, v.title) : ''}
            <div class="tbl-wrap"><table class="tbl"><tr><th>순위</th><th>이름</th>${v.targets.map((t, i) => `<th>${i + 1}R<br><small>${t}초</small></th>`).join('')}<th>오차 합계</th><th>점수</th></tr>
            ${v.rows.map((r, i) => `<tr><td>${i + 1}위</td><td><b>${E(r.name)}</b></td>${r.cells.map(c => `<td>${c === null ? '–' : fmt(c)}</td>`).join('')}<td><b>${fmt(r.sum)}</b></td><td><b>+${r.pts}</b></td></tr>`).join('')}</table></div>`;
        }
        U.set(el, `<h2>⏱️ 시간 맞히기${v.phase === 'final' ? ' · 최종 결산' : ''}</h2>${res}${v.phase === 'setup' ? '<p>방장이 정한 시간에 <b>정확히</b> 정지 버튼을 누르세요! 총 <b>3라운드</b>의 오차 합계가 가장 작은 사람이 1등이에요. 목표가 3초 이하면 처음부터 타이머가 보이지 않아요.</p>' : ''}${chooser}`);
        return;
      }

      U.set(el, `<h2>⏱️ 시간 맞히기</h2><span class="tag">${v.round} / ${v.rounds} 라운드</span>
        <div class="big-q center">🎯 목표 <b>${v.target}초</b></div>
        <p class="center muted">「시작」을 누르고, 목표 시간이 됐다고 느낄 때 「정지」! ${v.target <= BLIND_AFTER ? '<span class="tag">처음부터 타이머 숨김 🙈</span>' : v.blind ? '<span class="tag">3초 후 타이머가 사라져요 🙈</span>' : ''}</p>
        <div class="sw-time" id="swt">0.000</div>
        <button class="btn big" id="swb" data-p="sw">▶ 시작</button>
        <p class="muted mt">제출 ${v.done} / ${v.total}명 · 3라운드 오차 합계로 순위가 정해져요</p>
        ${ui.isHost ? `<div class="row-flex mt"><button class="btn alt" data-a="reveal">지금 공개</button>${v.done === 0 && v.target > BLIND_AFTER ? `<button class="btn alt" data-a="blind">타이머 숨김 ${v.blind ? 'ON' : 'OFF'}</button>` : ''}</div>` : ''}`);
      paint(el, st);
    },
  };
})();
