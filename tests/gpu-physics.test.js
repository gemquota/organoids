import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WebGL2ParticlePhysics} from '../src/emergence/webgl2-physics.js';

test('WebGL2 physics declines cleanly when transform feedback is unavailable', () => {
  assert.equal(WebGL2ParticlePhysics.create(null), null);
  assert.equal(WebGL2ParticlePhysics.create({}), null);
});

test('WebGL2 backend uses transform feedback and GLSL ES 3.00', () => {
  const source = readFileSync(new URL('../src/emergence/webgl2-physics.js', import.meta.url), 'utf8');
  assert.match(source, /#version 300 es/);
  assert.match(source, /createTransformFeedback/);
  assert.match(source, /transformFeedbackVaryings/);
  assert.match(source, /beginTransformFeedback/);
  assert.match(source, /getBufferSubData/);\n  assert.match(source, /position \+= acceleration \* \(uDt \* uDt\)/);\n  assert.match(source, /lastNeighbourOverflow = true; return null/);
  assert.match(source, /texelFetch\(uState/);
  assert.match(source, /spatial\.query/);
  assert.doesNotMatch(source, /navigator\.gpu|createComputePipeline|typegpu|wgsl/i);
});

test('simulation selects the WebGL2 backend and reports its compute path accurately', () => {
  const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');
  assert.match(html, /WebGL2ParticlePhysics\.create\(gl\)/);
  assert.match(html, /WebGL2 transform-feedback particle physics/);
  assert.doesNotMatch(html, /WebGpuElectrostatics|TypeGPU\/WebGPU/);
});

test('TypeGPU is no longer a runtime dependency', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies?.typegpu, undefined);
  assert.equal(lock.packages[''].dependencies?.typegpu, undefined);
  assert.equal(lock.packages['node_modules/typegpu'], undefined);
});
