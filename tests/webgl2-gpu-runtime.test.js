import test from 'node:test';
import assert from 'node:assert/strict';
import {WebGL2ResidentRuntime,MAX_PARTICLES,BROADPHASE,PHYSICS,DRAW_VERTEX} from '../src/emergence/webgl2-gpu-runtime.js';
import {WebGL2MetabolismPass,metabolicReference} from '../src/emergence/webgl2-metabolism.js';
import {WebGL2TransportPass,transportReference} from '../src/emergence/webgl2-transport.js';
import {WebGL2InventoryPass,inventoryReference} from '../src/emergence/webgl2-inventory.js';

test('resident backend is bounded for mobile texture memory',()=>{
 assert.equal(MAX_PARTICLES,8192);
 assert.equal(WebGL2ResidentRuntime.create(null),null);
});

test('resident capacity refuses the quadratic pair-mask fallback on larger mobile workloads',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/MAX_ALL_PAIRS_FALLBACK = 2048/);
 assert.match(source,/refusing O\(N²\) pair-mask fallback/);
});
test('resident diagnostics account for completed and pending state readback bytes',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/completedCount\|\|0\)\*\(readback\?\.bytesPerRequest\|\|0\)/);
 assert.match(source,/pendingReadbackBytes/);
 assert.match(source,/readback,readbackBytes,pendingReadbackBytes/);
});
test('GPU broadphase evaluates candidate pairs from GPU state and metadata',()=>{
 assert.match(BROADPHASE,/gl_FragCoord/);
 assert.match(BROADPHASE,/texelFetch\(uState/);
 assert.match(BROADPHASE,/texelFetch\(uMeta/);
 assert.match(BROADPHASE,/outPair/);
 assert.match(BROADPHASE,/uCollisionRadius/);
});

test('GPU physics consumes the broadphase mask without CPU neighbour lists',()=>{
 assert.match(PHYSICS,/texelFetch\(uPairs/);
 assert.match(PHYSICS,/for\(int j=0;j<8192;j\+\+\)/);
 assert.match(PHYSICS,/outState=vec4\(pos,vel\)/);
 assert.doesNotMatch(PHYSICS,/uNeighbours|uNeighbourCounts/);
});

test('GPU renderer fetches particle positions directly from state texture',()=>{
 assert.match(DRAW_VERTEX,/texelFetch\(uState/);
 assert.match(DRAW_VERTEX,/gl_VertexID/);
 assert.match(DRAW_VERTEX,/texelFetch\(uMeta/);
});

test('pair mask uses single-channel R8 storage instead of RGBA32F',()=>{
 assert.match(WebGL2ResidentRuntime.toString(),/gpu-all-pairs-mask/);
 const source = BROADPHASE;
 assert.match(source,/outPair=0\./);
 const runtimeSource = WebGL2ResidentRuntime.createWithDiagnostics.toString();
 assert.ok(runtimeSource.includes('MAX_TEXTURE_SIZE'));
});

test('runtime reuses upload staging and reports exact GPU allocation bytes',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/texture\(gl,capacity,capacity,gl\.R8,gl\.RED,gl\.UNSIGNED_BYTE\)/);
 assert.match(source,/stateUpload=new Float32Array\(capacity\*4\)/);
 assert.match(source,/metaUpload=new Float32Array\(capacity\*4\)/);
 assert.match(source,/pairMaskBytes:this\.pairs\?this\.capacity\*this\.capacity:0/);
 assert.match(source,/gpuAllocationBytes:\(this\.pairs\?this\.capacity\*this\.capacity:0\)\+this\.capacity\*64/);
 assert.match(source,/this\.spatialIndex=WebGL2MergeSpatialIndex\.create/);
});

test('runtime constructor cleans partial allocations after a failed setup',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/catch\(error\)\{\s*this\.destroy\(\);\s*throw error;/);
});

test('resident physics owns velocity integration, damping and world boundaries',()=>{
 assert.match(PHYSICS,/pos\+vel\*uDt/);
 assert.match(PHYSICS,/uVelocityDamping/);
 assert.match(PHYSICS,/uBoundaryBounce/);
 assert.match(PHYSICS,/clamp\(nextPos,vec2\(0\.\),uWorldSize\)/);
});

test('GPU broadphase uses a compact single-channel render target',()=>{
 assert.match(BROADPHASE,/out float outPair/);
});


test('resident runtime exposes asynchronous per-stage GPU timer instrumentation',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/EXT_disjoint_timer_query_webgl2/);
 assert.match(source,/_beginTimer\('broadphase'\)/);
 assert.match(source,/_beginTimer\('physics'\)/);
 assert.match(source,/_beginTimer\('render'\)/);
 assert.match(source,/QUERY_RESULT_AVAILABLE/);
 assert.match(source,/GPU_DISJOINT_EXT/);
 assert.match(source,/gpuTimings/);
});


test('GPU broadphase evaluates only one triangle and physics mirrors pair lookup',()=>{
 assert.match(BROADPHASE,/j<i/);
 assert.match(PHYSICS,/ivec2\(max\(j,i\),min\(j,i\)\)/);
});


test('resident runtime reports why GPU initialization is unavailable',()=>{
 assert.deepEqual(WebGL2ResidentRuntime.createWithDiagnostics(null),{runtime:null,error:'WebGL2 context unavailable'});
});

import {stepResidentReference} from '../src/emergence/webgl2-gpu-reference.js';
import {WebGL2MergeSpatialIndex,KEY_FRAGMENT,SORT_FRAGMENT,nextPowerOfTwo,buildGridPhysicsShader} from '../src/emergence/webgl2-spatial-grid.js';

test('CPU reference deterministically integrates isolated GPU particle state',()=>{
 const state=new Float32Array([10,20,2,-1]);
 const meta=new Float32Array([0,1,0,0]);
 const options={dt:.5,worldWidth:100,worldHeight:100,velocityDamping:1,boundaryBounce:.8};
 const a=stepResidentReference(state,meta,1,options);
 const b=stepResidentReference(state,meta,1,options);
 assert.deepEqual(a,b);
 assert.deepEqual([...a],[11,19.5,2,-1]);
});

test('CPU reference applies collision separation and respects world bounds',()=>{
 const state=new Float32Array([.2,5,0,0,1,5,0,0]);
 const meta=new Float32Array([0,1,0,0,0,1,0,0]);
 const out=stepResidentReference(state,meta,2,{dt:0,worldWidth:10,worldHeight:10,collisionRadius:1,maxCorrection:1.25,velocityDamping:1,boundaryBounce:.8});
 assert.equal(out[0],0);
 assert.ok(out[4]>1);
 assert.ok([...out].every(Number.isFinite));
});


test('GPU spatial index pads particle capacity to a merge-sort extent',()=>{
 assert.equal(nextPowerOfTwo(2),2);
 assert.equal(nextPowerOfTwo(2049),4096);
 assert.equal(nextPowerOfTwo(6144),8192);
});

test('GPU spatial index generates cell keys from resident state texture',()=>{
 assert.match(KEY_FRAGMENT,/texelFetch\(uState/);
 assert.match(KEY_FRAGMENT,/uCellSize/);
 assert.match(KEY_FRAGMENT,/uGridWidth/);
 assert.match(KEY_FRAGMENT,/float\(y\*uGridWidth\+x\)/);
});

test('GPU spatial index uses deterministic lexicographic parallel merge',()=>{
 assert.match(SORT_FRAGMENT,/blockStart=\(idx\/\(uWidth\*2\)\)\*\(uWidth\*2\)/);
 assert.match(SORT_FRAGMENT,/lessKey/);
 assert.match(SORT_FRAGMENT,/int rank=idx-blockStart\+1/);
 assert.match(SORT_FRAGMENT,/lessKey/);
});

test('GPU spatial index exposes sort pass and dispatch diagnostics',()=>{
 assert.match(WebGL2MergeSpatialIndex.prototype.getDiagnostics.toString(),/sortPassesPerBuild/);
 assert.match(WebGL2MergeSpatialIndex.prototype.build.toString(),/sortDispatches\+\+/);
});


test('grid physics replaces all-pairs scans with sorted cell-range lookup',()=>{
 const shader=buildGridPhysicsShader(PHYSICS);
 assert.match(shader,/uSorted/);
 assert.match(shader,/uGridWidth/);
 assert.match(shader,/uCellSize/);
 assert.match(shader,/uCellRanges/);
 assert.match(shader,/int first=int\(cellRange\.x\),last=int\(cellRange\.y\)/);
 assert.match(shader,/for\(int slot=first;slot<last;slot\+\+\)/);
 assert.doesNotMatch(shader,/int candidate=0;candidate<uCount;candidate\+\+/);
 assert.doesNotMatch(shader,/uPairs/);});


test('GPU merge index factory instantiates the merge implementation',()=>{
 assert.match(WebGL2MergeSpatialIndex.create.toString(),/new WebGL2MergeSpatialIndex/);
 assert.match(WebGL2MergeSpatialIndex.prototype.getDiagnostics.toString(),/Math\.log2\(this\.sortCapacity\)/);
});


test('resident metadata can be refreshed without reuploading GPU position state',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/uploadMetadata\(metaData,count=this\.count\)/);
 assert.match(source,/metadataUploadCount/);
 assert.match(source,/lastMetadataUploadBytes/);
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/syncResidentMetadata\(residentEntities\)/);
 assert.match(page,/gpuResidentMetadata=data/);
 assert.match(page,/Number\(p\.heatCapacity\)/);
});


test('resident GPU renderer scales particle size with camera zoom',()=>{
 assert.match(DRAW_VERTEX,/gl_PointSize=clamp\(6\.\*sqrt\(max\(\.01,m\.y\)\)\*uCamera\.z\*uPixelRatio/);
});


test('resident renderer reads GPU-resident color and opacity metadata',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(DRAW_VERTEX,/uniform sampler2D uRenderMeta/);
 assert.match(DRAW_VERTEX,/texelFetch\(uRenderMeta/);
 assert.match(source,/uploadRenderMetadata\(renderData,count=this\.count\)/);
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/packResidentRenderMetadata/);
 assert.match(page,/syncResidentRenderMetadata\(residentEntities\)/);
});


test('resident GPU draw restores blend and clear-color state',()=>{
 const draw=WebGL2ResidentRuntime.prototype.draw.toString();
 assert.match(draw,/BLEND_SRC_RGB/);
 assert.match(draw,/blendFuncSeparate/);
 assert.match(draw,/COLOR_CLEAR_VALUE/);
});

import {WebGL2ThermalPass,conservativeThermalReference} from '../src/emergence/webgl2-thermal.js';

test('GPU thermal migration uses conservative two-pass outgoing demand scaling',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-thermal.js',import.meta.url),'utf8');
 assert.match(source,/thermalBody\(true\)/);
 assert.match(source,/thermalBody\(false\)/);
 assert.match(source,/demand\+=pairRequest/);
 assert.match(source,/min\(1\.,energyAt\(hot\)\/demand\)/);
 assert.match(source,/deltaEnergy\+=hot==i\?-amount:amount/);
 assert.match(source,/webgl2-two-pass-conservative-thermal/);
 assert.match(source,/uploadEnergy\(data,count\)/);
 assert.equal(typeof WebGL2ThermalPass.create,'function');
});

test('GPU thermal exchange uses precomputed GPU cell ranges',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-thermal.js',import.meta.url),'utf8');
 assert.match(source,/uSorted/);
 assert.match(source,/uGridWidth/);
 assert.match(source,/uGridHeight/);
 assert.match(source,/for\(int oy=-1;oy<=1;oy\+\+\)/);
 assert.match(source,/uCellRanges/);
 assert.match(source,/for\(int slot=first;slot<last;slot\+\+\)/);
 assert.doesNotMatch(source,/for\(int s=0;s<13;s\+\+\)/);
 assert.match(source,/energyRead/);
 assert.match(source,/energyWrite/);
});

test('conservative thermal reference conserves energy with many hot neighbours',()=>{
 const before=new Float32Array([100,0,0,0,0]);
 const after=conservativeThermalReference(before,new Float32Array([1,1,1,1,1]),[[0,1],[0,2],[0,3],[0,4]],1);
 const total=values=>values.reduce((sum,value)=>sum+value,0);
 assert.ok(Math.abs(total(after)-total(before))<1e-5);
 assert.equal(after[0],0);
 assert.ok(after.slice(1).every(value=>value>0));
});

test('conservative thermal reference scales total outgoing demand instead of overdraw',()=>{
 const after=conservativeThermalReference(new Float32Array([10,0,0]),new Float32Array([1,1,1]),[[0,1],[0,2]],1);
 assert.equal(after[0],0);
 assert.ok(Math.abs(after[1]-5)<1e-6);
 assert.ok(Math.abs(after[2]-5)<1e-6);
});

test('resident runtime owns thermal dispatch and asynchronous energy reconciliation',()=>{
 const source=WebGL2ResidentRuntime.prototype.step.toString();
 const sync=WebGL2ResidentRuntime.prototype.syncThermalEnergy.toString();
 assert.match(source,/this\.thermal\.step/);
 assert.match(source,/requestEnergyReadback/);
 assert.match(sync,/pollEnergyReadback/);
 assert.match(sync,/result\.data\[i\*4\]-snapshot\[i\]/);
});

test('GPU thermal reconciliation uses the audited energy transfer callback',()=>{
 const sync=WebGL2ResidentRuntime.prototype.syncThermalEnergy.toString();
 assert.match(sync,/transferEnergy\(donor\.entity,receiver\.entity,amount\)/);
 assert.doesNotMatch(sync,/owners\[i\]\.energy\s*=/);
 assert.match(sync,/requestedOut/);
 assert.match(sync,/requestedIn/);
});

test('GPU metabolism reference consumes bounded substrate and reports waste',()=>{
 const input=new Float32Array([.2,.1,.75,1,.05,.1,.5,1,.4,.2,.8,0]);
 const out=metabolicReference(input,3);
 const expected=[.1,.1,.025,1,0,.05,.025,1,.4,0,0,1];
 for(let i=0;i<expected.length;i++)assert.ok(Math.abs(out[i]-expected[i])<1e-6);
});

test('GPU metabolism pass uses fragment compute and asynchronous fenced readback',()=>{
 const source=WebGL2MetabolismPass.prototype.dispatch.toString();
 assert.match(source,/texSubImage2D/);
 assert.match(source,/drawArrays/);
 assert.match(source,/readPixels/);
 assert.match(source,/fenceSync/);
 assert.match(WebGL2MetabolismPass.prototype.poll.toString(),/getBufferSubData/);
});

test('resident runtime reconciles GPU metabolism through the biology ledger callback',()=>{
 const dispatch=WebGL2ResidentRuntime.prototype.dispatchMetabolism.toString();
 const sync=WebGL2ResidentRuntime.prototype.syncMetabolism.toString();
 assert.match(dispatch,/this\.metabolism\.dispatch/);
 assert.match(sync,/metabolize\(owners\[i\],amount,efficiencies\[i\]\)/);
 assert.match(sync,/this\.metabolism\.poll/);
});

test('cellular physiology leaves metabolism to GPU when explicitly requested',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/physiology.js',import.meta.url),'utf8');
 assert.match(source,/options\.skipMetabolism\?\.has\?\.\(cell\.id\)/);
 assert.match(source,/this\.metabolize\(cell\.id/);
});

test('resident page packs only energy-unit substrate from living cell types',async()=>{
 const {readFileSync}=await import('node:fs');
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/function packResidentMetabolism/);
 assert.match(page,/e\.quantityUnits\?\.substrate==='energy'/);
 assert.match(page,/skipMetabolism:gpuMetabolism/);
 assert.match(page,/dispatchMetabolism\(packResidentMetabolism/);
});

test('GPU membrane transport reference obeys gradients, permeability and donor bounds',()=>{
 const data=new Float32Array([.2,.05,1,1,.1,.5,.8,1,.1,.2,1,1,.1,1,1,1,.2,.1,1,1,.1,1,1,0]);
 const out=transportReference(data,3);
 assert.ok(Math.abs(out[0]-.04)<1e-6);
 assert.equal(out[1],0);
 assert.equal(out[2],0);
});

test('GPU membrane transport pass computes flux and returns it through fenced readback',()=>{
 const dispatch=WebGL2TransportPass.prototype.dispatch.toString();
 assert.match(dispatch,/texSubImage2D/);assert.match(dispatch,/drawArrays/);assert.match(dispatch,/readPixels/);assert.match(dispatch,/fenceSync/);
 assert.match(WebGL2TransportPass.prototype.poll.toString(),/getBufferSubData/);
});

test('resident runtime reconciles GPU nutrient flux through membrane transport owner',()=>{
 assert.match(WebGL2ResidentRuntime.prototype.dispatchTransport.toString(),/this\.transport\.dispatch/);
 assert.match(WebGL2ResidentRuntime.prototype.syncTransport.toString(),/transport\(owners\[i\],amount\)/);
});

test('physiology discovers membrane-valid substrate candidates and skips only GPU-owned cells',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/physiology.js',import.meta.url),'utf8');
 assert.match(source,/collectNutrientTransportCandidates/);
 assert.match(source,/membrane\.properties\.selectivity/);
 assert.match(source,/gradient<=0\|\|permeability<=0\|\|conductance<=0\)continue/);
 assert.match(source,/inside\.has\(nutrient\.id\)===inside\.has\(cell\.id\)/);
 assert.match(source,/!options\.skipTransport\?\.has\?\.\(cell\.id\)/);
});

test('resident page commits GPU nutrient flux via biology transport and preserves CPU fallback',async()=>{
 const {readFileSync}=await import('node:fs');
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/packResidentTransport/);
 assert.match(page,/gpuResident\.syncTransport/);
 assert.match(page,/biology\.transport\(candidate\.membrane\.id/);
 assert.match(page,/skipTransport:gpuTransportIds/);
 assert.match(page,/GPU nutrient transport dispatch unavailable; CPU transport retained/);
});


test('GPU metabolism constructor rolls back partially allocated resources on setup failure',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-metabolism.js',import.meta.url),'utf8');
 assert.match(source,/catch\(error\)\{this\.destroy\(\);throw error\}/);
 assert.match(source,/destroy\(\)\{if\(this\.destroyed\)return/);
 assert.match(source,/if\(this\.vertexShader\)gl\.deleteShader/);
});

test('GPU nutrient transport constructor rolls back partially allocated resources on setup failure',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-transport.js',import.meta.url),'utf8');
 assert.match(source,/catch\(error\)\{this\.destroy\(\);throw error\}/);
 assert.match(source,/destroy\(\)\{if\(this\.destroyed\)return/);
 assert.match(source,/if\(this\.vertexShader\)gl\.deleteShader/);
});


test('metabolism dispatch failure preserves the independent nutrient transport pass',()=>{
 let destroyed=0;const transport={sentinel:true};const metabolism={pending:false,dispatch(){return null},destroy(){destroyed++}};
 const entity={};const runtime={destroyed:false,metabolism,transport,transportOwners:[{id:'pending'}],metabolismOwners:null,metabolismEfficiency:null,count:1,membership:[entity]};
 const result=WebGL2ResidentRuntime.prototype.dispatchMetabolism.call(runtime,new Float32Array(4),[entity]);
 assert.equal(result,null);assert.equal(destroyed,1);assert.equal(runtime.metabolism,null);assert.equal(runtime.transport,transport);assert.deepEqual(runtime.transportOwners,[{id:'pending'}]);assert.equal(runtime.metabolismOwners,null);assert.equal(runtime.metabolismEfficiency,null);
});


test('thermal reconciliation rejects readbacks from an obsolete entity generation',()=>{
 const oldEntity={id:'old'},currentEntity={id:'new'};let transfers=0;
 const runtime={destroyed:false,thermal:{readbackPending:true,pollEnergyReadback(){return{status:'ready',data:new Float32Array([0,0,0,0]),bytes:16}}},thermalSnapshot:new Float32Array([1]),thermalEntities:[oldEntity],thermalGeneration:2,generation:3};
 const result=WebGL2ResidentRuntime.prototype.syncThermalEnergy.call(runtime,[currentEntity],()=>{transfers++});
 assert.equal(result.status,'stale');assert.equal(transfers,0);assert.equal(runtime.thermalSnapshot,null);assert.equal(runtime.thermalEntities,null);
});

test('thermal reconciliation accepts a readback only for the exact captured membership',()=>{
 const a={id:'a'},b={id:'b'};let transfers=0;
 const runtime={destroyed:false,thermal:{readbackPending:true,pollEnergyReadback(){return{status:'ready',data:new Float32Array([1,0,0,0,0,0,0,0]),bytes:32}}},thermalSnapshot:new Float32Array([0,1]),thermalEntities:[a,b],thermalGeneration:4,generation:4};
 const result=WebGL2ResidentRuntime.prototype.syncThermalEnergy.call(runtime,[a,b],()=>{transfers++});
 assert.equal(result.status,'applied');assert.equal(result.particles,2);assert.equal(transfers,0);
});


test('GPU nutrient transport readback is rejected after resident generation changes',()=>{
 const a={id:'a'},candidate={from:a,to:{id:'b'},membrane:{id:'m'}};
 const runtime={destroyed:false,transport:{pending:true,poll(){return{status:'ready',count:1,flux:new Float32Array([.2]),bytes:4}}},transportOwners:[candidate],transportGeneration:4,generation:5,transportMembership:[a],membership:[a]};
 let commits=0;const result=WebGL2ResidentRuntime.prototype.syncTransport.call(runtime,()=>{commits++;return .2});
 assert.equal(result.status,'stale');assert.equal(commits,0);assert.equal(runtime.transportMembership,null);
});

test('GPU nutrient transport readback is rejected after resident membership changes',()=>{
 const a={id:'a'},b={id:'b'},candidate={from:a,to:b,membrane:{id:'m'}};
 const runtime={destroyed:false,transport:{pending:true,poll(){return{status:'ready',count:1,flux:new Float32Array([.2]),bytes:4}}},transportOwners:[candidate],transportGeneration:2,generation:2,transportMembership:[a],membership:[b]};
 let commits=0;const result=WebGL2ResidentRuntime.prototype.syncTransport.call(runtime,()=>{commits++;return .2});
 assert.equal(result.status,'stale');assert.equal(commits,0);
});

test('GPU metabolism readback is rejected after resident generation changes',()=>{
 const a={id:'a'},runtime={destroyed:false,metabolism:{pending:true,poll(){return{status:'ready',count:1,data:new Float32Array([0,.1,0,1]),bytes:16}}},metabolismOwners:[a],metabolismEfficiency:new Float32Array([.7]),metabolismGeneration:8,generation:9,metabolismMembership:[a],membership:[a]};
 let commits=0;const result=WebGL2ResidentRuntime.prototype.syncMetabolism.call(runtime,()=>({consumed:.1}));
 assert.equal(result.status,'stale');assert.equal(commits,0);assert.equal(runtime.metabolismMembership,null);
});

test('GPU metabolism dispatch rejects an entity order that differs from resident slots',()=>{
 const a={id:'a'},b={id:'b'},runtime={destroyed:false,metabolism:{pending:false,dispatch(){return 1}},count:2,membership:[a,b]};
 const result=WebGL2ResidentRuntime.prototype.dispatchMetabolism.call(runtime,new Float32Array(8),[b,a]);
 assert.equal(result,null);
});

test('GPU metabolism reconciliation counts only the amount actually committed',()=>{
 const a={id:'a'},runtime={destroyed:false,metabolism:{pending:true,poll(){return{status:'ready',count:1,data:new Float32Array([0,.2,0,1]),bytes:16}}},metabolismOwners:[a],metabolismEfficiency:new Float32Array([.7]),metabolismGeneration:3,generation:3,metabolismMembership:[a],membership:[a]};
 const result=WebGL2ResidentRuntime.prototype.syncMetabolism.call(runtime,()=>({consumed:.08}));
 assert.equal(result.status,'applied');assert.equal(result.processed,1);assert.ok(Math.abs(result.consumed-.08)<1e-8);
});

test('GPU nutrient transport reconciliation never credits more than the GPU proposal',()=>{
 const a={id:'a'},b={id:'b'},candidate={from:a,to:b,membrane:{id:'m'}};
 const runtime={destroyed:false,transport:{pending:true,poll(){return{status:'ready',count:1,flux:new Float32Array([.1]),bytes:4}}},transportOwners:[candidate],transportGeneration:1,generation:1,transportMembership:[a],membership:[a]};
 const result=WebGL2ResidentRuntime.prototype.syncTransport.call(runtime,()=>.5);
 assert.equal(result.status,'applied');assert.ok(Math.abs(result.total-.1)<1e-8);
});


test('GPU transport ignores non-finite readback proposals',()=>{
 const a={id:'a'},candidate={from:a,to:{id:'b'},membrane:{id:'m'}};
 const runtime={destroyed:false,transport:{pending:true,poll(){return{status:'ready',count:1,flux:new Float32Array([NaN]),bytes:4}}},transportOwners:[candidate],transportGeneration:1,generation:1,transportMembership:[a],membership:[a]};
 let commits=0;const result=WebGL2ResidentRuntime.prototype.syncTransport.call(runtime,()=>{commits++;return 1});
 assert.equal(result.status,'applied');assert.equal(commits,0);assert.equal(result.total,0);
});

test('GPU metabolism ignores non-finite readback proposals',()=>{
 const a={id:'a'},runtime={destroyed:false,metabolism:{pending:true,poll(){return{status:'ready',count:1,data:new Float32Array([0,NaN,0,1]),bytes:16}}},metabolismOwners:[a],metabolismEfficiency:new Float32Array([.7]),metabolismGeneration:1,generation:1,metabolismMembership:[a],membership:[a]};
 let commits=0;const result=WebGL2ResidentRuntime.prototype.syncMetabolism.call(runtime,()=>{commits++;return{consumed:1}});
 assert.equal(result.status,'applied');assert.equal(commits,0);assert.equal(result.consumed,0);
});


test('persistent GPU substrate inventory applies committed deltas without going negative',()=>{
 const before=new Float32Array([.5,0,2]),deltas=new Float32Array([-.2,-.1,.25]);
 const result=inventoryReference(before,deltas);assert.ok(Math.abs(result[0]-.3)<1e-6);assert.equal(result[1],0);assert.equal(result[2],2.25);
});

test('persistent GPU inventory ignores non-finite transaction deltas',()=>{
 const before=new Float32Array([1,2]),deltas=new Float32Array([NaN,Infinity]);
 assert.deepEqual([...inventoryReference(before,deltas)],[1,2]);
});

test('persistent GPU inventory reference rejects mismatched buffers',()=>{
 assert.throws(()=>inventoryReference(new Float32Array(2),new Float32Array(1),2),/Invalid persistent inventory/);
});

test('GPU inventory pass stores substrate quantities in persistent RGBA32F ping-pong textures',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-inventory.js',import.meta.url),'utf8');
 assert.match(source,/RGBA32F/);assert.match(source,/this\.read=this\.a;this\.write=this\.b/);
 assert.match(source,/texelFetch\(uInventory/);assert.match(source,/max\(0\.,current\+delta\)/);
 assert.match(source,/applyDeltas\(deltas,count=this\.count\)/);
});

test('GPU metabolism reads persistent inventory when provided',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-metabolism.js',import.meta.url),'utf8');
 assert.match(source,/uniform sampler2D uInventory/);assert.match(source,/uUseInventory==1/);
 assert.match(source,/dispatch\(data,count,inventoryTexture=null\)/);
});

test('resident runtime applies only committed metabolism and transport deltas to GPU inventory',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/inventoryDeltas\[i\]-=actual/);
 assert.match(source,/inventoryDeltas\[slots\[i\]\[0\]\]-=actual/);
 assert.match(source,/inventoryDeltas\[slots\[i\]\[1\]\]\+=actual/);
 assert.match(source,/applyInventoryDeltas\(inventoryDeltas\)/);
});


test('CPU fallback inventory mutations invalidate the persistent GPU mirror',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(source,/invalidateInventory\(\)\{if\(!this\.inventoryReady\)return false;this\.inventoryReady=false;this\.inventoryMirror=null;this\.inventoryInvalidations\+\+;return true\}/);
});


test('persistent inventory validates against the authoritative CPU ledger and invalidates on drift',()=>{const runtime={inventoryReady:true,inventoryMirror:new Float32Array([1,2]),count:2,inventoryDriftChecks:0,inventoryInvalidations:0};runtime.invalidateInventory=WebGL2ResidentRuntime.prototype.invalidateInventory;runtime.validateInventory=WebGL2ResidentRuntime.prototype.validateInventory;assert.equal(runtime.validateInventory(new Float32Array([1,2])),true);assert.equal(runtime.inventoryDriftChecks,1);assert.equal(runtime.validateInventory(new Float32Array([1,2.01])),false);assert.equal(runtime.inventoryReady,false);assert.equal(runtime.inventoryMirror,null);assert.equal(runtime.inventoryInvalidations,1)});

test('committed inventory deltas update the validation mirror only after GPU apply succeeds',()=>{let applied=0;const runtime={inventoryReady:true,count:2,inventoryMirror:new Float32Array([3,4]),inventory:{applyDeltas(deltas,count){applied++;return count===2}}};runtime.applyInventoryDeltas=WebGL2ResidentRuntime.prototype.applyInventoryDeltas;assert.equal(runtime.applyInventoryDeltas(new Float32Array([-1,2])),true);assert.equal(applied,1);assert.deepEqual([...runtime.inventoryMirror],[2,6]);runtime.inventory.applyDeltas=()=>false;assert.equal(runtime.applyInventoryDeltas(new Float32Array([1,1])),false);assert.deepEqual([...runtime.inventoryMirror],[2,6])});

test('resident physics evaluates cohesion, atomic condensation and exclusion on the GPU',()=>{
 for(const uniform of ['uCohesionRadius','uCohesionStrength','uMolecularRadius','uMolecularStrength','uMolecularMaxAcceleration','uMolecularEquilibrium','uAtomicRadius','uAtomicStrength','uExclusionRadius','uExclusionStrength']) {
  assert.match(PHYSICS,new RegExp('uniform float '+uniform+';'));
 }
 for(const radius of ['uCohesionRadius','uMolecularRadius','uAtomicRadius','uExclusionRadius']) assert.match(BROADPHASE,new RegExp(radius));
 assert.match(PHYSICS,/m\.z>1\.5&&m\.z<2\.5&&om\.z>1\.5&&om\.z<2\.5/);
 assert.match(PHYSICS,/m\.z<1\.5/);
 assert.match(PHYSICS,/om\.z<1\.5/);
});

test('resident broadphase diagnostics identify the interaction radius controlling grid resolution',async()=>{
 const {readFileSync}=await import('node:fs');
 const runtime=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(runtime,/const gridRadii=\{electrostatic:/);
 assert.match(runtime,/dominantInteraction:dominantGridRadius\?\.\[0\]/);
 assert.match(runtime,/gridPlan:this\.lastGridPlan/);
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/atomicCondensationRadius:distance\(params\.atomicCondensationRadius\)/);
 assert.match(page,/GPU resident entity composition/);
});

test('live lipid experiment records water cluster retention and high-speed breakups',async()=>{
 const {readFileSync}=await import('node:fs');
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/measureSolventClusters\(gpuResidentEntities/);
 assert.match(page,/Solvent cluster retention/);
 assert.match(page,/highSpeedBreakups:solvent\.highSpeedBreakups/);
 assert.match(page,/import \{measureSolventClusters\} from '\.\/src\/emergence\/solvent-diagnostics\.js'/);
});

test('resident solvent clusters receive softened impacts from non-water particles',async()=>{
 const {readFileSync}=await import('node:fs');
 for(const uniform of ['uSolventCollisionScale','uSolventImpactScale'])assert.match(PHYSICS,new RegExp('uniform float '+uniform+';'));
 assert.match(PHYSICS,/float solventPair=\(m\.z>2\.5\)!=\(om\.z>2\.5\)\?1\.:0\./);
 assert.match(PHYSICS,/float impact=mix\(1\.,uSolventImpactScale,solventPair\)/);
 assert.match(PHYSICS,/\)\*mix\(1\.,uSolventCollisionScale,solventPair\)/);
 assert.match(PHYSICS,/\*impact/);
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/solventCollisionScale:\.72,solventImpactScale:\.22/);
});

test('resident molecular force is restricted to explicit water entities',async()=>{
 const {readFileSync}=await import('node:fs');
 assert.match(PHYSICS,/m\.z>2\.5&&om\.z>2\.5&&uMolecularStrength>0/);
 assert.match(BROADPHASE,/ma\.z>2\.5&&mb\.z>2\.5&&d2<=uMolecularRadius/);
 assert.match(PHYSICS,/uMolecularEquilibrium/);
 assert.match(PHYSICS,/uMolecularMaxAcceleration/);
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 assert.match(page,/e\.type==='water'\?3:0/);
 assert.match(page,/molecularRadius:distance\(18\),molecularStrength:\.012,molecularMaxAcceleration:\.018,molecularEquilibrium:distance\(7\)/);
});

test('CPU reference matches directional effects of new resident interaction forces',()=>{
 const state=new Float32Array([10,10,0,0,15,10,0,0]);
 const ordinary=new Float32Array([0,1,0,0,0,1,0,0]);
 const cohesion=stepResidentReference(state,ordinary,2,{dt:1,worldWidth:100,worldHeight:100,cohesionRadius:10,cohesionStrength:.1,velocityDamping:1,boundaryBounce:0});
 assert.ok(cohesion[2]>0&&cohesion[6]<0,'cohesion must pull the pair together');
 const exclusion=stepResidentReference(state,ordinary,2,{dt:1,worldWidth:100,worldHeight:100,exclusionRadius:10,exclusionStrength:.1,velocityDamping:1,boundaryBounce:0});
 assert.ok(exclusion[2]<0&&exclusion[6]>0,'exclusion must push the pair apart');
 const atoms=new Float32Array([0,1,2,0,0,1,2,0]);
 const atomic=stepResidentReference(state,atoms,2,{dt:1,worldWidth:100,worldHeight:100,atomicCondensationRadius:10,atomicCondensationStrength:.1,velocityDamping:1,boundaryBounce:0});
 assert.ok(atomic[2]>0&&atomic[6]<0,'atomic condensation must attract atom-category entities');
});

test('live page wires the new force controls and atom metadata category into resident physics',async()=>{
 const {readFileSync}=await import('node:fs');
 const page=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
 for(const token of ['cohesionRadius:distance(params.cohesionRadius)','cohesionStrength:params.cohesionStrength','atomicCondensationRadius:distance(params.atomicCondensationRadius)','atomicCondensationStrength:params.atomicCondensationStrength','exclusionRadius:distance(params.exclusionRadius)','exclusionStrength:params.exclusionStrength',"e.type==='atom'?2:e.type==='water'?3:0"]) assert.ok(page.includes(token),'missing resident physics binding: '+token);
});


test('thermal neighbour traversal reuses the GPU cell-range index',async()=>{
 const {readFileSync}=await import('node:fs');
 const thermal=readFileSync(new URL('../src/emergence/webgl2-thermal.js',import.meta.url),'utf8');
 const runtime=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(thermal,/uniform sampler2D uCellRanges/);
 assert.equal((thermal.match(/cellRange=texelFetch\(uCellRanges/g)||[]).length,2);
 assert.doesNotMatch(thermal,/search=0;search<13/);
 assert.match(thermal,/for\(let u=0;u<6;u\+\+\)/);
 assert.match(runtime,/cellRanges:this\.spatialIndex\.getCellRangesTexture\(\)/);
 assert.match(runtime,/rangeTextureBytes\|\|0/);
});


test('bitonic GPU sort is selectable and reports its full sorting-network pass count',async()=>{
 const {readFileSync}=await import('node:fs');
 const grid=readFileSync(new URL('../src/emergence/webgl2-spatial-grid.js',import.meta.url),'utf8');
 const runtime=readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js',import.meta.url),'utf8');
 assert.match(grid,/const BITONIC_FRAGMENT =/);
 assert.match(grid,/idx\^uStride/);
 assert.match(grid,/sequence=2;sequence<=this\.sortCapacity;sequence\*=2/);
 assert.match(grid,/stride=sequence>>1;stride>0;stride>>=1/);
 assert.match(grid,/backend:'webgl2-'\+this\.sortMode\+'-grid-index'/);
 assert.match(grid,/sortMode==='merge'\?Math\.log2/);
 assert.match(runtime,/spatialSortMode\|\|'merge'/);
});



test('resident runtime exposes actual physics and resident render dispatch counters',()=>{
 const source=WebGL2ResidentRuntime.toString();
 const step=WebGL2ResidentRuntime.prototype.step.toString();
 const draw=WebGL2ResidentRuntime.prototype.draw.toString();
 const diagnostics=WebGL2ResidentRuntime.prototype.getDiagnostics.toString();
 assert.ok(source.includes('physicsDispatches=0'));
 assert.ok(step.includes('this.physicsDispatches++'));
 assert.ok(draw.includes('this.renderDispatches++'));
 assert.ok(diagnostics.includes('physicsDispatches:this.physicsDispatches'));
 assert.ok(diagnostics.includes('renderDispatches:this.renderDispatches'));
});
