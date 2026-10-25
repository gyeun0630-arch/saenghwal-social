const token = process.env.THREADS_ACCESS_TOKEN;
if (!token) throw new Error('THREADS_ACCESS_TOKEN이 없습니다.');
const response = await fetch('https://graph.threads.net/debug_token?input_token='+encodeURIComponent(token),{headers:{Authorization:`Bearer ${token}`}});
if (!response.ok) throw new Error(`토큰 확인 실패 HTTP ${response.status}`);
const result = await response.json() as {data?:{expires_at?:number;is_valid?:boolean}};
const expiry = result.data?.expires_at;
if (!result.data?.is_valid || !expiry) throw new Error('토큰이 유효하지 않거나 만료일을 확인할 수 없습니다.');
const days = Math.floor((expiry*1000-Date.now())/86400000);
console.log(`Threads 토큰 만료까지 ${days}일`);
if (days <= 10) throw new Error('Threads 토큰 만료가 10일 이내입니다. docs/SETUP.md 절차로 갱신하세요.');

const instagramToken = process.env.INSTAGRAM_HEALTH_ACCESS_TOKEN;
if (instagramToken) {
  const url = new URL('https://graph.instagram.com/refresh_access_token');
  url.searchParams.set('grant_type', 'ig_refresh_token');
  url.searchParams.set('access_token', instagramToken);
  const refresh = await fetch(url);
  if (!refresh.ok) throw new Error(`Instagram token check HTTP ${refresh.status}`);
  const data = await refresh.json() as { access_token?: string; expires_in?: number };
  if (!data.access_token || !data.expires_in) throw new Error('Instagram token check failed');
  console.log(`Instagram token expires in ${Math.floor(data.expires_in / 86400)} days after refresh; update the GitHub secret if the returned token changed.`);
}
