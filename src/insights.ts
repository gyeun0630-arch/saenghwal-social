// Read-only performance summary per account: followers, then each recent post's views/likes, best first by slot and topic.
// Usage (GitHub Actions "Recent posts"): npm run insights -- [--limit=40]
const limit = Number(process.argv.find(a => a.startsWith('--limit='))?.slice(8) ?? 40);
const get = async (url: string, token: string) => fetch(url, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()) as Promise<Record<string, any>>;
const slotOf = (t: string) => { const h = (new Date(Date.parse(t) + 9 * 3600000)).getUTCHours(); return h < 10 ? '08시' : h < 12 ? '10시' : h < 15 ? '12시' : h < 19 ? '15시' : h < 21 ? '19시' : '21시30분'; };
const metric = (j: Record<string, any>, name: string) => Number(j.data?.find((m: any) => m.name === name)?.values?.[0]?.value ?? j.data?.find((m: any) => m.name === name)?.total_value?.value ?? 0);

for (const account of ['HEALTH', 'CHEONGYAK', 'JIWON']) {
  for (const ig of [false, true]) {
    const token = process.env[`${ig ? 'INSTAGRAM' : 'THREADS'}_${account}_ACCESS_TOKEN`];
    if (!token) continue;
    const base = ig ? 'https://graph.instagram.com/v23.0' : 'https://graph.threads.net/v1.0';
    const profile = ig ? await get(`${base}/me?fields=username,followers_count,media_count`, token) : await get(`${base}/me/threads_insights?metric=followers_count`, token);
    const followers = ig ? profile.followers_count : metric(profile, 'followers_count');
    const list = await get(`${base}/me/${ig ? 'media?fields=id,caption,timestamp' : 'threads?fields=id,text,timestamp'}&limit=${limit}`, token);
    const rows: { slot: string; head: string; views: number; likes: number; extra: number }[] = [];
    let denied = '';
    for (const p of list.data ?? []) {
      const j = await get(`${base}/${p.id}/insights?metric=${ig ? 'views,reach,likes,saved,shares' : 'views,likes,replies,reposts'}`, token);
      if (j.error) { denied = j.error.message; break; }
      rows.push({ slot: slotOf(p.timestamp), head: String((ig ? p.caption : p.text) ?? '').split('\n')[0].slice(0, 40), views: metric(j, 'views'), likes: metric(j, 'likes'), extra: ig ? metric(j, 'saved') + metric(j, 'shares') : metric(j, 'replies') + metric(j, 'reposts') });
    }
    const total = rows.reduce((s, r) => s + r.views, 0);
    console.log(`\n== ${account} ${ig ? 'Instagram' : 'Threads'} · 팔로워 ${followers ?? '?'} · 글 ${rows.length}개 · 총 조회 ${total} · 평균 ${rows.length ? Math.round(total / rows.length) : 0}${denied ? ` · 인사이트 오류: ${denied}` : ''}`);
    const bySlot = new Map<string, number[]>();
    for (const r of rows) bySlot.set(r.slot, [...(bySlot.get(r.slot) ?? []), r.views]);
    console.log('시간대 평균 조회: ' + [...bySlot].map(([s, v]) => `${s} ${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}(${v.length})`).join(' · '));
    for (const r of rows.slice().sort((a, b) => b.views - a.views).slice(0, 5)) console.log(`  ▲ ${r.views}회 ♥${r.likes} +${r.extra} [${r.slot}] ${r.head}`);
    for (const r of rows.slice().sort((a, b) => a.views - b.views).slice(0, 3)) console.log(`  ▼ ${r.views}회 ♥${r.likes} [${r.slot}] ${r.head}`);
  }
}
