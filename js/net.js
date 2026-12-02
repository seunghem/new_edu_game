// 통신 계층 (PeerJS / WebRTC). 호스트 1명 + 참가자 N명 (스타 토폴로지).
// 사내망에서 WebRTC가 막히면 이 파일만 Firebase 등으로 교체하면 된다.
window.Net = (() => {
  const PREFIX = 'icebreak-edu-26-';
  const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randCode = () => Array.from({ length: 4 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('');
  let peer = null, conns = {}, hostConn = null;

  function destroy() {
    try { peer && peer.destroy(); } catch (e) { /* noop */ }
    peer = null; conns = {}; hostConn = null;
  }

  // 방 만들기. h = { onMsg(fromPid, msg), onLeave(pid) } -> 방 코드로 resolve
  function host(h) {
    destroy();
    return new Promise((resolve, reject) => {
      let tries = 0;
      const attempt = () => {
        const code = randCode();
        const p = new Peer(PREFIX + code);
        peer = p;
        p.on('open', () => resolve(code));
        p.on('error', e => {
          if (e.type === 'unavailable-id' && tries++ < 5) { p.destroy(); attempt(); }
          else reject(e);
        });
        p.on('disconnected', () => { try { p.reconnect(); } catch (e) { /* noop */ } });
        p.on('connection', c => {
          c.on('data', d => {
            if (d && d.t === 'hello') { c._pid = d.pid; conns[d.pid] = c; }
            if (c._pid) h.onMsg(c._pid, d);
          });
          c.on('close', () => {
            if (c._pid && conns[c._pid] === c) { delete conns[c._pid]; h.onLeave(c._pid); }
          });
        });
      };
      attempt();
    });
  }

  // 방 입장. hello = { pid, name }, h = { onMsg(msg), onClose() }
  function join(code, hello, h) {
    destroy();
    return new Promise((resolve, reject) => {
      const p = new Peer();
      peer = p;
      let done = false;
      const fail = e => { if (!done) { done = true; clearTimeout(t); reject(e); } };
      const t = setTimeout(() => fail(new Error('timeout')), 12000);
      p.on('error', fail);
      p.on('open', () => {
        const c = p.connect(PREFIX + code, { reliable: true });
        hostConn = c;
        c.on('open', () => {
          if (done) return;
          done = true; clearTimeout(t);
          c.send({ t: 'hello', ...hello });
          resolve();
        });
        c.on('data', h.onMsg);
        c.on('close', () => { if (done && hostConn === c) h.onClose(); else fail(new Error('closed')); });
      });
    });
  }

  const sendTo = (pid, msg) => { const c = conns[pid]; if (c && c.open) c.send(msg); };
  const sendHost = msg => { if (hostConn && hostConn.open) hostConn.send(msg); };

  return { host, join, sendTo, sendHost, destroy };
})();
