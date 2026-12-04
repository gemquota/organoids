import {WebGL2SpatialIndex} from './webgl2-spatial-index.js';
import {WebGL2NeighbourPhysics} from './webgl2-physics.js';
/**
 * WebGL2-resident simulation state.
 *
 * One texel per entity. RGBA32F state layout:
 *   R,G = world position; B,A = velocity.
 *
 * State is ping-ponged entirely on the GPU. No readback occurs in step().
 * This is the foundation for subsequent GPU spatial, force, chemistry and
 * field passes. It deliberately does not pretend that CPU biology is migrated.
 */
const VERTEX_SHADER = `#version 300 es
precision highp float;
const vec2 TRIANGLE[3] = vec2[3](
  vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0)
);
void main() {
  gl_Position = vec4(TRIANGLE[gl_VertexID], 0.0, 1.0);
}`;

const INTEGRATE_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_state;
uniform int u_count;
uniform ivec2 u_dimensions;
uniform float u_dt;
uniform float u_damping;
uniform vec2 u_worldSize;
uniform float u_restitution;
layout(location=0) out vec4 outState;
void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  int index = pixel.y * u_dimensions.x + pixel.x;
  if (index >= u_count) { outState = vec4(0.0); return; }
  vec4 s = texelFetch(u_state, pixel, 0);
  vec2 position = s.xy + s.zw * u_dt;
  vec2 velocity = s.zw * u_damping;
  if (position.x < 0.0) { position.x = 0.0; velocity.x = abs(velocity.x) * u_restitution; }
  if (position.y < 0.0) { position.y = 0.0; velocity.y = abs(velocity.y) * u_restitution; }
  if (position.x > u_worldSize.x) { position.x = u_worldSize.x; velocity.x = -abs(velocity.x) * u_restitution; }
  if (position.y > u_worldSize.y) { position.y = u_worldSize.y; velocity.y = -abs(velocity.y) * u_restitution; }
  outState = vec4(position, velocity);
}`;

function shader(gl, type, source) {
  const value = gl.createShader(type);
  gl.shaderSource(value, source);
  gl.compileShader(value);
  if (!gl.getShaderParameter(value, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(value) || 'unknown shader error';
    gl.deleteShader(value);
    throw new Error('WebGL2 shader compilation failed: ' + message);
  }
  return value;
}

function program(gl, vertexSource, fragmentSource) {
  const value = gl.createProgram();
  const vertex = shader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = shader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(value, vertex);
  gl.attachShader(value, fragment);
  gl.linkProgram(value);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(value, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(value) || 'unknown link error';
    gl.deleteProgram(value);
    throw new Error('WebGL2 program link failed: ' + message);
  }
  return value;
}

function makeTexture(gl, width, height, data = null) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, data);
  return texture;
}

export class WebGL2SimulationBackend {
  static supported(gl) {
    return !!gl && typeof gl.texStorage2D === 'function'
      && !!gl.getExtension('EXT_color_buffer_float');
  }

  constructor(gl, { count, width, height, positions, velocities, damping = 0.994, restitution = 0.8 }) {
    if (!WebGL2SimulationBackend.supported(gl)) {
      throw new Error('WebGL2 float render targets (EXT_color_buffer_float) are required');
    }
    if (!Number.isInteger(count) || count < 1) throw new RangeError('count must be a positive integer');
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) throw new RangeError('world dimensions must be finite positive numbers');
    if (!positions || !velocities || positions.length < count * 2 || velocities.length < count * 2) throw new RangeError('positions and velocities must contain two values per entity');
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const stateWidth = Math.ceil(Math.sqrt(count));
    const stateHeight = Math.ceil(count / stateWidth);
    if (stateWidth > maxTextureSize || stateHeight > maxTextureSize) throw new RangeError('simulation state exceeds WebGL2 texture capacity');
    this.gl = gl;
    this.count = count;
    this.width = stateWidth;
    this.height = stateHeight;
    this.worldWidth = width;
    this.worldHeight = height;
    this.damping = damping;
    this.restitution = restitution;
    this.current = 0;
    this.externalStateTexture = null;
    this.physicsPipeline = null;
    this.disposed = false;

    const initial = new Float32Array(this.width * this.height * 4);
    for (let i = 0; i < count; i++) {
      const p = i * 2, s = i * 4;
      initial[s] = positions[p];
      initial[s + 1] = positions[p + 1];
      initial[s + 2] = velocities[p];
      initial[s + 3] = velocities[p + 1];
    }

    this.state = [
      makeTexture(gl, this.width, this.height, initial),
      makeTexture(gl, this.width, this.height)
    ];
    this.framebuffer = gl.createFramebuffer();
    this.vao = gl.createVertexArray();
    this.integrateProgram = program(gl, VERTEX_SHADER, INTEGRATE_SHADER);
    this.uniforms = Object.fromEntries([
      'u_state', 'u_count', 'u_dimensions', 'u_dt', 'u_damping',
      'u_worldSize', 'u_restitution'
    ].map(name => [name, gl.getUniformLocation(this.integrateProgram, name)]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.state[1], 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      this.dispose();
      throw new Error('WebGL2 float framebuffer incomplete: 0x' + status.toString(16));
    }
  }

  step(dt) {
    if (this.disposed) throw new Error('backend has been disposed');
    const gl = this.gl;
    const next = 1 - this.current;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.state[next], 0);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.integrateProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.currentStateTexture);
    gl.uniform1i(this.uniforms.u_state, 0);
    gl.uniform1i(this.uniforms.u_count, this.count);
    gl.uniform2i(this.uniforms.u_dimensions, this.width, this.height);
    gl.uniform1f(this.uniforms.u_dt, Math.max(0, Math.min(0.05, Number(dt) || 0)));
    gl.uniform1f(this.uniforms.u_damping, this.damping);
    gl.uniform2f(this.uniforms.u_worldSize, this.worldWidth, this.worldHeight);
    gl.uniform1f(this.uniforms.u_restitution, this.restitution);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.current = next;
    this.externalStateTexture = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  createSpatialIndex(cellSize) {
    return new WebGL2SpatialIndex(this.gl, {
      count: this.count,
      stateWidth: this.width,
      stateHeight: this.height,
      worldWidth: this.worldWidth,
      worldHeight: this.worldHeight,
      cellSize
    });
  }

  get currentStateTexture() {
    return this.externalStateTexture || this.state[this.current];
  }

  buildSpatialIndex(index) {
    if (this.disposed) throw new Error('backend has been disposed');
    return index.build(this.currentStateTexture);
  }

  /** Run spatial ordering and neighbour physics entirely on the GPU. */
  stepPhysics(dt, index, options = {}) {
    if (this.disposed) throw new Error('backend has been disposed');
    if (!index) throw new TypeError('a WebGL2SpatialIndex is required');
    if (!this.physicsPipeline) {
      this.physicsPipeline = new WebGL2NeighbourPhysics(this.gl, {
        count: this.count, width: this.width, height: this.height,
        worldWidth: this.worldWidth, worldHeight: this.worldHeight,
        cellSize: index.cellSize, ...options
      });
    }
    const sorted = this.buildSpatialIndex(index);
    this.externalStateTexture = this.physicsPipeline.step(
      this.currentStateTexture, sorted, dt, index.width, index.height
    );
    return this.externalStateTexture;
  }

  bindStateTexture(unit = 0) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.currentStateTexture);
  }

  dispose() {
    if (this.disposed) return;
    const gl = this.gl;
    if (this.physicsPipeline) this.physicsPipeline.dispose();
    for (const texture of this.state || []) gl.deleteTexture(texture);
    if (this.framebuffer) gl.deleteFramebuffer(this.framebuffer);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.integrateProgram) gl.deleteProgram(this.integrateProgram);
    this.disposed = true;
  }
}

export const WEBGL2_STATE_LAYOUT = Object.freeze({
  channels: Object.freeze(['positionX', 'positionY', 'velocityX', 'velocityY']),
  format: 'RGBA32F',
  texelsPerEntity: 1,
  readbackDuringStep: false
});
