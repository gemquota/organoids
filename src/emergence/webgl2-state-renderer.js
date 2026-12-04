/**
 * Render entities directly from the authoritative RGBA32F simulation texture.
 * No CPU vertex packing, bufferSubData, or per-frame state readback.
 */
const VERTEX=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_state;
uniform ivec2 u_stateSize;
uniform int u_count;
uniform vec2 u_resolution;
uniform vec4 u_camera;
uniform float u_pointSize;
out float v_alive;
void main(){
 int i=gl_VertexID;
 ivec2 p=ivec2(i%u_stateSize.x,i/u_stateSize.x);
 vec4 s=texelFetch(u_state,p,0);
 vec2 screen=s.xy*u_camera.z+u_camera.xy;
 vec2 clip=vec2(screen.x/u_resolution.x*2.-1.,1.-screen.y/u_resolution.y*2.);
 gl_Position=vec4(clip,0.,1.);
 gl_PointSize=u_pointSize;
 v_alive=(i<u_count&&!any(isnan(s))&&!any(isinf(s)))?1.:0.;
}`;
const FRAGMENT=`#version 300 es
precision highp float;
uniform vec4 u_color;
in float v_alive;
out vec4 outColor;
void main(){
 if(v_alive<.5)discard;
 vec2 p=gl_PointCoord-vec2(.5);
 float r=dot(p,p);
 if(r>.25)discard;
 float edge=smoothstep(.25,.12,r);
 outColor=vec4(u_color.rgb,u_color.a*(1.-edge));
}`;
function compile(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s)||'shader compile failed';gl.deleteShader(s);throw Error(e);}return s;}
function link(gl){const p=gl.createProgram(),v=compile(gl,gl.VERTEX_SHADER,VERTEX),f=compile(gl,gl.FRAGMENT_SHADER,FRAGMENT);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const e=gl.getProgramInfoLog(p)||'program link failed';gl.deleteProgram(p);throw Error(e);}return p;}
export class WebGL2StateRenderer{
 constructor(gl,{count,width,height,pointSize=3,color=[.45,.85,.8,1]}){
  this.gl=gl;this.count=count;this.width=width;this.height=height;this.pointSize=pointSize;this.color=color;
  this.program=link(gl);this.vao=gl.createVertexArray();
  this.u=Object.fromEntries(['u_state','u_stateSize','u_count','u_resolution','u_camera','u_pointSize','u_color'].map(n=>[n,gl.getUniformLocation(this.program,n)]));
  this.disposed=false;
 }
 draw(stateTexture,{viewportWidth,viewportHeight,cameraX=0,cameraY=0,cameraScale=1,devicePixelRatio=1,clear=true}={}){
  if(this.disposed)throw Error('renderer disposed');
  const g=this.gl;g.viewport(0,0,g.drawingBufferWidth,g.drawingBufferHeight);
  if(clear){g.clearColor(5/255,9/255,12/255,1);g.clear(g.COLOR_BUFFER_BIT);}
  g.useProgram(this.program);g.bindVertexArray(this.vao);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,stateTexture);
  g.uniform1i(this.u.u_state,0);g.uniform2i(this.u.u_stateSize,this.width,this.height);g.uniform1i(this.u.u_count,this.count);
  g.uniform2f(this.u.u_resolution,viewportWidth,viewportHeight);
  g.uniform4f(this.u.u_camera,cameraX,cameraY,cameraScale,devicePixelRatio);
  g.uniform1f(this.u.u_pointSize,this.pointSize*Math.min(devicePixelRatio,2));
  g.uniform4fv(this.u.u_color,this.color);g.drawArrays(g.POINTS,0,this.count);
 }
 dispose(){if(this.disposed)return;this.gl.deleteProgram(this.program);this.gl.deleteVertexArray(this.vao);this.disposed=true;}
}
export const WEBGL2_STATE_RENDERER=Object.freeze({vertexSource:'state-texture-texelFetch',cpuParticlePacking:false,perFrameStateUpload:false,stateReadback:false});
