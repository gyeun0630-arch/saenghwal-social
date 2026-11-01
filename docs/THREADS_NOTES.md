# Threads API 확인 메모 (2026-10-25)

- Meta 공식 [Threads Postman 컬렉션](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api?entity=request-34203612-74fb48b1-ad1a-480e-b200-4dcdb8126a2f)의 두 단계 발행: `POST /{threads-user-id}/threads`에 `media_type=TEXT`, `text`; 반환된 `id`로 `POST /{threads-user-id}/threads_publish`에 `creation_id`를 보낸다. 호스트는 `graph.threads.net/v1.0`이다.
- 같은 컬렉션의 [토큰 갱신 요청](https://www.postman.com/meta/threads/request/34203612-7a45f35b-0646-4d4e-ace7-5b32ad56f327)은 `GET /refresh_access_token?grant_type=th_refresh_token`이며, 만료 전 장기 토큰만 갱신한다. 응답의 새 토큰을 GitHub Secret에 저장해야 하므로 이 저장소는 자동 갱신하지 않는다.
- Threads 문서상 텍스트는 최대 500자이며 24시간당 250개 게시 제한이 있다. 본 프로그램은 500자를 검사한다. 이미지 수집 실패, 만료·유실된 캐러셀 자식 ID, 컨테이너 전파 지연은 새 컨테이너를 만들어 총 3회까지 시도한다. 발행 단계의 명확한 컨테이너 not-found 응답은 10/20/40/80초 간격으로 최대 5회 시도한다. 네트워크 오류처럼 게시 여부가 불명확한 결과는 중복 게시를 막기 위해 자동 재시도하지 않고 계정 확인이 필요하다.
- Meta [토큰 디버그 요청](https://www.postman.com/meta/threads/request/34203612-e9a7f46e-e48c-4987-a203-22fb25a4b604)으로 매월 만료일을 확인한다.

## 이미지·캐러셀 (2026-10-25 확인)

- Meta 공식 [이미지 컨테이너 예제](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api?entity=request-34203612-74fb48b1-ad1a-480e-b200-4dcdb8126a2f)는 `POST /{threads-user-id}/threads`에 `media_type=IMAGE`, 공개 `image_url`, 선택적 `text`를 사용한다.
- [캐러셀 예제](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api?entity=request-34203612-ee0a2365-9d95-4cbe-8087-1cfb04d38c05)는 각 이미지를 `is_carousel_item=true`로 먼저 만들고, `media_type=CAROUSEL`, 쉼표로 구분한 `children` ID(2~20개), `text`로 부모 컨테이너를 만든 다음 부모 ID를 발행한다.
- Meta 공식 [상태 확인 예제](https://www.postman.com/meta/threads/request/34203612-72c20362-5b0c-4f14-b9cd-4315ff91cd85)는 `GET /{container-id}?fields=id,status,error_message`를 사용한다. `FINISHED`일 때 발행하고 `ERROR`·`EXPIRED`가 오거나 Meta가 자식 ID·이미지 URL을 일시 거부하면 전체 이미지 컨테이너를 새로 만든다. 발행 결과가 불명확한 네트워크 오류는 재시도하지 않는다.
- 건강 피드 계약은 이미지 URL과 약명·성분만 제공한다. 게시 문안의 두 항목은 그 필드만 그대로 사용하며 카드 본문의 효능·복용 정보를 추출하거나 새 의료 주장을 만들지 않는다.

## Instagram API with Instagram Login (2026-10-25)

- Meta의 [Instagram Login 안내](https://www.postman.com/meta/instagram/folder/1z5vxzu/instagram-api-with-instagram-login)는 전문 계정과 `instagram_business_content_publish` 권한을 요구한다. 이 구현은 `graph.instagram.com/v23.0`을 쓴다.
- [콘텐츠 발행 안내](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/content-publishing/): 공개 JPEG URL로 `POST /{ig-user-id}/media` 이미지 컨테이너를 만든다. 여러 장이면 각 이미지에 `is_carousel_item=true`, 부모에 `media_type=CAROUSEL`, `children`, `caption`을 넣는다. `GET /{container-id}?fields=status_code`가 `FINISHED`가 된 뒤 `POST /{ig-user-id}/media_publish`에 `creation_id`를 보낸다. 캐러셀은 최대 10장이다.
- Meta의 발행 제한 안내에는 이동 24시간당 API 게시물 100개가 제시되며 캐러셀은 게시물 하나로 센다. 제한 수치가 문서 내에서 다르게 보일 수 있으므로 실제 계정은 `/{ig-user-id}/content_publishing_limit`에서 확인한다. 현재 예약 작업은 하루 한 번이다.
- 장기 토큰은 최대 60일이다. [토큰 갱신 안내](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login/#long-lived-tokens)의 `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=...`으로 갱신한다. 월간 점검은 토큰을 출력하지 않으며, 반환 토큰이 바뀌면 GitHub Secret을 갱신해야 한다.
- `INSTAGRAM_HEALTH_USER_ID`와 `INSTAGRAM_HEALTH_ACCESS_TOKEN`을 GitHub Secrets에 등록하고 `POST_ENABLED=1` 변수를 설정한다. 프로필 링크 안내만 캡션에 넣고 본문 URL은 넣지 않는다.
