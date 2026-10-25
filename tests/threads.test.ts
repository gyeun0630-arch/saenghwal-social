import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {publish,type Fetcher} from '../src/threads.js';
test('image waits for FINISHED then publishes',async()=>{
  const calls:{url:string;init:RequestInit}[]=[];
  let checks=0;
  const mock=(async(url:string,init:RequestInit)=>{
    calls.push({url,init});
    if(url.includes('fields=id,status')) return Response.json({status:++checks===1?'IN_PROGRESS':'FINISHED'});
    return Response.json({id:url.endsWith('threads_publish')?'post':'container'});
  }) as Fetcher;
  assert.equal(await publish({text:'안녕하세요',images:['https://example.com/a.png']},'user','secret',mock),'post');
  assert.equal((calls[0].init.body as URLSearchParams).get('media_type'),'IMAGE');
  assert.equal((calls[0].init.body as URLSearchParams).get('image_url'),'https://example.com/a.png');
  assert.equal((calls.at(-1)!.init.body as URLSearchParams).get('creation_id'),'container');
  assert.equal(checks,2);
});
test('carousel creates ready children before parent',async()=>{
  const created:string[]=[];const calls:string[]=[];
  const mock=(async(url:string,init:RequestInit)=>{
    if(url.includes('fields=id,status')) {calls.push('ready');return Response.json({status:'FINISHED'});}
    if(url.endsWith('threads_publish')) {calls.push('publish');return Response.json({id:'post'});}
    const body=init.body as URLSearchParams;calls.push(body.get('media_type')!);created.push(body.get('media_type')!);
    if(body.get('media_type')==='CAROUSEL') assert.equal(body.get('children'),'c1,c2');
    else assert.equal(body.get('is_carousel_item'),'true');
    return Response.json({id:`c${created.length}`});
  }) as Fetcher;
  await publish({text:'약 정보',images:['https://e.com/1.png','https://e.com/2.png']},'u','t',mock);
  assert.deepEqual(calls,['IMAGE','ready','IMAGE','ready','CAROUSEL','ready','publish']);
});
test('publish failure does not retry',async()=>{let calls=0;const mock=(async(url:string)=>{calls++;return url.includes('fields=id,status')?Response.json({status:'FINISHED'}):calls===1?Response.json({id:'container'}):new Response('',{status:503});}) as Fetcher;await assert.rejects(publish('text','user','secret',mock));assert.equal(calls,3);});
