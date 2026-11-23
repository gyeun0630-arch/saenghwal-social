// One-time, on the user's PC: sign in to one YouTube channel in the browser and keep its refresh token in a git-ignored file (never printed).
// Usage: npx tsx scripts/youtube-auth.ts --account=health|cheongyak|jiwon   (client from .youtube-client.json = the downloaded desktop OAuth JSON, or YOUTUBE_CLIENT_ID/SECRET in env/.env)
// Then: gh secret set YOUTUBE_HEALTH_REFRESH_TOKEN < .youtube-token-health.txt   and delete the file.
import {createServer} from 'node:http';
import {writeFile,readFile} from 'node:fs/promises';
import {randomBytes,createHash} from 'node:crypto';
import {exec} from 'node:child_process';

try { process.loadEnvFile(); } catch { /* no .env: use the shell's env */ }
const account = process.argv.find(x => x.startsWith('--account='))?.slice(10) ?? '';
if (!['health','cheongyak','jiwon'].includes(account)) throw new Error('--account=health|cheongyak|jiwon 중 하나를 붙여 주세요.');
const file = await readFile('.youtube-client.json','utf8').then(t => (JSON.parse(t) as {installed?:{client_id?:string;client_secret?:string}}).installed, () => undefined);
const clientId = file?.client_id ?? process.env.YOUTUBE_CLIENT_ID, clientSecret = file?.client_secret ?? process.env.YOUTUBE_CLIENT_SECRET;
if (!clientId || !clientSecret) throw new Error('.youtube-client.json(받은 OAuth 클라이언트 JSON)이 저장소 폴더에 없습니다.');

const verifier = randomBytes(32).toString('base64url'), state = randomBytes(16).toString('hex');
const server = createServer();
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const redirect = `http://127.0.0.1:${(server.address() as {port:number}).port}`;
const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({client_id:clientId, redirect_uri:redirect, response_type:'code',
  scope:'https://www.googleapis.com/auth/youtube.upload', access_type:'offline', prompt:'consent select_account', state,
  code_challenge:createHash('sha256').update(verifier).digest('base64url'), code_challenge_method:'S256'});

server.on('request', async (req, res) => {
  const q = new URL(req.url ?? '/', redirect).searchParams;
  if (!q.get('code') && !q.get('error')) { res.end(); return; } // favicon etc.
  try {
    if (q.get('state') !== state || !q.get('code')) throw new Error(q.get('error') ?? '잘못된 응답');
    const tok = await fetch('https://oauth2.googleapis.com/token', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({code:q.get('code')!, client_id:clientId, client_secret:clientSecret, redirect_uri:redirect, grant_type:'authorization_code', code_verifier:verifier})});
    const json = await tok.json() as {refresh_token?:string;error?:string};
    if (!json.refresh_token) throw new Error(`refresh token을 받지 못했습니다: ${json.error ?? tok.status}`);
    await writeFile(`.youtube-token-${account}.txt`, json.refresh_token);
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end('<h2>완료! 이 창을 닫으셔도 됩니다.</h2>');
    console.log(`완료: .youtube-token-${account}.txt 에 저장했습니다(내용은 화면에 표시하지 않음).`);
  } catch (error) {
    res.writeHead(400, {'Content-Type':'text/html; charset=utf-8'}).end('<h2>실패했습니다. 터미널 메시지를 확인해 주세요.</h2>');
    console.error(`실패: ${(error as Error).message}`); process.exitCode = 1;
  } finally { server.close(); }
});

console.log('브라우저가 열리면 올릴 채널을 고르고 "허용"을 눌러 주세요. 안 열리면 아래 주소를 복사해 여세요.\n' + url);
exec(process.platform === 'win32' ? `start "" "${url}"` : `xdg-open "${url}"`);
