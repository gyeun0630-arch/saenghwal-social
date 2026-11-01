// Per-account look and wording for the quiz reel (video corner labels, closing card, caption).
export type ReelAccount='health'|'cheongyak'|'jiwon';
export type Brand={name:string;handle:string;site:string;source:string;icon:'pill'|'house'|'coin';save:string;basis:string;pointer:string;tags:string;igTags:string};
export const BRANDS:Record<ReelAccount,Brand>={
  health:{name:'생활건강',handle:'@saenghwal_health',site:'health.saenghwal.kr',source:'출처: 식약처 의약품개요정보(e약은요) · 복용 전 약사와 상의',icon:'pill',save:'정답은 영상에서 확인하고, 필요할 때 꺼내 보게 저장해 두세요 💊',basis:'식약처 공식 자료 기준 · 복용 전 약사와 상의',pointer:'📍 더 많은 약 정보·문 연 약국: 프로필 링크',tags:'#약퀴즈 #약정보 #생활건강',igTags:'#약퀴즈 #약정보 #건강정보 #생활건강 #릴스'},
  cheongyak:{name:'생활청약',handle:'@saenghwal_home',site:'cheongyak.saenghwal.kr',source:'출처: 청약홈 공공데이터 · 최종 확인은 모집공고문',icon:'house',save:'정답은 영상에서 확인하고, 청약 일정 놓치지 않게 저장해 두세요 🏠',basis:'청약홈 공공데이터 기준 · 최종 확인은 모집공고문',pointer:'📍 전국 청약 일정·당첨 발표: 프로필 링크',tags:'#청약퀴즈 #청약 #생활청약',igTags:'#청약퀴즈 #청약 #아파트청약 #생활청약 #릴스'},
  jiwon:{name:'생활지원',handle:'@saenghwal_support',site:'jiwon.saenghwal.kr',source:'출처: 정부24 공공서비스 정보 · 최종 확인은 소관기관',icon:'coin',save:'정답은 영상에서 확인하고, 신청 기한 놓치지 않게 저장해 두세요 💰',basis:'정부24 공공서비스 정보 기준 · 최종 확인은 소관기관',pointer:'📍 내게 맞는 지원금 찾기: 프로필 링크',tags:'#지원금퀴즈 #지원금 #생활지원',igTags:'#지원금퀴즈 #지원금 #정부지원금 #생활지원 #릴스'},
};
