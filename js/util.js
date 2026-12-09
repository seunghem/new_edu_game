// 공통 유틸. 게임 모듈은 window.Games 에 등록된다.
window.U = {
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  shuffle(a) {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },
  // 순위 점수 (동점이면 같은 점수). list = [[id, 값], ...] 값이 큰 순으로 정렬해서 전달
  RANK_PTS: [100, 70, 50, 30, 20, 10],
  RANK_PTS_HI: [200, 140, 100, 60, 40, 20], // 귤 / 최저 유일 숫자 / 칼을 꽂아? 용
  rankPts(list, table = U.RANK_PTS) {
    const m = {};
    list.forEach(([id, v]) => { m[id] = table[Math.min(list.findIndex(x => x[1] === v), table.length - 1)]; });
    return m;
  },
  // 인원 보정: 6명을 기준(1.0)으로, 6명보다 많으면 점수 단위를 6/N 배로 줄인다 (누구게·그림 맞히기·마음이 통해요)
  scaleFor: n => Math.min(1, 6 / Math.max(1, n)),
  sc: (x, f) => Math.max(1, Math.round(x * f)),
  // 우승자 + 칭호 배너
  winBox(label, names, title, sub) {
    const E = U.esc;
    return `<div class="role"><div>${label}</div><div class="title-badge big">${E(title)}</div><div class="w">${names.map(E).join(' · ')}</div>${sub ? `<div class="muted">${sub}</div>` : ''}</div>`;
  },
  pick: a => a[Math.floor(Math.random() * a.length)],
  norm: s => String(s || '').replace(/\s+/g, '').toLowerCase(),
  // 같은 HTML이면 DOM을 다시 쓰지 않는다 (입력 중인 텍스트/포커스 보호)
  set(el, html) {
    if (el._last !== html) { el.innerHTML = html; el._last = html; }
  },
  name: (players, id) => (players.find(p => p.id === id) || {}).name || '?',
  // 카운트다운: 요소 #cd 의 텍스트를 갱신한다. key/on 이 바뀔 때만 타이머를 새로 건다. 렌더 후 매번 호출할 것.
  countdown(el, st, key, left, on) {
    if (st._cdKey !== key || st._cdOn !== on) {
      clearInterval(st._cdTick); st._cdKey = key; st._cdOn = on; st._cdUpd = null;
      if (on) {
        const end = performance.now() + left;
        st._cdUpd = () => { const e = el.querySelector('#cd'); if (e) e.textContent = `⏳ ${Math.max(0, Math.ceil((end - performance.now()) / 1000))}초`; };
        st._cdTick = setInterval(() => {
          if (el._st !== st) { clearInterval(st._cdTick); return; }
          st._cdUpd(); if (performance.now() >= end) clearInterval(st._cdTick);
        }, 200);
      }
    }
    if (st._cdUpd) st._cdUpd();
  },
  hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) | 0; return Math.abs(h); },
};
window.Games = {};
