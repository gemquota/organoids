import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WebGL2ParticlePhysics, applyCpuCollisions} from '../src/emergence/webgl2-physics.js';

function createMockGL() {
  let nextId = 1;
  const calls = {textureImages: [], textureUploads: [], draws: 0, uniforms: []};
  const gl = {
    calls,
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    TEXTURE_2D: 5, TEXTURE_MIN_FILTER: 6, TEXTURE_MAG_FILTER: 7,
    TEXTURE_WRAP_S: 8, TEXTURE_WRAP_T: 9, NEAREST: 10, CLAMP_TO_EDGE: 11,
    RGBA32F: 12, RGBA: 13, R32F: 14, RED: 15, FLOAT: 16,
    ARRAY_BUFFER: 17, STATIC_DRAW: 18, DYNAMIC_COPY: 19,
    TRANSFORM_FEEDBACK: 20, TRANSFORM_FEEDBACK_BUFFER: 21,
    POINTS: 22, RASTERIZER_DISCARD: 23, TEXTURE0: 100,
    CURRENT_PROGRAM: 24, VERTEX_ARRAY_BINDING: 25, ARRAY_BUFFER_BINDING: 26,
    TRANSFORM_FEEDBACK_BINDING: 27, ACTIVE_TEXTURE: 28, TEXTURE_BINDING_2D: 29,
    createShader: () => ({id: nextId++}),
    shaderSource() {}, compileShader() {}, getShaderParameter: () => true,
    getShaderInfoLog: () => '', deleteShader() {},
    createProgram: () => ({id: nextId++}), attachShader() {}, transformFeedbackVaryings() {},
    linkProgram() {}, getProgramParameter: () => true, getProgramInfoLog: () => '',
    getUniformLocation: (_program, name) => name,
    createVertexArray: () => ({id: nextId++}), createBuffer: () => ({id: nextId++}),
    createTransformFeedback: () => ({id: nextId++}), createTexture: () => ({id: nextId++}),
    bindTexture() {}, texParameteri() {},
    texImage2D(...args) { calls.textureImages.push(args); },
    texSubImage2D(...args) { calls.textureUploads.push(args); },
    bindVertexArray() {}, bindBuffer() {}, bufferData() {}, getAttribLocation: () => 0,
    enableVertexAttribArray() {}, vertexAttribPointer() {}, bindTransformFeedback() {},
    bindBufferBase() {}, deleteTexture() {}, deleteProgram() {}, deleteVertexArray() {},
    deleteBuffer() {}, deleteTransformFeedback() {},
    getParameter(key) {
      if (key === this.ACTIVE_TEXTURE) return this.TEXTURE0;
      return null;
    },
    useProgram() {}, uniform1i() {}, uniform1f(location, value) { calls.uniforms.push([location, value]); }, activeTexture() {},
    enable() {}, disable() {}, isEnabled: () => false,
    beginTransformFeedback() {}, endTransformFeedback() {},
    drawArrays() { calls.draws++; },
    getBufferSubData(_target, _offset, target, targetOffset = 0, length = target.length) {
      const values = [10, 11, 12, 13, 20, 21, 22, 23];
      target.set(values.slice(0, length), targetOffset);
    }
  };
  return gl;
}

function makeEntity(id, type, x, charge) {
  return {
    id, type, state: 'active', parent: null,
    properties: {x, y: 0, vx: 0, vy: 0, charge, mass: 1}
  };
}

test('WebGL2 physics declines cleanly when transform feedback is unavailable', () => {
  assert.equal(WebGL2ParticlePhysics.create(null), null);
  assert.equal(WebGL2ParticlePhysics.create({}), null);
});

test('WebGL2 shader construction releases every partial resource on compile failure', () => {
  const gl = createMockGL();
  const deletedShaders = [];
  const deletedPrograms = [];
  let compiled = 0;
  gl.compileShader = () => { compiled++; };
  gl.getShaderParameter = () => compiled < 2;
  gl.getShaderInfoLog = () => 'intentional fragment compile failure';
  gl.deleteShader = shader => deletedShaders.push(shader);
  gl.deleteProgram = program => deletedPrograms.push(program);

  assert.equal(WebGL2ParticlePhysics.create(gl), null);
  assert.equal(deletedShaders.length, 2, 'both the successful vertex shader and failed fragment shader must be released');
  assert.equal(deletedPrograms.length, 1, 'the incomplete program must be released');
});

test('WebGL2 backend rejects devices without vertex texture fetch support', () => {
  const gl = createMockGL();
  gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS = 30;
  gl.getParameter = key => key === gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? 0 : null;
  assert.equal(WebGL2ParticlePhysics.create(gl), null);
});

test('WebGL2 context loss declines dispatch so the CPU backend can take over', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  gl.isContextLost = () => true;
  assert.equal(physics.apply([], {}, null), null);
  assert.equal(gl.calls.draws, 0);
  physics.destroy();
});

test('WebGL2 resource destruction is idempotent and clears owned handles', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  let deletedPrograms = 0;
  const deleteProgram = gl.deleteProgram;
  gl.deleteProgram = program => { deletedPrograms++; deleteProgram(program); };
  physics.destroy();
  physics.destroy();
  assert.equal(deletedPrograms, 1);
  assert.equal(physics.destroyed, true);
  assert.equal(physics.program, null);
  assert.equal(physics.stateTexture, null);
  assert.equal(physics.outputBuffer, null);
  assert.equal(physics.stateData.length, 0);
  assert.equal(physics.outputData.length, 0);
  assert.equal(physics.stateUploadView, null);
});

test('WebGL2 diagnostics expose backend ownership and device limits without mutable handles', () => {
  const gl = createMockGL();
  gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS = 30;
  gl.MAX_TEXTURE_SIZE = 31;
  gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS = 32;
  gl.getParameter = key => key === gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? 16
    : key === gl.MAX_TEXTURE_SIZE ? 4096
    : key === gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS ? 4
    : null;
  const physics = WebGL2ParticlePhysics.create(gl);
  const diagnostics = physics.getDiagnostics();
  assert.equal(diagnostics.backend, 'webgl2-transform-feedback');
  assert.equal(diagnostics.capabilities.vertexTextureUnits, 16);
  assert.equal(diagnostics.capabilities.maxTextureSize, 4096);
  assert.equal(diagnostics.capabilities.maxTransformFeedbackComponents, 4);
  assert.equal(diagnostics.destroyed, false);
  assert.equal(diagnostics.activeCount, 0);
  assert.equal(diagnostics.neighbourCount, 0);
  assert.equal(diagnostics.lastReadbackBytes, 0);
  assert.equal('program' in diagnostics, false, 'diagnostics must not expose mutable GL handles');
  physics.destroy();
});

test('WebGL2 backend requires all three vertex texture units used by the solver', () => {
  const gl = createMockGL();
  gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS = 30;
  gl.getParameter = key => key === gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? 2 : null;
  assert.equal(WebGL2ParticlePhysics.create(gl), null);
});

test('WebGL2 backend rejects insufficient transform-feedback output capacity', () => {
  const gl = createMockGL();
  gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS = 31;
  gl.getParameter = key => key === gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS ? 3 : null;
  assert.equal(WebGL2ParticlePhysics.create(gl), null);
});

test('WebGL2 backend rejects texture limits too small for the neighbour texture', () => {
  const gl = createMockGL();
  gl.MAX_TEXTURE_SIZE = 32;
  gl.getParameter = key => key === gl.MAX_TEXTURE_SIZE ? 16 : null;
  assert.equal(WebGL2ParticlePhysics.create(gl), null);
});

test('WebGL2 solver declines capacity beyond device texture limits before allocating', () => {
  const gl = createMockGL();
  gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS = 30;
  gl.MAX_TEXTURE_SIZE = 31;
  gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS = 32;
  gl.getParameter = key => key === gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? 8
    : key === gl.MAX_TEXTURE_SIZE ? 256
    : key === gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS ? 4
    : null;
  const physics = WebGL2ParticlePhysics.create(gl);
  const entities = Array.from({length: 300}, (_, i) => makeEntity(String(i).padStart(3, '0'), 'electron', i * 100, -1));
  const spatial = {rebuild(values) { this.values = values; }, query() { return this.values.slice(0, 1); }};
  const result = physics.apply(entities, {
    dt: 1, electrostaticRadius: 1, nuclearRadius: 1, strength: 1,
    softening: 2, maxAcceleration: 1, nuclearStrength: 0,
    nuclearRange: 4, nuclearMaxForce: 0
  }, spatial);
  assert.equal(result, null);
  assert.equal(physics.lastCapacityUnsupported, true);
  assert.equal(physics.capacity, 0);
  assert.equal(gl.calls.draws, 0);
  physics.destroy();
});

test('WebGL2 state texture dimensions respect the device texture-size limit', () => {
  const gl = createMockGL();
  gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS = 30;
  gl.MAX_TEXTURE_SIZE = 31;
  gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS = 32;
  gl.getParameter = key => key === gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? 8
    : key === gl.MAX_TEXTURE_SIZE ? 512
    : key === gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS ? 4
    : null;
  const physics = WebGL2ParticlePhysics.create(gl);
  const a = makeEntity('a', 'electron', 0, -1);
  const b = makeEntity('b', 'electron', 100, -1);
  const spatial = {rebuild(values) { this.values = values; }, query() { return this.values.slice(0, 1); }};
  physics.apply([a, b], {
    dt: 1, electrostaticRadius: 1, nuclearRadius: 1, strength: 1,
    softening: 2, maxAcceleration: 1, nuclearStrength: 0,
    nuclearRange: 4, nuclearMaxForce: 0
  }, spatial);
  assert.equal(physics.stateWidth, 256);
  assert.equal(physics.stateHeight, 1);
  physics.destroy();
});

test('WebGL2 uniforms replace non-finite values with finite shader inputs', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const entities = [makeEntity('a', 'proton', 0, 1), makeEntity('b', 'electron', 1, -1)];
  const spatial = {rebuild(values) { this.values = values; }, query() { return this.values; }};
  const result = physics.apply(entities, {
    dt: Infinity, electrostaticRadius: 10, nuclearRadius: 5, strength: NaN,
    softening: 2, maxAcceleration: Infinity, nuclearStrength: 0,
    nuclearRange: 4, nuclearMaxForce: 0
  }, spatial);
  assert.equal(result, 2);
  assert.ok(gl.calls.uniforms.every(([, value]) => Number.isFinite(value)));
  assert.equal(gl.calls.uniforms.find(([name]) => name === 'uDt')[1], 0);
  assert.equal(gl.calls.uniforms.find(([name]) => name === 'uStrength')[1], 0);
  physics.destroy();
});

test('WebGL2 declines to dispatch when its spatial index contract is unavailable', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const entities = [makeEntity('a', 'proton', 0, 1), makeEntity('b', 'electron', 1, -1)];
  const result = physics.apply(entities, {
    dt: 1, strength: 1, maxAcceleration: 1, nuclearStrength: 0,
    nuclearMaxForce: 0, collisionRadius: 0, candidateRadius: 0
  }, null);
  assert.equal(result, null);
  assert.equal(physics.lastBroadphaseUnavailable, true);
  assert.equal(gl.calls.draws, 0);
  physics.destroy();
});

test('WebGL2 skips broadphase and GPU dispatch when every interaction workload is disabled', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  let rebuilds = 0;
  const spatial = {rebuild() { rebuilds++; }, query() { throw new Error('must not query'); }};
  const entities = [makeEntity('a', 'electron', 0, -1), makeEntity('b', 'electron', 1, 1)];
  const result = physics.apply(entities, {
    dt: 1, strength: 0, maxAcceleration: 0, nuclearStrength: 0,
    nuclearMaxForce: 0, collisionRadius: 0, candidateRadius: 0
  }, spatial);
  assert.equal(result, 0);
  assert.equal(rebuilds, 0);
  assert.equal(gl.calls.draws, 0);
  assert.equal(gl.calls.textureUploads.length, 0);
  physics.destroy();
});

test('WebGL2 uploads only active texture slices and skips empty neighbour-index transfers', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const a = makeEntity('a', 'electron', 0, 0);
  const b = makeEntity('b', 'electron', 1000, 0);
  const spatial = {rebuild(values) { this.values = values; }, query() { return []; }};
  const options = {
    dt: 1, electrostaticRadius: 1, nuclearRadius: 1, strength: 1,
    softening: 2, maxAcceleration: 1, nuclearStrength: 0,
    nuclearRange: 4, nuclearMaxForce: 0
  };

  physics.apply([a, b], options, spatial);
  const firstUploads = gl.calls.textureUploads.slice();
  assert.equal(firstUploads.length, 3, 'state, neighbour counts and metadata upload; no neighbour-index texture is needed');
  assert.equal(firstUploads[0][8].length, 256 * 4, 'state upload is limited to active texture rows');
  assert.equal(firstUploads[1][8].length, 256 * 4, 'metadata upload is limited to active texture rows');
  assert.equal(firstUploads[2][8].length, 256, 'count upload is limited to active texture rows');
  assert.equal(physics.lastNeighbourIndexUploadBytes, 0);
  assert.equal(physics.getDiagnostics().lastUploadBytes, (256 * 4 + 256 * 4 + 256) * 4);

  physics.destroy();
});

test('WebGL2 dispatch uploads valid state and R32F neighbour textures, then synchronises results', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const a = makeEntity('a', 'proton', 0, 1);
  const b = makeEntity('b', 'electron', 4, -1);
  a.properties.heatCapacity = 1;
  b.properties.heatCapacity = 2;
  const entities = [a, b];
  const queryBuffers = [];
  const spatial = {
    rebuild(values) { this.values = values; },
    query(x, y, radius, out = []) {
      queryBuffers.push(out);
      out.length = 0;
      for (const entity of this.values) {
        if (Math.hypot(entity.properties.x - x, entity.properties.y - y) <= radius) out.push(entity);
      }
      return out;
    }
  };

  const result = physics.apply(entities, {
    dt: 1, electrostaticRadius: 20, nuclearRadius: 8, candidateRadius: 10, strength: 1,
    softening: 2, maxAcceleration: 0.08, nuclearStrength: 0.08,
    nuclearRange: 4, nuclearMaxForce: 0.04
  }, spatial);

  assert.equal(result, 2);
  assert.equal(physics.lastReadbackMs >= 0, true);
  assert.equal(physics.lastReadbackBytes, 2 * 4 * Float32Array.BYTES_PER_ELEMENT);
  assert.equal(physics.syncToEntities(2), 2);
  assert.deepEqual(physics.lastThermalPairs, [[0, 1]]);
  assert.equal(physics.lastEntities.length, 2);
  assert.equal(queryBuffers.length, 2);
  assert.equal(queryBuffers[0], queryBuffers[1], 'broadphase should reuse its candidate scratch array');
  assert.equal(gl.calls.draws, 1);
  assert.ok(physics.lastBroadphaseMs >= 0);
  assert.ok(physics.lastUploadMs >= 0);
  assert.ok(physics.lastGpuSubmitMs >= 0);
  assert.ok(physics.lastReadbackMs >= 0);
  assert.equal(a.properties.x, 10);
  assert.equal(a.properties.y, 11);
  assert.equal(a.properties.vx, 12);
  assert.equal(a.properties.vy, 13);
  assert.equal(b.properties.x, 20);
  assert.equal(gl.calls.textureImages.some(args => args[2] === gl.R32F && args[6] === gl.RED), true);
  assert.equal(gl.calls.textureUploads.length, 4);
  assert.deepEqual(gl.calls.textureUploads.map(args => args[5]), [1, 1, 2, 1], 'state, metadata, neighbours and counts should cover active rows only');
  assert.equal(physics.lastUploadRows, 1);
  assert.equal(physics.lastUploadBytes, (1 * 256 * 9 + 2 * 32) * Float32Array.BYTES_PER_ELEMENT);
  assert.ok(gl.calls.textureUploads.every(args => args[args.length - 1] instanceof Float32Array));
  physics.destroy();
});

test('WebGL2 uploads stable metadata only when membership or metadata changes', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const a = makeEntity('a', 'proton', 0, 1);
  const b = makeEntity('b', 'electron', 100, -1);
  const spatial = {rebuild(values) { this.values = values; }, query() { return this.values.slice(0, 1); }};
  const options = {
    dt: 1, electrostaticRadius: 1, nuclearRadius: 1, strength: 1,
    softening: 2, maxAcceleration: 1, nuclearStrength: 0,
    nuclearRange: 4, nuclearMaxForce: 0
  };

  physics.apply([a, b], options, spatial);
  assert.equal(gl.calls.textureUploads.length, 3, 'empty neighbour lists omit the unused neighbour-index texture');
  const firstBytes = physics.lastUploadBytes;

  physics.apply([a, b], options, spatial);
  assert.equal(gl.calls.textureUploads.length, 5, 'stable dispatch skips static metadata and empty neighbour-index textures');
  assert.ok(physics.lastUploadBytes < firstBytes, 'stable metadata reduces per-dispatch transfer bytes');

  b.properties.mass = 2;
  physics.apply([a, b], options, spatial);
  assert.equal(gl.calls.textureUploads.length, 8, 'metadata changes trigger a metadata refresh');
  physics.destroy();
});

test('WebGL2 solver reuses stable entity slots until active membership changes', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const a = makeEntity('a', 'proton', 0, 1);
  const b = makeEntity('b', 'electron', 4, -1);
  const c = makeEntity('c', 'neutron', 8, 0);
  const queryBuffers = [];
  const spatial = {
    rebuild(values) { this.values = values; },
    query(_x, _y, _radius, out = []) { queryBuffers.push(out); out.length = 0; out.push(...this.values); return out; }
  };
  const options = {
    dt: 1, electrostaticRadius: 20, nuclearRadius: 8, strength: 1,
    softening: 2, maxAcceleration: 0.08, nuclearStrength: 0.08,
    nuclearRange: 4, nuclearMaxForce: 0.04
  };

  physics.apply([b, a], options, spatial);
  const particleScratch = physics.particleScratch;
  const indexByEntity = physics.indexByEntity;
  const firstVersion = physics.membershipVersion;
  const candidateScratch = queryBuffers[0];
  assert.equal(physics.lastMembershipChanged, true);
  assert.equal(indexByEntity.get(a), 0);
  assert.equal(indexByEntity.get(b), 1);

  physics.apply([a, b], options, spatial);
  assert.equal(physics.particleScratch, particleScratch);
  assert.equal(physics.indexByEntity, indexByEntity);
  assert.equal(queryBuffers[queryBuffers.length - 1], candidateScratch, 'candidate scratch survives across dispatches');
  assert.equal(physics.membershipVersion, firstVersion);
  assert.equal(physics.lastMembershipChanged, false);

  physics.apply([a, b, c], options, spatial);
  assert.equal(physics.membershipVersion, firstVersion + 1);
  assert.equal(physics.lastMembershipChanged, true);
  assert.equal(indexByEntity.get(c), 2);
  physics.destroy();
});

test('WebGL2 resource accounting matches allocated CPU and GPU arrays', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const a = makeEntity('a', 'proton', 0, 1);
  const b = makeEntity('b', 'electron', 4, -1);
  const spatial = {rebuild(values) { this.values = values; }, query() { return this.values; }};
  physics.apply([a, b], {
    dt: 1, electrostaticRadius: 20, nuclearRadius: 8, strength: 1,
    softening: 2, maxAcceleration: 0.08, nuclearStrength: 0.08,
    nuclearRange: 4, nuclearMaxForce: 0.04
  }, spatial);
  assert.equal(physics.capacity, 256);
  assert.equal(physics.cpuArrayBytes, 256 * 196);
  assert.equal(physics.gpuResourceBytes, 256 * 184);
  assert.equal(physics.syncToEntities(999, [a, b]), 2);
  assert.equal(physics.syncToEntities(0, [a, b]), 0);
  assert.equal(physics.lastReadbackBytes, 0);
  physics.destroy();
  assert.equal(physics.cpuArrayBytes, 0);
  assert.equal(physics.gpuResourceBytes, 0);
});

test('WebGL2 solver declines dense neighbourhoods before dispatch so CPU can preserve all forces', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const entities = Array.from({length: 34}, (_, i) => makeEntity(String(i), 'proton', i * 0.01, 1));
  const spatial = {
    rebuild(values) { this.values = values; },
    query() { return this.values; }
  };
  const result = physics.apply(entities, {
    dt: 1, electrostaticRadius: 20, nuclearRadius: 8, strength: 1,
    softening: 2, maxAcceleration: 0.08, nuclearStrength: 0.08,
    nuclearRange: 4, nuclearMaxForce: 0.04
  }, spatial);
  assert.equal(result, null);
  assert.equal(physics.lastNeighbourOverflow, true);
  assert.equal(gl.calls.draws, 0);
  physics.destroy();
});

test('WebGL2 capacity growth reallocates bounded scratch and GPU resources', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const entities = Array.from({length: 300}, (_, i) => makeEntity(String(i).padStart(3, '0'), 'electron', i * 100, -1));
  const spatial = {rebuild(values) { this.values = values; }, query() { return this.values.slice(0, 1); }};
  physics.apply(entities, {
    dt: 1, electrostaticRadius: 1, nuclearRadius: 1, strength: 1,
    softening: 2, maxAcceleration: 0.08, nuclearStrength: 0,
    nuclearRange: 4, nuclearMaxForce: 0
  }, spatial);
  assert.equal(physics.capacity, 512);
  assert.equal(physics.stateWidth, 512);
  assert.equal(physics.stateHeight, 1);
  assert.equal(physics.cpuArrayBytes, 512 * 196);
  assert.equal(physics.gpuResourceBytes, 512 * 184);
  physics.destroy();
});

test('WebGL2 neighbour lists exclude pairs with no shared force interaction', () => {
  const gl = createMockGL();
  const physics = WebGL2ParticlePhysics.create(gl);
  const electron = makeEntity('a', 'electron', 0, -1);
  const neutron = makeEntity('b', 'neutron', 1, 0);
  const spatial = {
    rebuild(values) { this.values = values; },
    query() { return this.values; }
  };
  physics.apply([electron, neutron], {
    dt: 1, electrostaticRadius: 20, nuclearRadius: 8, strength: 1,
    softening: 2, maxAcceleration: 0.08, nuclearStrength: 0.08,
    nuclearRange: 4, nuclearMaxForce: 0.04
  }, spatial);
  const metadata = gl.calls.textureUploads[1].at(-1);
  assert.equal(metadata[3], 0);
  assert.equal(metadata[7], 0);
  physics.destroy();
});

test('CPU collision fallback resolves overlap with mass-weighted correction and restitution', () => {
  const a = makeEntity('a', 'electron', 0, -1);
  const b = makeEntity('b', 'neutron', 1, 0);
  a.properties.vx = 1;
  b.properties.vx = -1;
  const queryBuffers = [];
  const spatial = {
    rebuild(values) { this.values = values; },
    query(x, y, radius, out = []) {
      queryBuffers.push(out);
      out.length = 0;
      for (const entity of this.values) {
        if (Math.hypot(entity.properties.x - x, entity.properties.y - y) <= radius) out.push(entity);
      }
      return out;
    }
  };
  const pairs = applyCpuCollisions([a, b], {
    collisionRadius: 1, restitution: 0, maxCorrection: 1.25
  }, spatial);
  assert.equal(pairs, 1);
  assert.equal(queryBuffers.length, 2);
  assert.equal(queryBuffers[0], queryBuffers[1], 'CPU collision broadphase should reuse its candidate scratch array');
  assert.equal(a.properties.x, -0.5);
  assert.equal(b.properties.x, 1.5);
  assert.equal(a.properties.vx, 0);
  assert.equal(b.properties.vx, 0);
});

test('WebGL2 backend uses transform feedback and GLSL ES 3.00', () => {
  const source = readFileSync(new URL('../src/emergence/webgl2-physics.js', import.meta.url), 'utf8');
  assert.match(source, /#version 300 es/);
  assert.match(source, /createTransformFeedback/);
  assert.match(source, /transformFeedbackVaryings/);
  assert.match(source, /beginTransformFeedback/);
  assert.match(source, /getBufferSubData/);
  assert.match(source, /position \+= acceleration \* \(uDt \* uDt\)/);
  assert.match(source, /lastNeighbourOverflow = true;[\s\S]*?return null/);
  assert.match(source, /texelFetch\(uState/);
  assert.match(source, /uNeighbourCounts/);
  assert.match(source, /vertexTextureUnits < 4/);
  assert.match(source, /spatial\.query/);
  assert.doesNotMatch(source, /navigator\.gpu|createComputePipeline|typegpu|wgsl/i);
});

test('simulation passes independent electrostatic and nuclear radii to WebGL2', () => {
  const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');
  assert.match(html, /WebGL2ParticlePhysics\.create\(gl\)/);
  assert.match(html, /WebGL2 transform-feedback forces and collisions/);
  assert.match(html, /metrics[.]spatialMs/);
  assert.match(html, /metrics[.]interactionsMs/);
  assert.match(html, /metrics[.]constraintsMs/);
  assert.match(html, /metrics[.]integrationMs/);
  assert.match(html, /Runtime step breakdown/);
  assert.match(html, /applyCpuCollisions/);
  assert.match(html, /electrostaticRadius:distance\(params\.electrostaticRadius\)/);
  assert.match(html, /nuclearRadius:distance\(params\.nuclearAttractionRadius\)/);
  assert.match(html, /candidateRadius:Math\.max\(distance\(params\.thermalRadius\),distance\(18\)\)/);
  assert.doesNotMatch(html, /WebGpuElectrostatics|TypeGPU\/WebGPU/);
});

test('TypeGPU is no longer a runtime dependency', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies?.typegpu, undefined);
  assert.equal(lock.packages[''].dependencies?.typegpu, undefined);
  assert.equal(lock.packages['node_modules/typegpu'], undefined);
});
