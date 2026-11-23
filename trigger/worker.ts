// sns-trigger (Cloudflare Worker): starts the posting workflows on time with workflow_dispatch, because GitHub's own schedule
// started them 4–9 hours late in Nov 2026. The old schedules stay as a backup; per-slot concurrency + the "already posted" checks stop double posts.
const REPO = 'gyeun0630-arch/saenghwal-social';
// UTC "H:MM" of each Cron Trigger → [workflow file, slot input]. KST = UTC + 9.
export const JOBS: Record<string, [string, string]> = {
  '23:00': ['post.yml', 'morning'], // 08:00 KST
  '3:00': ['post.yml', 'noon'], // 12:00
  '3:30': ['reels.yml', 'midday'], // 12:30
  '6:00': ['post.yml', 'afternoon'], // 15:00
  '10:00': ['post.yml', 'evening'], // 19:00
  '11:00': ['reels.yml', 'evening'], // 20:00
  '12:30': ['post.yml', 'night'], // 21:30
};

export function jobAt(ms: number): [string, string] | undefined {
  const d = new Date(ms);
  return JOBS[`${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`];
}

type Env = {GH_DISPATCH_TOKEN?: string};

export async function dispatch(ms: number, env: Env, fetcher: typeof fetch = fetch): Promise<string> {
  const job = jobAt(ms);
  if (!job) return `no job at ${new Date(ms).toISOString()}`;
  // No token yet (the owner adds a fine-grained one later): do nothing, just log.
  if (!env.GH_DISPATCH_TOKEN) return `GH_DISPATCH_TOKEN not set: ${job.join(' ')} skipped`;
  let last = '';
  for (let i = 0; i < 2; i++) {
    const r = await fetcher(`https://api.github.com/repos/${REPO}/actions/workflows/${job[0]}/dispatches`, {
      method: 'POST',
      headers: {Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'sns-trigger', 'X-GitHub-Api-Version': '2022-11-28'},
      body: JSON.stringify({ref: 'main', inputs: {slot: job[1]}}),
    });
    if (r.status === 204) return `dispatched ${job.join(' ')}`;
    last = `${r.status} ${(await r.text()).slice(0, 200)}`;
  }
  throw new Error(`dispatch ${job.join(' ')} failed: ${last}`); // shows as an error in the worker's logs
}

export default {
  async scheduled(event: {scheduledTime: number}, env: Env) {
    console.log(await dispatch(event.scheduledTime, env));
  },
};
