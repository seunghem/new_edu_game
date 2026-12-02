Games.mafia = (() => {
  const ROLE = { mafia: '🔪 마피아', doctor: '💉 의사', police: '🕵️ 경찰', citizen: '🙂 시민' };
  const SPECIAL = ['mafia', 'doctor', 'police'];

  function setup(ctx) {
    const ids = U.shuffle(ctx.online()), n = ids.length, roles = {};
    let i = 0;
    for (const m = n >= 7 ? 2 : 1; i < m; i++) roles[ids[i]] = 'mafia';
    roles[ids[i++]] = 'doctor';
    if (n >= 5) roles[ids[i++]] = 'police';
    for (; i < n; i++) roles[ids[i]] = 'citizen';
    return { roles, alive: [...ids], phase: 'reveal', day: 0, night: { kill: {}, save: null, check: null }, acted: {}, lastDeath: null, check: null, votes: {}, out: null, tally: [], winner: null, chat: [] };
  }

  const needAct = (s, ctx) => s.alive.filter(id => ctx.online().includes(id) && SPECIAL.includes(s.roles[id]));

  function winCheck(s, ctx) {
    const m = s.alive.filter(id => s.roles[id] === 'mafia').length, o = s.alive.length - m;
    const w = m === 0 ? 'citizen' : m >= o ? 'mafia' : null;
    if (!w) return false;
    s.winner = w; s.phase = 'end';
    for (const [id, r] of Object.entries(s.roles)) if ((r === 'mafia') === (w === 'mafia')) ctx.addScore(id, 100);
    return true;
  }

  function resolveNight(s, ctx) {
    const cnt = {};
    for (const t of Object.values(s.night.kill)) cnt[t] = (cnt[t] || 0) + 1;
    const top = Math.max(0, ...Object.values(cnt)), tops = Object.keys(cnt).filter(k => cnt[k] === top);
    const target = tops.length ? U.pick(tops) : null;
    s.lastDeath = null;
    if (target && target !== s.night.save) { s.alive = s.alive.filter(id => id !== target); s.lastDeath = target; }
    s.check = s.night.check ? { target: s.night.check, mafia: s.roles[s.night.check] === 'mafia' } : null;
    s.phase = 'day';
    winCheck(s, ctx);
  }

  function tallyVote(s, ctx) {
    const cnt = {};
    for (const t of Object.values(s.votes)) cnt[t] = (cnt[t] || 0) + 1;
    s.tally = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
    const top = s.tally.length ? s.tally[0][1] : 0, tops = s.tally.filter(x => x[1] === top);
    s.out = tops.length === 1 ? tops[0][0] : null;
    if (s.out) s.alive = s.alive.filter(id => id !== s.out);
    s.phase = 'voteResult';
  }

  return {
    id: 'mafia', title: '마피아', emoji: '🔪', desc: '밤엔 마피아가, 낮엔 시민이 움직인다. 진행은 앱이 자동으로!', min: 4,
    init(ctx) { return setup(ctx); },
    act(s, pid, a, ctx) {
      const host = ctx.isHost(pid), role = s.roles[pid], alive = s.alive.includes(pid);
      if (a.a === 'chat') { // 채팅은 언제든 가능, 모두에게 실시간 공개. 사망자가 치면 내용 대신 억울함 호소 문구가 나간다.
        const text = String(a.v || '').trim().slice(0, 100);
        if (!text || !role) return;
        const nm = U.name(ctx.players(), pid);
        s.chat.push(alive ? { name: nm, text } : { sys: true, text: `죽은 ${nm}가 억울함을 호소합니다` });
        if (s.chat.length > 80) s.chat.shift();
        return;
      }
      if (a.a === 'begin' && host && s.phase === 'reveal') { s.phase = 'night'; s.day = 1; }
      else if (a.a === 'nact' && s.phase === 'night' && alive && SPECIAL.includes(role) && !s.acted[pid] && s.alive.includes(a.v)) {
        if (role === 'mafia' && s.roles[a.v] !== 'mafia') s.night.kill[pid] = a.v;
        else if (role === 'doctor') s.night.save = a.v;
        else if (role === 'police' && a.v !== pid) s.night.check = a.v;
        else return;
        s.acted[pid] = true;
        if (needAct(s, ctx).every(id => s.acted[id])) resolveNight(s, ctx);
      } else if (a.a === 'force' && host && s.phase === 'night') resolveNight(s, ctx);
      else if (a.a === 'tovote' && host && s.phase === 'day') { s.phase = 'vote'; s.votes = {}; }
      else if (a.a === 'vote' && s.phase === 'vote' && alive && a.v !== pid && s.alive.includes(a.v)) {
        s.votes[pid] = a.v;
        if (s.alive.filter(id => ctx.online().includes(id)).every(id => id in s.votes)) tallyVote(s, ctx);
      } else if (a.a === 'tally' && host && s.phase === 'vote') tallyVote(s, ctx);
      else if (a.a === 'next' && host && s.phase === 'voteResult') {
        if (winCheck(s, ctx)) return;
        s.phase = 'night'; s.day++; s.night = { kill: {}, save: null, check: null }; s.acted = {}; s.check = null; s.lastDeath = null;
      } else if (a.a === 'again' && host && s.phase === 'end') return setup(ctx);
    },
    view(s, pid, ctx) {
      const players = ctx.players(), nm = id => U.name(players, id);
      const role = s.roles[pid] || null, alive = s.alive.includes(pid);
      const v = {
        phase: s.phase, day: s.day, role, alive, inGame: !!role,
        aliveList: s.alive.map(id => ({ id, name: nm(id) })),
        mates: role === 'mafia' ? Object.keys(s.roles).filter(id => s.roles[id] === 'mafia' && id !== pid).map(nm) : [],
        lastDeath: s.lastDeath ? nm(s.lastDeath) : null,
        chat: s.chat.slice(-50),
      };
      if (!alive || s.phase === 'end') v.roles = Object.keys(s.roles).map(id => ({ name: nm(id), role: s.roles[id], alive: s.alive.includes(id) }));
      if (s.phase === 'night') {
        v.acted = !!s.acted[pid];
        let t = s.alive;
        if (role === 'mafia') t = t.filter(id => s.roles[id] !== 'mafia');
        if (role === 'police') t = t.filter(id => id !== pid);
        v.targets = t.map(id => ({ id, name: nm(id) }));
      }
      if (s.phase === 'day' && role === 'police' && s.check) v.check = { name: nm(s.check.target), mafia: s.check.mafia };
      if (s.phase === 'vote') {
        v.targets = s.alive.filter(id => id !== pid).map(id => ({ id, name: nm(id) }));
        v.my = s.votes[pid] || null; v.voted = Object.keys(s.votes).length;
        v.need = s.alive.filter(id => ctx.online().includes(id)).length;
      }
      if (s.phase === 'voteResult' || s.phase === 'end') {
        v.out = s.out ? nm(s.out) : null; v.tally = s.tally.map(([id, n]) => `${nm(id)} ${n}표`);
        v.outRole = s.out && s.phase === 'voteResult' ? null : undefined;
      }
      if (s.phase === 'end') v.winner = s.winner;
      return v;
    },
    render(el, v, ui) {
      const E = U.esc;
      const card = v.inGame
        ? `<div class="role ${v.role === 'mafia' ? 'liar' : ''}">당신의 직업<div class="w">${ROLE[v.role]}</div>
          ${v.mates.length ? `<div>동료 마피아: ${v.mates.map(E).join(', ')}</div>` : ''}${v.alive ? '' : '<div>☠️ 사망 · 관전 중</div>'}</div>`
        : '<div class="role">이번 판은 관전 중이에요</div>';
      const picks = (list, act, sel) => `<div class="pick-grid">${list.map(p => `<button class="pick ${sel === p.id ? 'sel' : ''}" data-a="${act}" data-v="${p.id}">${E(p.name)}</button>`).join('')}</div>`;
      const alive = `<p class="muted">생존 ${v.aliveList.length}명: ${v.aliveList.map(p => E(p.name)).join(', ')}</p>`;
      const spectate = v.roles && v.phase !== 'end' ? `<p class="muted">👁 직업 공개: ${v.roles.map(r => `${E(r.name)}(${ROLE[r.role]}${r.alive ? '' : '☠️'})`).join(' · ')}</p>` : '';
      let body = '';
      if (v.phase === 'reveal') {
        body = `${card}<p class="muted">직업을 확인했다면 진행자가 밤을 시작해요. 다른 사람에게 보이지 않게 주의!</p>
          ${ui.isHost ? '<button class="btn" data-a="begin">🌙 밤 시작</button>' : ''}`;
      } else if (v.phase === 'night') {
        let act;
        if (!v.alive || !v.inGame) act = '<p>🌙 밤이에요. 관전 중…</p>';
        else if (v.role === 'citizen') act = '<p>🌙 밤이에요. 조용히 눈을 감고 기다려요… 🤫</p>';
        else if (v.acted) act = '<p><span class="tag ok">선택 완료</span> 다른 사람을 기다려요…</p>';
        else act = `<h3>${{ mafia: '🔪 제거할 대상을 고르세요', doctor: '💉 지킬 대상을 고르세요 (본인 가능)', police: '🕵️ 조사할 대상을 고르세요' }[v.role]}</h3>${picks(v.targets, 'nact')}`;
        body = `<h3>🌙 ${v.day}번째 밤</h3>${card}${act}${alive}${spectate}${ui.isHost ? '<button class="btn alt mt" data-a="force">밤 강제 종료</button>' : ''}`;
      } else if (v.phase === 'day') {
        body = `<h3>☀️ ${v.day}번째 낮</h3>${card}
          <div class="quote">${v.lastDeath ? `밤사이 <b>${E(v.lastDeath)}</b> 님이 사망했어요 ☠️` : '밤사이 아무도 죽지 않았어요 🎉'}</div>
          ${v.check ? `<p>🕵️ 조사 결과: <b>${E(v.check.name)}</b> 님은 <span class="tag ${v.check.mafia ? 'bad' : 'ok'}">${v.check.mafia ? '마피아 맞음' : '마피아 아님'}</span></p>` : ''}
          <p class="muted">자유롭게 토론하며 마피아를 추리하세요! (말로 대화)</p>${alive}${spectate}
          ${ui.isHost ? '<button class="btn" data-a="tovote">🗳️ 투표 시작</button>' : ''}`;
      } else if (v.phase === 'vote') {
        body = `<h3>🗳️ 처형 투표 <span class="muted">(${v.voted}/${v.need}명)</span></h3>${card}
          ${v.alive ? picks(v.targets, 'vote', v.my) : '<p>사망자는 투표할 수 없어요.</p>'}${spectate}
          ${ui.isHost ? '<button class="btn alt mt" data-a="tally">투표 마감</button>' : ''}`;
      } else if (v.phase === 'voteResult') {
        body = `<h3>🗳️ 투표 결과</h3><div class="quote">${v.out ? `<b>${E(v.out)}</b> 님이 처형됐어요 ☠️` : '동률이라 아무도 처형되지 않았어요'}</div>
          <p class="muted">${v.tally.map(E).join(' / ')}</p>${alive}${spectate}${ui.isHost ? '<button class="btn" data-a="next">다음</button>' : ''}`;
      } else {
        body = `<h3>🏁 게임 종료</h3><div class="role ${v.winner === 'mafia' ? 'liar' : ''}"><div class="w">${v.winner === 'mafia' ? '🔪 마피아 승리!' : '🙂 시민 승리!'}</div></div>
          ${v.lastDeath ? `<p class="muted">마지막 밤 희생자: ${E(v.lastDeath)}</p>` : ''}
          <ul class="list">${v.roles.map(r => `<li>${E(r.name)} — ${ROLE[r.role]} ${r.alive ? '' : '☠️'}</li>`).join('')}</ul>
          ${ui.isHost ? '<button class="btn" data-a="again">한 판 더</button>' : ''}`;
      }
      const chat = `<h3 class="mt">💬 채팅</h3><div class="chatbox" id="mchatlog">${v.chat.length
        ? v.chat.map(m => m.sys ? `<div class="sys">💀 ${E(m.text)}</div>` : `<div><b>${E(m.name)}</b>: ${E(m.text)}</div>`).join('')
        : '<div class="muted">대화가 여기에 실시간으로 표시돼요</div>'}</div>
        ${v.inGame ? `<div class="row-flex"><input id="mchat" maxlength="100" data-enter="#mchat-btn" autocomplete="off" placeholder="${v.alive ? '채팅 입력…' : '사망자는 채팅할 수 없어요'}"><button id="mchat-btn" class="btn" data-a="chat" data-input="#mchat">전송</button></div>` : ''}`;
      U.set(el, `<h2>🔪 마피아</h2>${body}${chat}`);
      const log = el.querySelector('#mchatlog');
      if (log) log.scrollTop = log.scrollHeight;
    },
  };
})();
