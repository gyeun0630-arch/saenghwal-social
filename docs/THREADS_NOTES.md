# Threads API 확인 메모 (2026-10-25)

- Meta 공식 [Threads Postman 컬렉션](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api?entity=request-34203612-74fb48b1-ad1a-480e-b200-4dcdb8126a2f)의 두 단계 발행: `POST /{threads-user-id}/threads`에 `media_type=TEXT`, `text`; 반환된 `id`로 `POST /{threads-user-id}/threads_publish`에 `creation_id`를 보낸다. 호스트는 `graph.threads.net/v1.0`이다.
- 같은 컬렉션의 [토큰 갱신 요청](https://www.postman.com/meta/threads/request/34203612-7a45f35b-0646-4d4e-ace7-5b32ad56f327)은 `GET /refresh_access_token?grant_type=th_refresh_token`이며, 만료 전 장기 토큰만 갱신한다. 응답의 새 토큰을 GitHub Secret에 저장해야 하므로 이 저장소는 자동 갱신하지 않는다.
- Threads 문서상 텍스트는 최대 500자이며 24시간당 250개 게시 제한이 있다. 본 프로그램은 500자를 검사하고 하루 최대 두 번만 시도한다. 발행 결과가 불명확하면 중복 방지를 위해 발행 요청은 재시도하지 않는다.
- Meta [토큰 디버그 요청](https://www.postman.com/meta/threads/request/34203612-e9a7f46e-e48c-4987-a203-22fb25a4b604)으로 매월 만료일을 확인한다.

## 이미지·캐러셀 (2026-10-25 확인)

- Meta 공식 [이미지 컨테이너 예제](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api?entity=request-34203612-74fb48b1-ad1a-480e-b200-4dcdb8126a2f)는 `POST /{threads-user-id}/threads`에 `media_type=IMAGE`, 공개 `image_url`, 선택적 `text`를 사용한다.
- [캐러셀 예제](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api?entity=request-34203612-ee0a2365-9d95-4cbe-8087-1cfb04d38c05)는 각 이미지를 `is_carousel_item=true`로 먼저 만들고, `media_type=CAROUSEL`, 쉼표로 구분한 `children` ID(2~20개), `text`로 부모 컨테이너를 만든 다음 부모 ID를 발행한다.
- Meta 공식 [상태 확인 예제](https://www.postman.com/meta/threads/request/34203612-72c20362-5b0c-4f14-b9cd-4315ff91cd85)는 `GET /{container-id}?fields=id,status,error_message`를 사용한다. `FINISHED`일 때 발행하고 `ERROR`·`EXPIRED`에서는 중단한다. 구현은 자식과 부모 모두 상태를 지수 백오프로 확인하며 결과가 불명확한 발행 호출은 재시도하지 않는다.
- 건강 피드 계약은 이미지 URL과 약명·성분만 제공한다. 게시 문안의 두 항목은 그 필드만 그대로 사용하며 카드 본문의 효능·복용 정보를 추출하거나 새 의료 주장을 만들지 않는다.
