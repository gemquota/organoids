import test from 'node:test';
import assert from 'node:assert/strict';
import {WebGL2StateReadback} from '../src/emergence/webgl2-state-readback.js';

function fixture({waitResult = 1, contextLost = false, fenceAvailable = true} = {}) {
  let next = 0;
  const calls = {deletedBuffers:0, deletedSyncs:0, reads:0, copies:0, bindings:[], data:null};
  const gl = {
    PIXEL_PACK_BUFFER:1, PIXEL_PACK_BUFFER_BINDING:2, STREAM_READ:3,
    READ_FRAMEBUFFER:4, READ_FRAMEBUFFER_BINDING:5, READ_BUFFER:6,
    COLOR_ATTACHMENT0:7, RGBA:8, FLOAT:9, SYNC_GPU_COMMANDS_COMPLETE:10,
    TIMEOUT_EXPIRED:11, ALREADY_SIGNALED:12, CONDITION_SATISFIED:13,
    createBuffer:()=>({id:++next}),
    bindBuffer:(target,value)=>{calls.bindings.push(['buffer',value]);},
    bufferData:(...args)=>{calls.allocation=args;},
    deleteBuffer:()=>{calls.deletedBuffers++;},
    getParameter:key=>key===2?null:key===5?null:key===6?7:null,
    bindFramebuffer:(target,value)=>{calls.bindings.push(['framebuffer',value]);},
    readBuffer:value=>{calls.readBuffer=value;},
    readPixels:(...args)=>{calls.reads++;calls.readArgs=args;},
    fenceSync:()=>fenceAvailable?({id:++next}):null,
    deleteSync:()=>{calls.deletedSyncs++;},
    flush:()=>{calls.flushed=true;},
    clientWaitSync:()=>waitResult,
    getBufferSubData:(target,offset,destination)=>{calls.copies++;destination.fill(2);},
    isContextLost:()=>contextLost,
    calls
  };
  const state = {
    destroyed:false, capacity:16, width:4, height:4, generation:3, passCount:9,
    readFramebuffer:{id:'read-fbo'},
    getDiagnostics(){return {capacity:this.capacity};}
  };
  return {gl,state,calls};
}

test('factory rejects missing asynchronous readback primitives',()=>{
  const {gl,state}=fixture();
  assert.equal(WebGL2StateReadback.create({...gl,fenceSync:undefined},state),null);
});

test('factory allocates one bounded pixel-pack buffer and restores binding',()=>{
  const {gl,state,calls}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  assert.ok(readback);
  assert.deepEqual(calls.allocation,[gl.PIXEL_PACK_BUFFER,16*16,gl.STREAM_READ]);
  assert.deepEqual(calls.bindings[1],['buffer',null]);
  readback.destroy();
  assert.equal(calls.deletedBuffers,1);
});

test('request issues GPU read into PBO and records immutable state coordinates',()=>{
  const {gl,state,calls}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  const token=readback.request();
  assert.equal(token,1);
  assert.equal(calls.reads,1);
  assert.equal(calls.readArgs.at(-1),0);
  assert.equal(calls.flushed,true);
  assert.equal(readback.getDiagnostics().pending,true);
  readback.destroy();
});

test('request refuses a second in-flight request and stale token polling',()=>{
  const {gl,state}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  const token=readback.request();
  assert.equal(readback.request(),null);
  assert.deepEqual(readback.poll(token+1),{status:'stale',token:token+1});
  readback.destroy();
});

test('poll never blocks and returns pending until fence signals',()=>{
  const {gl,state}=fixture();
  let result=gl.TIMEOUT_EXPIRED;
  gl.clientWaitSync=()=>result;
  const readback=WebGL2StateReadback.create(gl,state);
  const token=readback.request();
  assert.deepEqual(readback.poll(token),{status:'pending',token});
  result=gl.ALREADY_SIGNALED;
  const completed=readback.poll(token);
  assert.equal(completed.status,'ready');
  assert.equal(completed.data.length,64);
  assert.equal(completed.data[0],2);
  assert.equal(completed.bytes,256);
  assert.equal(completed.generation,3);
  assert.equal(completed.passCount,9);
  assert.equal(readback.getDiagnostics().completedCount,1);
  readback.destroy();
});

test('condition-satisfied fences are accepted',()=>{
  const {gl,state}=fixture({waitResult:13});
  const readback=WebGL2StateReadback.create(gl,state);
  readback.request();
  assert.equal(readback.poll().status,'ready');
  readback.destroy();
});

test('wait failure discards the fence and reports failure',()=>{
  const {gl,state,calls}=fixture({waitResult:99});
  const readback=WebGL2StateReadback.create(gl,state);
  readback.request();
  assert.equal(readback.poll().status,'failed');
  assert.equal(calls.deletedSyncs,1);
  assert.equal(readback.getDiagnostics().failedCount,1);
  readback.destroy();
});

test('context loss invalidates pending readback without unsafe GL cleanup',()=>{
  const {gl,state,calls}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  readback.request();
  gl.isContextLost=()=>true;
  assert.equal(readback.poll().status,'context-lost');
  assert.equal(calls.deletedSyncs,0);
  readback.destroy();
  assert.equal(calls.deletedBuffers,0);
});

test('cancel releases pending fence and destroy is idempotent',()=>{
  const {gl,state,calls}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  readback.request();
  assert.equal(readback.cancel(),true);
  assert.equal(readback.cancel(),false);
  assert.equal(calls.deletedSyncs,1);
  readback.destroy();
  readback.destroy();
  assert.equal(calls.deletedBuffers,1);
  assert.equal(readback.getDiagnostics().destroyed,true);
});

test('request rejects destroyed, resized, or lost state before reading',()=>{
  const {gl,state,calls}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  state.capacity=32;
  assert.equal(readback.request(),null);
  state.capacity=16;
  gl.isContextLost=()=>true;
  assert.equal(readback.request(),null);
  assert.equal(calls.reads,0);
  readback.destroy();
});

test('failed fence allocation does not leave a pending request',()=>{
  const {gl,state}=fixture({fenceAvailable:false});
  const readback=WebGL2StateReadback.create(gl,state);
  assert.equal(readback.request(),null);
  assert.equal(readback.getDiagnostics().pending,false);
  assert.equal(readback.getDiagnostics().failedCount,1);
  readback.destroy();
});

test('request rejects changed texture extents even when capacity is unchanged',()=>{
  const {gl,state,calls}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  state.width=8;
  state.height=2;
  assert.equal(state.capacity,readback.capacity);
  assert.equal(readback.request(),null);
  assert.equal(calls.reads,0);
  readback.destroy();
});

test('destroy after context loss abandons pending sync without deleting it',()=>{
  const {gl,state,calls}=fixture();
  const readback=WebGL2StateReadback.create(gl,state);
  readback.request();
  gl.isContextLost=()=>true;
  readback.destroy();
  assert.equal(calls.deletedSyncs,0);
  assert.equal(calls.deletedBuffers,0);
  assert.equal(readback.getDiagnostics().pending,false);
});
