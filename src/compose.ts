export type Kind = 'cheongyak-weekly' | 'jiwon-deadlines' | 'yakguk-holiday' | 'health-daily' | 'health-noon' | 'health-evening' | 'ig-health-daily';
export type DailyFeed = { date: string; morning: NonNullable<DrugFeed['item']>; noon: { itemSeq: string; name: string; warn: string; mix: string; pageUrl: string; cardUrl: string }; evening: { type: 'ingredient' | 'holiday'; title: string; pageUrl: string; cards: string[]; facts: string[] } };
export function composeDaily(feed: DailyFeed, today: string, kind: 'health-noon' | 'health-evening'): { text: string; images: string[] } | null {
  if (feed.date !== today) return null;
  const noon = kind === 'health-noon';
  const item = noon ? feed.noon : feed.evening;
  if (!item || !validUrl(item.pageUrl)) return null;
  const images = noon ? [feed.noon.cardUrl] : feed.evening.cards;
  if (!images.length || images.some(url => !validUrl(url)) || (noon && images.length !== 1)) return null;
  // Same tone as the morning post: emoji hook, short ✔/⚠ facts (dropped if they'd need a cut), source, link, tags.
  const fit = (t: string) => t && t.length <= 60 ? t : '';
  const ingredientName = feed.evening.title.replace(/^성분 하나 알기:\s*/, '');
  const hook = noon ? `⚠️ ${feed.noon.name.split('(')[0].trim()}, 이건 꼭 조심하세요` : feed.evening.type === 'holiday' ? '💊 휴일에 문 연 약국, 바로 찾기' : `💊 ${ingredientName}, 어떤 약에 들어 있을까?`;
  const facts = noon ? [fit(feed.noon.warn) && `⚠ 주의: ${fit(feed.noon.warn)}`, fit(feed.noon.mix) && `🚫 같이 먹으면 안 돼요: ${fit(feed.noon.mix)}`] : feed.evening.type === 'holiday' ? ['✔ 지역별 휴일 약국·응급실 한 번에', '⚠ 방문 전 전화로 영업 여부 확인', '🚑 응급 상황은 119'] : [feed.evening.facts[0] && `✔ ${feed.evening.facts[0].replace(`${ingredientName} 성분을 포함한 제품`, '이 성분이 든 약:')}`, fit(feed.evening.facts[1] ?? '') && `⚠ 주의: ${fit(feed.evening.facts[1] ?? '')}`];
  const shown = facts.filter((x): x is string => !!x);
  if (shown.length < 2) shown.push('👉 자세한 주의사항은 사진에서 확인하세요');
  const source = noon || feed.evening.type === 'ingredient' ? '식약처 공식 자료 기준 · 복용 전 약사와 상의' : '공공데이터포털 약국·응급실 자료 기준';
  const tags = noon ? '#약정보 #약주의 #생활건강' : feed.evening.type === 'holiday' ? '#휴일약국 #응급실 #생활건강' : '#약성분 #약정보 #생활건강';
  const text = [hook, ...shown, source, item.pageUrl, tags].join('\n');
  return [...text].length <= 250 ? { text, images } : null;
}
export type DrugFeed = { date: string; item: { itemSeq: string; name: string; ingredient: string; hook?: string; when?: string; how?: string; warn?: string; pageUrl: string; cardUrl: string; cards?: string[]; cardsJpg?: string[]; affiliate?: Affiliate; prescription?: boolean } | null };
export function composeInstagramHealth(feed: DrugFeed, today: string): {text:string;images:string[]} | null {
  const item = feed.item;
  const thread = composeHealth(feed, today);
  if (!item || !thread || !item.cardsJpg?.length || item.cardsJpg.length > 10 || item.cardsJpg.some(url => !validUrl(url))) return null;
  const lines = thread.text.split('\n');
  const body = lines.slice(0, lines.findIndex(line => line.includes(item.pageUrl)) - 1).filter(line => !line.startsWith('성분 '));
  return { text: [...body, '', '💊 저장해 두고 필요할 때 꺼내 보세요', '📍 더 많은 약 정보·문 연 약국: 프로필 링크', ['#약정보', '#상비약', '#건강정보', '#오늘의약', '#생활건강', ...(item.ingredient && item.ingredient !== '-' ? [`#${item.ingredient.replace(/[^가-힣A-Za-z0-9]/g, '')}`] : [])].join(' ')].join('\n'), images: item.cardsJpg };
}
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
  // Lines that would need a mid-sentence cut are dropped (never "…"); the cards carry the full text.
  const short = (s: string | undefined, max: number) => { const t = (s ?? '').replace(/^이 약은\s*/, '').replace(/에 사용합니다\.?$/, '').trim(); return t && t.length <= max ? t : ''; };
  const name = item.name.split('(')[0].trim();
  const when = short(item.when, 60), how = short(item.how, 60), warn = short(item.warn, 60);
  const facts = [when && `✔ 이럴 때: ${when}`, how && `✔ 이렇게: ${how}`, warn && `⚠ 주의: ${warn}`].filter((line): line is string => !!line);
  if (facts.length < 3) facts.push('👉 복용법·주의사항은 사진에서 확인하세요');
  const topical = /(크림|연고|겔|파스|플라스타|카타플라스마|스프레이|점안|거즈|패치)/.test(item.name);
  const ingredient = item.ingredient?.trim() && item.ingredient.trim() !== '-' ? [`성분 ${item.ingredient.trim()}`] : [];
  const lines = [item.hook?.trim() ? `💊 ${item.hook.trim()}` : `💊 ${name}, 언제·어떻게 ${topical ? '쓸까' : '먹을까'}?`, ...ingredient, ...facts, '식약처 공식 자료 기준 · 복용 전 약사와 상의', item.pageUrl];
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
// Instagram twin of a Threads post: links aren't clickable there, so the URL line becomes a profile-link pointer,
// and PNG cards switch to their JPEG routes (Instagram accepts JPEG only). Holiday cards have no JPEG route → null.
export function toInstagram(post: {text:string;images:string[]}, pageUrl: string): {text:string;images:string[]} | null {
  const images = post.images.map(url => url.replace('/card/', '/card-jpg/'));
  if (!images.length || images.length > 10 || images.some(url => !url.includes('/card-jpg/') || /\/card-jpg\/holiday\//.test(url))) return null;
  const lines = post.text.split('\n').map(line => line === pageUrl ? '📍 더 많은 약 정보·문 연 약국: 프로필 링크' : line);
  const tags = lines.pop() ?? '';
  return { text: [...lines, '', '💊 저장해 두고 필요할 때 꺼내 보세요', `${tags} #건강정보 #상비약`].join('\n'), images };
}
