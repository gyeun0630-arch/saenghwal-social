# 생활건강 퀴즈 릴

Node.js 20 이상에서 실행합니다.

```sh
npm install
npm run sfx
npm run render -- --date=2026-10-25 --out=out/reel.mp4
```

`--date`는 현재 `https://health.saenghwal.kr/feed/daily.json`의 `date`와 같아야 합니다. 영상 내용은 피드의 `morning` 항목에서 가져오며, `src/quiz.ts`가 질문·정답·근거 문장을 만듭니다. 출력은 1080×1920, 30fps, 12초 MP4입니다.
