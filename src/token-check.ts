// Twice a month: refresh every configured long-lived token (60 days) so posting never silently stops.
// Fails (GitHub emails the owner) when a refresh is rejected, the token comes back changed, or none is configured.
const targets = [
  { name: 'Threads(건강)', token: process.env.THREADS_HEALTH_ACCESS_TOKEN, url: 'https://graph.threads.net/refresh_access_token', grant: 'th_refresh_token', secret: 'THREADS_HEALTH_ACCESS_TOKEN' },
  { name: 'Threads', token: process.env.THREADS_ACCESS_TOKEN, url: 'https://graph.threads.net/refresh_access_token', grant: 'th_refresh_token', secret: 'THREADS_ACCESS_TOKEN' },
  { name: 'Threads(청약)', token: process.env.THREADS_CHEONGYAK_ACCESS_TOKEN, url: 'https://graph.threads.net/refresh_access_token', grant: 'th_refresh_token', secret: 'THREADS_CHEONGYAK_ACCESS_TOKEN' },
  { name: 'Instagram(청약)', token: process.env.INSTAGRAM_CHEONGYAK_ACCESS_TOKEN, url: 'https://graph.instagram.com/refresh_access_token', grant: 'ig_refresh_token', secret: 'INSTAGRAM_CHEONGYAK_ACCESS_TOKEN' },
  { name: 'Threads(지원)', token: process.env.THREADS_JIWON_ACCESS_TOKEN, url: 'https://graph.threads.net/refresh_access_token', grant: 'th_refresh_token', secret: 'THREADS_JIWON_ACCESS_TOKEN' },
  { name: 'Instagram(지원)', token: process.env.INSTAGRAM_JIWON_ACCESS_TOKEN, url: 'https://graph.instagram.com/refresh_access_token', grant: 'ig_refresh_token', secret: 'INSTAGRAM_JIWON_ACCESS_TOKEN' },
  { name: 'Instagram(건강)', token: process.env.INSTAGRAM_HEALTH_ACCESS_TOKEN, url: 'https://graph.instagram.com/refresh_access_token', grant: 'ig_refresh_token', secret: 'INSTAGRAM_HEALTH_ACCESS_TOKEN' },
].filter(t => t.token);
if (targets.length === 0) throw new Error('확인할 토큰이 없습니다. GitHub Secrets를 확인하세요.');

const problems: string[] = [];
for (const t of targets) {
  const url = new URL(t.url);
  url.searchParams.set('grant_type', t.grant);
  url.searchParams.set('access_token', t.token!);
  const res = await fetch(url);
  const data = await res.json().catch(() => ({})) as { access_token?: string; expires_in?: number; error?: { message?: string } };
  if (!res.ok || !data.access_token || !data.expires_in) { problems.push(`${t.name}: 연장 실패 HTTP ${res.status} ${data.error?.message ?? ''} (docs/SETUP.md 절차로 새 토큰 발급)`); continue; }
  const days = Math.floor(data.expires_in / 86400);
  console.log(`${t.name}: 연장 완료, 만료까지 ${days}일`);
  if (data.access_token !== t.token) problems.push(`${t.name}: 새 토큰이 발급됐습니다. GitHub Secret ${t.secret}에 다시 넣어 주세요 (Actions 로그에는 표시하지 않음).`);
  else if (days <= 10) problems.push(`${t.name}: 만료까지 ${days}일입니다.`);
}
if (problems.length) throw new Error(problems.join('\n'));
