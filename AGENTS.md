# saenghwal-social 운영 안내 (Codex·Claude 공통)

사용자는 개발자가 아니다. 답은 쉬운 한국어로 짧게 하고, 다음 할 일을 먼저 제안한다.
자동 게시 자체는 GitHub Actions가 돌리므로 AI 비용이 들지 않는다. AI는 점검·복구·다음 주 준비 확인에만 쓴다.

## 무엇이 어떻게 돌아가나
- 계정 3개(생활건강 @saenghwal_health, 생활청약 @saenghwal_home, 생활지원 @saenghwal_support)가 Threads에 하루 5번, Instagram에 하루 2번 같은 카드 4장짜리 글을 올리고, Instagram에는 릴스도 하루 2개 올린다.
- Threads 카드 하루 5번(KST): 08:00 morning · 12:00 noon · 15:00 afternoon · 19:00 evening · 21:30 night (`.github/workflows/post.yml`, 2026-11-02부터). 한 번 실행에 건강 → 청약 → 지원 순서로 올린다.
- Instagram 카드는 12:00 noon·19:00 evening 두 번만 올린다(2026-11-24부터). 08:00·15:00·21:30은 Threads에만 올라가며, `src/planned.ts`의 `INSTAGRAM_SLOTS`/`postsToInstagram`이 `cli.ts`(정기 실행·sweep 모두)에서 Instagram을 건너뛰게 한다. 새로 만드는 `post.json`은 그 시간대의 `instagram`이 null이다. 수동 재게시에서 `only=instagram`을 주면 시간대와 상관없이 올린다. GitHub 예약은 정각에 붐벼 20~40분 늦으므로 cron은 10분 일찍(:50, 21:20)으로 잡았다(2026-11-01).
- 자동 복구 `sweep.yml`: 09:30~23:30 KST 매시 30분, 시간이 70분 이상 지난 오늘 슬롯(릴스 12:30·20:00는 130분)을 다시 실행한다. Instagram에 안 올리는 시간대는 재게시도 Threads만 한다. 이미 올라간 건 건너뛰므로 빠진 것만 올라간다. 슬롯 시간 뒤 150분이 지나도 실패면 실행이 실패해 메일이 간다 — 그때만 사람이 본다.
- 글은 미리 만들어 둔 `content/[cheongyak|jiwon/]<날짜>/<slot>/post.json`을 그대로 올린다. 없으면 사이트 피드(`*/feed/daily.json`)로 그 자리에서 만든다. 빈 파일('(만들 수 없음)')도 피드로 만들고, 그래도 올릴 글이 없으면 실패로 끝난다(2026-11-26, 조용한 성공 금지). sweep은 오늘·내일 빈 슬롯이 2개 이상 연속이면 실패하며, `npm run plan`은 빈 파일을 다시 만든다.
- 매주 토요일 09:00 사용자 PC 작업 스케줄러가 `scripts/weekly-plan.ps1`로 다음 7일 치를 만들고 커밋·푸시한다. 미리보기는 `../생활건강_업로드예약` 등 폴더의 `일정표.md`와 날짜 폴더.
- 중복 방지: 같은 첫 줄이 최근 20시간 안에 있으면 건너뛴다.

## 점검 순서 (사용자가 "잘 올라갔어?"라고 물을 때)
1. Actions "Threads posts" 최근 실행 로그에서 `발행 완료` / `발행 확인` / `실패` / `건너뜁니다` 줄을 본다. 실행이 성공(초록)이어도 청약·지원 단계는 continue-on-error라 로그를 꼭 본다.
2. 실제 게시 여부는 Actions "Recent posts"(workflow_dispatch, 읽기 전용)를 실행해 계정별 최근 글 첫 줄과 시각으로 확인한다. 로그의 실패와 실제 게시는 다를 수 있다(Instagram은 올려 놓고 403을 주기도 한다).
3. 빠진 글은 `bash scripts/repost.sh <날짜>:<kind> ...`로 하나씩 다시 올린다(Threads만). Instagram만 다시 올릴 때는 post.yml을 수동 실행하며 `kind`, `date`, `only=instagram` 입력을 준다. 20시간이 지난 글은 중복 방지가 안 걸리니 실제 게시 여부를 먼저 확인한다.
   - kind: `health-daily`(건강 아침), `health-noon|afternoon|evening|night`, `cheongyak-<slot>`, `jiwon-<slot>`.

## 매주 점검 (토·일)
- 다음 주 준비 글 확인, Actions "Recent posts"로 성과표(팔로워·시간대별 조회·상위 글) 확인.
- 사이트 방문자(Vercel Analytics)와 애드센스 상태(2026-11-01 검토 요청, ca-pub-7232942608990271)를 사용자와 같이 확인.

## 알려진 오류와 처리
- Threads 400 "could not be fetched", "children ... invalid/expired", "cannot be found": 일시 오류. `src/threads.ts`가 미디어 전체를 다시 만들고 발행을 기다렸다 재시도한다. 게시 전에 카드 이미지를 한 번 불러 캐시를 데워 둔다(`src/cli.ts`).
- 오류 응답 뒤 실제로 올라간 경우 `cli.ts`가 15초 뒤 다시 확인해 `발행 확인`으로 기록한다.
- Instagram 실패 로그에는 API 메시지와 `[24시간 게시 사용량/한도]`가 붙는다.
- 토큰: Threads·Instagram 장기 토큰(60일). `token-check.yml`이 매월 1·15일 연장한다. 연장하면 새 문자열이 나와 "다시 넣어 주세요"로 실패 표시되지만 기존 토큰도 만료 전까지 유효하다. 만료 전 Secrets 갱신이 필요하면 사용자에게 알린다.

## 지켜야 할 것
- 토큰·키를 출력하거나 커밋하지 않는다. 로컬 `.env`의 청약·지원 토큰은 비어 있을 수 있으니 확인은 Actions에서 한다.
- 커밋 작성자: `git -c user.email=344261786+gyeun0630-arch@users.noreply.github.com -c user.name=gyeun0630-arch commit ...`, 브랜치 `main`.
- 게시 횟수·시간·콘텐츠 방침 변경, 새 형식(릴스 등) 첫 게시, 유료 API는 사용자 승인 후에만 한다. 릴스 업로드는 `REELS_ENABLED` 변수로 켜고 끈다.
- 릴스: 매일 12:30·20:00 KST 계정마다 각 1개, 하루 2개(`reels.yml`, 2026-11-24부터 12:30 추가). 둘 다 같은 전날 글 중에서 고른다 — 20:00은 조회수 1순위, 12:30은 2순위라 같은 날 같은 글이 겹치지 않는다. 20:00 실행이 내일 치 둘을 만들어 `content/reels/<날짜>/<계정>.mp4`(20:00), `<계정>-1230.mp4`(12:30)로 커밋하고, 12:30 실행은 미리 만든 것을 올린다(없으면 그 자리에서 2순위로 만들어 올린다). 미리보기는 `릴스_12시30분`·`릴스_20시` 폴더. 목소리는 Gemini만 쓴다(하루 무료 10회, 3계정×2 = 6회; 예비 Cloud TTS 사용 안 함 — 사용자 요청). 10회를 넘기면 그 릴스는 실패·건너뜀이고, 사용자에게 알린다. 2026-11-01부터 1주일은 설정을 바꾸지 않는다(사용자 요청).
- 카드 디자인은 각 사이트 `src/lib/card-kit.tsx` 부품만 쓴다(약 카드 v3 톤).
- 수정 후 `npx tsc --noEmit`와 `npm test`를 통과시킨다.

## 관련 저장소
- 피드·카드: `../yakguk-site`(건강), `../cheongyak-site`, `../benefit-site`(지원) — 각 `src/lib/social.ts` 또는 `src/app/feed/daily.json`. 푸시하면 Vercel이 배포한다.
- 오빗 미리보기: `../personal-ai-assistant`의 `src/app/api/scheduled-posts/route.ts`.
