// 로비 / 방 관리 / 호스트 권위 상태 / 렌더 루프.
// 게임 모듈 인터페이스 (window.Games[id]):
//   { id, title, emoji, desc, min,
//     init(ctx) -> state,
//     act(state, pid, action, ctx) -> (선택) 새 state,
//     view(state, pid, ctx) -> 해당 플레이어에게 보낼 데이터,
//     render(el, view, ui),
//     onEv(el, ev, ui)  // 선택: 실시간 이벤트 수신 }
(() => {
  const $ = s => document.querySelector(s);
  const { esc } = U;
  const G = Games;

  // 탭 단위 ID: 새로고침해도 같은 사람으로 재접속된다
  const pid = sessionStorage.edu_pid || (sessionStorage.edu_pid = Math.random().toString(36).slice(2, 10));
  let editBoard = false; // 방장이 점수판을 수정 중인지
  let isHost = false, code = '', myName = '', view = null, curScene = null, leaving = false;

  // ---------- 호스트 상태 ----------
  const H = { players: [], scene: 'lobby', gs: null, quiet: false };

  const ctx = {
    players: () => H.players,
    // 게임 참가자 (진행만 하는 방장은 제외)
    online: () => H.players.filter(p => p.online && !p.watch).map(p => p.id),
    isHost: id => id === pid,
    addScore: (id, n) => { const p = H.players.find(x => x.id === id); if (p) p.score += n; },
    addTitle: (id, t) => { const p = H.players.find(x => x.id === id); if (p) { p.titles = p.titles || []; if (!p.titles.includes(t)) p.titles.push(t); } },
    quiet: () => { H.quiet = true; },
    push: () => pushAll(),
    relay: (ev, except) => {
      for (const p of H.players) {
        if (!p.online || p.id === except) continue;
        if (p.id === pid) onEvent(ev); else Net.sendTo(p.id, { t: 'ev', ev });
      }
    },
  };

  function uniqueName(id, name) {
    name = (name || '익명').trim().slice(0, 10) || '익명';
    let n = name, i = 2;
    while (H.players.some(p => p.id !== id && p.name === n)) n = name + i++;
    return n;
  }

  function buildView(id) {
    const v = {
      t: 'view', code, hostId: pid, scene: H.scene,
      players: H.players.map(p => ({ id: p.id, name: p.name, online: p.online, score: p.score, titles: p.titles || [], watch: !!p.watch })),
      gv: null,
    };
    if (H.scene !== 'lobby') v.gv = G[H.scene].view(H.gs, id, ctx);
    return v;
  }

  function pushAll() {
    for (const p of H.players) {
      if (!p.online) continue;
      const v = buildView(p.id);
      if (p.id === pid) onView(v); else Net.sendTo(p.id, v);
    }
  }

  // 방장이 게임에 참여하지 않으면(진행만) 참가자 목록에서 제외된다
  function startGame(id, hostPlays) {
    const g = G[id];
    if (!g) return;
    for (const p of H.players) p.watch = p.id === pid && !hostPlays;
    if (ctx.online().length < g.min) { for (const p of H.players) p.watch = false; return; }
    H.scene = id;
    H.gs = g.init(ctx);
  }
  // 진행자(방장) 전용 조작 — 관전 중인 방장은 이 동작만 허용된다
  const HOST_ACTS = new Set(['start', 'begin', 'reveal', 'next', 'force', 'tovote', 'tally', 'finish', 'again', 'skip', 'custom', 'blind']);

  function onHostMsg(from, msg) {
    try {
      if (msg.t === 'hello') {
        let p = H.players.find(x => x.id === msg.pid);
        if (p) { p.online = true; p.name = uniqueName(p.id, msg.name || p.name); }
        else H.players.push({ id: msg.pid, name: uniqueName(msg.pid, msg.name), online: true, score: 0 });
        pushAll();
        return;
      }
      if (!H.players.some(p => p.id === from)) return;
      if (msg.t === 'start' && from === pid) { startGame(msg.game, msg.play !== false); pushAll(); }
      else if (msg.t === 'lobby' && from === pid) { H.scene = 'lobby'; H.gs = null; for (const p of H.players) p.watch = false; pushAll(); }
      else if (msg.t === 'setScores' && from === pid && msg.scores) {
        for (const p of H.players) {
          if (!(p.id in msg.scores)) continue;
          const n = Math.round(Number(msg.scores[p.id]));
          if (Number.isFinite(n)) p.score = Math.max(-1000000, Math.min(1000000, n));
        }
        pushAll();
      } else if (msg.t === 'resetScore' && from === pid) { for (const p of H.players) p.score = 0; pushAll(); }
      else if (msg.t === 'act' && H.scene !== 'lobby') {
        const me = H.players.find(p => p.id === from);
        if (me.watch && !HOST_ACTS.has((msg.a || {}).a)) return;
        H.quiet = false;
        const r = G[H.scene].act(H.gs, from, msg.a || {}, ctx);
        if (r) H.gs = r;
        if (!H.quiet) pushAll();
      }
    } catch (e) { console.error(e); }
  }

  function onHostLeave(id) {
    const p = H.players.find(x => x.id === id);
    if (p) { p.online = false; pushAll(); }
  }

  // ---------- 전송 ----------
  function send(msg) { if (isHost) onHostMsg(pid, msg); else Net.sendHost(msg); }
  const sendAct = a => send({ t: 'act', a });

  // ---------- 수신 / 렌더 ----------
  const stage = $('#stage');

  function ui() {
    const meP = view.players.find(p => p.id === pid);
    return { me: pid, hostId: view.hostId, isHost, watch: !!(meP && meP.watch), players: view.players, send: sendAct };
  }

  function onView(v) { view = v; render(); }
  function onEvent(ev) {
    if (!view || view.scene === 'lobby') return;
    const g = G[view.scene];
    if (g && g.onEv) g.onEv(stage, ev, ui());
  }
  function onClientMsg(m) {
    if (m.t === 'view') onView(m);
    else if (m.t === 'ev') onEvent(m.ev);
  }

  function renderBar() {
    $('#room-code').textContent = view.code;
    $('#chips').innerHTML = view.players.map(p =>
      `<span class="chip ${p.online ? '' : 'off'} ${p.id === pid ? 'me' : ''}">${p.id === view.hostId ? '👑 ' : ''}${esc(p.name)}${p.watch ? ' 👁진행' : ''}</span>`).join('');
    stage.classList.toggle('watching', ui().watch);
    renderBoard();
    $('#btn-lobby').classList.toggle('hidden', !(isHost && view.scene !== 'lobby'));
  }

  function renderBoard() {
    const board = $('#board');
    const sorted = [...view.players].sort((a, b) => b.score - a.score);
    if (isHost && editBoard) {
      // 수정 중에는 입력칸이 지워지지 않도록 한 번만 그린다
      if (board.dataset.editing) return;
      board.dataset.editing = '1';
      board.innerHTML = '<h3>🏆 점수판 수정</h3>' + sorted.map(p =>
        `<div class="row"><span>${esc(p.name)}</span><input class="sc-in" type="number" step="1" data-id="${p.id}" value="${p.score}"></div>`).join('') +
        '<div class="row-flex mt"><button class="btn small" id="sc-save">저장</button><button class="btn small alt" id="sc-cancel">취소</button></div>';
      return;
    }
    delete board.dataset.editing;
    board.innerHTML = `<h3>🏆 점수판${isHost ? ' <button class="btn small alt" id="sc-edit">✏️ 수정</button>' : ''}</h3>` + sorted.map((p, i) =>
      `<div class="row"><span>${i + 1}. ${esc(p.name)}</span><b>${p.score}</b>${(p.titles || []).length ? `<div class="title-grid">${p.titles.map(t => `<span class="title-badge">${esc(t)}</span>`).join('')}</div>` : ''}</div>`).join('');
  }
  $('#board').addEventListener('click', e => {
    if (!isHost) return;
    if (e.target.closest('#sc-edit')) { editBoard = true; renderBoard(); return; }
    if (e.target.closest('#sc-cancel')) { editBoard = false; renderBoard(); return; }
    if (e.target.closest('#sc-save')) {
      const scores = {};
      $('#board').querySelectorAll('.sc-in').forEach(i => { if (i.value.trim() !== '') scores[i.dataset.id] = i.value.trim(); });
      editBoard = false;
      send({ t: 'setScores', scores });
      renderBoard();
    }
  });

  function lobbyHtml() {
    const online = view.players.filter(p => p.online).length;
    return `<h2>${isHost ? '어떤 게임을 할까요?' : '진행자가 게임을 고르는 중…'}</h2>
      <p class="muted">현재 접속 ${online}명 · 방 코드 <b>${esc(view.code)}</b></p>
      ${isHost ? '<p class="muted">게임을 고를 때 <b>참여</b>할지, 진행만 하며 <b>관전</b>할지 선택할 수 있어요.</p><button class="btn small alt" id="btn-reset">🔄 점수 초기화</button>' : ''}
      <div class="cards">` + Object.values(G).map(g => {
        const okPlay = online >= g.min, okWatch = online - 1 >= g.min;
        return `<div class="card"><div class="emoji">${g.emoji}</div><h3>${esc(g.title)}</h3><p>${esc(g.desc)}</p>
          <p class="muted">${g.min}명 이상</p>
          ${isHost ? `<div class="stack"><button class="btn" data-start="${g.id}" data-play="1" ${okPlay ? '' : 'disabled'}>${okPlay ? '🎮 참여하며 시작' : '인원 부족'}</button>
            <button class="btn alt" data-start="${g.id}" data-play="0" ${okWatch ? '' : 'disabled'}>👁 진행만 하기</button></div>` : ''}</div>`;
      }).join('') + `</div>`;
  }

  // 입력 중이던 값/포커스를 재렌더 후 복원
  function snapshotInputs() {
    const a = document.activeElement;
    const vals = {};
    stage.querySelectorAll('input[id],textarea[id]').forEach(i => { vals[i.id] = i.value; });
    return { vals, focus: a && a.id && stage.contains(a) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null };
  }
  function restoreInputs(snap) {
    for (const [id, v] of Object.entries(snap.vals)) {
      const el = stage.querySelector('#' + id);
      if (el && el.value !== v) el.value = v;
    }
    if (snap.focus) {
      const el = stage.querySelector('#' + snap.focus.id);
      if (el && document.activeElement !== el) {
        el.focus();
        try { el.setSelectionRange(snap.focus.s, snap.focus.e); } catch (e) { /* noop */ }
      }
    }
  }

  function render() {
    renderBar();
    if (view.scene !== curScene) { stage.innerHTML = ''; stage._last = undefined; stage._st = {}; curScene = view.scene; }
    if (view.scene === 'lobby') { U.set(stage, lobbyHtml()); return; }
    const snap = snapshotInputs();
    G[view.scene].render(stage, view.gv, ui());
    restoreInputs(snap);
  }

  // ---------- 이벤트 위임 ----------
  stage.addEventListener('click', e => {
    const s = e.target.closest('[data-start]');
    if (s && !s.disabled) { send({ t: 'start', game: s.dataset.start, play: s.dataset.play !== '0' }); return; }
    if (e.target.closest('#btn-reset')) { if (confirm('모든 참가자의 점수를 0으로 초기화할까요?')) send({ t: 'resetScore' }); return; }
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    if (ui().watch && !HOST_ACTS.has(b.dataset.a)) { toast('진행만 하는 중이라 참여할 수 없어요'); return; }
    const a = { a: b.dataset.a };
    if ('v' in b.dataset) a.v = b.dataset.v;
    if (b.dataset.input) {
      const inp = stage.querySelector(b.dataset.input);
      const v = inp ? inp.value.trim() : '';
      if (!v && !b.dataset.opt) return;
      if (v) { a.v = v; if (!b.dataset.keep) inp.value = ''; }
    }
    sendAct(a);
  });
  stage.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) {
      e.preventDefault();
      const b = stage.querySelector(e.target.dataset.enter);
      if (b) b.click();
    }
  });
  // 저지연 입력: [data-p] 포인터다운, 키보드 (게임 모듈의 onPtr / onKey 로 전달)
  stage.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-p]');
    if (!b || b.disabled || !view || view.scene === 'lobby') return;
    const g = G[view.scene];
    if (g && g.onPtr) g.onPtr(stage, b.dataset.p, ui());
  });
  const forwardKey = down => e => {
    if (!view || view.scene === 'lobby' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const g = G[view.scene];
    if (g && g.onKey) g.onKey(stage, e, down, ui());
  };
  window.addEventListener('keydown', forwardKey(true));
  window.addEventListener('keyup', forwardKey(false));
  $('#btn-lobby').addEventListener('click', () => { if (confirm('게임을 끝내고 로비로 돌아갈까요?')) send({ t: 'lobby' }); });
  $('#btn-copy').addEventListener('click', async () => {
    const url = location.origin + location.pathname + '?room=' + code;
    try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); }
    catch (e) { prompt('링크를 복사하세요', url); }
  });

  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2500);
  }

  // ---------- 방 만들기 / 입장 ----------
  function showRoom() { $('#home').classList.add('hidden'); $('#room').classList.remove('hidden'); }
  function readName() {
    const n = $('#name').value.trim().slice(0, 10);
    if (!n) { toast('닉네임을 입력해 주세요'); $('#name').focus(); return null; }
    localStorage.edu_name = n; myName = n; return n;
  }
  function errText(e) {
    if (e && e.type === 'peer-unavailable') return '방을 찾을 수 없어요. 코드를 확인해 주세요.';
    if (e && e.message === 'timeout') return '연결 시간이 초과됐어요. 네트워크(사내망 WebRTC 차단 여부)를 확인해 주세요.';
    return '연결에 실패했어요: ' + ((e && (e.type || e.message)) || e);
  }

  $('#btn-create').addEventListener('click', async () => {
    const n = readName(); if (!n) return;
    $('#btn-create').disabled = true;
    try {
      code = await Net.host({ onMsg: onHostMsg, onLeave: onHostLeave });
      isHost = true;
      H.players = [{ id: pid, name: n, online: true, score: 0 }];
      showRoom(); pushAll();
    } catch (e) { toast(errText(e)); }
    $('#btn-create').disabled = false;
  });

  async function joinRoom(c, retry) {
    try {
      await Net.join(c, { pid, name: myName }, {
        onMsg: onClientMsg,
        onClose: () => { if (!leaving) { setBanner(true); setTimeout(() => joinRoom(c, true), 2500); } },
      });
      code = c; setBanner(false); showRoom();
    } catch (e) {
      if (retry) setTimeout(() => joinRoom(c, true), 2500);
      else { toast(errText(e)); $('#btn-join').disabled = false; }
    }
  }
  function setBanner(on) { $('#banner').classList.toggle('hidden', !on); }

  $('#btn-join').addEventListener('click', () => {
    const n = readName(); if (!n) return;
    const c = $('#code').value.trim().toUpperCase();
    if (c.length !== 4) { toast('방 코드 4자리를 입력해 주세요'); return; }
    $('#btn-join').disabled = true;
    joinRoom(c, false);
  });
  $('#code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase(); });

  window.addEventListener('beforeunload', e => {
    if (isHost && H.players.length > 1) { e.preventDefault(); e.returnValue = ''; }
  });

  // 초기화
  $('#name').value = localStorage.edu_name || '';
  // 진행자(방 만들기) / 참가자(코드 입장) 모드 전환. 초대 링크(?room=)로 오면 참가자 모드로 고정된다.
  function setMode(m) {
    $('#pane-host').classList.toggle('hidden', m !== 'host');
    $('#pane-join').classList.toggle('hidden', m !== 'join');
    $('#tab-host').classList.toggle('sel', m === 'host');
    $('#tab-join').classList.toggle('sel', m === 'join');
    $('#home-hint').textContent = m === 'host'
      ? '진행자가 방을 만들면 4자리 방 코드가 생겨요. 참가자에게 코드나 링크를 공유하세요.'
      : '진행자에게 받은 방 코드를 입력하고 입장하세요.';
  }
  $('#tab-host').addEventListener('click', () => setMode('host'));
  $('#tab-join').addEventListener('click', () => setMode('join'));
  const q = new URLSearchParams(location.search).get('room');
  if (q) { $('#code').value = q.toUpperCase().slice(0, 4); $('#tabs').classList.add('hidden'); setMode('join'); }
  else setMode('host');
})();
