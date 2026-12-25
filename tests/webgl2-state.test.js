import test from 'node:test';
import assert from 'node:assert/strict';
import {WebGL2StatePingPong} from '../src/emergence/webgl2-state.js';

function mockGL({floatTargets = true, complete = true} = {}) {
  let next = 0;
  const calls = {textures: [], framebuffers: [], deletedTextures: 0, deletedFramebuffers: 0, clears: 0, binds: []};
  const gl = {
    TEXTURE_2D: 1, TEXTURE_MIN_FILTER: 2, TEXTURE_MAG_FILTER: 3, TEXTURE_WRAP_S: 4,
    TEXTURE_WRAP_T: 5, NEAREST: 6, CLAMP_TO_EDGE: 7, RGBA32F: 8, RGBA: 9, FLOAT: 10,
    FRAMEBUFFER: 11, COLOR_ATTACHMENT0: 12, FRAMEBUFFER_COMPLETE: 13, FRAMEBUFFER_BINDING: 14,
    COLOR: 15, MAX_TEXTURE_SIZE: 16, TEXTURE0: 100,
    calls,
    getExtension: name => name === 'EXT_color_buffer_float' && floatTargets ? {} : null,
    getParameter: key => key === 16 ? 2048 : null,
    createTexture: () => ({texture: ++next}),
    bindTexture: (...args) => calls.binds.push(['texture', ...args]),
    activeTexture: unit => { calls.activeTexture = unit; },
    texSubImage2D: (...args) => { calls.subUploads = (calls.subUploads || 0) + 1; },
    texParameteri() {},
    texImage2D: (...args) => calls.textures.push(args),
    createFramebuffer: () => ({framebuffer: ++next}),
    bindFramebuffer: (...args) => calls.binds.push(['framebuffer', ...args]),
    framebufferTexture2D() {},
    drawBuffers() {},
    checkFramebufferStatus: () => complete ? 13 : 0,
    viewport: (...args) => { calls.viewport = args; },
    clearBufferfv: () => { calls.clears++; },
    deleteTexture: () => { calls.deletedTextures++; },
    deleteFramebuffer: () => { calls.deletedFramebuffers++; }
  };
  return gl;
}

test('state ping-pong declines devices without float colour-buffer support', () => {
  assert.equal(WebGL2StatePingPong.create(mockGL({floatTargets: false}), 16, 16), null);
});

test('state ping-pong rejects invalid and over-limit dimensions before allocation', () => {
  const gl = mockGL();
  assert.equal(WebGL2StatePingPong.create(gl, 0, 16), null);
  assert.equal(WebGL2StatePingPong.create(gl, 16, 2049), null);
  assert.equal(gl.calls.textures.length, 0);
});

test('state ping-pong allocates two RGBA32F textures and matching framebuffers', () => {
  const gl = mockGL();
  const state = WebGL2StatePingPong.create(gl, 64, 32);
  assert.ok(state);
  assert.equal(gl.calls.textures.length, 2);
  assert.equal(state.capacity, 2048);
  assert.equal(state.readTexture, state.textures[0]);
  assert.equal(state.writeTexture, state.textures[1]);
  state.destroy();
});

test('state ping-pong rejects incomplete framebuffers and releases partial allocations', () => {
  const gl = mockGL({complete: false});
  assert.equal(WebGL2StatePingPong.create(gl, 8, 8), null);
  assert.ok(gl.calls.deletedTextures >= 1);
  assert.ok(gl.calls.deletedFramebuffers >= 1);
});

test('write target is distinct from the current read texture', () => {
  const gl = mockGL();
  const state = WebGL2StatePingPong.create(gl, 8, 8);
  assert.notEqual(state.readTexture, state.writeTexture);
  assert.equal(state.bindWrite(), true);
  assert.deepEqual(gl.calls.viewport, [0, 0, 8, 8]);
  assert.equal(state.writeFramebuffer, gl.calls.binds.filter(x => x[0] === 'framebuffer').at(-1)[2]);
  state.destroy();
});

test('swap promotes the completed write texture without copying state', () => {
  const state = WebGL2StatePingPong.create(mockGL(), 8, 8);
  const previousWrite = state.writeTexture;
  state.bindWrite();
  assert.equal(state.swap(), true);
  assert.equal(state.readTexture, previousWrite);
  assert.equal(state.passCount, 1);
  state.destroy();
});

test('clear resets both targets and returns ownership to texture zero', () => {
  const gl = mockGL();
  const state = WebGL2StatePingPong.create(gl, 8, 8);
  state.bindWrite();
  state.swap();
  const before = gl.calls.clears;
  state.clear([1, 2, 3, 4]);
  assert.equal(gl.calls.clears - before, 2);
  assert.equal(state.readIndex, 0);
  assert.equal(state.passCount, 0);
  state.destroy();
});

test('diagnostics report exact two-texture storage and are immutable', () => {
  const state = WebGL2StatePingPong.create(mockGL(), 10, 5);
  const diagnostics = state.getDiagnostics();
  assert.equal(diagnostics.backend, 'webgl2-rgba32f-ping-pong');
  assert.equal(diagnostics.bytes, 10 * 5 * 2 * 4 * 4);
  assert.equal(diagnostics.capacity, 50);
  assert.equal(Object.isFrozen(diagnostics), true);
  state.destroy();
});

test('destroy is idempotent and clears all owned GPU handles', () => {
  const gl = mockGL();
  const state = WebGL2StatePingPong.create(gl, 8, 8);
  state.destroy();
  state.destroy();
  assert.equal(gl.calls.deletedTextures, 2);
  assert.equal(gl.calls.deletedFramebuffers, 2);
  assert.equal(state.readTexture, null);
  assert.equal(state.writeFramebuffer, null);
  assert.equal(state.getDiagnostics().destroyed, true);
  assert.equal(state.bindWrite(), false);
  assert.equal(state.swap(), false);
});

test('failed construction never advertises a usable ping-pong backend', () => {
  const gl = mockGL({complete: false});
  const state = WebGL2StatePingPong.create(gl, 32, 32);
  assert.equal(state, null);
});

test('initial CPU state is uploaded once to both GPU ping-pong targets', () => {
  const gl = mockGL();
  const state = WebGL2StatePingPong.create(gl, 4, 4);
  const initial = new Float32Array(4 * 4 * 4);
  assert.equal(state.uploadInitialState(initial), true);
  assert.equal(gl.calls.subUploads, 2);
  assert.equal(state.passCount, 0);
  assert.equal(state.readIndex, 0);
  assert.equal(state.uploadInitialState(new Float32Array(4)), false);
  state.destroy();
});

test('read binding selects only the current source texture', () => {
  const gl = mockGL();
  const state = WebGL2StatePingPong.create(gl, 4, 4);
  assert.equal(state.bindRead(2), true);
  assert.equal(gl.calls.activeTexture, gl.TEXTURE0 + 2);
  assert.equal(gl.calls.binds.filter(call => call[0] === 'texture').at(-1)[2], state.readTexture);
  state.destroy();
});

test('a ping-pong pass cannot commit before a write target is bound', () => {
  const state = WebGL2StatePingPong.create(mockGL(), 4, 4);
  assert.equal(state.swap(), false);
  assert.equal(state.passCount, 0);
  state.bindWrite();
  assert.equal(state.swap(), true);
  assert.equal(state.passCount, 1);
  state.destroy();
});
