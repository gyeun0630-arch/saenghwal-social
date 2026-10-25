# Feed contract between the sites and the Threads poster (2026-10-25)

All JSON, UTF-8, public, cached ≤ 3h. Dates are KST `YYYY-MM-DD`.

- `https://cheongyak.saenghwal.kr/feed/this-week.json`
  `{ "generatedAt": ISO, "weekStart": date, "weekEnd": date, "items": [{ "name", "region", "receiptStart", "receiptEnd", "winnerDate", "url" }] }`
  Items = APT 공고 whose receipt period overlaps this Mon–Sun week, sorted by receiptStart.
- `https://jiwon.saenghwal.kr/feed/deadlines.json`
  `{ "generatedAt": ISO, "items": [{ "name", "agency", "deadline": date, "deadlineText", "url" }] }`
  Items = services whose 신청기한 text contains a parseable end date within the next 14 days, sorted by deadline.
- `https://yakguk.saenghwal.kr/feed/holidays.json`
  `{ "generatedAt": ISO, "items": [{ "date", "name", "url" }] }` upcoming public holidays (next 60 days) with the holiday hub page URL.

## Added 2026-10-25 (health)
- `https://yakguk.saenghwal.kr/feed/drug-of-day.json`
  `{ "generatedAt": ISO, "date": KST date, "item": { "itemSeq", "name", "ingredient", "pageUrl", "cardUrl", "cards": [cardUrl, ...] } }`
  `cardUrl` is a public 1080×1350 PNG (cover card); `cards` = 1–4 PNG URLs for a carousel (cover, 이럴 때·이렇게, 주의, 출처). Rotation is deterministic by date over a curated list of commonly used OTC medicines.

## Added 2026-10-25 (3 posts/day)
- `https://yakguk.saenghwal.kr/feed/daily.json` (KST day)
  `{ "date", "morning": <same item shape as drug-of-day.item>, "noon": { "itemSeq", "name", "warn", "mix", "pageUrl", "cardUrl" }, "evening": { "type": "ingredient"|"holiday", "title", "pageUrl", "cards": [png...], "facts": [string...] } }`
  morning = drug-of-day; noon = a different curated drug (offset rotation) → single "이럴 땐 조심" card; evening = ingredient card(s) on normal days, or a holiday/weekend "문 연 약국·응급실" card on Fri/Sat and the day before a public holiday.
