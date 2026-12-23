import assert from 'node:assert/strict';
import {nextRound} from '../lib/wake.mjs';
const owner={project:'p',card:'a',thread:'t'};
const note={anchor:{itemId:'a'},target:{asset:'/a.html'}};
const r={id:'r',intent:'discuss',status:'submitted',notes:[note]};
const ctx={id:'p',state:{codexThread:'t',reviews:[r]}};
assert.equal(nextRound(ctx,owner),r);
for(const patch of [{intent:'execute'},{status:'executing'},{failure:'interrupted'},{notes:[]},{notes:[note,{anchor:{itemId:'b'}}]},{status:'approved',session:'other',thread:'t'},{status:'approved',session:'desktop-p',thread:'other'}]){
 ctx.state.reviews=[{...r,...patch}];assert.equal(nextRound(ctx,owner),undefined);
}
ctx.state.reviews=[{...r,status:'approved',session:'desktop-p',thread:'t'}];
assert.equal(nextRound(ctx,owner).id,'r');
assert.equal(nextRound(ctx,{...owner,project:'other'}),undefined);
assert.equal(nextRound(ctx,{...owner,thread:'other'}),undefined);
console.log('PASS owner, thread, approval and retry guards');
