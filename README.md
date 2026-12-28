# 운동 기록

**[앱 열기](https://simpson89.github.io/workout-log-by-claude/)**

운동을 한 번 눌러 기록하고, 쌓인 기록을 바탕으로 격려와 목표 제안을 받는 웹앱입니다. 설치나 빌드 없이 `index.html`을 열면 됩니다.

## 되는 것

- **오늘:** "했어요"를 누르면 지난번과 같은 양으로 기록, 양·세트·무게·날짜 수정, 되돌리기
- **돌아보기:** 총 운동일, 연속 달성 주, 전 기간과 비교, 최고 기록, 12주 그래프, 달력
- **목표:** 주간 운동일 목표(기본 3일), 운동별 횟수·시간 목표, 최근 4주를 보고 올리기·낮추기 제안
- 운동 추가·이름 변경·숨기기, 기록 복사(백업)와 불러오기

한 개만 해도 하루로 치고, 연속은 날이 아니라 주 단위로 셉니다. 목표를 바꿔도 지난주는 그때 목표로 판단합니다.

## 파일

| 파일 | 내용 |
| --- | --- |
| `index.html` | 화면과 스타일 |
| `js/core.js` | 통계, 격려 문구, 목표 제안 계산 |
| `js/store.js` | 기록 저장과 기기 연동 |
| `js/app.js` | 화면 그리기와 입력 |
| `js/config.js` | 저장 서버 주소 |
| `server/worker.js` | 저장 서버 (Cloudflare Worker + D1) |
| `test/` | 검사 (`node --test test/core.test.js test/worker.test.mjs`) |

## 기록이 저장되는 곳

- 먼저 쓰는 브라우저에 저장하고, 비밀번호로 연결한 기기끼리는 저장 서버를 통해 맞춥니다. 인터넷이 끊겨도 기록되고, 연결되면 보냅니다.
- 같은 기록을 두 기기에서 고치면 나중에 고친 쪽이 남습니다.
- 운동 기록과 비밀번호는 이 깃허브 저장소에 올라가지 않습니다.

## 저장 서버 만들기 (한 번만)

1. Cloudflare **D1 SQL database**에서 `workout-db`를 만듭니다.
2. **Workers & Pages**에서 Hello World로 `workout-sync`를 만들고, 코드를 `server/worker.js` 내용으로 모두 바꿔 배포합니다.
3. Worker의 **Bindings**에 D1 database를 추가합니다. Variable name은 `DB`입니다.
4. Worker의 **Settings > Variables and Secrets**에 Secret `PASS`(8자 이상)를 추가합니다.
5. Worker 주소를 열어 "저장 서버가 준비됐어요"가 나오면 끝입니다. 주소가 다르면 `js/config.js`를 고칩니다.
