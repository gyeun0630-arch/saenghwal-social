const base = 'https://graph.threads.net/v1.0';
export type Fetcher = typeof fetch;
export type ThreadPost = { text: string; images?: string[] };
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
// Threads sometimes answers 400 for a moment: an image it timed out fetching, or a container it has not caught up with yet.
const TRANSIENT = /could not be fetched|invalid, nonexistent, or expired|cannot be found/;
const errorText = (response: Response) => response.json().then((j: {error?: {message?: string; error_user_msg?: string}}) => j.error?.error_user_msg ?? j.error?.message ?? '', () => '');
// Matches the transient API messages above plus this file's own errors from create()/ready().
const RETRYABLE_MEDIA = /could not be fetched|invalid, nonexistent, or expired|cannot be found|컨테이너 상태: (?:ERROR|EXPIRED)|컨테이너 준비 시간 초과|네트워크 요청 실패|상태 HTTP (?:404|5\d\d)|fetch failed|ECONNRESET|ETIMEDOUT/i;

async function create(fetcher: Fetcher, url: string, token: string, params: URLSearchParams): Promise<string> {
  for (let attempt = 0; attempt < 4; attempt++) {
    let response: Response;
    try { response = await fetcher(url, {method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/x-www-form-urlencoded'},body:params}); }
    catch { if (attempt === 3) throw new Error('Threads 네트워크 요청 실패'); await pause(500 * 2 ** attempt); continue; }
    if (response.ok) {
      const json = await response.json() as {id?:unknown};
      if (typeof json.id !== 'string') throw new Error('Threads 응답에 ID가 없습니다');
      return json.id;
    }
    const detail = response.ok ? '' : await errorText(response);
    if (!([429,500,502,503,504].includes(response.status) || TRANSIENT.test(detail)) || attempt === 3) throw new Error(`Threads API HTTP ${response.status} ${detail}`.trim());
    await pause((TRANSIENT.test(detail) ? 5000 : 500) * 2 ** attempt);
  }
  throw new Error('Threads 요청 실패');
}

async function ready(fetcher: Fetcher, containerId: string, token: string): Promise<void> {
  for (let attempt = 0; attempt < 7; attempt++) {
    const response = await fetcher(`${base}/${encodeURIComponent(containerId)}?fields=id,status,error_message`, {headers:{Authorization:`Bearer ${token}`}});
    if (!response.ok) throw new Error(`Threads 상태 HTTP ${response.status}`);
    const data = await response.json() as {status?:unknown;status_code?:unknown};
    const status = data.status ?? data.status_code;
    if (status === 'FINISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED' || status === 'PUBLISHED') throw new Error(`Threads 컨테이너 상태: ${status}`);
    if (status !== 'IN_PROGRESS') throw new Error('Threads 컨테이너 상태 응답 오류');
    if (attempt < 6) await pause(Math.min(500 * 2 ** attempt, 8000));
  }
  throw new Error('Threads 컨테이너 준비 시간 초과');
}

export async function publish(post: string | ThreadPost, userId: string, token: string, fetcher: Fetcher = fetch): Promise<string> {
  const {text, images = []} = typeof post === 'string' ? {text:post,images:[]} : post;
  if (!userId || !token || !text || [...text].length > 500 || images.length > 20 || images.some(x => !/^https:\/\/[^\s]+$/.test(x))) throw new Error('Threads 입력값 오류');
  const url = `${base}/${encodeURIComponent(userId)}/threads`;
  let containerId: string;
  if (images.length) {
    // If Meta loses a remote image or rejects stale carousel child IDs, rebuild the
    // entire media set. Retrying only the parent with the same children cannot recover.
    for (let attempt = 0; ; attempt++) {
      try {
        if (images.length > 1) {
          const children: string[] = [];
          for (const image of images) {
            const child = await create(fetcher,url,token,new URLSearchParams({media_type:'IMAGE',image_url:image,is_carousel_item:'true'}));
            await ready(fetcher,child,token);
            children.push(child);
          }
          containerId = await create(fetcher,url,token,new URLSearchParams({media_type:'CAROUSEL',children:children.join(','),text}));
        } else {
          containerId = await create(fetcher,url,token,new URLSearchParams({media_type:'IMAGE',image_url:images[0],text}));
        }
        await ready(fetcher,containerId,token);
        break;
      } catch (error) {
        const message = (error as Error).message;
        if (!RETRYABLE_MEDIA.test(message) || attempt >= 2) throw error;
        await pause(15000 * 2 ** attempt);
      }
    }
  } else {
    containerId = await create(fetcher,url,token,new URLSearchParams({media_type:'TEXT',text}));
    await ready(fetcher,containerId,token);
  }
  // Publishing is retried only when Threads says it cannot find the container yet (nothing was posted);
  // any other failure is not retried, since an ambiguous response could otherwise duplicate a post.
  let response: Response;
  for (let attempt = 0; ; attempt++) {
    response = await fetcher(`${base}/${encodeURIComponent(userId)}/threads_publish`, {method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({creation_id:containerId})}).catch(() => {throw new Error('Threads 발행 결과 불명확: 계정에서 확인하세요');});
    if (response.ok) break;
    const detail = await errorText(response);
    if (!/cannot be found/.test(detail) || attempt === 4) throw new Error(`Threads 발행 HTTP ${response.status} ${detail}: 계정에서 확인하세요`);
    // A not-found response means this container was not published; give Meta more
    // time to propagate it before making another publish request.
    await pause(10000 * 2 ** attempt);
  }
  const json = await response.json() as {id?:unknown};
  if (typeof json.id !== 'string') throw new Error('Threads 발행 ID가 없습니다: 계정에서 확인하세요');
  return json.id;
}

// Guards against a late scheduled run re-posting what a manual run already published (same first line within 20 hours).
export async function alreadyPosted(text: string, userId: string, token: string, fetcher: Fetcher = fetch): Promise<boolean> {
  const head = text.split('\n')[0].trim();
  const response = await fetcher(`${base}/${encodeURIComponent(userId)}/threads?fields=text,timestamp&limit=10`, {headers:{Authorization:`Bearer ${token}`}});
  if (!response.ok) return false;
  const json = await response.json() as {data?:{text?:string;timestamp?:string}[]};
  const since = Date.now() - 20 * 3600 * 1000;
  return (json.data ?? []).some(x => (x.text ?? '').split('\n')[0].trim() === head && Date.parse(x.timestamp ?? '') > since);
}
