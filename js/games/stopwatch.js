// 시간 맞히기: 방장이 목표 시간을 정하고, 시작을 누른 뒤 목표 시간에 가장 가깝게 정지한 사람이 승리.
// 목표가 3초 이하면 처음부터 타이머를 숨기고, 그보다 길면 3초 뒤에 숨긴다.
Games.stopwatch = (() => {
  const PTS = [100, 70, 50, 30, 20, 10], BLIND_AFTER = 3, TITLE = '칼퇴 감지 센서', PRESETS = [2, 3, 5, 7, 10, 15, 20, 30];
  const fmt = ms => (ms / 1000).toFixed(3);
  const diffOf = (ms, t) => Math.abs(ms - t * 1000);
  const blindFrom = v => v.target <= BLIND_AFTER ? 0 : (v.blind ? BLIND_AFTER * 1000 : Infinity);

  function reveal(s, ctx) {
    s.phase = 'reveal';
    const ent = Object.entries(s.res).sort((a, b) => diffOf(a[1], s.target) - diffOf(b[1], s.target));
    ent.forEach(([id, ms], i) => ctx.addScore(id, PTS[Math.min(i, PTS.length - 1)] + (diffOf(ms, s.target) <= 100 ? 30 : 0)));
    // 목표 시간에 가장 가까운 사람(동점이면 모두)에게 칭호
    s.winners = ent.length ? ent.filter(([, ms]) => diffOf(ms, s.target) === diffOf(ent[0][1], s.target)).map(([id]) => id) : [];
    for (const id of s.winners) ctx.addTitle(id, TITLE);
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
    id: 'stopwatch', title: '시간 맞히기', emoji: '⏱️', desc: '방장이 정한 시간에 정확히 정지! 가장 가까운 사람이 승리.', min: 1,
    init() { return { phase: 'setup', rid: 0, target: 10, res: {}, blind: true, winners: [] }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && (s.phase === 'setup' || s.phase === 'reveal')) {
        const t = Math.round(+a.v * 10) / 10;
        if (!(t >= 0.5 && t <= 120)) return;
        s.target = t; s.rid++; s.res = {}; s.phase = 'play';
      } else if (a.a === 'stop' && s.phase === 'play' && !(pid in s.res)) {
        s.res[pid] = Math.max(0, Math.min(300000, Math.round(+a.v || 0)));
        if (ctx.online().every(id => id in s.res)) reveal(s, ctx);
      } else if (a.a === 'reveal' && host && s.phase === 'play' && Object.keys(s.res).length) reveal(s, ctx);
      else if (a.a === 'blind' && host && s.phase === 'play' && !Object.keys(s.res).length) s.blind = !s.blind;
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, rid: s.rid, target: s.target, blind: s.blind, mine: pid in s.res ? s.res[pid] : null, done: Object.keys(s.res).length, total: ctx.online().length };
      if (s.phase === 'reveal') {
        v.winners = s.winners.map(id => U.name(players, id)); v.title = TITLE;
        v.board = Object.entries(s.res).sort((a, b) => diffOf(a[1], s.target) - diffOf(b[1], s.target))
          .map(([id, ms]) => ({ name: U.name(players, id), ms, diff: ms - s.target * 1000 }));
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

      if (v.phase === 'setup' || v.phase === 'reveal') {
        // 방장이 목표 시간을 정한다 (결과 화면에서도 바로 다음 라운드를 고를 수 있다)
        const host = ui.isHost;
        const chooser = host
          ? `<p class="mt">${v.phase === 'setup' ? '목표 시간을 정하세요' : '다음 라운드 목표 시간'}</p>
             <div class="tools">${PRESETS.map(p => `<button class="btn alt" data-a="start" data-v="${p}">${p}초</button>`).join('')}</div>
             <div class="row-flex mt"><input id="swcustom" type="number" min="0.5" max="120" step="0.5" placeholder="직접 입력 (초)" data-enter="#swcustom-btn"><button id="swcustom-btn" class="btn" data-a="start" data-input="#swcustom">시작</button></div>`
          : `<p class="muted mt">${v.phase === 'setup' ? '진행자가 목표 시간을 정하는 중…' : '진행자가 다음 시간을 고르는 중…'}</p>`;
        const res = v.phase === 'reveal'
          ? `<h3>🏁 목표 ${v.target}초 · 최종 결산</h3>${v.winners.length ? U.winBox('🏆 가장 정확했어요', v.winners, v.title) : ''}<ul class="list">${v.board.map((r, i) => `<li>${i + 1}위 <b>${E(r.name)}</b> — ${fmt(r.ms)}초 <span class="tag ${Math.abs(r.diff) <= 100 ? 'ok' : ''}">${r.diff >= 0 ? '+' : '-'}${fmt(Math.abs(r.diff))}</span></li>`).join('')}</ul>` : '';
        U.set(el, `<h2>⏱️ 시간 맞히기</h2>${res}${v.phase === 'setup' ? '<p>방장이 정한 시간에 <b>정확히</b> 정지 버튼을 누르세요! 목표가 3초 이하면 처음부터 타이머가 보이지 않아요.</p>' : ''}${chooser}`);
        return;
      }

      U.set(el, `<h2>⏱️ 시간 맞히기</h2>
        <div class="big-q center">🎯 목표 <b>${v.target}초</b></div>
        <p class="center muted">「시작」을 누르고, 목표 시간이 됐다고 느낄 때 「정지」! ${v.target <= BLIND_AFTER ? '<span class="tag">처음부터 타이머 숨김 🙈</span>' : v.blind ? '<span class="tag">3초 후 타이머가 사라져요 🙈</span>' : ''}</p>
        <div class="sw-time" id="swt">0.000</div>
        <button class="btn big" id="swb" data-p="sw">▶ 시작</button>
        <p class="muted mt">제출 ${v.done} / ${v.total}명 · 오차 0.1초 이내는 +30 보너스</p>
        ${ui.isHost ? `<div class="row-flex mt"><button class="btn alt" data-a="reveal">지금 공개</button>${v.done === 0 && v.target > BLIND_AFTER ? `<button class="btn alt" data-a="blind">타이머 숨김 ${v.blind ? 'ON' : 'OFF'}</button>` : ''}</div>` : ''}`);
      paint(el, st);
    },
  };
})();
