const KEY_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uState;
uniform int uStateWidth;
uniform int uCount;
uniform float uCellSize;
uniform int uGridWidth;
uniform int uGridHeight;
out vec4 outKey;
void main(){
 int i=int(gl_FragCoord.x);
 if(i>=uCount){outKey=vec4(1e30,0.,0.,0.);return;}
 vec4 s=texelFetch(uState,ivec2(i%uStateWidth,i/uStateWidth),0);
 int x=clamp(int(floor(s.x/uCellSize)),0,uGridWidth-1);
 int y=clamp(int(floor(s.y/uCellSize)),0,uGridHeight-1);
 outKey=vec4(float(y*uGridWidth+x),float(i),0.,0.);
}`;
const RANGE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSorted;
uniform int uCount;
uniform int uGridWidth;
out vec4 outRange;
void main(){
 int cell=int(gl_FragCoord.y)*uGridWidth+int(gl_FragCoord.x);
 int lo=0,hi=uCount;
 for(int search=0;search<13;search++){
  if(lo<hi){int mid=(lo+hi)/2;float key=texelFetch(uSorted,ivec2(mid,0),0).r;if(key<float(cell))lo=mid+1;else hi=mid;}
 }
 int start=lo;lo=0;hi=uCount;
 for(int search=0;search<13;search++){
  if(lo<hi){int mid=(lo+hi)/2;float key=texelFetch(uSorted,ivec2(mid,0),0).r;if(key<=float(cell))lo=mid+1;else hi=mid;}
 }
 outRange=vec4(float(start),float(lo),0.,0.);
}`;
const SORT_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSource;
uniform int uWidth;
out vec4 outKey;
bool lessKey(vec4 a,vec4 b){return a.x<b.x||(a.x==b.x&&a.y<b.y);}
void main(){
 int idx=int(gl_FragCoord.x),blockStart=(idx/(uWidth*2))*(uWidth*2);
 int rank=idx-blockStart+1,lo=max(0,rank-uWidth),hi=min(rank,uWidth);
 vec4 chosen=vec4(1e30,0.,0.,0.);bool found=false;
 for(int search=0;search<13;search++){
  if(lo<=hi){
   int ai=(lo+hi)/2,bj=rank-ai;
   vec4 aPrev=ai>0?texelFetch(uSource,ivec2(blockStart+ai-1,0),0):vec4(-1e30,0.,0.,0.);
   vec4 bNext=bj<uWidth?texelFetch(uSource,ivec2(blockStart+uWidth+bj,0),0):vec4(1e30,0.,0.,0.);
   vec4 bPrev=bj>0?texelFetch(uSource,ivec2(blockStart+uWidth+bj-1,0),0):vec4(-1e30,0.,0.,0.);
   vec4 aNext=ai<uWidth?texelFetch(uSource,ivec2(blockStart+ai,0),0):vec4(1e30,0.,0.,0.);
   if(ai>0&&bj<uWidth&&lessKey(bNext,aPrev))hi=ai-1;
   else if(bj>0&&ai<uWidth&&!lessKey(bPrev,aNext))lo=ai+1;
   else{if(ai==0)chosen=bPrev;else if(bj==0)chosen=aPrev;else chosen=lessKey(aPrev,bPrev)?bPrev:aPrev;found=true;break;}
  }
 }
 outKey=found?chosen:vec4(1e30,0.,0.,0.);
}`;
const BITONIC_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSource;
uniform int uStride;
uniform int uSequenceSize;
out vec4 outKey;
bool lessKey(vec4 a,vec4 b){return a.x<b.x||(a.x==b.x&&a.y<b.y);}
void main(){
 int idx=int(gl_FragCoord.x),partner=idx^uStride;
 vec4 self=texelFetch(uSource,ivec2(idx,0),0),other=texelFetch(uSource,ivec2(partner,0),0);
 bool ascending=(idx&uSequenceSize)==0,lower=idx<partner,takeMin=ascending==lower;
 bool ordered=lessKey(self,other);
 outKey=takeMin?(ordered?self:other):(ordered?other:self);
}`;
function nextPowerOfTwo(n){let p=1;while(p<n)p*=2;return p}
function compile(gl,type,source){const shader=gl.createShader(type);if(!shader)throw Error('Spatial sort shader allocation failed');try{gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'Spatial sort shader compile failed');return shader}catch(e){gl.deleteShader(shader);throw e}}
function makeProgram(gl,vs,fs){let v=null,f=null,p=null;try{v=compile(gl,gl.VERTEX_SHADER,vs);f=compile(gl,gl.FRAGMENT_SHADER,fs);p=gl.createProgram();if(!p)throw Error('Spatial sort program allocation failed');gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Spatial sort program link failed');return p}catch(e){if(p)gl.deleteProgram(p);throw e}finally{if(v)gl.deleteShader(v);if(f)gl.deleteShader(f)}}
function makeTarget(gl,width,height=1){const texture=gl.createTexture();if(!texture)throw Error('Spatial sort texture allocation failed');gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,width,height,0,gl.RGBA,gl.FLOAT,null);const framebuffer=gl.createFramebuffer();if(!framebuffer){gl.deleteTexture(texture);throw Error('Spatial sort framebuffer allocation failed')}gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0]);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.deleteFramebuffer(framebuffer);gl.deleteTexture(texture);throw Error('Spatial sort framebuffer incomplete')}return{texture,framebuffer}}
const FULLSCREEN=`#version 300 es
precision highp float;
void main(){vec2 p=gl_VertexID==0?vec2(-1.,-1.):(gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.));gl_Position=vec4(p,0.,1.);}`;

export class WebGL2MergeSpatialIndex{
 static create(gl,capacity,{sortMode='merge'}={}){
  if(!gl||!gl.getExtension?.('EXT_color_buffer_float')||!Number.isInteger(capacity)||capacity<2||!['merge','bitonic'].includes(sortMode))return null;
  const sortCapacity=nextPowerOfTwo(capacity),max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if(sortCapacity>max)return null;
  try{return new WebGL2MergeSpatialIndex(gl,capacity,sortCapacity,sortMode)}catch(error){console.warn('[Organoids] GPU spatial index unavailable',error);return null}
 }
 constructor(gl,capacity,sortCapacity,sortMode='merge'){
  this.gl=gl;this.capacity=capacity;this.sortCapacity=sortCapacity;this.sortMode=sortMode;this.maxTextureSize=gl.getParameter(gl.MAX_TEXTURE_SIZE);this.destroyed=false;this.keyDispatches=0;this.sortDispatches=0;this.builds=0;this.read=null;this.write=null;this.vao=null;this.keyProgram=null;this.sortProgram=null;this.rangeProgram=null;this.bitonicProgram=null;this.rangeTarget=null;this.rangeWidth=0;this.rangeHeight=0;this.rangeDispatches=0;
  try{
   this.read=makeTarget(gl,sortCapacity);this.write=makeTarget(gl,sortCapacity);this.rangeTarget=makeTarget(gl,1,1);this.vao=gl.createVertexArray();if(!this.vao)throw Error('Spatial sort VAO allocation failed');
   this.keyProgram=makeProgram(gl,FULLSCREEN,KEY_FRAGMENT);this.sortProgram=makeProgram(gl,FULLSCREEN,SORT_FRAGMENT);this.rangeProgram=makeProgram(gl,FULLSCREEN,RANGE_FRAGMENT);if(this.sortMode==='bitonic')this.bitonicProgram=makeProgram(gl,FULLSCREEN,BITONIC_FRAGMENT);
   this.keyLoc=Object.fromEntries(['uState','uStateWidth','uCount','uCellSize','uGridWidth','uGridHeight'].map(n=>[n,gl.getUniformLocation(this.keyProgram,n)]));
   this.sortLoc=Object.fromEntries(['uSource','uWidth'].map(n=>[n,gl.getUniformLocation(this.sortProgram,n)]));this.rangeLoc=Object.fromEntries(['uSorted','uCount','uGridWidth'].map(n=>[n,gl.getUniformLocation(this.rangeProgram,n)]));this.bitonicLoc=this.bitonicProgram?Object.fromEntries(['uSource','uStride','uSequenceSize'].map(n=>[n,gl.getUniformLocation(this.bitonicProgram,n)])):null;
  }catch(e){this.destroy();throw e}
  finally{if(!gl.isContextLost?.()){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null)}}
 }
 build(stateTexture,{stateWidth,count,worldWidth,worldHeight,cellSize}={}){
  const gl=this.gl;if(this.destroyed||gl.isContextLost?.()||!stateTexture||!Number.isInteger(count)||count<0||count>this.capacity||!Number.isFinite(worldWidth)||worldWidth<=0||!Number.isFinite(worldHeight)||worldHeight<=0||!Number.isFinite(cellSize)||cellSize<=0)return false;
  const gridWidth=Math.max(1,Math.ceil(worldWidth/cellSize)),gridHeight=Math.max(1,Math.ceil(worldHeight/cellSize));
  if(gridWidth>this.maxTextureSize||gridHeight>this.maxTextureSize||gridWidth*gridHeight>=16777216)return false;
  const prevFbo=gl.getParameter(gl.FRAMEBUFFER_BINDING),prevVp=gl.getParameter(gl.VIEWPORT),prevProgram=gl.getParameter(gl.CURRENT_PROGRAM),prevVao=gl.getParameter(gl.VERTEX_ARRAY_BINDING),prevActive=gl.getParameter(gl.ACTIVE_TEXTURE),prevBlend=gl.isEnabled(gl.BLEND),prevDepth=gl.isEnabled(gl.DEPTH_TEST),prevScissor=gl.isEnabled(gl.SCISSOR_TEST);
  gl.activeTexture(gl.TEXTURE0);const prevTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
  try{
   gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.bindVertexArray(this.vao);gl.viewport(0,0,this.sortCapacity,1);
   gl.useProgram(this.keyProgram);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,stateTexture);gl.uniform1i(this.keyLoc.uState,0);gl.uniform1i(this.keyLoc.uStateWidth,stateWidth);gl.uniform1i(this.keyLoc.uCount,count);gl.uniform1f(this.keyLoc.uCellSize,cellSize);gl.uniform1i(this.keyLoc.uGridWidth,gridWidth);gl.uniform1i(this.keyLoc.uGridHeight,gridHeight);gl.bindFramebuffer(gl.FRAMEBUFFER,this.write.framebuffer);gl.drawArrays(gl.TRIANGLES,0,3);this.keyDispatches++;
   [this.read,this.write]=[this.write,this.read];
   if(this.sortMode==='bitonic'){for(let sequence=2;sequence<=this.sortCapacity;sequence*=2){for(let stride=sequence>>1;stride>0;stride>>=1){gl.useProgram(this.bitonicProgram);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.read.texture);gl.uniform1i(this.bitonicLoc.uSource,0);gl.uniform1i(this.bitonicLoc.uStride,stride);gl.uniform1i(this.bitonicLoc.uSequenceSize,sequence);gl.bindFramebuffer(gl.FRAMEBUFFER,this.write.framebuffer);gl.drawArrays(gl.TRIANGLES,0,3);[this.read,this.write]=[this.write,this.read];this.sortDispatches++}}}else{for(let width=1;width<this.sortCapacity;width*=2){gl.useProgram(this.sortProgram);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.read.texture);gl.uniform1i(this.sortLoc.uSource,0);gl.uniform1i(this.sortLoc.uWidth,width);gl.bindFramebuffer(gl.FRAMEBUFFER,this.write.framebuffer);gl.drawArrays(gl.TRIANGLES,0,3);[this.read,this.write]=[this.write,this.read];this.sortDispatches++}}
   if(this.rangeWidth!==gridWidth||this.rangeHeight!==gridHeight){
    gl.bindTexture(gl.TEXTURE_2D,this.rangeTarget.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,gridWidth,gridHeight,0,gl.RGBA,gl.FLOAT,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.rangeTarget.framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.rangeTarget.texture,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Spatial cell-range framebuffer incomplete');
    this.rangeWidth=gridWidth;this.rangeHeight=gridHeight;
   }
   gl.viewport(0,0,gridWidth,gridHeight);gl.useProgram(this.rangeProgram);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.read.texture);
   gl.uniform1i(this.rangeLoc.uSorted,0);gl.uniform1i(this.rangeLoc.uCount,count);gl.uniform1i(this.rangeLoc.uGridWidth,gridWidth);
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.rangeTarget.framebuffer);gl.drawArrays(gl.TRIANGLES,0,3);this.rangeDispatches++;
   this.builds++;this.lastGrid={gridWidth,gridHeight,cellSize,count};return true;
  }finally{
   gl.bindFramebuffer(gl.FRAMEBUFFER,prevFbo);gl.viewport(...prevVp);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,prevTexture);if(prevBlend)gl.enable(gl.BLEND);else gl.disable(gl.BLEND);if(prevDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);if(prevScissor)gl.enable(gl.SCISSOR_TEST);else gl.disable(gl.SCISSOR_TEST);gl.bindVertexArray(prevVao);gl.useProgram(prevProgram);gl.activeTexture(prevActive);
  }
 }
 getSortedTexture(){return this.destroyed?null:this.read?.texture||null}
 getCellRangesTexture(){return this.destroyed?null:this.rangeTarget?.texture||null}
 getDiagnostics(){return Object.freeze({backend:'webgl2-'+this.sortMode+'-grid-index',sortMode:this.sortMode,capacity:this.capacity,sortCapacity:this.sortCapacity,sortPassesPerBuild:this.sortMode==='merge'?Math.log2(this.sortCapacity):Math.log2(this.sortCapacity)*(Math.log2(this.sortCapacity)+1)/2,keyDispatches:this.keyDispatches,sortDispatches:this.sortDispatches,rangeDispatches:this.rangeDispatches,rangeTextureBytes:this.rangeWidth*this.rangeHeight*16,builds:this.builds,lastGrid:this.lastGrid?Object.freeze({...this.lastGrid}):null,sortedTextureAvailable:!!this.getSortedTexture(),destroyed:this.destroyed})}
 destroy(){if(this.destroyed)return;this.destroyed=true;const gl=this.gl;if(!gl.isContextLost?.()){for(const target of [this.read,this.write,this.rangeTarget])if(target){gl.deleteFramebuffer(target.framebuffer);gl.deleteTexture(target.texture)}for(const p of [this.keyProgram,this.sortProgram,this.rangeProgram,this.bitonicProgram])if(p)gl.deleteProgram(p);if(this.vao)gl.deleteVertexArray(this.vao)}this.read=this.write=this.rangeTarget=this.keyProgram=this.sortProgram=this.rangeProgram=this.bitonicProgram=this.vao=null}
}
export {KEY_FRAGMENT,SORT_FRAGMENT,BITONIC_FRAGMENT,nextPowerOfTwo};

export function buildGridPhysicsShader(source){
 const uniforms=`uniform sampler2D uPairs;`;
 const loopStart=` for(int j=0;j<6144;j++){
  if(j>=uCount)break;
  if(j==i||texelFetch(uPairs,ivec2(max(j,i),min(j,i)),0).r<.5)continue;
  ivec2 q=ivec2(j%uWidth,j/uWidth);
  vec4 o=texelFetch(uState,q,0),om=texelFetch(uMeta,q,0);
  vec2 delta=o.xy-pos;`;
 const loopEnd=` }
 float l=length(dp);`;
 if(!source.includes(uniforms)||!source.includes(loopStart)||!source.includes(loopEnd))throw Error('Base resident physics shader no longer matches grid migration anchors');
 const gridUniforms=`uniform sampler2D uSorted;
uniform sampler2D uCellRanges;
uniform int uSortCapacity;
uniform int uGridWidth;
uniform int uGridHeight;
uniform float uCellSize;`;
 const gridLoop=` int baseX=clamp(int(floor(pos.x/uCellSize)),0,uGridWidth-1);
 int baseY=clamp(int(floor(pos.y/uCellSize)),0,uGridHeight-1);
 for(int oy=-1;oy<=1;oy++){
  int cy=baseY+oy;if(cy<0||cy>=uGridHeight)continue;
  for(int ox=-1;ox<=1;ox++){
   int cx=baseX+ox;if(cx<0||cx>=uGridWidth)continue;
   vec2 cellRange=texelFetch(uCellRanges,ivec2(cx,cy),0).rg;
   int first=int(cellRange.x),last=int(cellRange.y);
   for(int slot=first;slot<last;slot++){
    if(slot>=uSortCapacity)break;
    int j=int(texelFetch(uSorted,ivec2(slot,0),0).g);if(j==i)continue;
    ivec2 q=ivec2(j%uWidth,j/uWidth);
    vec4 o=texelFetch(uState,q,0),om=texelFetch(uMeta,q,0);
    vec2 delta=o.xy-pos;`;
 return source.replace(uniforms,gridUniforms).replace(loopStart,gridLoop).replace(loopEnd,`   }
  }
 }
 float l=length(dp);`);
}
