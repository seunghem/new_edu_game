// 닷지: 방향키(또는 WASD / 화면 드래그)로 총알을 피해 오래 살아남기.
// 모두 같은 시드의 총알 패턴으로 각자 플레이하고, 생존 시간으로 순위를 매긴다.
Games.dodge = (() => {
  const W = 600, H = 400, PR = 5, BR = 4, SPEED = 230, PTS = [100, 70, 50, 30, 20, 10], TITLE = '회피형 인간';

  function rng(seed) {
    return () => {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function finish(s, ctx) {
    s.phase = 'result';
    const ent = Object.entries(s.res).sort((a, b) => b[1] - a[1]);
    ent.forEach(([id], i) => ctx.addScore(id, PTS[Math.min(i, PTS.length - 1)]));
    // 가장 오래 살아남은 사람(동점이면 모두)에게 칭호
    s.winners = ent.length ? ent.filter(([, ms]) => ms === ent[0][1]).map(([id]) => id) : [];
    for (const id of s.winners) ctx.addTitle(id, TITLE);
  }

  function idle(c, text) {
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#8b8d9a'; g.font = '20px sans-serif'; g.textAlign = 'center'; g.fillText(text, W / 2, H / 2);
  }

  function startRun(el, st, c, v) {
    const run = { p: { x: W / 2, y: H / 2 }, bullets: [], rand: rng(v.seed), cd: 3, t: 0, spawn: 0.2, over: false, last: performance.now() };
    st.run = run;
    const g = c.getContext('2d');
    const loop = now => {
      if (el._st !== st || st.run !== run) return;
      const dt = Math.min(0.05, (now - run.last) / 1000); run.last = now;
      // 이동
      let dx = 0, dy = 0; const k = st.keys;
      if (k.arrowleft || k.a) dx -= 1; if (k.arrowright || k.d) dx += 1;
      if (k.arrowup || k.w) dy -= 1; if (k.arrowdown || k.s) dy += 1;
      if (st.target && !dx && !dy) {
        const tx = st.target.x - run.p.x, ty = st.target.y - run.p.y, d = Math.hypot(tx, ty);
        if (d > 3) { dx = tx / d; dy = ty / d; }
      }
      const m = Math.hypot(dx, dy) || 1;
      if (dx || dy) { run.p.x += dx / m * SPEED * dt; run.p.y += dy / m * SPEED * dt; }
      run.p.x = Math.max(PR, Math.min(W - PR, run.p.x)); run.p.y = Math.max(PR, Math.min(H - PR, run.p.y));
      // 총알
      if (run.cd > 0) run.cd -= dt;
      else if (!run.over) {
        run.t += dt; run.spawn -= dt;
        while (run.spawn <= 0) {
          // 시간이 지날수록 발사 간격이 줄고, 한 번에 나오는 총알 수도 계속 늘어난다 (8초마다 +1, 최대 9발)
          run.spawn += Math.max(0.1, 0.34 - run.t * 0.005);
          const n = Math.min(9, 1 + Math.floor(run.t / 8));
          for (let i = 0; i < n; i++) {
            const side = Math.floor(run.rand() * 4), f = run.rand();
            const x = side === 0 ? f * W : side === 1 ? W : side === 2 ? f * W : 0;
            const y = side === 0 ? 0 : side === 1 ? f * H : side === 2 ? H : f * H;
            const tx = run.p.x + (run.rand() - .5) * 90, ty = run.p.y + (run.rand() - .5) * 90;
            const d = Math.hypot(tx - x, ty - y) || 1, sp = Math.min(350, 135 + run.rand() * 85 + run.t * 3);
            run.bullets.push({ x, y, vx: (tx - x) / d * sp, vy: (ty - y) / d * sp });
          }
        }
        for (const b of run.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
        run.bullets = run.bullets.filter(b => b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30);
        if (run.bullets.some(b => Math.hypot(b.x - run.p.x, b.y - run.p.y) < PR + BR - 1)) {
          run.over = true; st.local = Math.round(run.t * 1000); st.localRid = v.rid;
          st.ui.send({ a: 'dead', v: st.local });
        }
      }
      // 그리기
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ff6b6b';
      for (const b of run.bullets) { g.beginPath(); g.arc(b.x, b.y, BR, 0, 7); g.fill(); }
      g.fillStyle = run.over ? '#555' : '#7c8cff';
      g.beginPath(); g.arc(run.p.x, run.p.y, PR, 0, 7); g.fill();
      g.fillStyle = '#ececf1'; g.font = 'bold 22px sans-serif'; g.textAlign = 'left';
      g.fillText(run.t.toFixed(2) + '초', 12, 28);
      g.fillStyle = '#ff6b6b'; g.font = 'bold 16px sans-serif'; g.textAlign = 'right';
      g.fillText('LEVEL ' + (1 + Math.floor(run.t / 8)), W - 12, 26); g.textAlign = 'left'; g.fillStyle = '#ececf1'; g.font = 'bold 22px sans-serif';
      g.textAlign = 'center'; g.font = 'bold 48px sans-serif';
      if (run.cd > 0) g.fillText(Math.ceil(run.cd), W / 2, H / 2 - 30);
      if (run.over) { g.fillStyle = '#ff6b6b'; g.fillText('GAME OVER', W / 2, H / 2); g.font = '22px sans-serif'; g.fillStyle = '#ececf1'; g.fillText(run.t.toFixed(2) + '초 생존', W / 2, H / 2 + 36); return; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  function setup(el, st) {
    el.innerHTML = '<div id="dgi"></div><canvas id="dg" width="600" height="400"></canvas><div id="dgm"></div>';
    for (const k of ['dgi', 'dgm']) el.querySelector('#' + k)._last = undefined;
    const c = el.querySelector('#dg');
    st.keys = {}; st.init = true; st.rid = -1; st.run = null; st.target = null;
    const pos = e => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); st.target = pos(e); });
    c.addEventListener('pointermove', e => { if (st.target) st.target = pos(e); });
    const up = () => { st.target = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    idle(c, '시작을 기다리는 중…');
  }

  return {
    id: 'dodge', title: '피해봐', emoji: '🔫', desc: '방향키로 총알을 피해 끝까지 살아남아라!', min: 1,
    init() { return { phase: 'ready', rid: 0, seed: 0, res: {}, winners: [] }; },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid);
      if (a.a === 'start' && host && s.phase !== 'play') { s.phase = 'play'; s.rid++; s.seed = Math.floor(Math.random() * 1e9); s.res = {}; }
      else if (a.a === 'dead' && s.phase === 'play' && !(pid in s.res)) {
        s.res[pid] = Math.max(0, Math.min(600000, Math.round(+a.v || 0)));
        if (ctx.online().every(id => id in s.res)) finish(s, ctx);
      } else if (a.a === 'finish' && host && s.phase === 'play') finish(s, ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players();
      const v = { phase: s.phase, rid: s.rid, seed: s.seed, mine: pid in s.res ? s.res[pid] : null, done: Object.keys(s.res).length, total: ctx.online().length };
      if (s.phase === 'result') { v.winners = s.winners.map(id => U.name(players, id)); v.title = TITLE; }
      if (s.phase === 'result') v.board = Object.entries(s.res).sort((a, b) => b[1] - a[1]).map(([id, ms]) => ({ name: U.name(players, id), ms }));
      return v;
    },
    onKey(el, e, down) {
      const st = el._st; if (!st || !st.init) return;
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'].includes(k)) { st.keys[k] = down; e.preventDefault(); }
    },
    render(el, v, ui) {
      const st = el._st, E = U.esc;
      if (!st.init) setup(el, st);
      st.ui = ui;
      const c = el.querySelector('#dg');
      if (v.phase === 'play' && st.rid !== v.rid && ui.watch) { st.rid = v.rid; idle(c, '진행 중… (진행자 관전)'); }
      else if (v.phase === 'play' && st.rid !== v.rid) { st.rid = v.rid; startRun(el, st, c, v); }
      if (v.phase !== 'play' && st.run) { st.run = null; if (v.phase === 'ready') idle(c, '시작을 기다리는 중…'); }
      let info, msg = '';
      if (v.phase === 'ready') info = '<h2>🔫 피해봐</h2><p>방향키(또는 WASD, 모바일은 화면 드래그)로 총알을 피하세요. 오래 버틴 순서대로 점수를 받아요!</p>';
      else if (v.phase === 'play') info = `<p class="muted">완주(탈락) ${v.done} / ${v.total}명 ${v.mine !== null ? '· 내 기록 ' + (v.mine / 1000).toFixed(2) + '초' : ''}</p>`;
      else info = '<h3>🏁 최종 결산</h3>';
      if (v.phase === 'result') msg = `${v.winners.length ? U.winBox('🏆 최후의 생존자', v.winners, v.title) : ''}<ul class="list">${v.board.map((r, i) => `<li>${i + 1}위 <b>${E(r.name)}</b> — ${(r.ms / 1000).toFixed(2)}초</li>`).join('')}</ul>`;
      if (ui.isHost) msg += v.phase === 'play' ? '<button class="btn alt mt" data-a="finish">지금 결과 보기</button>' : `<button class="btn mt" data-a="start">${v.phase === 'ready' ? '시작' : '다시 하기'}</button>`;
      U.set(el.querySelector('#dgi'), info);
      U.set(el.querySelector('#dgm'), msg);
    },
  };
})();
