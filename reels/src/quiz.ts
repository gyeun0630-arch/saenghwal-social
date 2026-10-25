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
// Narration, one short clip per phase: hook question, quiz prompt, answer, takeaway, closing.
export function voiceLines(q:Quiz):string[] {
  return [q.lines.join(', ').replace(/까\?$/,'까요?'),'3초 안에 맞혀 보세요!',q.answerLabel.replace(/^정답:\s*/,'정답은, '),q.point.say,'저장해 두세요!'];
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
