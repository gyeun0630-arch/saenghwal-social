export type Kind = 'cheongyak-weekly' | 'jiwon-deadlines' | 'yakguk-holiday' | 'health-daily';
export type DrugFeed = { date: string; item: { itemSeq: string; name: string; ingredient: string; when?: string; how?: string; warn?: string; pageUrl: string; cardUrl: string; cards?: string[]; affiliate?: Affiliate; prescription?: boolean } | null };
export type Affiliate = { url: string; prescription?: boolean };
export const affiliateDisclosure = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
export type CheongyakFeed = { weekStart: string; weekEnd: string; items: { name: string; region: string; receiptStart: string; receiptEnd: string; winnerDate: string; url: string }[] };
export type JiwonFeed = { items: { name: string; agency: string; deadline: string; deadlineText: string; url: string }[] };
export type YakgukFeed = { items: { date: string; name: string; url: string }[] };
const note = '공공데이터 기준·최종 확인은 원 기관';
const validUrl = (url: string) => /^https:\/\/[^\s]+$/.test(url);
export function composeHealth(feed: DrugFeed, today: string, affiliate?: Affiliate, coupangEnabled = false): {text:string;images:string[]} | null {
  const item = feed.item;
  if (feed.date !== today || !item || !validUrl(item.pageUrl) || !item.name?.trim()) return null;
  const images = (item.cards ?? []).filter(validUrl);
  if (!images.length && validUrl(item.cardUrl)) images.push(item.cardUrl);
  if (!images.length || images.length > 20) return null;
  // Hook with the product's common name, then up to three short facts lifted from the official text (not reworded).
  const short = (s: string | undefined, max: number) => { const t = (s ?? '').replace(/^이 약은\s*/, '').replace(/에 사용합니다\.?$/, '').trim(); return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t; };
  const name = item.name.split('(')[0].trim();
  const facts = [item.when && `✔ 이럴 때: ${short(item.when, 48)}`, item.how && `✔ 이렇게: ${short(item.how, 48)}`, item.warn && `⚠ 주의: ${short(item.warn, 48)}`].filter((line): line is string => !!line);
  const topical = /(크림|연고|겔|파스|플라스타|카타플라스마|스프레이|점안|거즈|패치)/.test(item.name);
  const ingredient = item.ingredient?.trim() && item.ingredient.trim() !== '-' ? [`성분 ${item.ingredient.trim()}`] : [];
  const lines = [`💊 ${name}, 언제·어떻게 ${topical ? '쓸까' : '먹을까'}?`, ...ingredient, ...facts, '식약처 공식 자료 기준 · 복용 전 약사와 상의', item.pageUrl];
  const link = affiliate ?? item.affiliate;
  if (coupangEnabled && link && item.prescription === false && !link.prescription && validUrl(link.url) && link.url !== item.pageUrl) lines.push(link.url, affiliateDisclosure);
  lines.push('#약정보 #생활건강');
  const text = lines.join('\n');
  return [...text].length <= 300 ? {text,images} : null;
}
function finish(head: string, lines: string[], url: string, tag: string): string | null {
  if (!validUrl(url)) return null;
  let body = `${head}\n${lines.join('\n')}\n${note}\n${url}\n${tag}`;
  while ([...body].length > 500 && lines.length > 1) {
    lines.pop();
    body = `${head}\n${lines.join('\n')}\n${note}\n${url}\n${tag}`;
  }
  return [...body].length <= 500 ? body : null;
}
export function composeCheongyak(feed: CheongyakFeed): string | null {
  const items = feed.items.filter(x => validUrl(x.url));
  if (!items.length) return null;
  return finish(`이번 주 청약 접수 (${feed.weekStart}~${feed.weekEnd})`, items.slice(0, 5).map(x => `• ${x.name} (${x.region}) ${x.receiptStart}~${x.receiptEnd}`), items[0].url, '#청약');
}
export function composeJiwon(feed: JiwonFeed): string | null {
  const items = feed.items.filter(x => validUrl(x.url));
  if (!items.length) return null;
  return finish('신청 마감이 가까운 지원 사업입니다.', items.slice(0, 5).map(x => `• ${x.name} (${x.agency}) ${x.deadline} 마감`), items[0].url, '#지원사업');
}
export function composeYakguk(feed: YakgukFeed, today: string): string | null {
  const target = new Date(`${today}T00:00:00+09:00`);
  target.setUTCDate(target.getUTCDate() + 2);
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(target);
  const item = feed.items.find(x => x.date === date && validUrl(x.url));
  if (!item) return null;
  return finish(`${item.name}(${item.date})이 이틀 뒤입니다.`, ['휴일에 약국이 필요하면 방문 전 운영 여부를 확인해 주세요.'], item.url, '#휴일약국');
}
