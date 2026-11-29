const VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp int;
in float aIndex;
uniform sampler2D uState;
uniform sampler2D uMeta;
uniform sampler2D uNeighbours;
uniform int uStateWidth;
uniform int uNeighbourWidth;
uniform float uDt;
uniform float uForceRadius;
uniform float uStrength;
uniform float uSoftening;
uniform float uMaxAcceleration;
uniform float uNuclearStrength;
uniform float uNuclearRange;
uniform float uNuclearMaxForce;
out vec4 vState;
ivec2 stateCoord(int i) { return ivec2(i % uStateWidth, i / uStateWidth); }
void main() {
  int i = int(aIndex + 0.5);
  ivec2 coord = stateCoord(i);
  vec4 state = texelFetch(uState, coord, 0);
  vec4 meta = texelFetch(uMeta, coord, 0);
  vec2 position = state.xy;
  vec2 velocity = state.zw;
  vec2 acceleration = vec2(0.0);
  int neighbourCount = int(meta.w + 0.5);
  for (int n = 0; n < 32; n++) {
    if (n >= neighbourCount) break;
    float rawIndex = texelFetch(uNeighbours, ivec2(n % uNeighbourWidth, i * 32 / uNeighbourWidth + n / uNeighbourWidth), 0).r;
    int j = int(rawIndex + 0.5);
    if (j < 0 || j == i) continue;
    vec4 otherState = texelFetch(uState, stateCoord(j), 0);
    vec4 otherMeta = texelFetch(uMeta, stateCoord(j), 0);
    vec2 offset = otherState.xy - position;
    float d2 = dot(offset, offset);
    if (d2 < 1e-8 || d2 > uForceRadius * uForceRadius) continue;
    float d = sqrt(d2);
    if (abs(meta.x) > 1e-8 && abs(otherMeta.x) > 1e-8) {
      float product = meta.x * otherMeta.x;
      float magnitude = uStrength * product / (d2 + uSoftening * uSoftening);
      float force = sign(magnitude) * min(uMaxAcceleration * min(meta.y, otherMeta.y), abs(magnitude));
      acceleration -= (offset / d) * (force / max(0.001, meta.y));
    }
    if (meta.z > 0.5 && otherMeta.z > 0.5 && uNuclearStrength > 0.0 && d <= uNuclearRange) {
      float force = min(uNuclearMaxForce * min(meta.y, otherMeta.y), uNuclearStrength * exp(-d / max(0.001, uNuclearRange)));
      acceleration += (offset / d) * (force / max(0.001, meta.y));
    }
  }
  velocity += acceleration * uDt;
  position += velocity * uDt;
  vState = vec4(position, velocity);
  gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message || 'WebGL2 shader compilation failed');
  }
  return shader;
}

function texture(gl, width, height, data) {
  const value = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, value);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, data);
  return value;
}

/**
 * WebGL2 transform-feedback force solver.
 * Neighbour discovery remains on the CPU initially; force evaluation and
 * integration execute in a vertex shader. State is synchronised back because
 * the current chemistry/lifecycle engine consumes mutable JS entity objects.
 */
export class WebGL2ParticlePhysics {
  static create(gl) {
    if (!gl || typeof gl.createTransformFeedback !== 'function') return null;
    try { return new WebGL2ParticlePhysics(gl); }
    catch (error) {
      console.warn('[Organoids] WebGL2 particle physics unavailable; using CPU', error);
      return null;
    }
  }

  constructor(gl) {
    this.gl = gl;
    this.capacity = 0;
    this.program = gl.createProgram();
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 colour; void main(){ colour=vec4(0.0); }');
    gl.attachShader(this.program, vertex);
    gl.attachShader(this.program, fragment);
    gl.transformFeedbackVaryings(this.program, ['vState'], gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(this.program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program) || 'WebGL2 program link failed');
    this.locations = Object.fromEntries(['uState','uMeta','uNeighbours','uStateWidth','uNeighbourWidth','uDt','uForceRadius','uStrength','uSoftening','uMaxAcceleration','uNuclearStrength','uNuclearRange','uNuclearMaxForce'].map(name => [name, gl.getUniformLocation(this.program, name)]));
    this.vao = gl.createVertexArray();
    this.indexBuffer = gl.createBuffer();
    this.outputBuffer = gl.createBuffer();
    this.feedback = gl.createTransformFeedback();
    this.stateTexture = gl.createTexture();
    this.metaTexture = gl.createTexture();
    this.neighbourTexture = gl.createTexture();
    this.stateData = new Float32Array(0);
    this.metaData = new Float32Array(0);
    this.neighbourData = new Float32Array(0);
    this.indices = new Float32Array(0);
    this.dispatchCount = 0;
    this.lastDispatchMs = 0;
    this.maxNeighbours = 32;
    this.neighbourTextureWidth = 32;
  }

  ensureCapacity(count) {
    const gl = this.gl;
    if (count <= this.capacity) return;
    this.capacity = Math.max(256, 2 ** Math.ceil(Math.log2(count)));
    this.stateWidth = Math.min(1024, this.capacity);
    this.stateHeight = Math.ceil(this.capacity / this.stateWidth);
    this.neighbourTextureWidth = 32;
    this.stateData = new Float32Array(this.capacity * 4);
    this.metaData = new Float32Array(this.capacity * 4);
    this.neighbourData = new Float32Array(this.capacity * 32);
    this.indices = new Float32Array(this.capacity);
    for (let i = 0; i < this.capacity; i++) this.indices[i] = i;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.indices, gl.STATIC_DRAW);
    const location = gl.getAttribLocation(this.program, 'aIndex');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.outputBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.capacity * 16, gl.DYNAMIC_COPY);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.feedback);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.outputBuffer);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindVertexArray(null);
    const empty = new Float32Array(this.stateWidth * this.stateHeight * 4);
    for (const [name, old] of [['stateTexture',this.stateTexture],['metaTexture',this.metaTexture],['neighbourTexture',this.neighbourTexture]]) if (old) gl.deleteTexture(old);
    this.stateTexture = texture(gl, this.stateWidth, this.stateHeight, empty);
    this.metaTexture = texture(gl, this.stateWidth, this.stateHeight, empty);
    this.neighbourTexture = texture(gl, 32, this.capacity, this.neighbourData);
  }

  apply(entities, options, spatial, isActive = entity => entity.state === 'active' || entity.state === 'bound') {
    const gl = this.gl;
    const started = performance.now();
    const particles = [];
    for (const entity of entities) {
      if (entity.parent || !isActive(entity)) continue;
      const p = entity.properties;
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) particles.push(entity);
    }
    const count = particles.length;
    this.lastEntities = particles;
    this.lastThermalPairs = null;
    if (count < 2) return 0;
    this.ensureCapacity(count);
    const state = this.stateData, meta = this.metaData, neighbours = this.neighbourData;
    const indexByEntity = new Map(particles.map((entity, index) => [entity, index]));
    const radius = Math.max(1, Number(options.forceRadius ?? options.radius) || 1);
    for (let i = 0; i < count; i++) {
      const entity = particles[i], p = entity.properties, k = i * 4;
      state[k] = p.x; state[k+1] = p.y; state[k+2] = Number(p.vx)||0; state[k+3] = Number(p.vy)||0;
      meta[k] = Number(p.charge)||0; meta[k+1] = Math.max(.001, Number(p.mass)||1);
      meta[k+2] = ['proton','neutron','isotope'].includes(entity.type) ? 1 : 0;
      const candidates = spatial.query(p.x, p.y, radius, []);
      const nearest = [];
      for (const candidate of candidates) {
        const j = indexByEntity.get(candidate);
        if (j === undefined || j === i) continue;
        const q = candidate.properties, dx = q.x-p.x, dy = q.y-p.y, d2 = dx*dx+dy*dy;
        if (d2 > radius*radius) continue;
        if (nearest.length < 32) nearest.push([d2,j]);
        else {
          let farthest = 0;
          for (let n=1;n<nearest.length;n++) if (nearest[n][0]>nearest[farthest][0]) farthest=n;
          if (d2 < nearest[farthest][0]) nearest[farthest]=[d2,j];
        }
      }
      nearest.sort((a,b)=>a[0]-b[0]);
      meta[k+3] = nearest.length;
      for (let n=0;n<nearest.length;n++) neighbours[i*32+n] = nearest[n][1];
      for (let n=nearest.length;n<32;n++) neighbours[i*32+n] = -1;
    }
    const stateUpload = new Float32Array(this.stateWidth*this.stateHeight*4);
    const metaUpload = new Float32Array(this.stateWidth*this.stateHeight*4);
    stateUpload.set(state.subarray(0,count*4)); metaUpload.set(meta.subarray(0,count*4));
    gl.bindTexture(gl.TEXTURE_2D,this.stateTexture);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.stateWidth,this.stateHeight,gl.RGBA,gl.FLOAT,stateUpload);
    gl.bindTexture(gl.TEXTURE_2D,this.metaTexture);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.stateWidth,this.stateHeight,gl.RGBA,gl.FLOAT,metaUpload);
    gl.bindTexture(gl.TEXTURE_2D,this.neighbourTexture);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,32,this.capacity,gl.RGBA,gl.FLOAT,this.packNeighbours());
    gl.useProgram(this.program);
    const set1i=(name,value)=>gl.uniform1i(this.locations[name],value);
    const set1f=(name,value)=>gl.uniform1f(this.locations[name],Number(value)||0);
    for (const [unit,tex,name] of [[0,this.stateTexture,'uState'],[1,this.metaTexture,'uMeta'],[2,this.neighbourTexture,'uNeighbours']]) {
      gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,tex); set1i(name,unit);
    }
    set1i('uStateWidth',this.stateWidth); set1i('uNeighbourWidth',32);
    set1f('uDt',options.dt); set1f('uForceRadius',radius); set1f('uStrength',options.strength);
    set1f('uSoftening',options.softening); set1f('uMaxAcceleration',options.maxAcceleration);
    set1f('uNuclearStrength',options.nuclearStrength); set1f('uNuclearRange',options.nuclearRange);
    set1f('uNuclearMaxForce',options.nuclearMaxForce);
    gl.bindVertexArray(this.vao);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,this.feedback);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS,0,count);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.outputBuffer);
    const output = new Float32Array(count*4);
    gl.getBufferSubData(gl.ARRAY_BUFFER,0,output);
    for(let i=0;i<count;i++){
      const p=particles[i].properties,k=i*4;
      p.x=output[k];p.y=output[k+1];p.vx=output[k+2];p.vy=output[k+3];
    }
    gl.bindVertexArray(null);
    this.dispatchCount++;
    this.lastDispatchMs=performance.now()-started;
    return count;
  }

  packNeighbours() {
    const packed = new Float32Array(this.capacity * 32);
    packed.set(this.neighbourData);
    return packed;
  }

  destroy() {
    const gl=this.gl;
    if(!gl)return;
    for(const value of [this.stateTexture,this.metaTexture,this.neighbourTexture]) if(value)gl.deleteTexture(value);
    for(const value of [this.program,this.vao,this.indexBuffer,this.outputBuffer,this.feedback]) if(value) {
      if(value===this.program)gl.deleteProgram(value);
      else if(value===this.vao)gl.deleteVertexArray(value);
      else if(value===this.feedback)gl.deleteTransformFeedback(value);
      else gl.deleteBuffer(value);
    }
  }
}
