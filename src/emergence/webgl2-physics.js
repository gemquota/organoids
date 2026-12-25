const isNucleon = entity => entity.type === 'proton' || entity.type === 'neutron' || entity.type === 'isotope';

const VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp int;
in float aIndex;
uniform sampler2D uState;
uniform sampler2D uMeta;
uniform sampler2D uNeighbours;
uniform sampler2D uNeighbourCounts;
uniform int uStateWidth;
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
out vec4 vState;

ivec2 stateCoord(int i) {
  return ivec2(i % uStateWidth, i / uStateWidth);
}

void main() {
  int i = int(aIndex + 0.5);
  ivec2 coord = stateCoord(i);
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
    if (j < 0 || j == i) continue;

    vec4 otherState = texelFetch(uState, stateCoord(j), 0);
    vec4 otherMeta = texelFetch(uMeta, stateCoord(j), 0);
    vec2 offset = otherState.xy - position;
    float d2 = dot(offset, offset);
    if (d2 < 1e-8) continue;
    float d = sqrt(d2);
    vec2 direction = offset / d;

    if (d <= uElectrostaticRadius && abs(meta.x) > 1e-8 && abs(otherMeta.x) > 1e-8) {
      float product = meta.x * otherMeta.x;
      float magnitude = uStrength * product / (d2 + uSoftening * uSoftening);
      float force = sign(magnitude) * min(uMaxAcceleration * min(meta.y, otherMeta.y), abs(magnitude));
      acceleration -= direction * (force / max(0.001, meta.y));
    }

    if (d <= uNuclearRadius && meta.z > 0.5 && otherMeta.z > 0.5 && uNuclearStrength > 0.0) {
      float force = min(
        uNuclearMaxForce * min(meta.y, otherMeta.y),
        uNuclearStrength * exp(-d / max(0.001, uNuclearRange))
      );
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
      float shareA = inverseMassA / inverseMassSum;
      collisionPositionDelta -= direction * min(uMaxCorrection, overlap * shareA);
      vec2 relativeVelocity = otherState.zw - velocity;
      float normalVelocity = dot(relativeVelocity, direction);
      if (normalVelocity < 0.0) {
        float impulse = (1.0 + uRestitution) * normalVelocity / inverseMassSum;
        collisionVelocityDelta += direction * impulse * inverseMassA;
      }
    }
  }

  float correctionLength = length(collisionPositionDelta);
  if (correctionLength > uMaxCorrection) {
    collisionPositionDelta *= uMaxCorrection / correctionLength;
  }
  velocity += acceleration * uDt + collisionVelocityDelta;
  // runtime.step already advanced the old velocity; apply only the force delta.
  position += acceleration * (uDt * uDt) + collisionPositionDelta;
  vState = vec4(position, velocity);
  gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}`;

function compileShader(gl, type, source) {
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

function createTexture(gl, width, height, internalFormat, format, data) {
  const value = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, value);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, gl.FLOAT, data);
  return value;
}

function createTransformFeedbackProgram(gl) {
  const program = gl.createProgram();
  let vertex = null;
  let fragment = null;
  try {
    vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    fragment = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      '#version 300 es\\nprecision highp float; out vec4 colour; void main(){ colour=vec4(0.0); }'
    );
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.transformFeedbackVaryings(program, ['vState'], gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'WebGL2 program link failed');
    }
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
  }
}

export function applyCpuCollisions(entities, options = {}, spatial, isActive = entity => entity.state === 'active' || entity.state === 'bound') {
  const radius = Math.max(0, Number(options.collisionRadius) || 0);
  if (!radius || !spatial) return 0;
  const particles = [];
  for (const entity of entities) {
    if (entity.parent || !isActive(entity)) continue;
    const p = entity.properties;
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) particles.push(entity);
  }
  particles.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (particles.length < 2) return 0;

  let maxMass = 0.01;
  const snapshots = particles.map(entity => {
    const p = entity.properties;
    const mass = Math.max(0.001, Number(p.mass) || 1);
    maxMass = Math.max(maxMass, mass);
    return {x: p.x, y: p.y, vx: Number(p.vx) || 0, vy: Number(p.vy) || 0, mass};
  });
  spatial.rebuild(particles);
  const indexByEntity = new Map(particles.map((entity, index) => [entity, index]));
  const searchRadius = radius * 2 * Math.sqrt(maxMass);
  const positionDelta = new Float64Array(particles.length * 2);
  const velocityDelta = new Float64Array(particles.length * 2);
  const maxCorrection = Math.max(0.01, Number(options.maxCorrection) || 1.25);
  const restitution = Math.max(0, Math.min(1, Number(options.restitution) || 0));
  const candidateScratch = [];
  let pairs = 0;

  for (let i = 0; i < particles.length; i++) {
    const a = snapshots[i];
    for (const candidate of spatial.query(a.x, a.y, searchRadius, candidateScratch)) {
      const j = indexByEntity.get(candidate);
      if (j === undefined || j <= i) continue;
      const b = snapshots[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const distanceSquared = dx * dx + dy * dy;
      const target = radius * (Math.sqrt(Math.max(0.01, a.mass)) + Math.sqrt(Math.max(0.01, b.mass)));
      if (distanceSquared >= target * target) continue;
      const distance = Math.max(1e-6, Math.sqrt(distanceSquared));
      const nx = dx / distance, ny = dy / distance;
      const overlap = target - distance;
      const inverseA = 1 / a.mass, inverseB = 1 / b.mass, inverseSum = inverseA + inverseB;
      const shareA = inverseA / inverseSum, shareB = inverseB / inverseSum;
      const correctionA = Math.min(maxCorrection, overlap * shareA);
      const correctionB = Math.min(maxCorrection, overlap * shareB);
      positionDelta[i * 2] -= nx * correctionA;
      positionDelta[i * 2 + 1] -= ny * correctionA;
      positionDelta[j * 2] += nx * correctionB;
      positionDelta[j * 2 + 1] += ny * correctionB;

      const relativeX = b.vx - a.vx, relativeY = b.vy - a.vy;
      const normalVelocity = relativeX * nx + relativeY * ny;
      if (normalVelocity < 0) {
        const impulse = (1 + restitution) * normalVelocity / inverseSum;
        velocityDelta[i * 2] += nx * impulse * inverseA;
        velocityDelta[i * 2 + 1] += ny * impulse * inverseA;
        velocityDelta[j * 2] -= nx * impulse * inverseB;
        velocityDelta[j * 2 + 1] -= ny * impulse * inverseB;
      }
      pairs++;
    }
  }

  for (let i = 0; i < particles.length; i++) {
    const dx = positionDelta[i * 2], dy = positionDelta[i * 2 + 1];
    const length = Math.hypot(dx, dy);
    const scale = length > maxCorrection ? maxCorrection / length : 1;
    const p = particles[i].properties;
    p.x = snapshots[i].x + dx * scale;
    p.y = snapshots[i].y + dy * scale;
    p.vx = snapshots[i].vx + velocityDelta[i * 2];
    p.vy = snapshots[i].vy + velocityDelta[i * 2 + 1];
  }
  return pairs;
}

/**
 * WebGL2 transform-feedback force solver.
 * The CPU builds bounded neighbour lists; GLSL evaluates electrostatic and
 * nuclear forces and integrates the force delta. State is read back because
 * chemistry and lifecycle currently operate on mutable JavaScript entities.
 */
export class WebGL2ParticlePhysics {
  static create(gl) {
    if (!gl || typeof gl.createTransformFeedback !== 'function') return null;
    // This solver samples float textures in the vertex stage. WebGL2 guarantees
    // float texture sampling, but implementations may expose zero vertex units.
    if (typeof gl.getParameter === 'function' && gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS !== undefined) {
      const vertexTextureUnits = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS);
      if (Number.isFinite(vertexTextureUnits) && vertexTextureUnits < 4) return null;
    }
    if (typeof gl.getParameter === 'function' && gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS !== undefined) {
      const components = gl.getParameter(gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS);
      if (Number.isFinite(components) && components < 4) return null;
    }
    if (typeof gl.getParameter === 'function' && gl.MAX_TEXTURE_SIZE !== undefined) {
      const textureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      // Neighbour texture is 32 columns wide; smaller limits cannot represent it.
      if (Number.isFinite(textureSize) && textureSize < 32) return null;
    }
    try {
      return new WebGL2ParticlePhysics(gl);
    } catch (error) {
      console.warn('[Organoids] WebGL2 particle physics unavailable; using CPU', error);
      return null;
    }
  }

  constructor(gl) {
    this.gl = gl;
    this.destroyed = false;
    this.capacity = 0;
    this.capabilities = Object.freeze({
      vertexTextureUnits: gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS === undefined ? null : gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS),
      maxTextureSize: gl.MAX_TEXTURE_SIZE === undefined ? null : gl.getParameter(gl.MAX_TEXTURE_SIZE),
      maxTransformFeedbackComponents: gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS === undefined
        ? null
        : gl.getParameter(gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS)
    });
    this.program = createTransformFeedbackProgram(gl);

    this.locations = Object.fromEntries([
      'uState', 'uMeta', 'uNeighbours', 'uNeighbourCounts', 'uStateWidth', 'uDt',
      'uElectrostaticRadius', 'uNuclearRadius', 'uStrength', 'uSoftening',
      'uMaxAcceleration', 'uNuclearStrength', 'uNuclearRange', 'uNuclearMaxForce',
      'uCollisionRadius', 'uRestitution', 'uMaxCorrection'
    ].map(name => [name, gl.getUniformLocation(this.program, name)]));

    this.vao = gl.createVertexArray();
    this.indexBuffer = gl.createBuffer();
    this.outputBuffer = gl.createBuffer();
    this.feedback = gl.createTransformFeedback();
    this.stateTexture = null;
    this.metaTexture = null;
    this.neighbourTexture = null;
    this.neighbourCountTexture = null;
    this.stateData = new Float32Array(0);
    this.metaData = new Float32Array(0);
    this.neighbourData = new Float32Array(0);
    this.neighbourCountData = new Float32Array(0);
    this.metadataSignatureData = new Float32Array(0);
    this.stateUploadView = null;
    this.metaUploadView = null;
    this.neighbourUploadView = null;
    this.neighbourCountUploadView = null;
    this.indices = new Float32Array(0);
    this.outputData = new Float32Array(0);
    this.dispatchCount = 0;
    this.lastDispatchMs = 0;
    this.lastBroadphaseMs = 0;
    this.lastUploadMs = 0;
    this.lastGpuSubmitMs = 0;
    this.lastReadbackMs = 0;
    this.lastReadbackBytes = 0;
    this.lastUploadBytes = 0;
    this.lastUploadRows = 0;
    this.lastNeighbourOverflow = false;
    // Reuse entity/index storage across frames. Stable membership keeps each
    // entity in the same dense GPU slot until the active set changes.
    this.particleScratch = [];
    this.candidateScratch = [];
    this.indexByEntity = new Map();
    this.slotEntities = [];
    this.membershipVersion = 0;
    this.lastMembershipChanged = false;
    this.lastActiveCount = 0;
    this.lastNeighbourCount = 0;
  }

  ensureCapacity(count) {
    if (count <= this.capacity) return true;
    const gl = this.gl;
    const nextCapacity = Math.max(256, 2 ** Math.ceil(Math.log2(count)));
    const maxTextureSize = this.capabilities.maxTextureSize;
    if (Number.isFinite(maxTextureSize) &&
        (nextCapacity > maxTextureSize || Math.ceil(nextCapacity / Math.min(1024, maxTextureSize)) > maxTextureSize)) {
      return false;
    }
    this.capacity = nextCapacity;
    this.stateWidth = Math.min(1024, this.capabilities.maxTextureSize || 1024, this.capacity);
    this.stateHeight = Math.ceil(this.capacity / this.stateWidth);

    this.stateData = new Float32Array(this.capacity * 4);
    this.metaData = new Float32Array(this.capacity * 4);
    this.neighbourData = new Float32Array(this.capacity * 32);
    this.neighbourCountData = new Float32Array(this.capacity);
    this.metadataSignatureData = new Float32Array(this.capacity * 3);
    this.stateUploadView = null;
    this.metaUploadView = null;
    this.neighbourUploadView = null;
    this.neighbourCountUploadView = null;
    this.indices = new Float32Array(this.capacity);
    this.outputData = new Float32Array(this.capacity * 4);
    this.cpuArrayBytes = this.capacity * (4 + 4 + 32 + 1 + 3 + 1 + 4) * Float32Array.BYTES_PER_ELEMENT;
    this.gpuResourceBytes = this.capacity * (4 + 4 + 32 + 1 + 4 + 1) * Float32Array.BYTES_PER_ELEMENT;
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

    for (const old of [this.stateTexture, this.metaTexture, this.neighbourTexture, this.neighbourCountTexture]) {
      if (old) gl.deleteTexture(old);
    }
    const emptyState = new Float32Array(this.stateWidth * this.stateHeight * 4);
    const emptyNeighbours = new Float32Array(this.capacity * 32);
    this.stateTexture = createTexture(gl, this.stateWidth, this.stateHeight, gl.RGBA32F, gl.RGBA, emptyState);
    this.metaTexture = createTexture(gl, this.stateWidth, this.stateHeight, gl.RGBA32F, gl.RGBA, emptyState);
    this.neighbourTexture = createTexture(gl, 32, this.capacity, gl.R32F, gl.RED, emptyNeighbours);
    this.neighbourCountTexture = createTexture(gl, this.stateWidth, this.stateHeight, gl.R32F, gl.RED, new Float32Array(this.stateWidth * this.stateHeight));
    return true;
  }

  // Explicit CPU synchronisation boundary. Keeping this separate allows a future
  // fence/PBO-backed readback without changing the physics dispatch contract.
  syncToEntities(count = this.lastEntities.length, entities = this.lastEntities) {
    const gl = this.gl;
    const started = performance.now();
    const length = Math.max(0, Math.min(count, entities.length, this.capacity, this.outputData.length / 4));
    if (!length) {
      this.lastReadbackBytes = 0;
      this.lastReadbackMs = performance.now() - started;
      return 0;
    }
    this.lastReadbackBytes = length * 4 * Float32Array.BYTES_PER_ELEMENT;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.outputBuffer);
    gl.getBufferSubData(gl.ARRAY_BUFFER, 0, this.outputData, 0, length * 4);
    for (let i = 0; i < length; i++) {
      const p = entities[i].properties;
      const k = i * 4;
      p.x = this.outputData[k];
      p.y = this.outputData[k + 1];
      p.vx = this.outputData[k + 2];
      p.vy = this.outputData[k + 3];
    }
    this.lastReadbackMs = performance.now() - started;
    return length;
  }

  apply(entities, options, spatial, isActive = entity => entity.state === 'active' || entity.state === 'bound') {
    const gl = this.gl;
    // A lost context cannot safely execute GL calls. Returning null asks the
    // caller to run the existing CPU path for this frame.
    if (this.destroyed || (typeof gl.isContextLost === 'function' && gl.isContextLost())) return null;
    const started = performance.now();
    const electrostaticsEnabled = Number(options.strength) !== 0 && Number(options.maxAcceleration) > 0;
    const nuclearEnabled = Number(options.nuclearStrength) > 0 && Number(options.nuclearMaxForce) > 0;
    const collisionRadius = Math.max(0, Number(options.collisionRadius) || 0);
    const candidateRadius = Math.max(0, Number(options.candidateRadius) || 0);
    // No interaction workload means no broadphase, uploads, or transform-feedback
    // dispatch is necessary for this frame.
    if (!electrostaticsEnabled && !nuclearEnabled && collisionRadius === 0 && candidateRadius === 0) {
      this.lastActiveCount = 0;
      this.lastNeighbourCount = 0;
      this.lastBroadphaseMs = 0;
      this.lastUploadMs = 0;
      this.lastGpuSubmitMs = 0;
      this.lastReadbackMs = 0;
      this.lastReadbackBytes = 0;
      this.lastUploadBytes = 0;
      this.lastNeighbourIndexUploadBytes = 0;
      return 0;
    }
    const particles = this.particleScratch;
    particles.length = 0;

    for (const entity of entities) {
      if (entity.parent || !isActive(entity)) continue;
      const p = entity.properties;
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) particles.push(entity);
    }

    particles.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const count = particles.length;
    this.lastActiveCount = count;
    this.lastNeighbourCount = 0;
    let membershipChanged = particles.length !== this.slotEntities.length;
    if (!membershipChanged) {
      for (let i = 0; i < count; i++) {
        if (particles[i] !== this.slotEntities[i]) { membershipChanged = true; break; }
      }
    }
    if (membershipChanged) {
      this.slotEntities.length = count;
      for (let i = 0; i < count; i++) this.slotEntities[i] = particles[i];
      this.membershipVersion++;
    }
    this.lastMembershipChanged = membershipChanged;
    this.lastEntities = particles;
    if (!this.lastThermalPairs) this.lastThermalPairs = [];
    else this.lastThermalPairs.length = 0;
    this.lastThermalPairOverflow = false;
    this.lastNeighbourOverflow = false;
    if (count < 2) return 0;
    if (!this.ensureCapacity(count)) {
      this.lastCapacityUnsupported = true;
      return null;
    }
    this.lastCapacityUnsupported = false;

    if (!spatial || typeof spatial.rebuild !== 'function' || typeof spatial.query !== 'function') {
      this.lastBroadphaseUnavailable = true;
      return null;
    }
    this.lastBroadphaseUnavailable = false;
    const broadphaseStarted = performance.now();
    const state = this.stateData;
    const meta = this.metaData;
    const neighbours = this.neighbourData;
    const neighbourCounts = this.neighbourCountData;
    let metadataChanged = membershipChanged;
    let totalNeighbourCount = 0;
    spatial.rebuild(particles);
    const indexByEntity = this.indexByEntity;
    if (membershipChanged) {
      indexByEntity.clear();
      for (let i = 0; i < count; i++) indexByEntity.set(particles[i], i);
    }
    const electrostaticRadius = Math.max(0.001, Number(options.electrostaticRadius ?? options.forceRadius ?? options.radius) || 1);
    const nuclearRadius = Math.max(0.001, Number(options.nuclearRadius) || 0.001);
    let collisionSearchRadius = 0;
    if (collisionRadius > 0) {
      let maxMass = 0.01;
      for (const entity of particles) maxMass = Math.max(maxMass, Number(entity.properties.mass) || 1);
      collisionSearchRadius = collisionRadius * 2 * Math.sqrt(maxMass);
    }
    const searchRadius = Math.max(electrostaticRadius, nuclearRadius, collisionSearchRadius, candidateRadius);
    const candidateRadiusSquared = candidateRadius * candidateRadius;
    const thermalPairLimit = count * 8;
    // SpatialIndex.query accepts a caller-owned output array. Reuse one scratch
    // buffer across particles instead of allocating one candidate array per entity.
    const candidateScratch = this.candidateScratch;

    for (let i = 0; i < count; i++) {
      const entity = particles[i];
      const p = entity.properties;
      const k = i * 4;
      state[k] = p.x;
      state[k + 1] = p.y;
      state[k + 2] = Number(p.vx) || 0;
      state[k + 3] = Number(p.vy) || 0;
      const charge = Number(p.charge) || 0;
      const mass = Math.max(0.001, Number(p.mass) || 1);
      const nucleonFlag = entity.type === 'proton' || entity.type === 'neutron' || entity.type === 'isotope' ? 1 : 0;
      const signature = i * 3;
      if (membershipChanged || this.metadataSignatureData[signature] !== charge ||
          this.metadataSignatureData[signature + 1] !== mass || this.metadataSignatureData[signature + 2] !== nucleonFlag) {
        this.metadataSignatureData[signature] = charge;
        this.metadataSignatureData[signature + 1] = mass;
        this.metadataSignatureData[signature + 2] = nucleonFlag;
        meta[k] = charge;
        meta[k + 1] = mass;
        meta[k + 2] = nucleonFlag;
        meta[k + 3] = 0;
        metadataChanged = true;
      }

      const charged = electrostaticsEnabled && Math.abs(Number(p.charge) || 0) > 1e-9;
      const nucleon = nuclearEnabled && isNucleon(entity);
      const candidates = spatial.query(p.x, p.y, searchRadius, candidateScratch);
      let neighbourCount = 0;
      for (const candidate of candidates) {
        const j = indexByEntity.get(candidate);
        if (j === undefined || j === i) continue;
        const q = candidate.properties;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d2 = dx * dx + dy * dy;
        if (j > i && candidateRadius > 0 &&
            Number(p.heatCapacity) > 0 && Number(q.heatCapacity) > 0 &&
            d2 <= candidateRadiusSquared && !this.lastThermalPairOverflow) {
          if (this.lastThermalPairs.length < thermalPairLimit) this.lastThermalPairs.push([i, j]);
          else {
            this.lastThermalPairs = null;
            this.lastThermalPairOverflow = true;
          }
        }
        const chargedPair = charged && Math.abs(Number(q.charge) || 0) > 1e-9 && d2 <= electrostaticRadius * electrostaticRadius;
        const nuclearPair = nucleon && isNucleon(candidate) && d2 <= nuclearRadius * nuclearRadius;
        const collisionTarget = collisionRadius * (Math.sqrt(Math.max(0.01, Number(p.mass) || 1)) + Math.sqrt(Math.max(0.01, Number(q.mass) || 1)));
        const collisionPair = collisionRadius > 0 && d2 < collisionTarget * collisionTarget;
        if (!chargedPair && !nuclearPair && !collisionPair) continue;
        if (neighbourCount === 32) {
          this.lastNeighbourOverflow = true;
          this.lastThermalPairs = null;
          applyCpuCollisions(particles, options, spatial, () => true);
          return null;
        }
        neighbours[i * 32 + neighbourCount] = j;
        neighbourCount++;
      }
      neighbourCounts[i] = neighbourCount;
      totalNeighbourCount += neighbourCount;
    }
    this.lastNeighbourCount = totalNeighbourCount;
    this.lastBroadphaseMs = performance.now() - broadphaseStarted;

    const uploadStarted = performance.now();
    const activeRows = Math.ceil(count / this.stateWidth);
    const stateLength = activeRows * this.stateWidth * 4;
    const scalarLength = activeRows * this.stateWidth;
    const neighbourLength = count * 32;
    if (!this.stateUploadView || this.stateUploadView.length !== stateLength) this.stateUploadView = state.subarray(0, stateLength);
    if (metadataChanged && (!this.metaUploadView || this.metaUploadView.length !== stateLength)) this.metaUploadView = meta.subarray(0, stateLength);
    if (totalNeighbourCount > 0 && (!this.neighbourUploadView || this.neighbourUploadView.length !== neighbourLength)) this.neighbourUploadView = neighbours.subarray(0, neighbourLength);
    if (!this.neighbourCountUploadView || this.neighbourCountUploadView.length !== scalarLength) this.neighbourCountUploadView = neighbourCounts.subarray(0, scalarLength);
    this.lastUploadRows = activeRows;
    this.lastUploadBytes = (stateLength + scalarLength + (totalNeighbourCount > 0 ? neighbourLength : 0) + (metadataChanged ? stateLength : 0)) * Float32Array.BYTES_PER_ELEMENT;
    this.lastNeighbourIndexUploadBytes = totalNeighbourCount > 0 ? neighbourLength * Float32Array.BYTES_PER_ELEMENT : 0;
    const previousActiveTexture = gl.getParameter(gl.ACTIVE_TEXTURE);
    const uploadTextureBinding = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D, this.stateTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.stateWidth, activeRows, gl.RGBA, gl.FLOAT, this.stateUploadView);
    if (metadataChanged) {
      gl.bindTexture(gl.TEXTURE_2D, this.metaTexture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.stateWidth, activeRows, gl.RGBA, gl.FLOAT, this.metaUploadView);
    }
    if (totalNeighbourCount > 0) {
      gl.bindTexture(gl.TEXTURE_2D, this.neighbourTexture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, count, gl.RED, gl.FLOAT, this.neighbourUploadView);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.neighbourCountTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.stateWidth, activeRows, gl.RED, gl.FLOAT, this.neighbourCountUploadView);
    gl.bindTexture(gl.TEXTURE_2D, uploadTextureBinding);
    this.lastUploadMs = performance.now() - uploadStarted;

    const previousProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    const previousVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const previousArrayBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const previousTransformFeedback = gl.getParameter(gl.TRANSFORM_FEEDBACK_BINDING);
    const previousTextureBindings = [];
    for (let unit = 0; unit < 4; unit++) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      previousTextureBindings.push(gl.getParameter(gl.TEXTURE_BINDING_2D));
    }
    const previousRasterizerDiscard = gl.isEnabled(gl.RASTERIZER_DISCARD);

    try {
      gl.useProgram(this.program);
      const set1i = (name, value) => gl.uniform1i(this.locations[name], value);
      const set1f = (name, value) => {
        const numeric = Number(value);
        gl.uniform1f(this.locations[name], Number.isFinite(numeric) ? numeric : 0);
      };
      for (const [unit, texture, name] of [
        [0, this.stateTexture, 'uState'],
        [1, this.metaTexture, 'uMeta'],
        [2, this.neighbourTexture, 'uNeighbours'],
        [3, this.neighbourCountTexture, 'uNeighbourCounts']
      ]) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        set1i(name, unit);
      }
      set1i('uStateWidth', this.stateWidth);
      set1f('uDt', options.dt);
      set1f('uElectrostaticRadius', electrostaticRadius);
      set1f('uNuclearRadius', nuclearRadius);
      set1f('uStrength', options.strength);
      set1f('uSoftening', options.softening);
      set1f('uMaxAcceleration', options.maxAcceleration);
      set1f('uNuclearStrength', options.nuclearStrength);
      set1f('uNuclearRange', options.nuclearRange);
      set1f('uNuclearMaxForce', options.nuclearMaxForce);
      set1f('uCollisionRadius', collisionRadius);
      set1f('uRestitution', options.restitution);
      set1f('uMaxCorrection', options.maxCorrection);

      gl.bindVertexArray(this.vao);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.feedback);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);
      const submitStarted = performance.now();
      gl.drawArrays(gl.POINTS, 0, count);
      gl.endTransformFeedback();
      this.lastGpuSubmitMs = performance.now() - submitStarted;
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);

      this.syncToEntities(count, particles);
    } finally {
      if (previousRasterizerDiscard) gl.enable(gl.RASTERIZER_DISCARD);
      else gl.disable(gl.RASTERIZER_DISCARD);
      for (let unit = 0; unit < 4; unit++) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, previousTextureBindings[unit]);
      }
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, previousTransformFeedback);
      gl.bindVertexArray(previousVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, previousArrayBuffer);
      gl.useProgram(previousProgram);
      gl.activeTexture(previousActiveTexture);
    }

    this.dispatchCount++;
    this.lastDispatchMs = performance.now() - started;
    return count;
  }

  getDiagnostics() {
    return {
      backend: 'webgl2-transform-feedback',
      capacity: this.capacity,
      dispatchCount: this.dispatchCount,
      membershipVersion: this.membershipVersion,
      capabilities: this.capabilities,
      cpuArrayBytes: this.cpuArrayBytes || 0,
      gpuResourceBytes: this.gpuResourceBytes || 0,
      lastUploadBytes: this.lastUploadBytes || 0,
      lastNeighbourIndexUploadBytes: this.lastNeighbourIndexUploadBytes || 0,
      activeCount: this.lastActiveCount || 0,
      neighbourCount: this.lastNeighbourCount || 0,
      lastBroadphaseMs: this.lastBroadphaseMs || 0,
      lastUploadMs: this.lastUploadMs || 0,
      lastGpuSubmitMs: this.lastGpuSubmitMs || 0,
      lastReadbackMs: this.lastReadbackMs || 0,
      lastReadbackBytes: this.lastReadbackBytes || 0,
      destroyed: this.destroyed,
      contextLost: typeof this.gl.isContextLost === 'function' ? this.gl.isContextLost() : false
    };
  }

  destroy() {
    const gl = this.gl;
    if (!gl || this.destroyed) return;
    this.destroyed = true;
    for (const value of [this.stateTexture, this.metaTexture, this.neighbourTexture, this.neighbourCountTexture]) {
      if (value) gl.deleteTexture(value);
    }
    if (this.program) gl.deleteProgram(this.program);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.indexBuffer) gl.deleteBuffer(this.indexBuffer);
    if (this.outputBuffer) gl.deleteBuffer(this.outputBuffer);
    if (this.feedback) gl.deleteTransformFeedback(this.feedback);
    this.stateTexture = null;
    this.metaTexture = null;
    this.neighbourTexture = null;
    this.neighbourCountTexture = null;
    this.program = null;
    this.vao = null;
    this.indexBuffer = null;
    this.outputBuffer = null;
    this.feedback = null;
    this.lastEntities = [];
    this.capacity = 0;
    this.cpuArrayBytes = 0;
    this.gpuResourceBytes = 0;
    this.slotEntities.length = 0;
    this.particleScratch.length = 0;
    this.candidateScratch.length = 0;
    this.indexByEntity.clear();
    this.stateData = new Float32Array(0);
    this.metaData = new Float32Array(0);
    this.neighbourData = new Float32Array(0);
    this.neighbourCountData = new Float32Array(0);
    this.metadataSignatureData = new Float32Array(0);
    this.indices = new Float32Array(0);
    this.outputData = new Float32Array(0);
    this.stateUploadView = null;
    this.metaUploadView = null;
    this.neighbourUploadView = null;
    this.neighbourCountUploadView = null;
    this.lastActiveCount = 0;
    this.lastNeighbourCount = 0;
  }
}
