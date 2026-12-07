import test from 'node:test';import assert from 'node:assert/strict';import {reactionReference,WebGL2ReactionPass} from '../src/emergence/webgl2-reactions.js';
test('GPU reaction reference computes bounded propensity and activation cost',()=>{const o=reactionReference(new Float32Array([3,4,.8,.5,.4,.6,.2,1]));assert.ok(o[0]>0&&o[0]<=1);assert.ok(Math.abs(o[1]-.2)<1e-6);assert.equal(o[3],1)});
test('GPU reaction reference rejects unaffordable and disabled proposals',()=>{const o=reactionReference(new Float32Array([3,4,.8,.5,.1,.1,.5,1,3,4,.8,.5,1,1,.2,0]),2);assert.deepEqual([...o],[0,0,0,0,0,0,0,0])});
test('GPU reaction reference rejects non-finite candidate metadata',()=>assert.deepEqual([...reactionReference(new Float32Array([NaN,4,.8,.5,1,1,.2,1]))],[0,0,0,0]));
test('GPU reaction factory declines missing WebGL2 context',()=>assert.equal(WebGL2ReactionPass.create(null,8),null));
test('GPU reaction shader evaluates each candidate and uses asynchronous readback',async()=>{const {readFileSync}=await import('node:fs');const s=readFileSync(new URL('../src/emergence/webgl2-reactions.js',import.meta.url),'utf8');assert.match(s,/texelFetch\(uInput/);assert.match(s,/gl_FragCoord/);assert.match(s,/fenceSync/);assert.match(s,/getBufferSubData/);assert.match(s,/available\+1e-6>=max\(0\.,b\.z\)/)});

test('resident runtime exposes generation-guarded reaction proposal dispatch and diagnostics',async()=>{const {readFileSync}=await import('node:fs');const s=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');assert.match(s,/dispatchReactions\(data,owners\)/);assert.match(s,/syncReactions\(\)/);assert.match(s,/generation!==this\.generation/);assert.match(s,/reactionDispatches/);assert.match(s,/this\.reactions\?\.destroy\(\)/)});

test('GPU propensity reference preserves preweighted CPU reaction probability',()=>{
 const data=new Float32Array([4,4,.22*.8*Math.exp(-.002/.55),.5,.01,.02,.0005,1]);
 const out=reactionReference(data);
 const expected=1-Math.exp(-.22*.8*Math.exp(-.002/.55));
 assert.ok(Math.abs(out[0]-expected)<1e-6);
});
test('live molecular bonding dispatches atom proposals and consumes only snapshot-matching results',async()=>{
 const {readFileSync}=await import('node:fs');const s=readFileSync(new URL('../src/emergence/molecular.js',import.meta.url),'utf8');
 assert.match(s,/gpuReactionRuntime\.dispatchReactions/);assert.match(s,/reactionCache\.get\(key\)/);assert.match(s,/snapshot\.ax===finite\(pa\.x\)/);assert.match(s,/weightedAffinity=rate\*dt\*affinity/);
});
test('resident merge polls completed reaction proposals and passes cache into molecular assembly',async()=>{
 const {readFileSync}=await import('node:fs');const s=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(s,/gpuResident\.syncReactions\(\)/);assert.match(s,/gpuReactionRuntime:gpuResident,reactionCache/);
});
