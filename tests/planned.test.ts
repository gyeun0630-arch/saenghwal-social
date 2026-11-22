import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {postsToInstagram,INSTAGRAM_SLOTS,REEL_SLOTS,SLOTS} from '../src/planned.js';
test('Instagram gets only the 12:00 and 19:00 card slots; the other three are Threads only',()=>{
  assert.deepEqual(SLOTS.filter(s => postsToInstagram(s.slot)).map(s => s.time),['12:00','19:00']);
  assert.deepEqual(INSTAGRAM_SLOTS,['noon','evening']);
});
test('slot-less kinds and an explicit only=instagram re-post are unchanged',()=>{
  assert.equal(postsToInstagram(undefined),true);
  assert.equal(postsToInstagram('morning'),false);
  assert.equal(postsToInstagram('morning','threads'),false);
  assert.equal(postsToInstagram('night','Instagram'),true);
});
test('two reels a day: 12:30 (runner-up, -1230 files) and 20:00 (most viewed)',()=>{
  assert.deepEqual(REEL_SLOTS.map(r => [r.time,r.suffix,r.rank]),[['12:30','-1230',2],['20:00','',1]]);
});
