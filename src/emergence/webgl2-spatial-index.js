/**
 * GPU spatial ordering for WebGL2.
 *
 * Produces a stable (cellKey, entityIndex) ordering using a bitonic network.
 * All key generation and sorting passes stay in RGBA32F textures. Consumers
 * can binary-search the sorted keys in their own fragment shaders.
 *
 * Complexity: O(P log²P) fragment comparisons for P=nextPowerOfTwo(count).
 * This is a correctness-first baseline; radix/occupancy alternatives require
 * benchmarking on target mobile GPUs before replacing it.
 */
const VERTEX = `#version 300 es
precision highp float;
const vec2 T[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
void main(){gl_Position=vec4(T[gl_VertexID],0.,1.);}`;

const KEYGEN = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_state;
uniform ivec2 u_stateSize;
uniform ivec2 u_sortSize;
uniform int u_count;
uniform int u_gridWidth;
uniform int u_gridHeight;
uniform vec2 u_worldSize;
uniform float u_cellSize;
layout(location=0) out vec4 outKey;
ivec2 coord(int i,ivec2 d){return ivec2(i%d.x,i/d.x);}
void main(){
 int i=int(gl_FragCoord.y)*u_sortSize.x+int(gl_FragCoord.x);
 if(i>=u_count){outKey=vec4(3.402823e38, float(i),0.,0.);return;}
 vec4 s=texelFetch(u_state,coord(i,u_stateSize),0);
 ivec2 cell=ivec2(clamp(floor(s.xy/u_cellSize),vec2(0.),vec2(float(u_gridWidth-1),float(u_gridHeight-1))));
 float key=float(cell.y*u_gridWidth+cell.x);
 outKey=vec4(key,float(i),0.,0.);
}`;

const SORT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_input;
uniform ivec2 u_size;
uniform int u_j;
uniform int u_k;
layout(location=0) out vec4 outValue;
ivec2 coord(int i){return ivec2(i%u_size.x,i/u_size.x);}
bool lessPair(vec4 a,vec4 b){return a.x<b.x||(a.x==b.x&&a.y<b.y);}
void main(){
 int i=int(gl_FragCoord.y)*u_size.x+int(gl_FragCoord.x);
 int partner=i^u_j;
 vec4 a=texelFetch(u_input,coord(i),0);
 vec4 b=texelFetch(u_input,coord(partner),0);
 bool ascending=(i&u_k)==0;
 bool takeMin=((i&u_j)==0)==ascending;
 bool aFirst=lessPair(a,b);
 outValue=(takeMin==aFirst)?a:b;
}`;

function compile(gl,type,src){
 const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e);}
 return s;
}
function link(gl,fs){
 const p=gl.createProgram(),v=compile(gl,gl.VERTEX_SHADER,VERTEX),f=compile(gl,gl.FRAGMENT_SHADER,fs);
 gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const e=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(e);}
 return p;
}
function texture(gl,w,h){
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,w,h,0,gl.RGBA,gl.FLOAT,null);return t;
}
const nextPow2=n=>{let p=1;while(p<n)p*=2;return p;};

export class WebGL2SpatialIndex {
 constructor(gl,{count,stateWidth,stateHeight,worldWidth,worldHeight,cellSize}){
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('EXT_color_buffer_float required');
  if(!Number.isInteger(count)||count<1)throw RangeError('count must be positive');
  if(count>16777216)throw RangeError('float-backed entity indices are exact only through 2^24 slots');
  if(!Number.isFinite(cellSize)||cellSize<=0||!Number.isFinite(worldWidth)||worldWidth<=0||!Number.isFinite(worldHeight)||worldHeight<=0)throw RangeError('world dimensions and cellSize must be finite and positive');
  this.gl=gl;this.count=count;this.capacity=nextPow2(count);
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if(this.capacity>max*max)throw RangeError('spatial index exceeds WebGL2 texture capacity');
  this.width=Math.min(max,this.capacity);this.height=this.capacity/this.width;
  this.stateWidth=stateWidth;this.stateHeight=stateHeight;
  this.gridWidth=Math.max(1,Math.ceil(worldWidth/cellSize));
  this.gridHeight=Math.max(1,Math.ceil(worldHeight/cellSize));
  if(this.gridWidth*this.gridHeight>16777216)throw RangeError('float-backed cell keys exceed exact integer precision');
  this.cellSize=cellSize;this.worldWidth=worldWidth;this.worldHeight=worldHeight;
  this.textures=[texture(gl,this.width,this.height),texture(gl,this.width,this.height)];
  this.framebuffer=gl.createFramebuffer();this.vao=gl.createVertexArray();
  this.keyProgram=link(gl,KEYGEN);this.sortProgram=link(gl,SORT);
  this.keyUniforms=Object.fromEntries(['u_state','u_stateSize','u_sortSize','u_count','u_gridWidth','u_gridHeight','u_worldSize','u_cellSize'].map(n=>[n,gl.getUniformLocation(this.keyProgram,n)]));
  this.sortUniforms=Object.fromEntries(['u_input','u_size','u_j','u_k'].map(n=>[n,gl.getUniformLocation(this.sortProgram,n)]));
  this.current=0;this.disposed=false;
 }
 target(tex){
  const g=this.gl;g.bindFramebuffer(g.FRAMEBUFFER,this.framebuffer);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Spatial index framebuffer incomplete');
  g.viewport(0,0,this.width,this.height);g.disable(g.BLEND);g.bindVertexArray(this.vao);
 }
 build(stateTexture){
  if(this.disposed)throw Error('spatial index disposed');
  const g=this.gl,u=this.keyUniforms;
  this.target(this.textures[0]);g.useProgram(this.keyProgram);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,stateTexture);
  g.uniform1i(u.u_state,0);g.uniform2i(u.u_stateSize,this.stateWidth,this.stateHeight);g.uniform2i(u.u_sortSize,this.width,this.height);
  g.uniform1i(u.u_count,this.count);g.uniform1i(u.u_gridWidth,this.gridWidth);g.uniform1i(u.u_gridHeight,this.gridHeight);
  g.uniform2f(u.u_worldSize,this.worldWidth,this.worldHeight);g.uniform1f(u.u_cellSize,this.cellSize);
  g.drawArrays(g.TRIANGLES,0,3);
  let src=0;
  for(let k=2;k<=this.capacity;k*=2){
   for(let j=k/2;j>0;j/=2){
    const dst=1-src;this.target(this.textures[dst]);g.useProgram(this.sortProgram);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.textures[src]);
    const v=this.sortUniforms;g.uniform1i(v.u_input,0);g.uniform2i(v.u_size,this.width,this.height);g.uniform1i(v.u_j,j);g.uniform1i(v.u_k,k);
    g.drawArrays(g.TRIANGLES,0,3);src=dst;
   }
  }
  this.current=src;g.bindFramebuffer(g.FRAMEBUFFER,null);
  return this.textures[this.current];
 }
 bind(unit=0){const g=this.gl;g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,this.textures[this.current]);}
 dispose(){if(this.disposed)return;const g=this.gl;for(const t of this.textures)g.deleteTexture(t);g.deleteFramebuffer(this.framebuffer);g.deleteVertexArray(this.vao);g.deleteProgram(this.keyProgram);g.deleteProgram(this.sortProgram);this.disposed=true;}
}
export const WEBGL2_SPATIAL_SORT={algorithm:'bitonic',complexity:'O(P log²P)',stateReadback:false,stableTieBreak:'entityIndex'};
