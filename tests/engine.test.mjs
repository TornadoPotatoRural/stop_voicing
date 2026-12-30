import assert from 'node:assert/strict';
import {solve,INSTRUMENTS,spelling,noteName} from '../docs/engine.js';
for (const inst of Object.keys(INSTRUMENTS)){
 const {tuning}=INSTRUMENTS[inst];
 const r=solve(tuning,inst);
 assert.equal(r.level,'easy');
 assert.equal(r.solutions[0].opens,4);
 assert.equal(r.solutions[0].span,0);
 assert.equal(solve([tuning[0],tuning[0]+1],inst).level,'impossible');
 assert.equal(solve([...tuning,tuning[3]+1],inst).level,'impossible');
 assert.equal(solve([],inst).level,'empty');
 for(let p=tuning[0];p<=tuning[3]+12;p++){
  const q=solve([p],inst);
  assert.notEqual(q.level,'impossible');
  assert.equal(q.solutions[0].shape[0].p,p);
 }
}
const example=solve([55,62,71,79],'violin');assert.equal(example.level,'easy');assert.equal(example.solutions[0].opens,2);assert.equal(example.solutions[0].span,1);
assert.equal(solve([57,64],'violin').level,'playable');
assert.equal(solve([59,66,73,80],'violin').level,'difficult');
assert.equal(solve([50,52,55],'viola').level,'impossible');
assert.equal(spelling(60).step,28);assert.equal(spelling(61,true).step,29);assert.equal(noteName(60), 'C4');
for(const inst of Object.keys(INSTRUMENTS)){
 const cfg=INSTRUMENTS[inst];
 for(let i=0;i<200;i++){
  const notes=Array.from({length:i%4+1},(_,j)=>cfg.tuning[0]+(i*7+j*11)%35);
  const r=solve(notes,inst);
  for(const s of r.solutions){
   assert.equal(new Set(s.shape.map(x=>x.s)).size,notes.length);
   assert.deepEqual(s.shape.map(x=>x.p).sort((a,b)=>a-b),notes.slice().sort((a,b)=>a-b));
   for(const a of s.shape)assert.equal(cfg.tuning[a.s]+a.d,a.p);
  }
 }
}
console.log('Engine tests passed');
