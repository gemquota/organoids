/**
 * GPU neighbour force pass for WebGL2.
 *
 * Uses the sorted (cellKey, entityIndex) texture produced by WebGL2SpatialIndex.
 * Each particle binary-searches the start of each adjacent cell and scans a
 * bounded number of entries. No particle state is read back to JavaScript.
 */
const VERTEX = `#version 300 es
precision highp float;
const vec2 T[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
void main(){gl_Position=vec4(T[gl_VertexID],0.,1.);}`;

const FORCE = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_state;
uniform sampler2D u_sorted;
uniform ivec2 u_stateSize;
uniform ivec2 u_sortSize;
uniform int u_count;
uniform int u_gridWidth;
uniform int u_gridHeight;
uniform int u_maxPerCell;
uniform float u_cellSize;
uniform float u_dt;
uniform float u_damping;
uniform float u_attraction;
uniform float u_repulsion;
uniform float u_collisionRadius;
uniform float u_restitution;
uniform float u_maxAcceleration;
uniform vec2 u_worldSize;
layout(location=0) out vec4 outState;
ivec2 coord(int i, ivec2 size){return ivec2(i%size.x,i/size.x);}
vec4 sortedAt(int i){return texelFetch(u_sorted,coord(i,u_sortSize),0);}
int lowerBound(float key){
 int lo=0,hi=u_count;
 for(int n=0;n<32;n++){if(lo>=hi)break;int mid=(lo+hi)/2;if(sortedAt(mid).x<key)lo=mid+1;else hi=mid;}
 return lo;
}
void main(){
 ivec2 px=ivec2(gl_FragCoord.xy);
 int i=px.y*u_stateSize.x+px.x;
 if(i>=u_count){outState=vec4(0.);return;}
 vec4 self=texelFetch(u_state,px,0);
 vec2 force=vec2(0.);
 ivec2 cell=ivec2(clamp(floor(self.xy/u_cellSize),vec2(0.),vec2(float(u_gridWidth-1),float(u_gridHeight-1))));
 for(int oy=-1;oy<=1;oy++)for(int ox=-1;ox<=1;ox++){
  ivec2 c=cell+ivec2(ox,oy);
  if(c.x<0||c.y<0||c.x>=u_gridWidth||c.y>=u_gridHeight)continue;
  float key=float(c.y*u_gridWidth+c.x);
  int start=lowerBound(key);
  for(int n=0;n<128;n++){
   if(n>=u_maxPerCell)break;
   int at=start+n;if(at>=u_count)break;
   vec4 entry=sortedAt(at);if(entry.x!=key)break;
   int other=int(entry.y);if(other==i)continue;
   vec4 neighbour=texelFetch(u_state,coord(other,u_stateSize),0);
   vec2 delta=neighbour.xy-self.xy;
   float d2=dot(delta,delta)+0.0001;
   float d=sqrt(d2);
   vec2 dir=delta/d;
   float overlap=max(0.,u_collisionRadius-d);
   float repulse=u_repulsion/(d2+0.01)+overlap*8.;
   float attract=u_attraction*min(d, u_cellSize)/(d2+1.);
   force+=dir*(attract-repulse);
  }
 }
 float forceLength=length(force);
 if(forceLength>u_maxAcceleration)force*=u_maxAcceleration/forceLength;
 vec2 velocity=(self.zw+force*u_dt)*u_damping;
 vec2 position=self.xy+velocity*u_dt;
 if(position.x<0.){position.x=0.;velocity.x=abs(velocity.x)*u_restitution;}
 if(position.y<0.){position.y=0.;velocity.y=abs(velocity.y)*u_restitution;}
 if(position.x>u_worldSize.x){position.x=u_worldSize.x;velocity.x=-abs(velocity.x)*u_restitution;}
 if(position.y>u_worldSize.y){position.y=u_worldSize.y;velocity.y=-abs(velocity.y)*u_restitution;}
 outState=vec4(position,velocity);
}`;

function compile(gl,type,source){
 const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s)||'shader compile failed';gl.deleteShader(s);throw Error(e);}
 return s;
}
function link(gl){
 const p=gl.createProgram(),v=compile(gl,gl.VERTEX_SHADER,VERTEX),f=compile(gl,gl.FRAGMENT_SHADER,FORCE);
 gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const e=gl.getProgramInfoLog(p)||'program link failed';gl.deleteProgram(p);throw Error(e);}
 return p;
}
function makeTarget(gl,w,h){
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,w,h,0,gl.RGBA,gl.FLOAT,null);return texture;
}
export class WebGL2NeighbourPhysics {
 constructor(gl,{count,width,height,worldWidth,worldHeight,cellSize,maxPerCell=64,attraction=0.02,repulsion=0.08,collisionRadius=1.5,damping=0.998,restitution=0.8,maxAcceleration=250}){
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('EXT_color_buffer_float required');
  this.gl=gl;this.count=count;this.width=width;this.height=height;this.worldWidth=worldWidth;this.worldHeight=worldHeight;
  this.cellSize=cellSize;this.maxPerCell=Math.max(1,Math.min(128,maxPerCell));this.attraction=attraction;this.repulsion=repulsion;
  this.collisionRadius=collisionRadius;this.damping=damping;this.restitution=restitution;this.maxAcceleration=Math.max(0,Number(maxAcceleration)||0);
  this.gridWidth=Math.max(1,Math.ceil(worldWidth/cellSize));this.gridHeight=Math.max(1,Math.ceil(worldHeight/cellSize));
  this.targets=[makeTarget(gl,width,height),makeTarget(gl,width,height)];this.current=0;
  this.framebuffer=gl.createFramebuffer();this.vao=gl.createVertexArray();this.program=link(gl);
  this.uniforms=Object.fromEntries(['u_state','u_sorted','u_stateSize','u_sortSize','u_count','u_gridWidth','u_gridHeight','u_maxPerCell','u_cellSize','u_dt','u_damping','u_attraction','u_repulsion','u_collisionRadius','u_restitution','u_maxAcceleration','u_worldSize'].map(n=>[n,gl.getUniformLocation(this.program,n)]));
  this.disposed=false;
 }
 step(stateTexture,sortedTexture,dt,sortWidth,sortHeight){
  if(this.disposed)throw Error('physics pipeline disposed');
  const g=this.gl,next=1-this.current,target=this.targets[next];
  g.bindFramebuffer(g.FRAMEBUFFER,this.framebuffer);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,target,0);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Physics framebuffer incomplete');
  g.viewport(0,0,this.width,this.height);g.disable(g.BLEND);g.useProgram(this.program);g.bindVertexArray(this.vao);
  const u=this.uniforms;
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,stateTexture);g.uniform1i(u.u_state,0);
  g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,sortedTexture);g.uniform1i(u.u_sorted,1);
  g.uniform2i(u.u_stateSize,this.width,this.height);g.uniform2i(u.u_sortSize,sortWidth,sortHeight);
  g.uniform1i(u.u_count,this.count);g.uniform1i(u.u_gridWidth,this.gridWidth);g.uniform1i(u.u_gridHeight,this.gridHeight);
  g.uniform1i(u.u_maxPerCell,this.maxPerCell);g.uniform1f(u.u_cellSize,this.cellSize);
  g.uniform1f(u.u_dt,Math.max(0,Math.min(.05,Number(dt)||0)));g.uniform1f(u.u_damping,this.damping);
  g.uniform1f(u.u_attraction,this.attraction);g.uniform1f(u.u_repulsion,this.repulsion);g.uniform1f(u.u_collisionRadius,this.collisionRadius);
  g.uniform1f(u.u_restitution,this.restitution);g.uniform1f(u.u_maxAcceleration,this.maxAcceleration);g.uniform2f(u.u_worldSize,this.worldWidth,this.worldHeight);
  g.drawArrays(g.TRIANGLES,0,3);this.current=next;g.bindFramebuffer(g.FRAMEBUFFER,null);return target;
 }
 dispose(){if(this.disposed)return;const g=this.gl;for(const t of this.targets)g.deleteTexture(t);g.deleteFramebuffer(this.framebuffer);g.deleteVertexArray(this.vao);g.deleteProgram(this.program);this.disposed=true;}
}
export const WEBGL2_NEIGHBOUR_PHYSICS=Object.freeze({stateReadback:false,forces:['bounded-cell-attraction','softened-repulsion','circle-collision'],neighbourCells:9,maxLoopIterations:128});
