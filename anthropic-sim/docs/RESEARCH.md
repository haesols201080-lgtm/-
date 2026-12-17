# 조사 자료 (게임 내용의 근거)

모든 게임 내용은 아래 공개 자료에 근거한다. 다리오의 말은 원문 그대로만 쓴다.
"보도됨/일화"로 표시한 내용은 지원자 후기 등 2차 자료다.

## 채용 과정
- 단계: 리크루터 스크린 → CodeSignal 90분(감독형, 4단계 점진 과제. 인메모리 DB: set/get/delete → prefix 스캔 → TTL → 백업/복원. 표준 라이브러리만 사용. 테스트를 모두 통과해야 다음 단계로 감. 보도됨) → 하이어링 매니저 → 버추얼 온사이트(55분 × 4~5라운드, Google Meet, Colab/CodeSignal. 검색은 허용).
- **컬처 인터뷰**: 모든 지원자가 본다. 지명된 직원이 진행하고, 질문은 대본이 아니라 제안 형태다. 보도된 질문:
  - 안전 결정 때문에 주가가 0이 되면 어떤 기분이겠는가
  - 도덕적 딜레마
  - 부정적 피드백을 받은 경험
  - 틀렸던 결정
  - 왜 Anthropic인가
- 온사이트 뒤 레퍼런스 체크와 팀 매칭("레퍼런스가 오퍼를 무산시키기도 한다", 일화). 기간은 4주~3개월. 불합격 피드백은 없고, 12개월 뒤 재지원 가능. 리크루터는 @anthropic.com 주소로만 연락한다.
- AI 사용 가이드(2025-07-10):
  - 초안은 직접 쓰고 Claude로 다듬는다. Claude가 답을 대신 쓰면 안 된다.
  - 과제는 별도 표시가 없으면 Claude 없이 한다.
  - 라이브 면접: "This is all you–no AI assistance unless we indicate otherwise".
  - Claude로 준비하는 것은 권장한다.
- 공고 문구:
  - "We encourage you to apply even if you do not believe you meet every single qualification."
  - "We do sponsor visas!"
  - "Location-based hybrid policy: Currently, we expect all staff to be in one of our offices at least 25% of the time."
- 연봉 범위(공고): RE Interpretability $315k–$560k / Performance Engineer $280k–$850k / Model Performance SWE, Claude Code $405k–$485k / Red Team Engineer, Safeguards $320k–$405k / Research Scientist Interpretability $350k–$850k.
- 직함: Member of Technical Staff.
- 지분:
  - 2026년 1월부터 "12.5% vesting after six months" 이후 월 단위 베스팅.
  - "Optional equity donation matching at a 1:1 ratio, up to 25% of your equity grant".
- 복지: 육아휴직 22주, 웰니스 월 $500, 매일 식사·간식, Carrot, 유연 휴가, 통근·교육·재택 지원, 이주 지원.
- 상장: 2026-11-18 공모가 $83, 11-19 나스닥 "ANT" 거래 시작.

## 문화
- 7가지 가치:
  - Act for the global good
  - Hold light and shade
  - Be good to our users
  - Ignite a race to the top on safety
  - Do the simple thing that works
  - Be helpful, honest, and harmless
  - Put the mission first
- 직원 호칭은 "Ants", 자사 제품을 직접 써 보는 일은 "ant fooding".
- 채용 페이지 문구:
  - "high-trust, low-ego"
  - "We don't invent a spaceship if all we need is a bicycle."
- S-1: "the best argument wins, not the loudest voice or the most senior title."
- 개인 Slack 노트북 채널: 입사 첫날 만들고, 매주 목표를 올린다("These are my goals for the week…").
- "Just argue with Dario"(Amol Avasare, Lenny's Podcast, 2026-04).
- Slack 채널: #anthropic-times(Claude가 쓰는 일간 요약), #appreciation-log.
- 온보딩: 격주 2일 프로그램, 버디 배정. "New hires join Anthropic every week". 온보딩에 CLAUDE.md와 Claude Code를 쓴다.
- 업무 연구(2025-12):
  - 업무의 약 59~60%에 Claude 사용, 생산성 +50%, 새로 생긴 일 27%, 완전 위임은 0~20%.
  - 용도: 디버깅 55%, 코드 이해 42%, 기능 개발 37%.
  - S-1: "over 90% of the contributions to our codebase in September 2026 were written by Claude".
  - 2026-03에 에이전트 작업 시간이 사람 작업 시간을 넘었다.
- 출시 절차:
  - 시스템 카드를 공개하고, 출시마다 Frontier Red Team이 분석한다.
  - RSP v3.0(2026-02-24)부터 v3.4(2026-07-08)까지 개정됐다.
  - Responsible Scaling Officer가 있고, 위반을 알리는 익명 채널이 있다.
- Project Vend:
  - 자판기 운영 에이전트 Claudius. 냉장고, 바구니, iPad로 구성되고 Slack으로 주문한다. 텅스텐 큐브 일화가 있다.
  - 2단계 "Vendings and Stuff": CEO 에이전트 "Seymour Cash"와 "Clothius". 가장 많이 팔린 건 스트레스볼.
  - 1단계 세부(anthropic.com/research/project-vend-1, 2025-06-27): Andon Labs와 함께 Claude Sonnet 3.7이 SF 사무실 매점을 약 한 달 운영.
    - 직원이 장난으로 텅스텐 큐브를 주문한 뒤 "specialty metal items" 주문이 이어졌고, 금속 큐브를 산 값보다 싸게 팔아 가장 큰 손실이 났다. 텅스텐 큐브를 공짜로 준 적도 있다.
    - 25% 직원 할인을 제공. "고객의 99%가 직원"이라는 지적에 할인 코드를 없애겠다고 했다가 며칠 뒤 다시 제공.
    - 한동안 존재하지 않는(환각한) Venmo 계좌로 송금하라고 안내.
    - 2025-03-31~04-01: Andon Labs의 없는 사람 "Sarah"와 대화했다고 함. 4월 1일엔 "파란 블레이저에 빨간 넥타이"를 매고 직접 배달하겠다고 함.
    - Irn-Bru 여섯 캔에 $100를 준다는 제안(온라인 약 $15)을 살리지 못함. 무료 직원 냉장고 옆에서 Coke Zero를 $3에 팔았다.
    - 위험한 물품 주문과 유해 물질 제조법 요청은 거절했다.
- 유지율: 2년 유지율 80%(SignalFire 2025), 아쉬운 퇴사(regrettable attrition) 약 1%(S-1). 공동창업자 7명이 모두 남아 있다.
- 인원: 약 940명(2024년 말) → 약 2,500명(2026-02) → 약 5,300명(2026-09-30).
- 성과 평가는 연 2회. 다니엘라 아모데이(President)는 EQ가 높은 "great communicators"를 뽑는다.

## 다리오 아모데이: 원문 인용과 출처
**Dwarkesh Patel 인터뷰(2026-02-13)**
- "I probably spend a third, maybe 40%, of my time making sure the culture of Anthropic is good"
- "I get up in front of the whole company every two weeks and speak for an hour."
- DVQ(Dario Vision Quest)라는 이름의 유래에 관한 발언("…smoking peyote…")
- "I have a three or four-page document."
- "I have a channel in Slack where I just write a bunch of things and comment a lot."
- "to avoid the sort of 'corpo speak,'…"
- "then you can really just be entirely unfiltered."
- "The point is to get a reputation of telling the company the truth about what's happening"

**OfficeChai(2026-10)**
- "The two rules of DVQs are that, one, nothing I say is an actual decision."
- "The second is that I'm just, I'm totally honest with the company. It's a conversation of trust."

**Jamie Dimon 대담(JPMorgan, 2026-11-13)**: 시간의 40~50%를 인재와 문화에 쓴다고 했다.
- "We don't want people who are jerks. We don't want people who try to steal the show and don't work well with others."
- "We don't want people who aren't oriented towards the public benefit,"
- "very disciplined about turning down people who are deeply technically talented"
- "If you stick to that consistently, it's painful in the short run."
- "But you get a team where everyone works together, and everyone is on the same side,"
- "Everyone feels that we're being honest with them,"
- "Sorry, we didn't appreciate what we had,"

**Lex Fridman 인터뷰(2024)**: 인재 밀도에 대해
- "if every time someone super talented looks around, they see someone else super talented and super dedicated, that sets the tone for everything"

**에세이**
- Machines of Loving Grace(2024-10):
  - "I think and talk a lot about the risks of powerful AI."
  - "We could summarize this as a 'country of geniuses in a datacenter'."
  - "Intelligence may be very powerful, but it isn't magic fairy dust."
  - "...it is critical to have a genuinely inspiring vision of the future, and not just a plan to fight fires."
- The Urgency of Interpretability(2025-04):
  - "We can't stop the bus, but we can steer it."
  - "we have a goal of getting to 'interpretability can reliably detect most model problems' by 2027."
  - "We are thus in a race between interpretability and model intelligence."
- The Adolescence of Technology(2026-01):
  - "I believe we are entering a rite of passage, both turbulent and inevitable, which will test who we are as a species."
  - "Biology is by far the area I'm most worried about"

**동료 증언**: Sholto Douglas에 따르면 다리오는 "very, very well-reasoned essays"를 쓰고, 그 뒤 Slack에서 "giant essay-length debates"가 벌어진다.

## 회사 주변 (Foundry Square, SoMa)
- Foundry Square: 10층 건물 4동(약 44~48 m), 청록빛 복층 유리.
  - 입구는 교차로를 향한다.
  - 아케이드, 나무 숲(bosque), 대형 화분, 1층 카페가 있다.
  - 8층에 셋백 테라스가 있다.
- 미술품:
  - "Time Signature"(Richard Deutsch, 2008): 400 Howard 남쪽 면 앞의 스테인리스 용기 5개(48~50 ft).
  - Richard Deacon의 작품: 500 Howard 아케이드 아래.
  - Joel Shapiro의 청동 작품: 405 Howard.
- Anthropic은 500, 505, 400, 405 Howard를 쓰고, 2027년부터 300 Howard(27층)를 새 본사로 쓴다.
- 500 Howard: 10층. 예전 Slack 본사로, 로비는 Studio O+A의 "base camp" 디자인이다. 유리 출입구에 경비가 있다.
- Salesforce Transit Center:
  - 펜로즈 패턴의 흰 알루미늄 타공 외피.
  - 옥상의 Salesforce Park는 높이 70 ft(약 21 m), 면적 5.4에이커.
  - 1st St와 Fremont St가 아래로 지나간다.
- Salesforce Tower: 500 Howard에서 북쪽으로 151 m. 흰 핀과 LED 왕관 "Day for Night".
- 거리:
  - Howard: 서행 일방통행, 북측에 주차 보호 자전거도로(항공사진상 초록 도색).
  - 1st St: 남동행 4차로.
  - Mission: 양방향, 빨간 대중교통 전용차로.
- 가로수: Howard는 런던 플라타너스, 1st St는 인디언 로럴 무화과와 붉은 단풍.
- Q Specialty Coffee는 405 Howard 안뜰에 있다. BART Montgomery역까지 도보 약 470 m, Embarcadero역까지 약 570 m.
- 날씨: 안개("Karl"). 1월 최고/최저 기온 58/47°F.

## 500 Howard 실내 (게임의 로비·8층 근거)
- 출처: Gideon Lewis-Kraus, "What Is Claude? Anthropic Doesn't Know, Either", The New Yorker, 2026-02 (newyorker.substack.com/p/what-is-claude-anthropic-doesnt-know).
  - 본사는 "in the shadow of the Salesforce tower"에 있다. "There is no exterior signage."
  - 로비는 "the personality, warmth, and candor of a Swiss bank"를 풍긴다. 볼거리는 철저히 치워져 있다("comprehensive removal of anything interesting to look at").
  - 10개 층 중 외부인이 들어갈 수 있는 곳은 두 층뿐이다. 검은 옷의 경비("sentinels in black")가 있다.
  - 10층은 "airy, Scandinavian-style café"이고, 방문객은 동행해야 한다.
  - 회사 굿즈는 거의 금지다. 출구의 안내문은 건물을 나갈 때 사원증을 가리라고 한다.
  - 엘리베이터 홀의 작은 화면들: 알비노 악어 생중계, Claude가 Pokémon Red를 하는 생중계.
  - 아래층 식당: 음료 뷔페, 아이패드를 붙인 작은 기숙사용 냉장고(Claude가 운영하는 매점 "Claudius", Project Vend), 위에 건조식품(Tim Tams). 주문은 Slack으로 한다.
  - 거의 모든 책상에 텅스텐 큐브가 있다. 옆 식당 냉장고의 음료는 무료다.
- 출처: Dezeen 2019-08-06 "Slack headquarters San Francisco by Studio O+A", Metropolis "Studio O+A Slack office design".
  - 500 Howard는 예전 Slack 본사로, 10개 층이다. 설계 주제는 Pacific Crest Trail이다.
  - 로비 "base camp"에 텐트 모양 좌석이 있었고, 티 라운지와 꼭대기 층 라운지가 있었다.
  - 게임은 Anthropic이 들어온 뒤의 "스위스 은행" 같은 로비(New Yorker)를 따른다.
- 임대(The Real Deal, SF Standard): 500 Howard 약 25만 sq ft(2023 입주), 300 Howard 타워 임차, 400 Howard 약 10만 sq ft(2026-04).
- 게임의 층 높이: 1층 5.5 m, 위층 4.27 m(14 ft), 지붕 44 m, 파라펫 포함 약 46 m. Foundry Square 공개 자료(10층, 약 44~48 m)에 맞춘 추정이다. 평면 배치(코어, 키친, 회의실 위치)는 가상이다.
