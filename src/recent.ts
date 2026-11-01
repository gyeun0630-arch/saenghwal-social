// Read-only check of what actually went up: the last posts' first lines on every configured account.
// Usage (GitHub Actions "Recent posts"): npm run recent -- [--limit=25]
const limit = Number(process.argv.find(a => a.startsWith('--limit='))?.slice(8) ?? 25);
const kst = (t: string) => new Date(Date.parse(t) + 9 * 3600000).toISOString().slice(5, 16).replace('T', ' ');
for (const account of ['HEALTH', 'CHEONGYAK', 'JIWON']) {
  for (const ig of [false, true]) {
    const token = process.env[`${ig ? 'INSTAGRAM' : 'THREADS'}_${account}_ACCESS_TOKEN`];
    if (!token) continue;
    const url = ig ? `https://graph.instagram.com/v23.0/me/media?fields=caption,timestamp&limit=${limit}` : `https://graph.threads.net/v1.0/me/threads?fields=text,timestamp&limit=${limit}`;
    const json = await fetch(url, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()) as { data?: { caption?: string; text?: string; timestamp?: string }[]; error?: { message?: string } };
    console.log(`== ${account} ${ig ? 'Instagram' : 'Threads'}${json.error ? ` 오류: ${json.error.message}` : ''}`);
    if (!json.data?.length) console.log(JSON.stringify(json).slice(0, 300), JSON.stringify(await fetch(ig ? "https://graph.instagram.com/v23.0/me?fields=username" : "https://graph.threads.net/v1.0/me?fields=username", { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json())));
    for (const p of json.data ?? []) console.log(`${kst(p.timestamp ?? '')} ${((ig ? p.caption : p.text) ?? '').split('\n')[0].slice(0, 50)}`);
  }
}
