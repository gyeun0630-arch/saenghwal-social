export type Morning = {name:string;ingredient?:string;hook?:string;when?:string;how?:string;warn?:string;mix?:string;pageUrl?:string};
// point: the one short takeaway shown big and spoken; reasons[0] is the official sentence shown small as evidence.
export type Quiz = {lines:string[];answer:'O'|'X';answerLabel:string;reasons:string[];point:{lines:[string,string];say:string}};
// Common spacing slips in the official text ("세잔", "투여중인").
export const spacing = (s:string) => s.replace(/(한|두|세|네|다섯)잔/g,'$1 잔').replace(/(투여|복용|치료|임신|수유|사용)중/g,'$1 중');
const reasons = (...items:(string|undefined)[]) => items.map(x=>spacing((x??'').trim().replace(/^이 약은\s*/, ''))).filter(Boolean).slice(0,3);
export function quizFromMorning(m:Morning):Quiz {
  const name=m.name.split('(')[0].trim().replace(/\d[\d.,]*\s*(밀리그램|mg|그램|g|밀리리터|mL|ml)$/i,'').trim();
  if ((m.hook??'').includes('술')) return {lines:['술 마신 날',name,'먹어도 될까?'],answer:'X',answerLabel:'정답: 조심!',reasons:reasons(m.warn,m.mix,m.how),point:{lines:['술을 자주 마신다면','먹기 전 약사와 상의'],say:'술을 자주 마신다면, 먹기 전에 꼭 약사와 상의하세요.'}};
  if ((m.mix??'').trim()) return {lines:[name+'이랑','다른 약','같이 먹어도 될까?'],answer:'X',answerLabel:'정답: 안 돼요!',reasons:reasons(m.mix,m.warn,m.how),point:{lines:['같이 먹으면','안 되는 약이 있어요'],say:'같이 먹으면 안 되는 약이 있어요. 꼭 확인하세요.'}};
  if (/(크림|연고|겔|파스|스프레이|패치)/.test(name)) return {lines:[name,'아무 데나','발라도 될까?'],answer:'X',answerLabel:'정답: 확인 필수!',reasons:reasons(m.warn,m.how,m.when),point:{lines:['바르기 전','주의사항 꼭 확인'],say:'바르기 전에 주의사항을 꼭 확인하세요.'}};
  return {lines:[name,...(/식후|식전|공복/.test(m.how??'')?['공복에 먹어도','될까?']:['이럴 때','먹는 약 맞을까?'])],answer:'O',answerLabel:'정답: 맞아요!',reasons:reasons(m.when,m.how,m.warn),point:{lines:['효능은 맞아요','용법은 꼭 지키기'],say:'맞아요! 정해진 용법은 꼭 지켜 드세요.'}};
}
// Narration plays 15% faster than read (pitch kept); clip lengths are divided by this when timing the phases.
export const VOICE_RATE=1.15;
// Narration, one short clip per phase: hook question, quiz prompt, answer, takeaway (the closing card is silent).
export function voiceLines(q:Quiz):string[] {
  return [q.lines.join(', ').replace(/까\?$/,'까요?'),'맞혀 보세요!',q.answerLabel.replace(/^정답:\s*/,'정답, '),q.point.say];
}
// Noon caution post: interaction/topical cases reuse the morning branches; otherwise "can anyone take it?" from the warning.
export function quizFromCaution(n:{name:string;warn?:string;mix?:string;se?:string}):Quiz {
  const q=quizFromMorning({name:n.name,warn:n.warn,mix:n.mix});
  if ((n.mix??'').trim()||q.answerLabel==='정답: 확인 필수!') return q;
  return {lines:[q.lines[0],'아무나','먹어도 될까?'],answer:'X',answerLabel:'정답: 조심!',reasons:reasons(n.warn,n.se),point:{lines:['이런 분은','먹기 전 꼭 확인'],say:'이런 분은 먹기 전에 꼭 확인하세요.'}};
}
// Evening ingredient post (facts: "<성분> 성분을 포함한 제품 N개", common warning, representative products). Null for holiday posts.
export function quizFromIngredient(e:{type:string;title:string;facts:string[]}):Quiz|null {
  const count=Number(/(\d+)개/.exec(e.facts[0]??'')?.[1]);
  if (e.type!=='ingredient'||!Number.isInteger(count)||count<2) return null;
  const name=e.title.replace(/^성분 하나 알기:\s*/,'').trim();
  const over=count>=20?Math.floor((count-1)/10)*10:count-1;
  // Long names get their own line so no word wraps alone on the 1080px frame.
  return {lines:name.length<=5?[`${name} 든 약`,`${over}개가`,'넘을까?']:[name,`든 약 ${over}개가`,'넘을까?'],answer:'O',answerLabel:`정답: ${count}개!`,reasons:reasons(e.facts[2]&&`대표 제품: ${e.facts[2]}`,e.facts[1]),point:{lines:['약 두 개 먹을 땐','성분 겹치는지 확인'],say:'약을 두 개 먹을 땐, 성분이 겹치는지 꼭 확인하세요.'}};
}
// 생활청약·생활지원 posts from each site's /feed/daily.json (facts are "label: value" rows or "name (detail)" list rows).
export type SitePost={title:string;hook:string;facts:string[];pageUrl:string};
const fact=(p:SitePost,label:string)=>p.facts.find(f=>f.startsWith(`${label}: `))?.slice(label.length+2).trim()??'';
const short=(name:string)=>name.replace(/\s*(추가)?입주자\s*모집\s*공고/g,'').replace(/\s*\(.*?\)\s*/g,' ').replace(/\s+/g,' ').trim();
const over=(n:number,unit:string)=>n>=200?`${Math.floor((n-1)/100)*100}${unit}`:n>=20?`${Math.floor((n-1)/10)*10}${unit}`:`${n-1}${unit}`;
// The number in a list title ("… 접수 마감 8곳", "… 지원금 41개") becomes "N-1 넘을까?" with the exact count as the answer.
function countQuiz(p:SitePost,unit:'곳'|'개',subject:string,point:Quiz['point']):Quiz|null {
  const n=Number(new RegExp(`(\\d+)${unit}$`).exec(p.title)?.[1]);
  if(!Number.isInteger(n)||n<3)return null;
  return {lines:[subject,`${over(n,unit)}${unit==='곳'?'이':'가'}`,'넘을까?'],answer:'O',answerLabel:`정답: ${n}${unit}!`,reasons:reasons(p.facts[0]),point};
}
export function quizFromCheongyak(p:SitePost):Quiz|null {
  if(/곳$/.test(p.title)){
    const subject=/접수 마감/.test(p.title)?'이번 주 접수 마감':/당첨자 발표/.test(p.title)?'내일 당첨 발표':/접수 예정/.test(p.title)?'일주일 안 접수 예정':'이번 주 청약 접수';
    return countQuiz(p,'곳',subject,{lines:['청약 일정은','저장해 두고 챙기기'],say:'청약 일정, 저장해 두고 놓치지 마세요.'});
  }
  // One complex: "최고 분양가 N억 넘을까?" from the highest listed price (formatManwon: "5억 2,000만원", ranges "A ~ B").
  const price=fact(p,'최고 분양가'),name=short(p.title.replace(/,?\s*청약 일정 한눈에( 보기)?$/,''));
  const last=[...price.matchAll(/(\d[\d,]*)억(?:\s*([\d,]+)만원)?/g)].at(-1);
  if(!last)return null;
  const eok=Number(last[1].replace(/,/g,'')),rest=Number((last[2]??'0').replace(/,/g,''));
  return {lines:[name,'최고 분양가',`${eok}억 넘을까?`],answer:rest>0?'O':'X',answerLabel:`정답: ${last[0]}!`,reasons:reasons([fact(p,'특별공급')&&`특별공급 ${fact(p,'특별공급')}`,fact(p,'일반공급')&&`일반공급 ${fact(p,'일반공급')}`].filter(Boolean).join(' · ')),point:{lines:['분양가·일정은','공고문으로 꼭 확인'],say:'분양가와 일정은, 모집공고문으로 꼭 확인하세요.'}};
}
export function quizFromJiwon(p:SitePost):Quiz|null {
  if(/지원금 \d+개$/.test(p.title))return countQuiz(p,'개',/한 달/.test(p.title)?'한 달 안 마감 지원금':'이번 주 마감 지원금',{lines:['마감 전에','신청부터 하세요'],say:'마감 전에, 신청부터 하세요.'});
  const who=fact(p,'누가');
  // "국민 누구나" style targets make an "anyone? X" quiz false.
  if(!who||/누구나|제한 없|전 국민/.test(who))return null;
  const name=short(p.title.replace(/,?\s*(누가·얼마나·어떻게 )?한눈에 보기$/,''));
  return {lines:[name,'아무나','신청할 수 있을까?'],answer:'X',answerLabel:'정답: 대상이 있어요!',reasons:reasons(`대상: ${who}`),point:{lines:['신청 대상부터','꼭 확인하세요'],say:'신청 대상부터, 꼭 확인하세요.'}};
}
