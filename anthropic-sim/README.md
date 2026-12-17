# Member of Technical Staff

Anthropic 입사 시뮬레이션. 비공식 팬 게임입니다.

서울의 원룸에서 지원서를 쓰고, 피싱 메일을 걸러 내고, 리크루터 통화와 코딩 평가, 면접, 컬처 인터뷰, 레퍼런스, 오퍼를 거칩니다.
그리고 2027년 2월 1일 샌프란시스코 1st & Howard의 500 Howard(Foundry Square IV)로 첫 출근해 첫 주를 보냅니다.
첫 주에는 사원증 받기, 버디, 온보딩 세션(가치, 책임 있는 확장 정책, 사내 Claude 사용 조사), 노트북 채널, 팀 스탠드업, Claude Code로 버그 고치기, Claudius, DVQ, 출시 전 안전성 평가와 대면 출시 준비 리뷰, 매니저 1:1, 주간 회고가 있습니다.
매일 아침 Claude가 쓴 #anthropic-times 요약이 올라오고, 8층에서는 동료들이 통로를 오가며, 말을 걸거나 지나가다 대화를 엿들을 수 있습니다.

## 실행

```sh
node tools/build.mjs          # src/*.js → index.html (한 파일)
python3 -m http.server 8765   # 그리고 http://localhost:8765/ 를 연다
```

three.js는 CDN(jsdelivr)의 importmap으로 불러옵니다. 인터넷 연결이 필요합니다.

## 조작

| 키 | 동작 |
| --- | --- |
| 클릭 | 마우스 잠금(시점 조작) |
| W A S D, Shift | 걷기, 뛰기 |
| E | 상호작용 |
| Space · Enter | 대사 넘기기 |
| 1 – 9 | 선택지 고르기 |
| Esc | 노트북 닫기, 메뉴 |

진행 상황은 장(章)이 시작될 때마다 브라우저에 저장됩니다.

## 테스트용 URL 파라미터

| 파라미터 | 뜻 |
| --- | --- |
| `?stage=a1-apply` … `a1-offer`, `a2-day1` … `a2-day5` | 그 장부터 바로 시작 |
| `?v=x,z,eye,yaw,pitch` | 자유 시점(타이틀과 이야기 없음) |
| `?t=h,m` `?d=y,m,d` | 시각(UTC)과 날짜 |
| `?top=cx,cz,size` | 위에서 내려다본 직교 시점(위성 사진 비교용) |
| `?q=low\|mid\|high` | 그래픽 품질 |

## 자동 테스트

Playwright와 Chromium이 필요합니다. 소프트웨어 WebGL이라 느립니다.

```sh
python3 -m http.server 8765 &
node tools/smoke.cjs     # 타이틀, 출처 패널, 1막(지원부터 오퍼까지)
node tools/act2.cjs      # 2막 첫 주(월~금)를 자동으로 끝까지 진행. 대사 선택지 번호를 두 번째 인자로 줄 수 있다
```

## 사실과 허구

- **다리오 아모데이의 대사**는 모두 공개된 인터뷰, 글, 발언의 원문을 인용하고 번역을 붙였습니다. 대사마다 출처가 화면에 나옵니다. 지어낸 말은 없습니다.
- **리크루터, 면접관, 버디, 동료**는 모두 가상의 인물입니다.
- 채용 절차, 연봉 범위, 복지, AI 사용 규칙, DVQ, 노트북 채널, Claudius, 텅스텐 큐브, 사원증 규칙은 공개 자료를 따랐습니다.
- 500 Howard의 건물 외형과 로비는 공개 사진과 자료를 따랐고, 8층 사무실의 배치는 상상입니다.
- 근거와 출처 목록은 [docs/RESEARCH.md](docs/RESEARCH.md)에 있습니다.

## 면책

Anthropic과 관계가 없는 비공식 팬 게임입니다. Anthropic이 만들거나 승인하지 않았고, 회사 로고는 쓰지 않았습니다.
"Claude plays" 화면은 특정 게임을 흉내 내지 않은 일반적인 픽셀 그림입니다.

## 데이터와 라이선스

| 자료 | 출처 | 라이선스 |
| --- | --- | --- |
| 건물 윤곽, 도로 | © OpenStreetMap contributors | ODbL 1.0 |
| 건물 높이, 가로수, 횡단보도 | DataSF | PDDL |
| 항공 사진 | USDA NAIP | 퍼블릭 도메인 |
| 항공 사진(2025) | NOAA NGS | CC0 |
| 재질 사진 | Poly Haven | CC0 |
| 3D 엔진 | three.js | MIT |
