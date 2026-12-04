export function conservativeThermalReference(energies,capacities,pairs,conductanceDt){
 if(!(energies instanceof Float32Array)||!(capacities instanceof Float32Array)||energies.length!==capacities.length||!Array.isArray(pairs))throw new TypeError('Invalid thermal reference inputs');
 const n=energies.length,requested=[],demand=new Float64Array(n),scale=Math.max(0,Math.min(1,Number(conductanceDt)||0));
 for(const pair of pairs){if(!Array.isArray(pair)||pair.length!==2)continue;const[a,b]=pair;if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=n||b>=n||a===b)continue;const ca=Math.max(.001,capacities[a]),cb=Math.max(.001,capacities[b]),ta=energies[a]/ca,tb=energies[b]/cb;if(Math.abs(ta-tb)<1e-9)continue;const hot=ta>tb?a:b,cold=hot===a?b:a,ch=hot===a?ca:cb,cc=hot===a?cb:ca,equilibrium=Math.abs(ta-tb)*(ch*cc/(ch+cc)),amount=Math.max(0,Math.min(energies[hot],equilibrium*scale));if(amount>0){requested.push([hot,cold,amount]);demand[hot]+=amount}}
 const out=new Float32Array(energies),delta=new Float64Array(n);
 for(const[hot,cold,amount]of requested){const factor=demand[hot]>1e-20?Math.min(1,energies[hot]/demand[hot]):1,transfer=amount*factor;delta[hot]-=transfer;delta[cold]+=transfer}
 for(let i=0;i<n;i++)out[i]=Math.max(0,energies[i]+delta[i]);
 return out;
}

const FULLSCREEN = `#version 300 es
precision highp float;
void main(){vec2 p=gl_VertexID==0?vec2(-1.,-1.):(gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.));gl_Position=vec4(p,0.,1.);}`;

function thermalBody(outputDemand){
 return `
uniform sampler2D uState;
uniform sampler2D uMeta;
uniform sampler2D uEnergy;
uniform sampler2D uSorted;
uniform int uWidth;
uniform int uCount;
uniform int uSortCapacity;
uniform int uGridWidth;
uniform int uGridHeight;
uniform float uCellSize;
uniform float uRadius;
uniform float uConductanceDt;
out vec4 outValue;
float energyAt(int index){return texelFetch(uEnergy,ivec2(index%uWidth,index/uWidth),0).r;}
float capacityAt(int index){return max(.001,texelFetch(uMeta,ivec2(index%uWidth,index/uWidth),0).w);}
vec2 positionAt(int index){return texelFetch(uState,ivec2(index%uWidth,index/uWidth),0).xy;}
float pairRequest(int a,int b){
 float ea=energyAt(a),eb=energyAt(b),ca=capacityAt(a),cb=capacityAt(b);
 float ta=ea/ca,tb=eb/cb;
 if(abs(ta-tb)<1e-9)return 0.;
 int hot=ta>tb?a:b,cold=hot==a?b:a;
 float ch=capacityAt(hot),cc=capacityAt(cold);
 float equilibrium=abs(ta-tb)*(ch*cc/(ch+cc));
 return max(0.,min(energyAt(hot),equilibrium*uConductanceDt));
}
${outputDemand ? `void main(){
 int i=int(gl_FragCoord.x);if(i>=uCount){outValue=vec4(0.);return;}
 vec2 pos=positionAt(i);int bx=clamp(int(floor(pos.x/uCellSize)),0,uGridWidth-1),by=clamp(int(floor(pos.y/uCellSize)),0,uGridHeight-1);
 float demand=0.;
 for(int oy=-1;oy<=1;oy++){int cy=by+oy;if(cy<0||cy>=uGridHeight)continue;
  for(int ox=-1;ox<=1;ox++){int cx=bx+ox;if(cx<0||cx>=uGridWidth)continue;
   int key=cy*uGridWidth+cx,lo=0,hi=uSortCapacity;
   for(int s=0;s<13;s++){if(lo<hi){int mid=(lo+hi)/2;if(texelFetch(uSorted,ivec2(mid,0),0).r<float(key))lo=mid+1;else hi=mid;}}
   for(int c=0;c<uCount;c++){int slot=lo+c;if(slot>=uSortCapacity)break;vec4 entry=texelFetch(uSorted,ivec2(slot,0),0);if(entry.r!=float(key))break;int j=int(entry.g);if(j==i)continue;
    vec2 delta=positionAt(j)-pos;if(dot(delta,delta)>uRadius*uRadius)continue;
    float ei=energyAt(i),ej=energyAt(j),ci=capacityAt(i),cj=capacityAt(j);
    float ti=ei/ci,tj=ej/cj;if(ti>tj)demand+=pairRequest(i,j);
    else if(tj>ti){/* neighbour owns the outgoing request */}
   }
  }
 }
 outValue=vec4(demand,0.,0.,0.);
}` : `uniform sampler2D uDemand;
void main(){
 int i=int(gl_FragCoord.x);if(i>=uCount){outValue=vec4(0.);return;}
 vec2 pos=positionAt(i);float ei=energyAt(i),deltaEnergy=0.;
 int bx=clamp(int(floor(pos.x/uCellSize)),0,uGridWidth-1),by=clamp(int(floor(pos.y/uCellSize)),0,uGridHeight-1);
 for(int oy=-1;oy<=1;oy++){int cy=by+oy;if(cy<0||cy>=uGridHeight)continue;
  for(int ox=-1;ox<=1;ox++){int cx=bx+ox;if(cx<0||cx>=uGridWidth)continue;
   int key=cy*uGridWidth+cx,lo=0,hi=uSortCapacity;
   for(int s=0;s<13;s++){if(lo<hi){int mid=(lo+hi)/2;if(texelFetch(uSorted,ivec2(mid,0),0).r<float(key))lo=mid+1;else hi=mid;}}
   for(int c=0;c<uCount;c++){int slot=lo+c;if(slot>=uSortCapacity)break;vec4 entry=texelFetch(uSorted,ivec2(slot,0),0);if(entry.r!=float(key))break;int j=int(entry.g);if(j==i)continue;
    vec2 d=positionAt(j)-pos;if(dot(d,d)>uRadius*uRadius)continue;
    float ej=energyAt(j),cj=capacityAt(j),ti=ei/capacityAt(i),tj=ej/cj;if(abs(ti-tj)<1e-9)continue;
    int hot=ti>tj?i:j,cold=hot==i?j:i;
    float requested=pairRequest(i,j),demand=texelFetch(uDemand,ivec2(hot%uWidth,hot/uWidth),0).r;
    float scale=demand>1e-20?min(1.,energyAt(hot)/demand):1.;
    float amount=requested*scale;deltaEnergy+=hot==i?-amount:amount;
   }
  }
 }
 outValue=vec4(max(0.,ei+deltaEnergy),0.,0.,1.);
}`}
`;
}

function compile(gl,type,source){const shader=gl.createShader(type);if(!shader)throw Error('Thermal shader allocation failed');gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(shader)||'Thermal shader compile failed';gl.deleteShader(shader);throw Error(message)}return shader}
function makeProgram(gl,source){const vs=compile(gl,gl.VERTEX_SHADER,FULLSCREEN),fs=compile(gl,gl.FRAGMENT_SHADER,source),p=gl.createProgram();if(!p){gl.deleteShader(vs);gl.deleteShader(fs);throw Error('Thermal program allocation failed')}gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(p)||'Thermal program link failed';gl.deleteProgram(p);throw Error(message)}return p}
function target(gl,width){const texture=gl.createTexture();if(!texture)throw Error('Thermal texture allocation failed');gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,width,1,0,gl.RGBA,gl.FLOAT,null);const framebuffer=gl.createFramebuffer();if(!framebuffer){gl.deleteTexture(texture);throw Error('Thermal framebuffer allocation failed')}gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0]);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.deleteFramebuffer(framebuffer);gl.deleteTexture(texture);throw Error('Thermal framebuffer incomplete')}return{texture,framebuffer}}
const NAMES=['uState','uMeta','uEnergy','uSorted','uWidth','uCount','uSortCapacity','uGridWidth','uGridHeight','uCellSize','uRadius','uConductanceDt'];

export class WebGL2ThermalPass{
 static create(gl,capacity){if(!gl||typeof gl.fenceSync!=='function'||typeof gl.getBufferSubData!=='function'||typeof gl.readPixels!=='function'||!gl.getExtension?.('EXT_color_buffer_float')||!Number.isInteger(capacity)||capacity<2)return null;try{return new WebGL2ThermalPass(gl,capacity)}catch(error){console.warn('[Organoids] GPU thermal pass unavailable',error);return null}}
 constructor(gl,capacity){this.gl=gl;this.capacity=capacity;this.destroyed=false;this.demand=target(gl,capacity);this.energyRead=target(gl,capacity);this.energyWrite=target(gl,capacity);this.demandProgram=makeProgram(gl,thermalBody(true));this.applyProgram=makeProgram(gl,thermalBody(false));this.demandLoc=Object.fromEntries([...NAMES].map(n=>[n,gl.getUniformLocation(this.demandProgram,n)]));this.applyLoc=Object.fromEntries([...NAMES,'uDemand'].map(n=>[n,gl.getUniformLocation(this.applyProgram,n)]));this.vao=gl.createVertexArray();if(!this.vao)throw Error('Thermal VAO allocation failed');this.dispatches=0;this.readbackBuffer=gl.createBuffer();if(!this.readbackBuffer)throw Error('Thermal readback buffer allocation failed');this.readbackPending=null;this.readbackToken=1;this.readbackRequests=0;this.readbackCompleted=0;const previousPack=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.readbackBuffer);gl.bufferData(gl.PIXEL_PACK_BUFFER,this.capacity*4*Float32Array.BYTES_PER_ELEMENT,gl.STREAM_READ);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,previousPack)}
 uploadEnergy(data,count){if(this.destroyed||!(data instanceof Float32Array)||count<0||count>this.capacity||data.length<count)return false;const gl=this.gl,previous=gl.getParameter(gl.ACTIVE_TEXTURE);gl.activeTexture(gl.TEXTURE0);const bound=gl.getParameter(gl.TEXTURE_BINDING_2D);gl.bindTexture(gl.TEXTURE_2D,this.energyRead.texture);const upload=new Float32Array(this.capacity*4);for(let i=0;i<count;i++)upload[i*4]=Math.max(0,Number(data[i])||0);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.capacity,1,gl.RGBA,gl.FLOAT,upload);gl.bindTexture(gl.TEXTURE_2D,bound);gl.activeTexture(previous);return true}
 step({state,meta,sorted,count,width,sortCapacity,gridWidth,gridHeight,cellSize,radius,conductance,dt}){const gl=this.gl;if(this.destroyed||gl.isContextLost?.()||!state||!meta||!sorted||count<1||count>this.capacity)return null;const oldFbo=gl.getParameter(gl.FRAMEBUFFER_BINDING),oldVp=gl.getParameter(gl.VIEWPORT),oldProgram=gl.getParameter(gl.CURRENT_PROGRAM),oldVao=gl.getParameter(gl.VERTEX_ARRAY_BINDING),oldActive=gl.getParameter(gl.ACTIVE_TEXTURE),oldBlend=gl.isEnabled(gl.BLEND),oldDepth=gl.isEnabled(gl.DEPTH_TEST),oldScissor=gl.isEnabled(gl.SCISSOR_TEST),bindings=[];for(let u=0;u<5;u++){gl.activeTexture(gl.TEXTURE0+u);bindings.push(gl.getParameter(gl.TEXTURE_BINDING_2D))}
 const bind=(p,loc,fb,includeDemand=false)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,this.capacity,1);gl.useProgram(p);gl.bindVertexArray(this.vao);const ts=[state,meta,this.energyRead.texture,sorted];for(let u=0;u<4;u++){gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,ts[u]);gl.uniform1i(loc[NAMES[u]],u)}if(includeDemand){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.demand.texture);gl.uniform1i(loc.uDemand,4)}const vals={uWidth:width,uCount:count,uSortCapacity:sortCapacity,uGridWidth:gridWidth,uGridHeight:gridHeight,uCellSize:cellSize,uRadius:radius,uConductanceDt:Math.max(0,Math.min(1,conductance*dt))};gl.uniform1i(loc.uWidth,width);gl.uniform1i(loc.uCount,count);gl.uniform1i(loc.uSortCapacity,sortCapacity);gl.uniform1i(loc.uGridWidth,gridWidth);gl.uniform1i(loc.uGridHeight,gridHeight);gl.uniform1f(loc.uCellSize,cellSize);gl.uniform1f(loc.uRadius,radius);gl.uniform1f(loc.uConductanceDt,Math.max(0,Math.min(1,conductance*dt)));gl.drawArrays(gl.TRIANGLES,0,3)};
 try{gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);bind(this.demandProgram,this.demandLoc,this.demand.framebuffer,false);bind(this.applyProgram,this.applyLoc,this.energyWrite.framebuffer,true);[this.energyRead,this.energyWrite]=[this.energyWrite,this.energyRead];this.dispatches++;return this.energyRead.texture}
 finally{gl.bindFramebuffer(gl.FRAMEBUFFER,oldFbo);gl.viewport(...oldVp);for(let u=0;u<5;u++){gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,bindings[u])}if(oldBlend)gl.enable(gl.BLEND);else gl.disable(gl.BLEND);if(oldDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);if(oldScissor)gl.enable(gl.SCISSOR_TEST);else gl.disable(gl.SCISSOR_TEST);gl.bindVertexArray(oldVao);gl.useProgram(oldProgram);gl.activeTexture(oldActive)}}
 requestEnergyReadback(){const gl=this.gl;if(this.destroyed||this.readbackPending||gl.isContextLost?.())return null;const previousFbo=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),previousBuffer=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING),previousRead=gl.getParameter(gl.READ_BUFFER);let sync=null;try{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.energyRead.framebuffer);gl.readBuffer(gl.COLOR_ATTACHMENT0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.readbackBuffer);gl.readPixels(0,0,this.capacity,1,gl.RGBA,gl.FLOAT,0);sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(!sync)return null;gl.flush();const token=this.readbackToken++;this.readbackPending={token,sync};this.readbackRequests++;return token}catch(error){if(sync)gl.deleteSync(sync);return null}finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,previousBuffer);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,previousFbo);if(previousRead!==null&&previousRead!==undefined)gl.readBuffer(previousRead)}}
 cancelEnergyReadback(){if(!this.readbackPending)return false;if(!this.gl.isContextLost?.())this.gl.deleteSync(this.readbackPending.sync);this.readbackPending=null;return true}
 pollEnergyReadback(token=null){if(this.destroyed||!this.readbackPending)return{status:'idle'};const gl=this.gl,pending=this.readbackPending;if(token!==null&&token!==pending.token)return{status:'stale'};if(gl.isContextLost?.()){this.readbackPending=null;return{status:'context-lost'}}const result=gl.clientWaitSync(pending.sync,0,0);if(result===gl.TIMEOUT_EXPIRED)return{status:'pending',token:pending.token};if(result!==gl.ALREADY_SIGNALED&&result!==gl.CONDITION_SATISFIED){gl.deleteSync(pending.sync);this.readbackPending=null;return{status:'failed'}}const previous=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING),data=new Float32Array(this.capacity*4);try{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.readbackBuffer);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,data)}catch(error){gl.deleteSync(pending.sync);this.readbackPending=null;return{status:'failed'}}finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,previous)}gl.deleteSync(pending.sync);this.readbackPending=null;this.readbackCompleted++;return{status:'ready',token:pending.token,data,bytes:data.byteLength}}
 getEnergyTexture(){return this.energyRead?.texture||null}
 getDiagnostics(){return Object.freeze({backend:'webgl2-two-pass-conservative-thermal',capacity:this.capacity,dispatches:this.dispatches,bytes:this.capacity*4*4*3,readbackPending:!!this.readbackPending,readbackRequests:this.readbackRequests,readbackCompleted:this.readbackCompleted,destroyed:this.destroyed})}
 destroy(){if(this.destroyed)return;this.destroyed=true;const gl=this.gl;if(!gl.isContextLost?.()){for(const t of [this.demand,this.energyRead,this.energyWrite])if(t){gl.deleteFramebuffer(t.framebuffer);gl.deleteTexture(t.texture)}for(const p of [this.demandProgram,this.applyProgram])if(p)gl.deleteProgram(p);if(this.vao)gl.deleteVertexArray(this.vao);if(this.readbackBuffer)gl.deleteBuffer(this.readbackBuffer);if(this.readbackPending?.sync)gl.deleteSync(this.readbackPending.sync)}this.readbackPending=null;this.readbackBuffer=null;this.demand=this.energyRead=this.energyWrite=this.demandProgram=this.applyProgram=this.vao=null}
}
