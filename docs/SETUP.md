# Threads 자동 게시 설정

1. Meta 개발자 사이트에서 앱을 만들고 **Threads API** 사용 사례를 추가합니다. 게시할 Threads 계정을 테스터로 초대하고 그 계정에서 초대를 수락합니다.
2. Meta 앱 화면에서 `threads_basic`, `threads_content_publish` 권한으로 계정 연결을 승인하고 사용자 액세스 토큰을 받습니다. 단기 토큰은 Meta 공식 문서의 `access_token?grant_type=th_exchange_token` 절차로 장기 토큰으로 교환합니다.
3. GitHub 저장소 **Settings → Secrets and variables → Actions**에서 Secrets `THREADS_USER_ID`, `THREADS_ACCESS_TOKEN`을 추가합니다. Variables `POST_ENABLED`는 먼저 `0`으로 둡니다.
4. **Actions → Threads posts → Run workflow**에서 초안을 확인하려면 로컬에서 `npm run draft -- --kind=cheongyak-weekly` 등을 실행합니다. 피드가 준비되고 문안을 소유자가 승인한 뒤에만 `POST_ENABLED`를 `1`로 바꿉니다.
5. 토큰은 약 60일 만료입니다. 매월 **Threads token expiry** 워크플로가 만료일을 확인하고 10일 이내이면 실패합니다. 실패 알림을 받으면 Meta의 `refresh_access_token?grant_type=th_refresh_token` 절차로 유효한 장기 토큰을 갱신하고 새 토큰을 GitHub Secret에 다시 입력합니다. 만료된 경우에는 2단계 인증 절차부터 다시 진행합니다.

예약 발행 시간은 한국 시간 매일 08:00입니다. 항목이 없으면 게시하지 않습니다.

현재 예약 실행은 한국 시간 매일 08:00에 `health-daily`만 확인합니다. 건강 계정은 별도 Secrets `THREADS_HEALTH_USER_ID`, `THREADS_HEALTH_ACCESS_TOKEN`을 사용합니다. 기존 세 종류는 수동 실행만 가능하며 `THREADS_USER_ID`, `THREADS_ACCESS_TOKEN`이 없으면 건너뜁니다. 건강 피드는 `drug-of-day.json`의 카드 목록으로 캐러셀을 만들고, 카드가 없으면 표지 이미지 한 장을 사용합니다. `npm run draft -- --kind=health-daily`로 문안과 이미지 URL을 확인할 수 있습니다.

쿠팡 제휴 링크는 기본적으로 꺼져 있습니다. `COUPANG_ENABLED=1`이고 게시 항목에 `affiliate.url`과 `prescription:false`가 명시된 경우에만 링크 하나와 필수 고지 문구를 붙입니다. 현재 건강 피드 계약에는 이 필드가 없어 실제 건강 게시물에는 제휴 링크가 붙지 않습니다.
