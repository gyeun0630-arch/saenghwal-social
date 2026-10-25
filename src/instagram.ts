const base = 'https://graph.instagram.com/v23.0';
type Fetcher = typeof fetch;
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function create(fetcher: Fetcher, userId: string, token: string, params: URLSearchParams): Promise<string> {
  const response = await fetcher(`${base}/${encodeURIComponent(userId)}/media`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
  if (!response.ok) throw new Error(`Instagram container HTTP ${response.status}`);
  const data = await response.json() as { id?: unknown };
  if (typeof data.id !== 'string') throw new Error('Instagram container ID missing');
  return data.id;
}

async function ready(fetcher: Fetcher, id: string, token: string): Promise<void> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const response = await fetcher(`${base}/${encodeURIComponent(id)}?fields=status_code`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Instagram status HTTP ${response.status}`);
    const data = await response.json() as { status_code?: unknown };
    if (data.status_code === 'FINISHED') return;
    if (data.status_code !== 'IN_PROGRESS') throw new Error(`Instagram container status: ${String(data.status_code)}`);
    if (attempt < 7) await pause(Math.min(500 * 2 ** attempt, 8000));
  }
  throw new Error('Instagram container timed out');
}

export async function publishInstagram(post: { text: string; images: string[] }, userId: string, token: string, fetcher: Fetcher = fetch): Promise<string> {
  const { text, images } = post;
  if (!userId || !token || !text || !images.length || images.length > 10 || images.some(x => !/^https:\/\/[^\s]+$/.test(x))) throw new Error('Instagram input invalid');
  let container: string;
  if (images.length > 1) {
    const children: string[] = [];
    for (const image of images) {
      const child = await create(fetcher, userId, token, new URLSearchParams({ image_url: image, is_carousel_item: 'true' }));
      await ready(fetcher, child, token);
      children.push(child);
    }
    container = await create(fetcher, userId, token, new URLSearchParams({ media_type: 'CAROUSEL', children: children.join(','), caption: text }));
  } else {
    container = await create(fetcher, userId, token, new URLSearchParams({ image_url: images[0], caption: text }));
  }
  await ready(fetcher, container, token);
  // An ambiguous publish response must be checked manually to avoid duplicates.
  const response = await fetcher(`${base}/${encodeURIComponent(userId)}/media_publish`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ creation_id: container }) }).catch(() => { throw new Error('Instagram publish result unknown; check the account'); });
  if (!response.ok) throw new Error(`Instagram publish HTTP ${response.status}; check the account`);
  const data = await response.json() as { id?: unknown };
  if (typeof data.id !== 'string') throw new Error('Instagram publish ID missing; check the account');
  return data.id;
}

// Same guard as Threads: skip when a post with the same first line went up in the last 20 hours.
export async function alreadyPostedInstagram(text: string, userId: string, token: string, fetcher: Fetcher = fetch): Promise<boolean> {
  const head = text.split('\n')[0].trim();
  const response = await fetcher(`${base}/${encodeURIComponent(userId)}/media?fields=caption,timestamp&limit=10`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) return false;
  const json = await response.json() as { data?: { caption?: string; timestamp?: string }[] };
  const since = Date.now() - 20 * 3600 * 1000;
  return (json.data ?? []).some(x => (x.caption ?? '').split('\n')[0].trim() === head && Date.parse(x.timestamp ?? '') > since);
}
