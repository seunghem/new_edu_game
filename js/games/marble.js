// 커피 쏠 사람: 구슬 레이스로 커피 쏠 사람을 정한다. 구슬 = 참가자(+ 방장이 추가하는 NPC), 처음/마지막 도착 구슬이 당첨.
// 물리 시뮬레이션은 시드 기반 + 사칙연산/sqrt 만 사용해서 모든 기기에서 같은 결과가 나온다.
// 호스트는 레이스를 미리(화면 없이) 계산해 순위를 확정하고, 각 기기는 같은 시드로 애니메이션만 재생한다.
Games.marble = (() => {
  const W = 400, L = 2000, R = 10, G = 700, DT = 1 / 120, VIEW_H = 560, VMAX = 520;
  const E_PEG = 0.55, E_WALL = 0.5, E_MM = 0.85, E_SPIN = 0;
  const FUNNEL_Y = L - 400, FUNNEL_GAP = 17; // 깔대기 시작 높이 / 가운데 구멍의 반폭(구슬 한 개씩만 통과)
  // 회전 막대(회전축 위치, fwd=축에서 한쪽 길이, back=반대쪽 길이, 각속도 rad/s: 양수=시계, 음수=시계 반대)
  // 1번: 깔대기 안(양쪽 막대) / 2번: lazygyu/roulette 'Wheel of fortune' 맵의 마지막 막대와 같은 배치 —
  //   관 입구 왼쪽 벽 바깥(왼쪽 44px)에서 깔대기 목 높이에 축을 두고 양쪽 68px 막대가 위쪽 막대와 같은 속도(시계 방향)로 돈다
  const SPINS = [
    { cx: W / 2, cy: FUNNEL_Y - 25, fwd: 72, back: 72, w: 2.4 },
    { cx: W / 2 - FUNNEL_GAP - 44, cy: FUNNEL_Y + 170, fwd: 80, back: 80, w: -2.4, maxHits: 3 },
  ];
    const NPC = ['🐢 거북이', '🐇 토끼', '🦊 여우', '🐧 펭귄', '🐼 판다', '🦄 유니콘', '🐙 문어', '🦖 공룡', '🐸 개구리', '🐝 꿀벌'];
  const COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#748ffc', '#da77f2', '#f783ac', '#a9e34b', '#66d9e8', '#ced4da'];
  const color = i => COLORS[i % COLORS.length];

  function rng(seed) {
    return () => {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function closest(px, py, b) {
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1;
    let t = ((px - b.x1) * dx + (py - b.y1) * dy) / (dx * dx + dy * dy);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return [b.x1 + t * dx, b.y1 + t * dy];
  }

  // 트랙: 좌우 번갈아 달린 경사판(구슬이 지그재그로 흐름) + 엇갈린 핀
  function track(seed) {
    const r = rng(seed ^ 0x9e3779b9), bars = [], pegs = [];
    let left = r() < .5;
    for (let y = 380; y < FUNNEL_Y - 200; y += 440) {
      const len = W * 0.6;
      bars.push(left ? { x1: 0, y1: y, x2: len, y2: y + 80 } : { x1: W, y1: y, x2: W - len, y2: y + 80 });
      left = !left;
    }
    // 마지막 구간: 깔대기 — 모든 구슬이 가운데 좁은 관 하나로 몰려 떨어진다
    const mid = W / 2, fy = FUNNEL_Y, ty = fy + 170;
    bars.push({ x1: 0, y1: fy, x2: mid - FUNNEL_GAP, y2: ty }, { x1: W, y1: fy, x2: mid + FUNNEL_GAP, y2: ty },
      { x1: mid - FUNNEL_GAP, y1: ty, x2: mid - FUNNEL_GAP, y2: ty + 70 }, { x1: mid + FUNNEL_GAP, y1: ty, x2: mid + FUNNEL_GAP, y2: ty + 70 });
    for (let row = 0, y = 170; y < FUNNEL_Y - 40; y += 78, row++) {
      for (let x = row % 2 ? 36 : 72; x < W - 20; x += 72) {
        const px = x + (r() - .5) * 16, py = y + (r() - .5) * 12, pr = 5 + r() * 4;
        if (bars.some(b => { const [cx, cy] = closest(px, py, b); const dx = px - cx, dy = py - cy; return dx * dx + dy * dy < 34 * 34; })) continue;
        pegs.push({ x: px, y: py, r: pr });
      }
    }
    return { bars, pegs };
  }

  function bump(m, cx, cy, rad, e) {
    const dx = m.x - cx, dy = m.y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= rad * rad) return;
    const d = Math.sqrt(d2) || 0.0001, nx = dx / d, ny = dy / d;
    m.x = cx + nx * rad; m.y = cy + ny * rad;
    const vn = m.vx * nx + m.vy * ny;
    if (vn < 0) { m.vx -= (1 + e) * vn * nx; m.vy -= (1 + e) * vn * ny; }
  }

  function makeSim(seed, n, mode) {
    const r = rng(seed), tr = track(seed);
    const slots = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    const gap = n > 1 ? (W - 60) / (n - 1) : 0;
    const ms = slots.map((slot, i) => ({ i, x: 30 + slot * gap, y: 30, vx: (r() - .5) * 80, vy: 0, done: false, slow: 0, hits: [], inC: [] }));
    const sim = { t: 0, spin: SPINS.map(sp => ({ ux: 1, uy: 0, b: { x1: sp.cx - sp.back, y1: sp.cy, x2: sp.cx + sp.fwd, y2: sp.cy } })), order: [], marbles: ms, tr, done: false };
    sim.step = () => {
      const act = ms.filter(m => !m.done);
      // 회전 막대: sin/cos 없이 사칙연산 + sqrt 로만 회전시켜 모든 기기에서 똑같이 움직인다
      SPINS.forEach((sp, k) => {
        const st = sim.spin[k], wd = sp.w * DT, nx0 = st.ux - wd * st.uy, ny0 = st.uy + wd * st.ux, nl = Math.sqrt(nx0 * nx0 + ny0 * ny0);
        st.ux = nx0 / nl; st.uy = ny0 / nl;
        st.b = { x1: sp.cx - st.ux * sp.back, y1: sp.cy - st.uy * sp.back, x2: sp.cx + st.ux * sp.fwd, y2: sp.cy + st.uy * sp.fwd };
      });
      for (const m of act) {
        m.vy += G * DT;
        const sp = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
        if (sp > VMAX) { m.vx *= VMAX / sp; m.vy *= VMAX / sp; }
        m.x += m.vx * DT; m.y += m.vy * DT;
        if (m.x < R) { m.x = R; if (m.vx < 0) m.vx = -m.vx * E_WALL; }
        else if (m.x > W - R) { m.x = W - R; if (m.vx > 0) m.vx = -m.vx * E_WALL; }
        for (const p of tr.pegs) { if (p.y - m.y > R + p.r || m.y - p.y > R + p.r) continue; bump(m, p.x, p.y, p.r + R, E_PEG); }
        for (const b of tr.bars) { if (m.y < b.y1 - 40 || m.y > b.y2 + 40) continue; const c = closest(m.x, m.y, b); bump(m, c[0], c[1], R + 2.5, 0.2); }
        SPINS.forEach((sp, k) => { // 회전 막대와 충돌 (막대 표면 속도를 반영)
          const rr = Math.max(sp.fwd, sp.back); if (m.y < sp.cy - rr - 20 || m.y > sp.cy + rr + 20) return;
          const c = closest(m.x, m.y, sim.spin[k].b), dx = m.x - c[0], dy = m.y - c[1], rad = R + 3.5;
          if (dx * dx + dy * dy >= rad * rad) { m.inC[k] = false; return; }
          // 같은 구슬이 막대에 계속 되튕겨 같은 자리를 맴도는 것을 막기 위해, maxHits 번 맞은 구슬은 그 막대를 통과시킨다(레이스가 끝나도록 보장)
          if (!m.inC[k]) { m.inC[k] = true; m.hits[k] = (m.hits[k] || 0) + 1; }
          if (sp.maxHits && m.hits[k] > sp.maxHits) return;
          const d = Math.sqrt(dx * dx + dy * dy) || 0.0001, nx = dx / d, ny = dy / d;
          m.x = c[0] + nx * rad; m.y = c[1] + ny * rad;
          const svx = -sp.w * (c[1] - sp.cy), svy = sp.w * (c[0] - sp.cx);
          const vn = (m.vx - svx) * nx + (m.vy - svy) * ny;
          if (vn < 0) { const e = E_SPIN; m.vx -= (1 + e) * vn * nx; m.vy -= (1 + e) * vn * ny; }
        });
        // 걸려서 멈추면 살짝 튕겨 준다
        const v2 = m.vx * m.vx + m.vy * m.vy;
        if (v2 < 20 * 20) { m.slow += DT; if (m.slow > 1) { m.slow = 0; m.vx += (r() - .5) * 260; m.vy -= 60 + r() * 60; } } else m.slow = 0;
      }
      for (let a = 0; a < act.length; a++) for (let b = a + 1; b < act.length; b++) {
        const p = act[a], q = act[b], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R) continue;
        const d = Math.sqrt(d2) || 0.0001, nx = dx / d, ny = dy / d, ov = (2 * R - d) / 2;
        p.x -= nx * ov; p.y -= ny * ov; q.x += nx * ov; q.y += ny * ov;
        const vn = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (vn < 0) { const j = -(1 + E_MM) * vn / 2; p.vx -= j * nx; p.vy -= j * ny; q.vx += j * nx; q.vy += j * ny; }
      }
      sim.t += DT;
      const fin = act.filter(m => m.y >= L).sort((a, b) => b.y - a.y);
      for (const m of fin) { m.done = true; sim.order.push(m.i); }
      if (ms.every(m => m.done)) sim.done = true;
      else if (sim.t > 150) { // 안전장치: 못 끝난 구슬은 위치순
        ms.filter(m => !m.done).sort((a, b) => b.y - a.y).forEach(m => { m.done = true; sim.order.push(m.i); });
        sim.done = true;
      }
    };
    return sim;
  }
  function runAll(seed, n, mode) { const s = makeSim(seed, n, mode); while (!s.done) s.step(); return s; }

  // ---------- 게임 로직 ----------
  const MAX_MARBLES = 12;
  const NPC_NAMES = ['🐢 거북이', '🐇 토끼', '🦊 여우', '🐧 펭귄', '🐼 판다', '🦄 유니콘', '🐙 문어', '🦖 공룡', '🐸 개구리', '🐝 꿀벌', '🐶 멍멍이', '🐱 야옹이'];

  function go(s, ctx) {
    const ps = ctx.players();
    s.names = [...ctx.online().map(id => U.name(ps, id)), ...s.npcs];
    if (s.names.length < 2) return;
    s.ids = ctx.online(); s.applied = null; // 구슬 순서 = 접속 참가자(ids) 뒤에 NPC
    s.rid++; s.seed = Math.floor(Math.random() * 1e9);
    const sim = runAll(s.seed, s.names.length, s.mode);
    s.order = sim.order; s.T = sim.t; s.phase = 'race';
    const rid = s.rid;
    setTimeout(() => { if (s.rid === rid && s.phase === 'race') { settle(s, ctx); ctx.push(); } }, s.T * 1000 + 2500);
  }
  function settle(s, ctx) {
    s.phase = 'result';
    s.winner = s.mode === 'first' ? s.order[0] : s.order[s.order.length - 1];
    // 점수 칸에 값이 있으면 당첨된 참가자가 그 점수를 얻는다 (음수도 가능, NPC는 해당 없음)
    if (s.pts && s.winner < s.ids.length) { ctx.addScore(s.ids[s.winner], s.pts); s.applied = s.pts; }
  }
  const parsePts = v => { const n = Math.round(Number(String(v ?? '').trim())); return Number.isFinite(n) ? Math.max(-100000, Math.min(100000, n)) : 0; };

  // ---------- 화면 ----------
  function idle(c, text) {
    const g = c.getContext('2d');
    g.fillStyle = '#0b0b10'; g.fillRect(0, 0, W, VIEW_H);
    g.fillStyle = '#8b8d9a'; g.font = '16px sans-serif'; g.textAlign = 'center'; g.fillText(text, W / 2, VIEW_H / 2);
  }

  function draw(c, run, v) {
    const g = c.getContext('2d'), sim = run.sim;
    const act = sim.marbles.filter(m => !m.done);
    const target = act.length ? (v.mode === 'last' ? Math.min(...act.map(m => m.y)) : Math.max(...act.map(m => m.y))) : L;
    run.cam += (target - VIEW_H * 0.45 - run.cam) * 0.08;
    run.cam = Math.max(0, Math.min(L - VIEW_H + 120, run.cam));
    const cam = run.cam;
    g.fillStyle = '#0b0b10'; g.fillRect(0, 0, W, VIEW_H);
    g.save(); g.translate(0, -cam);
    g.fillStyle = '#4a4d63';
    for (const p of sim.tr.pegs) { if (p.y < cam - 20 || p.y > cam + VIEW_H + 20) continue; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    g.strokeStyle = '#7c8cff'; g.lineWidth = 5; g.lineCap = 'round';
    for (const b of sim.tr.bars) { g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke(); }
    SPINS.forEach((sp, k) => { // 회전 막대
      const b = sim.spin[k].b;
      g.strokeStyle = '#ff8787'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke();
      g.fillStyle = '#ffe066'; g.beginPath(); g.arc(sp.cx, sp.cy, 6, 0, 7); g.fill();
    });
    g.strokeStyle = '#7c8cff'; g.lineWidth = 5;
    for (let x = 0; x < W; x += 20) { g.fillStyle = (x / 20) % 2 ? '#fff' : '#222'; g.fillRect(x, L, 20, 10); g.fillStyle = (x / 20) % 2 ? '#222' : '#fff'; g.fillRect(x, L + 10, 20, 10); }
    g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3;
    for (const m of sim.marbles) {
      if (m.y < cam - 30 || m.y > cam + VIEW_H + 30) continue;
      g.fillStyle = color(m.i); g.beginPath(); g.arc(m.x, m.y, R, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.stroke();
      g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeText(v.names[m.i], m.x, m.y - R - 4);
      g.fillStyle = '#fff'; g.fillText(v.names[m.i], m.x, m.y - R - 4);
    }
    g.restore();
    // 실시간 순위 HUD
    const rank = [...sim.order, ...sim.marbles.filter(m => !m.done).sort((a, b) => b.y - a.y).map(m => m.i)];
    const show = v.mode === 'last' ? rank.slice(-3).map((i, k, a) => [rank.length - a.length + k + 1, i]) : rank.slice(0, 3).map((i, k) => [k + 1, i]);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(6, 6, 150, 18 * show.length + 10);
    g.font = '12px sans-serif'; g.textAlign = 'left';
    show.forEach(([n, i], k) => { g.fillStyle = color(i); g.fillText(`${n}위 ${v.names[i]}`, 12, 24 + k * 18); });
    if (sim.done) { g.fillStyle = '#ececf1'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('🏁 레이스 종료!', W / 2, 60); }
  }

  function startRun(el, st, c, v) {
    const run = { sim: makeSim(v.seed, v.names.length, v.mode), acc: 0, last: performance.now(), cam: 0 };
    st.run = run;
    const loop = now => {
      if (el._st !== st || st.run !== run) return;
      run.acc += Math.min(0.1, (now - run.last) / 1000); run.last = now;
      for (let k = 0; run.acc >= DT && k < 30 && !run.sim.done; k++) { run.sim.step(); run.acc -= DT; }
      if (run.acc > DT * 30) run.acc = 0;
      draw(c, run, st.v);
      if (!run.sim.done) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  return {
    id: 'marble', title: '커피 쏠 사람', emoji: '☕', desc: '구슬 레이스로 오늘 커피 쏠 사람을 정해요! (NPC 추가 가능)', min: 1,
    _sim: { makeSim, runAll },
    init() { return { phase: 'ready', mode: 'last', rid: 0, seed: 0, names: [], npcs: [], npcSeq: 0, order: [], T: 0, winner: null, pts: 0, ids: [], applied: null }; },
    act(s, pid, a, ctx) {
      if (!ctx.isHost(pid) || s.phase === 'race') {
        if (a.a === 'skip' && ctx.isHost(pid) && s.phase === 'race') settle(s, ctx);
        return;
      }
      if (a.a === 'mode' && (a.v === 'first' || a.v === 'last')) s.mode = a.v;
      else if (a.a === 'npc') {
        if (ctx.online().length + s.npcs.length >= MAX_MARBLES) return;
        let name = String(a.v || '').trim().slice(0, 10) || NPC_NAMES[s.npcSeq++ % NPC_NAMES.length];
        const taken = n => s.npcs.includes(n) || ctx.players().some(p => p.name === n);
        for (let i = 2, base = name; taken(name); i++) name = base + i;
        s.npcs.push(name);
      } else if (a.a === 'npcdel') s.npcs.splice(Math.round(+a.v), 1);
      else if (a.a === 'start') { s.pts = parsePts(a.v); go(s, ctx); }
      else if (a.a === 'again' && s.phase === 'result') s.phase = 'ready';
    },
    view(s, pid, ctx) {
      const ps = ctx.players();
      const v = { phase: s.phase, mode: s.mode, rid: s.rid, seed: s.seed, names: s.names, parts: ctx.online().map(id => U.name(ps, id)), npcs: s.npcs, pts: s.pts };
      if (s.phase === 'result') { v.order = s.order; v.winner = s.winner; v.applied = s.applied; v.winnerIsNpc = s.winner >= s.ids.length; }
      return v;
    },
    render(el, v, ui) {
      const st = el._st, E = U.esc;
      if (!st.init) {
        el.innerHTML = '<div id="rci"></div><canvas id="rc" width="400" height="560" style="aspect-ratio:400/560;max-width:400px;margin:10px auto;display:none"></canvas><div id="rcm"></div>';
        st.init = true; st.rid = -1; st.run = null;
        for (const k of ['rci', 'rcm']) el.querySelector('#' + k)._last = undefined;
      }
      st.v = v; st.ui = ui;
      const c = el.querySelector('#rc'), showCv = v.phase === 'race' || v.phase === 'result';
      c.style.display = showCv ? 'block' : 'none';
      if (v.phase === 'race' && st.rid !== v.rid) { st.rid = v.rid; startRun(el, st, c, v); }
      else if (v.phase === 'result' && !st.run && st.rid !== v.rid) { st.rid = v.rid; idle(c, '레이스가 끝났어요'); }
      if (v.phase === 'ready') st.run = null;

      const modeTxt = v.mode === 'first' ? '🥇 처음 도착한 구슬이 당첨' : '🐢 마지막에 도착한 구슬이 당첨';
      const dot = i => `<span style="color:${color(i)}">●</span>`;
      let top = '<h2>☕ 커피 쏠 사람</h2>', mid = '';

      if (v.phase === 'ready' || v.phase === 'result') {
        const total = v.parts.length + v.npcs.length;
        if (v.phase === 'result') {
          top += `<div class="role"><div>☕ 오늘 커피 쏠 사람은?</div><div class="w">${dot(v.winner)} ${E(v.names[v.winner])}</div><div class="muted">${modeTxt}</div>${v.applied ? `<div class="title-badge big mt">${v.applied > 0 ? '+' : ''}${v.applied}점</div>` : v.pts && v.winnerIsNpc ? '<div class="muted">NPC가 당첨되어 점수 변동은 없어요</div>' : ''}</div>
            <h3>도착 순서</h3><ol class="list" style="padding-left:22px">${v.order.map(i => `<li ${i === v.winner ? 'class="cur"' : ''}>${dot(i)} ${E(v.names[i])}</li>`).join('')}</ol>`;
        } else top += '<p>구슬 하나가 참가자 한 명이에요. 레이스 결과로 커피 쏠 사람을 정해요!</p>';
        const chips = [...v.parts.map((n, i) => `<span class="chip">${dot(i)} ${E(n)}</span>`),
          ...v.npcs.map((n, k) => `<span class="chip">${dot(v.parts.length + k)} ${E(n)} <small class="muted">NPC</small>${ui.isHost ? ` <button class="btn small alt" data-a="npcdel" data-v="${k}">✕</button>` : ''}</span>`)].join('');
        mid = `<h3 class="mt">참가 구슬 (${total}개)</h3><div class="chips">${chips || '<span class="muted">참가자가 없어요</span>'}</div>
          ${ui.isHost ? `<div class="row-flex"><input id="npcname" maxlength="10" data-enter="#npcadd" placeholder="NPC 이름" autocomplete="off"><button id="npcadd" class="btn" data-a="npc" data-input="#npcname">＋ 추가</button><button class="btn alt" data-a="npc">＋ 랜덤</button></div>
            <h3 class="mt">당첨 규칙</h3>
            <div class="row-flex"><button class="btn ${v.mode === 'first' ? '' : 'alt'}" data-a="mode" data-v="first">🥇 처음 도착</button><button class="btn ${v.mode === 'last' ? '' : 'alt'}" data-a="mode" data-v="last">🐢 마지막 도착</button><input id="mpts" type="number" step="1" inputmode="numeric" placeholder="당첨 점수 (예: 200, -200)" value="${v.pts || ''}" autocomplete="off"></div>
            <p class="muted">점수 칸이 비어 있으면 점수 변동이 없어요. 값이 있으면 당첨된 사람이 그 점수를 얻어요 (음수 가능).</p>
            <button class="btn big" data-a="start" data-input="#mpts" data-opt="1" data-keep="1" ${total >= 2 ? '' : 'disabled'}>🚦 ${v.phase === 'result' ? '다시 ' : ''}레이스 시작</button>`
          : `<p class="muted mt">당첨 규칙: <b>${modeTxt}</b>${v.pts ? ` · 당첨 점수 <b>${v.pts > 0 ? '+' : ''}${v.pts}</b>` : ''}</p><p class="muted">진행자가 시작하기를 기다려요…</p>`}`;
      } else {
        top += `<span class="tag">${modeTxt}</span>`;
        mid = ui.isHost ? '<button class="btn alt" data-a="skip">결과 바로 보기</button>' : '';
      }
      U.set(el.querySelector('#rci'), top);
      U.set(el.querySelector('#rcm'), mid);
    },
  };
})();
