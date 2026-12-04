const STATE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uState;
uniform sampler2D uMeta;
uniform sampler2D uNeighbours;
uniform sampler2D uNeighbourCounts;
uniform int uStateWidth;
uniform int uActiveCount;
uniform float uDt;
uniform float uElectrostaticRadius;
uniform float uNuclearRadius;
uniform float uStrength;
uniform float uSoftening;
uniform float uMaxAcceleration;
uniform float uNuclearStrength;
uniform float uNuclearRange;
uniform float uNuclearMaxForce;
uniform float uCollisionRadius;
uniform float uRestitution;
uniform float uMaxCorrection;
out vec4 outState;

ivec2 stateCoord(int i) {
  return ivec2(i % uStateWidth, i / uStateWidth);
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  int i = coord.y * uStateWidth + coord.x;
  if (i >= uActiveCount) {
    outState = vec4(0.0);
    return;
  }

  vec4 state = texelFetch(uState, coord, 0);
  vec4 meta = texelFetch(uMeta, coord, 0);
  vec2 position = state.xy;
  vec2 velocity = state.zw;
  vec2 acceleration = vec2(0.0);
  vec2 collisionPositionDelta = vec2(0.0);
  vec2 collisionVelocityDelta = vec2(0.0);
  int neighbourCount = int(texelFetch(uNeighbourCounts, coord, 0).r + 0.5);

  for (int n = 0; n < 32; n++) {
    if (n >= neighbourCount) break;
    int j = int(texelFetch(uNeighbours, ivec2(n, i), 0).r + 0.5);
    if (j < 0 || j >= uActiveCount || j == i) continue;
    ivec2 otherCoord = stateCoord(j);
    vec4 otherState = texelFetch(uState, otherCoord, 0);
    vec4 otherMeta = texelFetch(uMeta, otherCoord, 0);
    vec2 offset = otherState.xy - position;
    float d2 = dot(offset, offset);
    if (d2 < 1e-8) continue;
    float d = sqrt(d2);
    vec2 direction = offset / d;

    if (d <= uElectrostaticRadius && abs(meta.x) > 1e-8 && abs(otherMeta.x) > 1e-8) {
      float magnitude = uStrength * meta.x * otherMeta.x / (d2 + uSoftening * uSoftening);
      float force = sign(magnitude) * min(uMaxAcceleration * min(meta.y, otherMeta.y), abs(magnitude));
      acceleration -= direction * (force / max(0.001, meta.y));
    }
    if (d <= uNuclearRadius && meta.z > 0.5 && otherMeta.z > 0.5 && uNuclearStrength > 0.0) {
      float force = min(uNuclearMaxForce * min(meta.y, otherMeta.y),
        uNuclearStrength * exp(-d / max(0.001, uNuclearRange)));
      acceleration += direction * (force / max(0.001, meta.y));
    }
    float radiusA = uCollisionRadius * sqrt(max(0.01, meta.y));
    float radiusB = uCollisionRadius * sqrt(max(0.01, otherMeta.y));
    float targetDistance = radiusA + radiusB;
    if (uCollisionRadius > 0.0 && d2 < targetDistance * targetDistance) {
      float overlap = targetDistance - d;
      float inverseMassA = 1.0 / max(0.001, meta.y);
      float inverseMassB = 1.0 / max(0.001, otherMeta.y);
      float inverseMassSum = inverseMassA + inverseMassB;
      collisionPositionDelta -= direction * min(uMaxCorrection, overlap * inverseMassA / inverseMassSum);
      float normalVelocity = dot(otherState.zw - velocity, direction);
      if (normalVelocity < 0.0) {
        float impulse = (1.0 + uRestitution) * normalVelocity / inverseMassSum;
        collisionVelocityDelta += direction * impulse * inverseMassA;
      }
    }
  }

  float correctionLength = length(collisionPositionDelta);
  if (correctionLength > uMaxCorrection) collisionPositionDelta *= uMaxCorrection / correctionLength;
  velocity += acceleration * uDt + collisionVelocityDelta;
  // Preserve the existing runtime contract: the CPU has already advanced old velocity.
  position += acceleration * (uDt * uDt) + collisionPositionDelta;
  outState = vec4(position, velocity);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to allocate state-pass shader');
  try {
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || 'State-pass shader compilation failed');
    }
    return shader;
  } catch (error) {
    gl.deleteShader(shader);
    throw error;
  }
}

/**
 * Fullscreen fragment pass that computes one output state texel per particle.
 * The input and output textures are distinct ping-pong targets; no readback is
 * performed. Neighbour construction and metadata are supplied by the caller.
 */
export class WebGL2ParticleStatePass {
  static create(gl, state, capacity) {
    if (!gl || !state || state.destroyed || !Number.isInteger(capacity) || capacity < 1) return null;
    if (typeof gl.drawArrays !== 'function' || typeof gl.createVertexArray !== 'function') return null;
    const diagnostics = state.getDiagnostics();
    if (capacity > diagnostics.capacity) return null;
    try {
      return new WebGL2ParticleStatePass(gl, state, capacity);
    } catch {
      return null;
    }
  }

  constructor(gl, state, capacity) {
    this.gl = gl;
    this.state = state;
    this.capacity = capacity;
    this.destroyed = false;
    this.dispatchCount = 0;
    this.lastDispatchMs = 0;
    let vertex = null;
    let fragment = null;
    this.program = null;
    this.vao = null;
    try {
      vertex = compile(gl, gl.VERTEX_SHADER, `#version 300 es
      precision highp float;
      void main() {
        vec2 p = gl_VertexID == 0 ? vec2(-1.0, -1.0) :
                 (gl_VertexID == 1 ? vec2(3.0, -1.0) : vec2(-1.0, 3.0));
        gl_Position = vec4(p, 0.0, 1.0);
      }`);
      fragment = compile(gl, gl.FRAGMENT_SHADER, STATE_FRAGMENT_SHADER);
      this.program = gl.createProgram();
      if (!this.program) throw new Error('Unable to allocate state-pass program');
      gl.attachShader(this.program, vertex);
      gl.attachShader(this.program, fragment);
      gl.linkProgram(this.program);
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(this.program) || 'State-pass program link failed');
      }
      this.vao = gl.createVertexArray();
      if (!this.vao) throw new Error('Unable to allocate state-pass vertex array');
      this.locations = Object.fromEntries([
        'uState','uMeta','uNeighbours','uNeighbourCounts','uStateWidth','uActiveCount',
        'uDt','uElectrostaticRadius','uNuclearRadius','uStrength','uSoftening',
        'uMaxAcceleration','uNuclearStrength','uNuclearRange','uNuclearMaxForce',
        'uCollisionRadius','uRestitution','uMaxCorrection'
      ].map(name => [name, gl.getUniformLocation(this.program, name)]));
    } catch (error) {
      this.destroy();
      throw error;
    } finally {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
    }
  }

  dispatch({metaTexture, neighbourTexture, neighbourCountTexture, activeCount, options = {}}) {
    if (this.destroyed || this.state.destroyed || !metaTexture || !neighbourTexture ||
        !neighbourCountTexture || !Number.isInteger(activeCount) || activeCount < 1 ||
        activeCount > this.capacity) return false;
    const gl = this.gl;
    if (typeof gl.isContextLost === 'function' && gl.isContextLost()) return false;
    const width = this.state.width;
    const activeRows = Math.ceil(activeCount / width);
    const previousProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    const previousVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const previousFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const previousViewport = gl.getParameter(gl.VIEWPORT);
    const previousActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE);
    const previousTextures = [];
    const previousBlend = gl.isEnabled(gl.BLEND);
    const previousDepth = gl.isEnabled(gl.DEPTH_TEST);
    const previousScissor = gl.isEnabled(gl.SCISSOR_TEST);
    for (let unit = 0; unit < 4; unit++) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      previousTextures.push(gl.getParameter(gl.TEXTURE_BINDING_2D));
    }
    const started = performance.now();
    let committed = false;
    try {
      gl.useProgram(this.program);
      for (const [unit, texture, name] of [
        [0, this.state.readTexture, 'uState'],
        [1, metaTexture, 'uMeta'],
        [2, neighbourTexture, 'uNeighbours'],
        [3, neighbourCountTexture, 'uNeighbourCounts']
      ]) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(this.locations[name], unit);
      }
      const set1i = (name, value) => gl.uniform1i(this.locations[name], value);
      const set1f = (name, value) => {
        const n = Number(value);
        gl.uniform1f(this.locations[name], Number.isFinite(n) ? n : 0);
      };
      set1i('uStateWidth', width);
      set1i('uActiveCount', activeCount);
      for (const [name, value] of Object.entries({
        uDt: options.dt, uElectrostaticRadius: options.electrostaticRadius,
        uNuclearRadius: options.nuclearRadius, uStrength: options.strength,
        uSoftening: options.softening, uMaxAcceleration: options.maxAcceleration,
        uNuclearStrength: options.nuclearStrength, uNuclearRange: options.nuclearRange,
        uNuclearMaxForce: options.nuclearMaxForce, uCollisionRadius: options.collisionRadius,
        uRestitution: options.restitution, uMaxCorrection: options.maxCorrection
      })) set1f(name, value);
      if (!this.state.bindWrite()) return false;
      gl.viewport(0, 0, width, activeRows);
      gl.bindVertexArray(this.vao);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, previousFramebuffer);
      committed = this.state.swap();
      if (committed) {
        this.dispatchCount++;
        this.lastDispatchMs = performance.now() - started;
      }
      return committed;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, previousFramebuffer);
      gl.viewport(...previousViewport);
      for (let unit = 0; unit < 4; unit++) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, previousTextures[unit]);
      }
      if (previousBlend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
      if (previousDepth) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
      if (previousScissor) gl.enable(gl.SCISSOR_TEST); else gl.disable(gl.SCISSOR_TEST);
      gl.bindVertexArray(previousVao);
      gl.useProgram(previousProgram);
      gl.activeTexture(previousActiveTexture);
    }
  }

  getDiagnostics() {
    return Object.freeze({
      backend: 'webgl2-fragment-state-pass',
      capacity: this.capacity,
      dispatchCount: this.dispatchCount,
      lastDispatchMs: this.lastDispatchMs,
      gpuReadbackBytes: 0,
      destroyed: this.destroyed
    });
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.program) this.gl.deleteProgram(this.program);
    if (this.vao) this.gl.deleteVertexArray(this.vao);
    this.program = null;
    this.vao = null;
    this.locations = {};
  }
}

export {STATE_FRAGMENT_SHADER};
