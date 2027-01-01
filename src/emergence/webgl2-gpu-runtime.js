import {WebGL2StatePingPong} from './webgl2-state.js';
import {WebGL2StateReadback} from './webgl2-state-readback.js';
import {WebGL2MergeSpatialIndex,buildGridPhysicsShader} from './webgl2-spatial-grid.js';
import {WebGL2ThermalPass} from './webgl2-thermal.js';
import {WebGL2MetabolismPass} from './webgl2-metabolism.js';
import {WebGL2TransportPass} from './webgl2-transport.js';
import {WebGL2InventoryPass} from './webgl2-inventory.js';
import {WebGL2ReactionPass} from './webgl2-reactions.js';

const MAX_PARTICLES = 8192;
const MAX_ALL_PAIRS_FALLBACK = 2048;
const VERTEX = `#version 300 es
precision highp float;
void main(){vec2 p=gl_VertexID==0?vec2(-1.,-1.):(gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.));gl_Position=vec4(p,0.,1.);}`;
const BROADPHASE = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uState;
uniform sampler2D uMeta;
uniform int uWidth;
uniform int uCount;
uniform float uElectroRadius;
uniform float uNuclearRadius;
uniform float uCollisionRadius;
uniform float uCohesionRadius;
uniform float uMolecularRadius;
uniform float uAtomicRadius;
uniform float uExclusionRadius;
out float outPair;
void main(){
 ivec2 pair=ivec2(gl_FragCoord.xy);
 int i=pair.y,j=pair.x;
 if(i>=uCount||j>=uCount||i==j||j<i){outPair=0.;return;}
 vec4 a=texelFetch(uState,ivec2(i%uWidth,i/uWidth),0);
 vec4 b=texelFetch(uState,ivec2(j%uWidth,j/uWidth),0);
 vec4 ma=texelFetch(uMeta,ivec2(i%uWidth,i/uWidth),0);
 vec4 mb=texelFetch(uMeta,ivec2(j%uWidth,j/uWidth),0);
 float d2=dot(b.xy-a.xy,b.xy-a.xy);
 float chargePair=abs(ma.x)>1e-8&&abs(mb.x)>1e-8&&d2<=uElectroRadius*uElectroRadius?1.:0.;
 float nuclearPair=ma.z>.5&&ma.z<1.5&&mb.z>.5&&mb.z<1.5&&d2<=uNuclearRadius*uNuclearRadius?1.:0.;
 float atomicPair=ma.z>1.5&&ma.z<2.5&&mb.z>1.5&&mb.z<2.5&&d2<=uAtomicRadius*uAtomicRadius?1.:0.;
 float cohesionPair=d2<=uCohesionRadius*uCohesionRadius?1.:0.;
 float molecularPair=ma.z>2.5&&mb.z>2.5&&d2<=uMolecularRadius*uMolecularRadius?1.:0.;
 float exclusionPair=d2<=uExclusionRadius*uExclusionRadius?1.:0.;
 float target=uCollisionRadius*(sqrt(max(.01,ma.y))+sqrt(max(.01,mb.y)));
 float collisionPair=uCollisionRadius>0.&&d2<target*target?1.:0.;
 outPair=max(chargePair,max(nuclearPair,max(atomicPair,max(cohesionPair,max(molecularPair,max(exclusionPair,collisionPair))))));
}`;
const PHYSICS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uState;
uniform sampler2D uMeta;
uniform sampler2D uPairs;
uniform int uWidth;
uniform int uCount;
uniform float uDt;
uniform float uElectroRadius;
uniform float uNuclearRadius;
uniform float uStrength;
uniform float uSoftening;
uniform float uMaxAcceleration;
uniform float uNuclearStrength;
uniform float uNuclearRange;
uniform float uNuclearMaxForce;
uniform float uCohesionRadius;
uniform float uCohesionStrength;
uniform float uMolecularRadius;
uniform float uMolecularStrength;
uniform float uMolecularMaxAcceleration;
uniform float uMolecularEquilibrium;
uniform float uAtomicRadius;
uniform float uAtomicStrength;
uniform float uExclusionRadius;
uniform float uExclusionStrength;
uniform float uCollisionRadius;
uniform float uSolventCollisionScale;
uniform float uSolventImpactScale;
uniform float uRestitution;
uniform float uMaxCorrection;
uniform vec2 uWorldSize;
uniform float uBoundaryBounce;
uniform float uVelocityDamping;
out vec4 outState;
void main(){
 ivec2 coord=ivec2(gl_FragCoord.xy);int i=coord.y*uWidth+coord.x;
 if(i>=uCount){outState=vec4(0.);return;}
 vec4 s=texelFetch(uState,coord,0),m=texelFetch(uMeta,coord,0);
 vec2 pos=s.xy,vel=s.zw,acc=vec2(0.),dp=vec2(0.),dv=vec2(0.);
 for(int j=0;j<8192;j++){
  if(j>=uCount)break;
  if(j==i||texelFetch(uPairs,ivec2(max(j,i),min(j,i)),0).r<.5)continue;
  ivec2 q=ivec2(j%uWidth,j/uWidth);
  vec4 o=texelFetch(uState,q,0),om=texelFetch(uMeta,q,0);
  vec2 delta=o.xy-pos;float d2=dot(delta,delta);if(d2<1e-8)continue;
  float d=sqrt(d2);vec2 n=delta/d;
  if(d<=uElectroRadius&&abs(m.x)>1e-8&&abs(om.x)>1e-8){
   float f=uStrength*m.x*om.x/(d2+uSoftening*uSoftening);
   f=sign(f)*min(uMaxAcceleration*min(m.y,om.y),abs(f));
   acc-=n*(f/max(.001,m.y));
  }
  if(d<=uNuclearRadius&&m.z>.5&&m.z<1.5&&om.z>.5&&om.z<1.5&&uNuclearStrength>0.){
   float f=min(uNuclearMaxForce*min(m.y,om.y),uNuclearStrength*exp(-d/max(.001,uNuclearRange)));
   acc+=n*(f/max(.001,m.y));
  }
  if(d<=uCohesionRadius&&uCohesionStrength>0.){float f=(1.-d/max(.001,uCohesionRadius))*uCohesionStrength;acc+=n*(f/max(.001,m.y));}
  if(d<=uMolecularRadius&&m.z>2.5&&om.z>2.5&&uMolecularStrength>0.){float r=max(.001,uMolecularEquilibrium);float x=(d-r)/r;float envelope=exp(-pow(x*1.35,2.));float f=clamp(uMolecularStrength*x*envelope,-uMolecularMaxAcceleration,uMolecularMaxAcceleration);acc+=n*(f/max(.001,m.y));}
  if(d<=uAtomicRadius&&m.z>1.5&&m.z<2.5&&om.z>1.5&&om.z<2.5&&uAtomicStrength>0.){float f=(1.-d/max(.001,uAtomicRadius))*uAtomicStrength;acc+=n*(f/max(.001,m.y));}
  if(d<=uExclusionRadius&&uExclusionStrength>0.){float f=(1.-d/max(.001,uExclusionRadius))*uExclusionStrength;acc-=n*(f/max(.001,m.y));}
  float solventPair=(m.z>2.5)!=(om.z>2.5)?1.:0.;
  float impact=mix(1.,uSolventImpactScale,solventPair);
  float target=uCollisionRadius*(sqrt(max(.01,m.y))+sqrt(max(.01,om.y)))*mix(1.,uSolventCollisionScale,solventPair);
  if(uCollisionRadius>0.&&d2<target*target){
   float invA=1./max(.001,m.y),invB=1./max(.001,om.y),sum=invA+invB;
   dp-=n*(min(uMaxCorrection,(target-d)*invA/sum)*impact);
   float vn=dot(o.zw-vel,n);
   if(vn<0.)dv+=n*((1.+uRestitution)*vn/sum)*invA*impact;
  }
 }
 float l=length(dp);if(l>uMaxCorrection)dp*=uMaxCorrection/l;
 vec2 nextPos=pos+vel*uDt+acc*(uDt*uDt)+dp;vel=(vel+acc*uDt+dv)*uVelocityDamping;if(nextPos.x<0.||nextPos.x>uWorldSize.x)vel.x=-vel.x*uBoundaryBounce;if(nextPos.y<0.||nextPos.y>uWorldSize.y)vel.y=-vel.y*uBoundaryBounce;pos=clamp(nextPos,vec2(0.),uWorldSize);
 outState=vec4(pos,vel);
}`;
const PHYSICS_GRID = buildGridPhysicsShader(PHYSICS);
const DRAW_VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uState;
uniform sampler2D uMeta;
uniform sampler2D uRenderMeta;
uniform int uWidth;
uniform vec2 uResolution;
uniform vec4 uCamera;
uniform float uPixelRatio;
out vec4 vColour;
void main(){
 int i=gl_VertexID;ivec2 c=ivec2(i%uWidth,i/uWidth);
 vec4 s=texelFetch(uState,c,0),m=texelFetch(uMeta,c,0);
 vec2 screen=s.xy*uCamera.z+uCamera.xy;
 vec2 clip=vec2(screen.x/uResolution.x*2.-1.,1.-screen.y/uResolution.y*2.);
 gl_Position=vec4(clip,0.,1.);
 gl_PointSize=clamp(6.*sqrt(max(.01,m.y))*uCamera.z*uPixelRatio,1.,64.);
 float q=clamp(abs(m.x),0.,1.);
 vec4 custom=texelFetch(uRenderMeta,c,0);vColour=custom.a>0.?custom:(m.z>.5?vec4(.95,.72,.35,.94):(q>.01?vec4(.42,.78,1.,.88):vec4(.45,.86,.78,.82)));
}`;
const DRAW_FRAGMENT = `#version 300 es
precision highp float;
in vec4 vColour;out vec4 outColour;
void main(){vec2 p=gl_PointCoord-.5;if(dot(p,p)>.25)discard;outColour=vColour;}`;

function compile(gl,type,source){
 const shader=gl.createShader(type);if(!shader)throw Error('GPU runtime shader allocation failed');
 try{gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'GPU runtime shader compile failed');return shader}
 catch(e){gl.deleteShader(shader);throw e}
}
function program(gl,vs,fs){
 let v=null,f=null,p=null;
 try{
  v=compile(gl,gl.VERTEX_SHADER,vs);f=compile(gl,gl.FRAGMENT_SHADER,fs);
  p=gl.createProgram();if(!p)throw Error('GPU runtime program allocation failed');
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'GPU runtime program link failed');
  return p;
 }catch(e){if(p)gl.deleteProgram(p);throw e}
 finally{if(v)gl.deleteShader(v);if(f)gl.deleteShader(f)}
}
function texture(gl,w,h,format=gl.RGBA32F,channel=gl.RGBA,type=gl.FLOAT){
 const t=gl.createTexture();if(!t)throw Error('GPU runtime texture allocation failed');
 gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,channel,type,null);return t;
}
function maskTexture(gl,w,h){
 const t=gl.createTexture();if(!t)throw Error('GPU broadphase mask allocation failed');
 gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,w,h,0,gl.RED,gl.UNSIGNED_BYTE,null);return t;
}
function uniforms(gl,p,names){return Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(p,n)]))}
const PHYSICS_UNIFORMS=['uState','uMeta','uPairs','uWidth','uCount','uDt','uElectroRadius','uNuclearRadius','uStrength','uSoftening','uMaxAcceleration','uNuclearStrength','uNuclearRange','uNuclearMaxForce','uCohesionRadius','uCohesionStrength','uMolecularRadius','uMolecularStrength','uMolecularMaxAcceleration','uMolecularEquilibrium','uAtomicRadius','uAtomicStrength','uExclusionRadius','uExclusionStrength','uCollisionRadius','uSolventCollisionScale','uSolventImpactScale','uRestitution','uMaxCorrection','uWorldSize','uBoundaryBounce','uVelocityDamping'];
const BROAD_UNIFORMS=['uState','uMeta','uWidth','uCount','uElectroRadius','uNuclearRadius','uCollisionRadius','uCohesionRadius','uMolecularRadius','uAtomicRadius','uExclusionRadius'];
const GRID_PHYSICS_UNIFORMS=PHYSICS_UNIFORMS.filter(n=>n!=='uPairs').concat(['uSorted','uCellRanges','uSortCapacity','uGridWidth','uGridHeight','uCellSize']);

export class WebGL2ResidentRuntime{
 static create(gl,options={}){
  const result=WebGL2ResidentRuntime.createWithDiagnostics(gl,options);
  if(!result.runtime&&result.error)console.warn('[Organoids] resident GPU runtime unavailable',result.error);
  return result.runtime;
 }
 static createWithDiagnostics(gl,options={}){
  if(!gl)return{runtime:null,error:'WebGL2 context unavailable'};
  if(!gl.getExtension?.('EXT_color_buffer_float'))return{runtime:null,error:'EXT_color_buffer_float unavailable'};
  if(typeof gl.drawArrays!=='function')return{runtime:null,error:'WebGL2 drawArrays unavailable'};
  const requested=options.maxParticles===undefined?MAX_PARTICLES:Number(options.maxParticles);
  const max=Math.min(MAX_PARTICLES,requested);
  if(!Number.isInteger(max)||max<2)return{runtime:null,error:'Requested particle capacity is invalid'};
  const maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if(maxTexture<max)return{runtime:null,error:'MAX_TEXTURE_SIZE '+maxTexture+' is below requested capacity '+max};
  try{return{runtime:new WebGL2ResidentRuntime(gl,max,options),error:null,capacity:max,maxTexture}}
  catch(e){return{runtime:null,error:String(e?.message||e),capacity:max,maxTexture}}
 }
 constructor(gl,capacity,options={}){
  this.gl=gl;this.capacity=capacity;this.width=capacity;this.height=1;this.count=0;
  this.destroyed=false;this.generation=1;this.steps=0;this.broadphaseDispatches=0;this.physicsDispatches=0;this.renderDispatches=0;
  this.membership=[];this.readback=null;this.pendingEntities=null;this.lastSyncFrame=0;
  this.stateUpload=new Float32Array(capacity*4);this.metaUpload=new Float32Array(capacity*4);this.renderUpload=new Float32Array(capacity*4);
  this.uploadCount=0;this.lastUploadBytes=0;this.metadataUploadCount=0;this.lastMetadataUploadBytes=0;this.renderMetadataUploadCount=0;this.lastRenderMetadataUploadBytes=0;
  this.cpuSubmissionTimings={spatialIndexBuild:{lastMs:0,averageMs:0,maxMs:0,samples:0},physicsDispatch:{lastMs:0,averageMs:0,maxMs:0,samples:0}};this.timerExt=gl.getExtension('EXT_disjoint_timer_query_webgl2');this.timerPending=[];this.timerActive=null;this.gpuTimings={broadphase:{lastMs:0,averageMs:0,maxMs:0,samples:0},physics:{lastMs:0,averageMs:0,maxMs:0,samples:0},thermal:{lastMs:0,averageMs:0,maxMs:0,samples:0},render:{lastMs:0,averageMs:0,maxMs:0,samples:0}};
  this.state=null;this.meta=null;this.renderMeta=null;this.thermal=null;this.metabolism=null;this.transport=null;this.inventory=null;this.reactions=null;this.reactionOwners=null;this.reactionMembership=null;this.reactionGeneration=0;this.reactionDispatches=0;this.inventoryReady=false;this.inventoryMirror=null;this.inventoryDriftChecks=0;this.inventoryInvalidations=0;this.transportSlots=null;this.transportOwners=null;this.transportGeneration=0;this.transportMembership=null;this.transportDispatches=0;this.metabolismOwners=null;this.metabolismEfficiency=null;this.metabolismGeneration=0;this.metabolismMembership=null;this.metabolismDispatches=0;this.thermalSnapshot=null;this.thermalEntities=null;this.thermalGeneration=0;this.lastThermalDispatch=false;this.thermalDispatches=0;this.pairs=null;this.pairFbo=null;this.spatialIndex=null;this.maxMass=1;this.lastGridPlan=null;this.vao=null;
  this.broadProgram=null;this.physicsProgram=null;this.drawProgram=null;this.readback=null;
  try{
   this.state=WebGL2StatePingPong.create(gl,capacity,1);
   if(!this.state)throw Error('RGBA32F ping-pong unavailable');
   this.meta=texture(gl,capacity,1);this.renderMeta=texture(gl,capacity,1);
   this.spatialIndex=WebGL2MergeSpatialIndex.create(gl,capacity,{sortMode:options.spatialSortMode||'merge'});
   if(this.spatialIndex){
    try{this.physicsProgram=program(gl,VERTEX,PHYSICS_GRID);this.physicsLoc=uniforms(gl,this.physicsProgram,GRID_PHYSICS_UNIFORMS);this.broadLoc=null}
    catch(error){this.spatialIndex.destroy();this.spatialIndex=null;console.warn('[Organoids] grid physics shader unavailable; using all-pairs fallback',error)}
   }
   if(!this.spatialIndex){
    if(capacity>MAX_ALL_PAIRS_FALLBACK)throw Error('GPU spatial grid unavailable; refusing O(N²) pair-mask fallback above '+MAX_ALL_PAIRS_FALLBACK+' particles');
    this.pairs=texture(gl,capacity,capacity,gl.R8,gl.RED,gl.UNSIGNED_BYTE);
    this.pairFbo=gl.createFramebuffer();
    if(!this.pairFbo)throw Error('Broadphase framebuffer allocation failed');
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.pairFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.pairs,0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('GPU broadphase framebuffer incomplete');
    this.broadProgram=program(gl,VERTEX,BROADPHASE);
    this.physicsProgram=program(gl,VERTEX,PHYSICS);
    this.broadLoc=uniforms(gl,this.broadProgram,BROAD_UNIFORMS);
    this.physicsLoc=uniforms(gl,this.physicsProgram,PHYSICS_UNIFORMS);
   }
   this.vao=gl.createVertexArray();
   if(!this.vao)throw Error('GPU runtime vertex array allocation failed');
   this.thermal=this.spatialIndex?WebGL2ThermalPass.create(gl,capacity):null;this.metabolism=WebGL2MetabolismPass.create(gl,capacity);this.transport=WebGL2TransportPass.create(gl,capacity);this.inventory=WebGL2InventoryPass.create(gl,capacity);this.reactions=WebGL2ReactionPass.create(gl,capacity);
   this.drawProgram=program(gl,DRAW_VERTEX,DRAW_FRAGMENT);
   this.drawLoc=uniforms(gl,this.drawProgram,['uState','uMeta','uRenderMeta','uWidth','uResolution','uCamera','uPixelRatio']);
   this.readback=WebGL2StateReadback.create(gl,this.state);
  }catch(error){
   this.destroy();
   throw error;
  }finally{
   if(!gl.isContextLost?.()){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null)}
  }
 }
 _recordCpuSubmission(stage,start){const elapsed=Math.max(0,(globalThis.performance?.now?.()??Date.now())-start),entry=this.cpuSubmissionTimings[stage];entry.lastMs=elapsed;entry.maxMs=Math.max(entry.maxMs,elapsed);entry.samples++;entry.averageMs+=(elapsed-entry.averageMs)/entry.samples}
 _pollTimers(){
  const gl=this.gl,ext=this.timerExt;if(!ext||gl.isContextLost?.())return;
  if(gl.getParameter(ext.GPU_DISJOINT_EXT)){for(const q of this.timerPending)gl.deleteQuery(q.query);this.timerPending.length=0;return}
  const keep=[];for(const item of this.timerPending){if(!gl.getQueryParameter(item.query,gl.QUERY_RESULT_AVAILABLE)){keep.push(item);continue}const ms=gl.getQueryParameter(item.query,gl.QUERY_RESULT)/1e6;gl.deleteQuery(item.query);if(!Number.isFinite(ms)||ms<0)continue;const d=this.gpuTimings[item.stage];d.lastMs=ms;d.maxMs=Math.max(d.maxMs,ms);d.samples++;d.averageMs+=(ms-d.averageMs)/d.samples}this.timerPending=keep;
 }
 _beginTimer(stage){const gl=this.gl,ext=this.timerExt;if(!ext||this.timerActive||this.timerPending.length>=12||gl.isContextLost?.())return null;const query=gl.createQuery();if(!query)return null;try{gl.beginQuery(ext.TIME_ELAPSED_EXT,query);this.timerActive={stage,query};return query}catch{gl.deleteQuery(query);return null}}
 _endTimer(query){if(!query||!this.timerActive||this.timerActive.query!==query)return;try{this.gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);this.timerPending.push(this.timerActive)}catch{this.gl.deleteQuery(query)}finally{this.timerActive=null}}
 upload(stateData,metaData,count,identity=[],renderData=null,energyData=null,inventoryData=null){
  if(this.destroyed||!(stateData instanceof Float32Array)||!(metaData instanceof Float32Array)||!Number.isInteger(count)||count<0||count>this.capacity||stateData.length<count*4||metaData.length<count*4)return false;
  if(this.gl.isContextLost?.())return false;
  const gl=this.gl,s=this.stateUpload,m=this.metaUpload;s.fill(0);m.fill(0);s.set(stateData.subarray(0,count*4));m.set(metaData.subarray(0,count*4));
  if(!this.state.uploadInitialState(s))return false;
  if(this.thermal&&energyData instanceof Float32Array&&energyData.length>=count)this.thermal.uploadEnergy(energyData,count);this.inventoryReady=!!(this.inventory&&inventoryData instanceof Float32Array&&this.inventory.upload(inventoryData,count));this.inventoryMirror=this.inventoryReady?inventoryData.slice(0,count):null;
  const activeTexture=gl.getParameter(gl.ACTIVE_TEXTURE);gl.activeTexture(gl.TEXTURE0);const previousTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);gl.bindTexture(gl.TEXTURE_2D,this.meta);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.capacity,1,gl.RGBA,gl.FLOAT,m);this.renderUpload.fill(0);if(renderData instanceof Float32Array&&renderData.length>=count*4)this.renderUpload.set(renderData.subarray(0,count*4));gl.bindTexture(gl.TEXTURE_2D,this.renderMeta);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.capacity,1,gl.RGBA,gl.FLOAT,this.renderUpload);this.renderMetadataUploadCount++;this.lastRenderMetadataUploadBytes=this.capacity*4*4;gl.bindTexture(gl.TEXTURE_2D,previousTexture);gl.activeTexture(activeTexture);
  this.readback?.cancel();this.pendingEntities=null;this.count=count;this.membership.length=count;for(let i=0;i<count;i++)this.membership[i]=identity[i];this.maxMass=1;for(let i=0;i<count;i++)this.maxMass=Math.max(this.maxMass,m[i*4+1]||1);this.generation++;this.steps=0;this.uploadCount++;this.lastUploadBytes=this.capacity*4*4*4;this.metadataUploadCount++;this.lastMetadataUploadBytes=this.capacity*4*4;return true;
 }
 uploadMetadata(metaData,count=this.count){
  if(this.destroyed||!(metaData instanceof Float32Array)||!Number.isInteger(count)||count!==this.count||count>this.capacity||metaData.length<count*4||this.gl.isContextLost?.())return false;
  const gl=this.gl,m=this.metaUpload,active=gl.getParameter(gl.ACTIVE_TEXTURE);gl.activeTexture(gl.TEXTURE0);const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);m.fill(0);m.set(metaData.subarray(0,count*4));gl.bindTexture(gl.TEXTURE_2D,this.meta);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.capacity,1,gl.RGBA,gl.FLOAT,m);gl.bindTexture(gl.TEXTURE_2D,previous);gl.activeTexture(active);
  this.maxMass=1;for(let i=0;i<count;i++)this.maxMass=Math.max(this.maxMass,m[i*4+1]||1);this.metadataUploadCount++;this.lastMetadataUploadBytes=this.capacity*4*4;return true;
 }
 uploadRenderMetadata(renderData,count=this.count){
  if(this.destroyed||!(renderData instanceof Float32Array)||!Number.isInteger(count)||count!==this.count||count>this.capacity||renderData.length<count*4||this.gl.isContextLost?.())return false;
  const gl=this.gl,r=this.renderUpload,active=gl.getParameter(gl.ACTIVE_TEXTURE);gl.activeTexture(gl.TEXTURE0);const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);r.fill(0);r.set(renderData.subarray(0,count*4));gl.bindTexture(gl.TEXTURE_2D,this.renderMeta);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.capacity,1,gl.RGBA,gl.FLOAT,r);gl.bindTexture(gl.TEXTURE_2D,previous);gl.activeTexture(active);this.renderMetadataUploadCount++;this.lastRenderMetadataUploadBytes=this.capacity*4*4;return true;
 }
 step(options={}){
  if(this.destroyed||!this.count||this.gl.isContextLost?.())return false;
  const gl=this.gl,w=this.width,n=this.count;this._pollTimers();this.lastThermalDispatch=false;const prevFbo=gl.getParameter(gl.FRAMEBUFFER_BINDING),prevVp=gl.getParameter(gl.VIEWPORT),prevProgram=gl.getParameter(gl.CURRENT_PROGRAM),prevVao=gl.getParameter(gl.VERTEX_ARRAY_BINDING),prevActive=gl.getParameter(gl.ACTIVE_TEXTURE),prevBlend=gl.isEnabled(gl.BLEND),prevDepth=gl.isEnabled(gl.DEPTH_TEST),prevScissor=gl.isEnabled(gl.SCISSOR_TEST);
  const bindings=[];for(let i=0;i<4;i++){gl.activeTexture(gl.TEXTURE0+i);bindings.push(gl.getParameter(gl.TEXTURE_BINDING_2D))}
  const bind=(p,loc,items)=>{gl.useProgram(p);for(const [unit,t,name]of items){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(loc[name],unit)}};
  const f=(loc,name,value)=>gl.uniform1f(loc[name],Number.isFinite(Number(value))?Number(value):0);
  const i=(loc,name,value)=>gl.uniform1i(loc[name],value);
  try{
   gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.bindVertexArray(this.vao);
   let gridInfo=null;
   if(this.spatialIndex){
    const gridRadii={electrostatic:Number(options.electrostaticRadius)||0,nuclear:Number(options.nuclearRadius)||0,cohesion:Number(options.cohesionRadius)||0,atomicCondensation:Number(options.atomicCondensationRadius)||0,exclusion:Number(options.exclusionRadius)||0,molecular:Number(options.molecularRadius)||0,collision:(Number(options.collisionRadius)||0)*2*Math.sqrt(this.maxMass),thermal:Number(options.thermalRadius)||0};const dominantGridRadius=Object.entries(gridRadii).sort((a,b)=>b[1]-a[1])[0];const cellSize=Math.max(1,dominantGridRadius?.[1]||1);this.lastGridPlan={cellSize,dominantInteraction:dominantGridRadius?.[0]||'minimum',dominantRadius:cellSize,gridRadii,worldWidth:Number(options.worldWidth)||0,worldHeight:Number(options.worldHeight)||0,estimatedColumns:Math.max(1,Math.ceil((Number(options.worldWidth)||1)/cellSize)),estimatedRows:Math.max(1,Math.ceil((Number(options.worldHeight)||1)/cellSize))};
    const buildStarted=globalThis.performance?.now?.()??Date.now();const broadTimer=this._beginTimer('broadphase');
    const built=this.spatialIndex.build(this.state.readTexture,{stateWidth:w,count:n,worldWidth:options.worldWidth,worldHeight:options.worldHeight,cellSize});
    this._endTimer(broadTimer);this._recordCpuSubmission('spatialIndexBuild',buildStarted);if(!built)return false;gridInfo=this.spatialIndex.lastGrid;this.broadphaseDispatches++;
    if(this.thermal&&Number(options.thermalConductance)>0&&Number(options.thermalDt)>0&&options.energyData instanceof Float32Array&&options.energyData.length>=n&&!this.thermal.readbackPending){
     const uploaded=this.thermal.uploadEnergy(options.energyData,n);
     if(!uploaded){this.thermal.destroy();this.thermal=null;this.thermalSnapshot=null;this.thermalEntities=null}
     else{
      const thermalTimer=this._beginTimer('thermal');const thermalResult=this.thermal.step({state:this.state.readTexture,meta:this.meta,sorted:this.spatialIndex.getSortedTexture(),cellRanges:this.spatialIndex.getCellRangesTexture(),count:n,width:w,sortCapacity:this.spatialIndex.sortCapacity,gridWidth:gridInfo.gridWidth,gridHeight:gridInfo.gridHeight,cellSize,radius:Math.max(.001,Number(options.thermalRadius)||1),conductance:Number(options.thermalConductance),dt:Number(options.thermalDt)});this._endTimer(thermalTimer);
      if(!thermalResult){this.thermal.destroy();this.thermal=null;this.thermalSnapshot=null;this.thermalEntities=null}
      else{
       const token=this.thermal.requestEnergyReadback();
       if(token===null){this.thermal.destroy();this.thermal=null;this.thermalSnapshot=null;this.thermalEntities=null}
       else{this.thermalSnapshot=new Float32Array(n);this.thermalSnapshot.set(options.energyData.subarray(0,n));this.thermalEntities=this.membership.slice(0,n);this.thermalGeneration=this.generation;this.lastThermalDispatch=true;this.thermalDispatches++}
      }
     }
    }
    bind(this.physicsProgram,this.physicsLoc,[[0,this.state.readTexture,'uState'],[1,this.meta,'uMeta'],[2,this.spatialIndex.getSortedTexture(),'uSorted'],[3,this.spatialIndex.getCellRangesTexture(),'uCellRanges']]);
    i(this.physicsLoc,'uSortCapacity',this.spatialIndex.sortCapacity);i(this.physicsLoc,'uGridWidth',gridInfo.gridWidth);i(this.physicsLoc,'uGridHeight',gridInfo.gridHeight);f(this.physicsLoc,'uCellSize',cellSize);
   }else{
    bind(this.broadProgram,this.broadLoc,[[0,this.state.readTexture,'uState'],[1,this.meta,'uMeta']]);i(this.broadLoc,'uWidth',w);i(this.broadLoc,'uCount',n);
    f(this.broadLoc,'uElectroRadius',options.electrostaticRadius);f(this.broadLoc,'uNuclearRadius',options.nuclearRadius);f(this.broadLoc,'uCollisionRadius',options.collisionRadius);f(this.broadLoc,'uCohesionRadius',options.cohesionRadius);f(this.broadLoc,'uMolecularRadius',options.molecularRadius);f(this.broadLoc,'uAtomicRadius',options.atomicCondensationRadius);f(this.broadLoc,'uExclusionRadius',options.exclusionRadius);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.pairFbo);gl.viewport(0,0,n,n);const broadTimer=this._beginTimer('broadphase');gl.drawArrays(gl.TRIANGLES,0,3);this._endTimer(broadTimer);this.broadphaseDispatches++;
    bind(this.physicsProgram,this.physicsLoc,[[0,this.state.readTexture,'uState'],[1,this.meta,'uMeta'],[2,this.pairs,'uPairs']]);
   }
   const physicsStarted=globalThis.performance?.now?.()??Date.now();i(this.physicsLoc,'uWidth',w);i(this.physicsLoc,'uCount',n);
   for(const [name,value]of Object.entries({uDt:options.dt,uWorldSize:[options.worldWidth,options.worldHeight],uElectroRadius:options.electrostaticRadius,uNuclearRadius:options.nuclearRadius,uStrength:options.strength,uSoftening:options.softening,uMaxAcceleration:options.maxAcceleration,uNuclearStrength:options.nuclearStrength,uNuclearRange:options.nuclearRange,uNuclearMaxForce:options.nuclearMaxForce,uCohesionRadius:options.cohesionRadius,uCohesionStrength:options.cohesionStrength,uMolecularRadius:options.molecularRadius,uMolecularStrength:options.molecularStrength,uMolecularMaxAcceleration:options.molecularMaxAcceleration,uMolecularEquilibrium:options.molecularEquilibrium,uAtomicRadius:options.atomicCondensationRadius,uAtomicStrength:options.atomicCondensationStrength,uExclusionRadius:options.exclusionRadius,uExclusionStrength:options.exclusionStrength,uCollisionRadius:options.collisionRadius,uSolventCollisionScale:options.solventCollisionScale,uSolventImpactScale:options.solventImpactScale,uRestitution:options.restitution,uMaxCorrection:options.maxCorrection,uBoundaryBounce:options.boundaryBounce,uVelocityDamping:options.velocityDamping}))if(name==='uWorldSize')gl.uniform2f(this.physicsLoc[name],Number.isFinite(Number(value?.[0]))?Number(value[0]):1,Number.isFinite(Number(value?.[1]))?Number(value[1]):1);else f(this.physicsLoc,name,value);
   this.state.bindWrite();gl.viewport(0,0,w,1);const physicsTimer=this._beginTimer('physics');gl.drawArrays(gl.TRIANGLES,0,3);this._endTimer(physicsTimer);this.physicsDispatches++;this._recordCpuSubmission('physicsDispatch',physicsStarted);gl.bindFramebuffer(gl.FRAMEBUFFER,prevFbo);if(!this.state.swap())return false;this.steps++;return true;
  }finally{
   if(this.timerActive)this._endTimer(this.timerActive.query);
   gl.bindFramebuffer(gl.FRAMEBUFFER,prevFbo);gl.viewport(...prevVp);for(let unit=0;unit<4;unit++){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,bindings[unit])}
   if(prevBlend)gl.enable(gl.BLEND);else gl.disable(gl.BLEND);if(prevDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);if(prevScissor)gl.enable(gl.SCISSOR_TEST);else gl.disable(gl.SCISSOR_TEST);gl.bindVertexArray(prevVao);gl.useProgram(prevProgram);gl.activeTexture(prevActive);
  }
 }
 dispatchTransport(data,candidates){
  if(this.destroyed||!this.transport||!Array.isArray(candidates)||!(data instanceof Float32Array)||data.length<candidates.length*8||candidates.length>this.capacity||this.transport.pending)return null;
  const slots=this.inventoryReady?candidates.map(candidate=>[this.membership.indexOf(candidate.from),this.membership.indexOf(candidate.to)]):null;if(slots&&slots.some(pair=>pair[0]<0||pair[1]<0))return null;const token=this.transport.dispatch(data,candidates.length);if(token===null){this.transport.destroy();this.transport=null;this.transportOwners=null;this.transportMembership=null;return null}
  this.transportOwners=candidates.slice();this.transportSlots=slots;this.transportGeneration=this.generation;this.transportMembership=this.membership.slice(0,this.count);this.transportDispatches++;return token;
 }
 syncTransport(transport){
  if(this.destroyed||!this.transport)return{status:'unavailable'};
  if(!this.transport.pending)return{status:'idle'};
  const result=this.transport.poll();if(result.status==='failed'||result.status==='context-lost'){this.transport.destroy();this.transport=null;this.transportOwners=null;this.transportMembership=null;return result}
  if(result.status!=='ready')return result;
  const owners=this.transportOwners,membership=this.transportMembership,generation=this.transportGeneration,slots=this.transportSlots;this.transportOwners=null;this.transportMembership=null;this.transportSlots=null;if(!owners||owners.length!==result.count||generation!==this.generation||!membership||!Array.isArray(this.membership)||membership.length!==this.membership.length||membership.some((entity,index)=>entity!==this.membership[index]))return{status:'stale'};
  if(typeof transport!=='function')return{status:'ready',owners,flux:result.flux};
  let committed=0,total=0;const inventoryDeltas=this.inventoryReady?new Float32Array(this.count):null;
  try{for(let i=0;i<owners.length;i++){const proposal=Number(result.flux[i]),amount=Number.isFinite(proposal)?Math.max(0,proposal):0;if(amount<=1e-10)continue;const actual=Math.max(0,Math.min(amount,Number(transport(owners[i],amount))||0));if(actual>1e-10){committed++;total+=actual;if(inventoryDeltas&&slots?.[i]){inventoryDeltas[slots[i][0]]-=actual;inventoryDeltas[slots[i][1]]+=actual}}}}
  catch(error){this.inventoryReady=false;this.transport.destroy();this.transport=null;return{status:'failed',error:error.message,committed,total}}
  if(inventoryDeltas&&!this.applyInventoryDeltas(inventoryDeltas)){this.invalidateInventory()}return{status:'applied',committed,total,inventorySynced:this.inventoryReady,bytes:result.bytes};
 }
 applyInventoryDeltas(deltas){if(!this.inventoryReady||!this.inventoryMirror||!(deltas instanceof Float32Array)||deltas.length<this.count)return false;if(!this.inventory?.applyDeltas(deltas,this.count))return false;for(let i=0;i<this.count;i++){const delta=Number(deltas[i]);if(Number.isFinite(delta))this.inventoryMirror[i]=Math.max(0,this.inventoryMirror[i]+delta)}return true}
 validateInventory(values,tolerance=1e-5){if(!this.inventoryReady||!this.inventoryMirror||!(values instanceof Float32Array)||values.length<this.count)return false;this.inventoryDriftChecks++;for(let i=0;i<this.count;i++){const actual=Number(values[i]),expected=this.inventoryMirror[i],scale=Math.max(1,Math.abs(actual),Math.abs(expected));if(!Number.isFinite(actual)||Math.abs(Math.max(0,actual)-expected)>Math.max(1e-6,tolerance*scale)){this.invalidateInventory();return false}}return true}
 invalidateInventory(){if(!this.inventoryReady)return false;this.inventoryReady=false;this.inventoryMirror=null;this.inventoryInvalidations++;return true}
 dispatchReactions(data,owners){if(this.destroyed||!this.reactions||!Array.isArray(owners)||!(data instanceof Float32Array)||data.length<owners.length*8||owners.length>this.capacity||!owners.length||this.reactions.pending||owners.some(owner=>!owner))return null;const token=this.reactions.dispatch(data,owners.length);if(token===null)return null;this.reactionOwners=owners.slice();this.reactionMembership=this.membership?.slice(0,this.count)||[];this.reactionGeneration=this.generation;this.reactionDispatches++;return token}
 syncReactions(){if(this.destroyed||!this.reactions)return{status:'unavailable'};if(!this.reactions.pending)return{status:'idle'};const result=this.reactions.poll();if(result.status==='failed'||result.status==='context-lost'){this.reactions.destroy();this.reactions=null;this.reactionOwners=this.reactionMembership=null;return result}if(result.status!=='ready')return result;const owners=this.reactionOwners,membership=this.reactionMembership,generation=this.reactionGeneration;this.reactionOwners=this.reactionMembership=null;if(!owners||owners.length!==result.count||generation!==this.generation||!membership||membership.length!==this.membership.length||membership.some((entity,index)=>entity!==this.membership[index]))return{status:'stale'};return{status:'ready',owners,proposals:result.data,bytes:result.bytes}}
 dispatchMetabolism(data,entities){
  if(this.destroyed||!this.metabolism||!Array.isArray(entities)||!(data instanceof Float32Array)||data.length<entities.length*4||entities.length!==this.count||!Array.isArray(this.membership)||entities.some((entity,index)=>entity!==this.membership[index])||this.metabolism.pending)return null;
  const token=this.metabolism.dispatch(data,entities.length,this.inventoryReady?this.inventory.readTexture:null);if(token===null){this.metabolism.destroy();this.metabolism=null;this.metabolismOwners=null;this.metabolismEfficiency=null;this.metabolismMembership=null;return null}
  this.metabolismOwners=entities.slice();this.metabolismGeneration=this.generation;this.metabolismMembership=this.membership.slice(0,this.count);this.metabolismEfficiency=new Float32Array(entities.length);for(let i=0;i<entities.length;i++)this.metabolismEfficiency[i]=data[i*4+2];this.metabolismDispatches++;return token;
 }
 syncMetabolism(metabolize){
  if(this.destroyed||!this.metabolism)return{status:'unavailable'};
  if(!this.metabolism.pending)return{status:'idle'};
  const result=this.metabolism.poll();
  if(result.status==='failed'||result.status==='context-lost'){this.metabolism.destroy();this.metabolism=null;this.metabolismOwners=null;this.metabolismEfficiency=null;this.metabolismMembership=null;return result}
  if(result.status!=='ready')return result;
  const owners=this.metabolismOwners,efficiencies=this.metabolismEfficiency,membership=this.metabolismMembership,generation=this.metabolismGeneration;this.metabolismOwners=null;this.metabolismEfficiency=null;this.metabolismMembership=null;
  if(!owners||!efficiencies||owners.length!==result.count||generation!==this.generation||!membership||!Array.isArray(this.membership)||membership.length!==this.membership.length||membership.some((entity,index)=>entity!==this.membership[index])||owners.length!==this.membership.length||owners.some((entity,index)=>entity!==this.membership[index]))return{status:'stale'};
  if(typeof metabolize!=='function')return{status:'ready',data:result.data,owners,efficiencies};
  let processed=0,consumed=0;const inventoryDeltas=this.inventoryReady?new Float32Array(this.count):null;
  try{for(let i=0;i<owners.length;i++){const proposal=Number(result.data[i*4+1]),amount=Number.isFinite(proposal)?Math.max(0,proposal):0;if(amount<=1e-10)continue;const outcome=metabolize(owners[i],amount,efficiencies[i]);const actual=Math.max(0,Math.min(amount,Number(typeof outcome==='number'?outcome:outcome?.consumed)||0));if(actual>1e-10){processed++;consumed+=actual;if(inventoryDeltas)inventoryDeltas[i]-=actual}}}
  catch(error){this.inventoryReady=false;this.metabolism.destroy();this.metabolism=null;return{status:'failed',error:error.message,processed,consumed}}
  if(inventoryDeltas&&!this.applyInventoryDeltas(inventoryDeltas)){this.invalidateInventory()}return{status:'applied',processed,consumed,inventorySynced:this.inventoryReady,bytes:result.bytes};
 }
 syncThermalEnergy(entities,transferEnergy=null){
  if(this.destroyed||!this.thermal||!Array.isArray(entities))return{status:'unavailable'};
  if(!this.thermal.readbackPending)return{status:'idle'};
  const result=this.thermal.pollEnergyReadback();
  if(result.status==='failed'||result.status==='context-lost'){this.thermal.destroy();this.thermal=null;this.thermalSnapshot=null;this.thermalEntities=null;return result}
  if(result.status!=='ready')return result;
  const snapshot=this.thermalSnapshot,owners=this.thermalEntities;this.thermalSnapshot=null;this.thermalEntities=null;
  if(!snapshot||!owners||owners.length!==snapshot.length||this.thermalGeneration!==this.generation||owners.length!==entities.length||owners.some((entity,index)=>entity!==entities[index]))return{status:'stale'};
  const donors=[],receivers=[];let requestedOut=0,requestedIn=0;
  for(let i=0;i<owners.length;i++){const delta=result.data[i*4]-snapshot[i];if(!Number.isFinite(delta)||Math.abs(delta)<1e-10)continue;if(delta<0){donors.push({entity:owners[i],amount:-delta});requestedOut-=delta}else{receivers.push({entity:owners[i],amount:delta});requestedIn+=delta}}
  if(typeof transferEnergy!=='function')return{status:'ready',deltas:owners.map((entity,i)=>({entity,delta:result.data[i*4]-snapshot[i]})),requestedOut,requestedIn,bytes:result.bytes};
  let d=0,r=0,applied=0;
  while(d<donors.length&&r<receivers.length){const donor=donors[d],receiver=receivers[r],available=Math.max(0,Number(donor.entity.energy)||0),amount=Math.min(donor.amount,receiver.amount,available);if(amount>1e-12){transferEnergy(donor.entity,receiver.entity,amount);donor.amount-=amount;receiver.amount-=amount;applied+=amount}if(donor.amount<=1e-10||available<=amount+1e-12)d++;if(receiver.amount<=1e-10)r++;if(amount<=1e-12&&available>1e-12)break}
  return{status:'applied',particles:owners.length,requestedOut,requestedIn,transferred:applied,bytes:result.bytes};
 }
 syncEntities(entities,frame,interval=8){
  if(this.destroyed||!this.readback||!Array.isArray(entities)||entities.length!==this.count)return false;
  if(this.pendingEntities){
   const result=this.readback.poll();
   if(result.status==='ready'){
    const snapshot=this.pendingEntities;this.pendingEntities=null;
    if(snapshot.generation===this.generation&&snapshot.entities.length===entities.length&&snapshot.entities.every((e,i)=>e===entities[i])){
     for(let i=0;i<entities.length;i++){const p=entities[i].properties,k=i*4;p.x=result.data[k];p.y=result.data[k+1];p.vx=result.data[k+2];p.vy=result.data[k+3]}
    }
   }else if(result.status==='failed'||result.status==='context-lost'){this.pendingEntities=null}
  }
  if(!this.pendingEntities&&frame-this.lastSyncFrame>=interval){
   const token=this.readback.request();
   if(token!==null){this.pendingEntities={token,generation:this.generation,entities:entities.slice()};this.lastSyncFrame=frame}
  }
  return true;
 }
 draw({resolution,camera,pixelRatio=1,clear=true}){
  if(this.destroyed||!this.count||this.gl.isContextLost?.())return false;
  const gl=this.gl,prevFbo=gl.getParameter(gl.FRAMEBUFFER_BINDING),prevVp=gl.getParameter(gl.VIEWPORT),prevProgram=gl.getParameter(gl.CURRENT_PROGRAM),prevVao=gl.getParameter(gl.VERTEX_ARRAY_BINDING),prevActive=gl.getParameter(gl.ACTIVE_TEXTURE),prevBlend=gl.isEnabled(gl.BLEND),prevDepth=gl.isEnabled(gl.DEPTH_TEST),prevBlendFunc=[gl.getParameter(gl.BLEND_SRC_RGB),gl.getParameter(gl.BLEND_DST_RGB),gl.getParameter(gl.BLEND_SRC_ALPHA),gl.getParameter(gl.BLEND_DST_ALPHA)],prevClearColor=gl.getParameter(gl.COLOR_CLEAR_VALUE),bindings=[];for(let unit=0;unit<3;unit++){gl.activeTexture(gl.TEXTURE0+unit);bindings.push(gl.getParameter(gl.TEXTURE_BINDING_2D))}
  try{this._pollTimers();gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);if(clear){gl.clearColor(5/255,9/255,12/255,1);gl.clear(gl.COLOR_BUFFER_BIT)}gl.useProgram(this.drawProgram);gl.bindVertexArray(this.vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.state.readTexture);gl.uniform1i(this.drawLoc.uState,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.meta);gl.uniform1i(this.drawLoc.uMeta,1);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.renderMeta);gl.uniform1i(this.drawLoc.uRenderMeta,2);gl.uniform1i(this.drawLoc.uWidth,this.width);gl.uniform2f(this.drawLoc.uResolution,resolution[0],resolution[1]);gl.uniform4f(this.drawLoc.uCamera,camera[0],camera[1],camera[2],camera[3]);gl.uniform1f(this.drawLoc.uPixelRatio,pixelRatio);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.DEPTH_TEST);const renderTimer=this._beginTimer('render');gl.drawArrays(gl.POINTS,0,this.count);this._endTimer(renderTimer);this.renderDispatches++;return true}
  finally{if(this.timerActive)this._endTimer(this.timerActive.query);gl.bindFramebuffer(gl.FRAMEBUFFER,prevFbo);gl.viewport(...prevVp);for(let unit=0;unit<3;unit++){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,bindings[unit])}if(prevBlend)gl.enable(gl.BLEND);else gl.disable(gl.BLEND);gl.blendFuncSeparate(...prevBlendFunc);gl.clearColor(...prevClearColor);if(prevDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(prevVao);gl.useProgram(prevProgram);gl.activeTexture(prevActive)}
 }
 pollGpuTimings(){this._pollTimers();return this.getDiagnostics()}
 getDiagnostics(){
  const readback=this.readback?.getDiagnostics()||null;
  const readbackBytes=(readback?.completedCount||0)*(readback?.bytesPerRequest||0);
  const pendingReadbackBytes=readback?.pending?(readback.bytesPerRequest||0):0;
  return Object.freeze({
   backend:'webgl2-resident-fragment',
   reactions:this.reactions?.getDiagnostics()||null,reactionDispatches:this.reactionDispatches,
   inventory:this.inventory?.getDiagnostics()||null,inventoryReady:this.inventoryReady,inventoryDriftChecks:this.inventoryDriftChecks,inventoryInvalidations:this.inventoryInvalidations,
   transport:this.transport?.getDiagnostics()||null,transportAvailable:!!this.transport,transportDispatches:this.transportDispatches,
   metabolism:this.metabolism?.getDiagnostics()||null,metabolismAvailable:!!this.metabolism,metabolismDispatches:this.metabolismDispatches,
   thermal:this.thermal?.getDiagnostics()||null,thermalAvailable:!!this.thermal,thermalDispatches:this.thermalDispatches,
   spatialIndex:this.spatialIndex?.getDiagnostics()||null,gridPlan:this.lastGridPlan?Object.freeze({...this.lastGridPlan,gridRadii:Object.freeze({...this.lastGridPlan.gridRadii})}):null,gpuTimerQueries:!!this.timerExt,gpuTimerPending:this.timerPending.length,
   gpuTimings:Object.freeze(Object.fromEntries(Object.entries(this.gpuTimings).map(([k,v])=>[k,Object.freeze({...v})]))),
   cpuSubmissionTimings:Object.freeze(Object.fromEntries(Object.entries(this.cpuSubmissionTimings).map(([k,v])=>[k,Object.freeze({...v})]))),
   capacity:this.capacity,activeCount:this.count,capacityUtilization:this.capacity?this.count/this.capacity:0,
   capacityExceeded:false,generation:this.generation,steps:this.steps,
   broadphase:this.spatialIndex?'gpu-merge-sorted-grid':'gpu-all-pairs-mask-r8',
   pairMaskBytes:this.pairs?this.capacity*this.capacity:0,
   stateBytes:this.capacity*2*4*4,metadataBytes:this.capacity*4*4,renderMetadataBytes:this.capacity*4*4,
   gpuAllocationBytes:(this.pairs?this.capacity*this.capacity:0)+this.capacity*64+(this.spatialIndex?this.spatialIndex.sortCapacity*32+(this.spatialIndex.getDiagnostics().rangeTextureBytes||0):0)+(this.thermal?.getDiagnostics().bytes||0)+(this.metabolism?.getDiagnostics().bytes||0)+(this.transport?.getDiagnostics().bytes||0)+(this.inventoryReady?this.inventory?.getDiagnostics().bytes||0:0)+(this.reactions?.getDiagnostics().bytes||0),
   broadphaseDispatches:this.broadphaseDispatches,physicsDispatches:this.physicsDispatches,renderPath:'gpu-state-texture-vertex-fetch',renderDispatches:this.renderDispatches,
   uploadCount:this.uploadCount,lastUploadBytes:this.lastUploadBytes,metadataUploadCount:this.metadataUploadCount,lastMetadataUploadBytes:this.lastMetadataUploadBytes,
   renderMetadataUploadCount:this.renderMetadataUploadCount,lastRenderMetadataUploadBytes:this.lastRenderMetadataUploadBytes,
   readback,readbackBytes,pendingReadbackBytes,destroyed:this.destroyed,contextLost:!!this.gl.isContextLost?.()
  });
 }
 destroy(){if(this.destroyed)return;this.destroyed=true;const gl=this.gl;if(!gl.isContextLost?.()){this.readback?.destroy();this.reactions?.destroy();this.thermal?.destroy();this.metabolism?.destroy();this.transport?.destroy();this.inventory?.destroy();this.state?.destroy();this.spatialIndex?.destroy();for(const t of [this.meta,this.renderMeta,this.pairs])if(t)gl.deleteTexture(t);if(this.pairFbo)gl.deleteFramebuffer(this.pairFbo);for(const p of [this.broadProgram,this.physicsProgram,this.drawProgram])if(p)gl.deleteProgram(p);if(this.vao)gl.deleteVertexArray(this.vao)}if(!gl.isContextLost?.()){if(this.timerActive){try{gl.endQuery(this.timerExt.TIME_ELAPSED_EXT)}catch{}gl.deleteQuery(this.timerActive.query)}for(const item of this.timerPending)gl.deleteQuery(item.query)}this.timerActive=null;this.timerPending.length=0;this.membership.length=0;this.pendingEntities=null;this.readback=null;this.spatialIndex=null;this.reactions=null;this.reactionOwners=this.reactionMembership=null;this.thermal=null;this.metabolism=null;this.transport=null;this.inventory=null;this.inventoryReady=false;this.transportOwners=null;this.transportSlots=null;this.transportMembership=null;this.metabolismOwners=null;this.metabolismEfficiency=null;this.metabolismMembership=null;this.thermalSnapshot=null;this.thermalEntities=null;this.count=0;this.meta=this.renderMeta=this.pairs=this.pairFbo=this.vao=this.broadProgram=this.physicsProgram=this.drawProgram=null}
}
export {MAX_PARTICLES, BROADPHASE, PHYSICS, DRAW_VERTEX};
