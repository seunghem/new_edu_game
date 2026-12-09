# SM센터 공채 신입 교육 아이스브레이킹 게임

브라우저만으로 실시간 진행하는 게임 16종 (누구게? / 밸런스 투표 / 라이어 / 단어 구름 / 그림 맞히기 / 마음이 통해요 / 내 첫인상 어때 / 팀장님 첫인상 어때 / 마피아 / 반응속도·연타 / 피해봐 / 시간 맞히기 / 최저 유일 숫자 / 귤 주세요 / 내 뒤에 칼을 꽂아? / 커피 쏠 사람).
서버 없이 PeerJS(WebRTC)로 통신합니다. 진행자 브라우저가 서버 역할을 합니다.

## 접속 주소
- GitHub Pages: https://seunghem.github.io/new_edu_game/
- Netlify (예비): https://new-edu-game.netlify.app/

`main`에 push하면 두 곳 모두 자동으로 갱신됩니다.

## 사용법
1. 진행자가 사이트에 접속해 닉네임 입력 → **방 만들기**
2. 화면의 4자리 **방 코드**(또는 「링크 복사」)를 참가자에게 공유
3. 참가자는 같은 사이트에서 닉네임 + 방 코드로 **입장**
4. 진행자가 로비에서 게임을 골라 시작. 끝나면 「로비로」로 돌아와 다른 게임 진행 (점수는 누적)

주의
- **진행자는 새로고침/탭 닫기 금지** (방이 사라집니다). 참가자는 새로고침해도 같은 탭이면 재접속됩니다.
- 참가자 인터넷 환경에서 WebRTC가 차단되면 접속이 안 될 수 있습니다. 교육 전에 한 번 리허설하세요.
- 최소 인원: 마피아 4, 라이어·최저 유일 숫자 3, 누구게·그림·텔레파시·누가 가장·귤·배신 2, 나머지 1.

## GitHub Pages 배포
```bash
git init && git add . && git commit -m "icebreak games"
git branch -M main
git remote add origin https://github.com/<계정>/<저장소>.git
git push -u origin main
```
저장소 **Settings → Pages → Branch: main / (root)** 선택 → `https://<계정>.github.io/<저장소>/`

## 로컬 테스트
```bash
python -m http.server 8000   # http://localhost:8000 을 탭 여러 개로 열어 진행
```

## 구조
- `js/net.js` 통신(PeerJS) 계층 — 교체 가능
- `js/vendor/` PeerJS 1.5.4 (CDN 차단 대비로 프로젝트에 포함, MIT)
- `js/app.js` 로비, 호스트 권위 상태, 렌더 루프
- `js/games/*.js` 게임 모듈 (`init/act/view/render`) — 새 게임은 파일 추가 후 `index.html`에 script 한 줄
