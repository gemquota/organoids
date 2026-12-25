import test from 'node:test';
import assert from 'node:assert/strict';
import {WebGL2ParticleStatePass, STATE_FRAGMENT_SHADER} from '../src/emergence/webgl2-state-pass.js';

function fixture({compileOk = true, linkOk = true, contextLost = false} = {}) {
  let next = 0;
  const calls = {draws: 0, deletedShaders: 0, deletedPrograms: 0, deletedVaos: 0, uniforms: [], enabled: new Set([1, 2]), textures: new Map()};
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    TEXTURE0: 10, TEXTURE_2D: 11, TEXTURE_BINDING_2D: 12, ACTIVE_TEXTURE: 13,
    CURRENT_PROGRAM: 14, VERTEX_ARRAY_BINDING: 15, FRAMEBUFFER_BINDING: 16,
    VIEWPORT: 17, FRAMEBUFFER: 18, BLEND: 1, DEPTH_TEST: 2, SCISSOR_TEST: 3,
    TRIANGLES: 19, TEXTURE0_VALUE: 10,
    calls,
    createShader: type => ({type, id: ++next}),
    shaderSource: (shader, source) => { shader.source = source; },
    compileShader: shader => { shader.compiled = compileOk; },
    getShaderParameter: () => compileOk,
    getShaderInfoLog: () => 'shader compile failed',
    deleteShader: () => { calls.deletedShaders++; },
    createProgram: () => ({id: ++next}),
    attachShader() {},
    linkProgram: program => { program.linked = linkOk; },
    getProgramParameter: () => linkOk,
    getProgramInfoLog: () => 'program link failed',
    deleteProgram: () => { calls.deletedPrograms++; },
    createVertexArray: () => ({id: ++next}),
    deleteVertexArray: () => { calls.deletedVaos++; },
    getUniformLocation: (program, name) => ({name}),
    getParameter: key => {
      if (key === 12) return calls.textures.get(calls.activeUnit || 10) || null;
      if (key === 13) return calls.activeUnit || 10;
      if (key === 14) return calls.program || null;
      if (key === 15) return calls.vao || null;
      if (key === 16) return calls.framebuffer || null;
      if (key === 17) return [0, 0, 640, 480];
      return null;
    },
    activeTexture: unit => { calls.activeUnit = unit; },
    bindTexture: (target, texture) => calls.textures.set(calls.activeUnit || 10, texture),
    useProgram: program => { calls.program = program; },
    bindVertexArray: vao => { calls.vao = vao; },
    bindFramebuffer: (target, framebuffer) => { calls.framebuffer = framebuffer; },
    viewport: (...args) => { calls.viewport = args; },
    uniform1i: (location, value) => calls.uniforms.push([location.name, value]),
    uniform1f: (location, value) => calls.uniforms.push([location.name, value]),
    disable: capability => calls.enabled.delete(capability),
    enable: capability => calls.enabled.add(capability),
    isEnabled: capability => calls.enabled.has(capability),
    drawArrays: (...args) => { calls.draws++; calls.drawArgs = args; },
    isContextLost: () => contextLost
  };
  const state = {
    width: 16, height: 16, destroyed: false, readTexture: {id:'read'},
    writeBound: false, swaps: 0,
    getDiagnostics() { return {capacity: 256}; },
    bindWrite() { this.writeBound = true; return true; },
    swap() { if (!this.writeBound) return false; this.writeBound = false; this.swaps++; return true; }
  };
  return {gl, state, calls};
}

test('fragment shader is GLSL ES 3.00 and writes one state texel per fragment', () => {
  assert.match(STATE_FRAGMENT_SHADER, /^#version 300 es/);
  assert.match(STATE_FRAGMENT_SHADER, /texelFetch\(uState/);
  assert.match(STATE_FRAGMENT_SHADER, /outState = vec4\(position, velocity\)/);
  assert.match(STATE_FRAGMENT_SHADER, /uActiveCount/);
});

test('factory declines invalid state and capacity', () => {
  const {gl, state} = fixture();
  assert.equal(WebGL2ParticleStatePass.create(gl, null, 1), null);
  assert.equal(WebGL2ParticleStatePass.create(gl, state, 0), null);
  assert.equal(WebGL2ParticleStatePass.create(gl, state, 257), null);
});

test('shader compilation failure releases the failed shader and declines backend', () => {
  const {gl, state, calls} = fixture({compileOk:false});
  assert.equal(WebGL2ParticleStatePass.create(gl, state, 256), null);
  assert.equal(calls.deletedShaders, 1);
});

test('program link failure cleans up shaders and program', () => {
  const {gl, state, calls} = fixture({linkOk:false});
  assert.equal(WebGL2ParticleStatePass.create(gl, state, 256), null);
  assert.equal(calls.deletedShaders, 2);
  assert.equal(calls.deletedPrograms, 1);
});

test('successful pass dispatch draws a fullscreen triangle and swaps GPU state', () => {
  const {gl, state, calls} = fixture();
  const pass = WebGL2ParticleStatePass.create(gl, state, 256);
  assert.ok(pass);
  const ok = pass.dispatch({
    metaTexture:{id:'meta'}, neighbourTexture:{id:'neighbours'},
    neighbourCountTexture:{id:'counts'}, activeCount:20,
    options:{dt:0.1, strength:1, maxAcceleration:10}
  });
  assert.equal(ok, true);
  assert.equal(calls.draws, 1);
  assert.deepEqual(calls.drawArgs, [gl.TRIANGLES, 0, 3]);
  assert.equal(state.swaps, 1);
  assert.equal(pass.dispatchCount, 1);
  pass.destroy();
});

test('pass refuses empty, oversized and missing-texture dispatches', () => {
  const {gl, state, calls} = fixture();
  const pass = WebGL2ParticleStatePass.create(gl, state, 256);
  const args = {metaTexture:{}, neighbourTexture:{}, neighbourCountTexture:{}, activeCount:10};
  assert.equal(pass.dispatch({...args, activeCount:0}), false);
  assert.equal(pass.dispatch({...args, activeCount:257}), false);
  assert.equal(pass.dispatch({...args, neighbourTexture:null}), false);
  assert.equal(calls.draws, 0);
  pass.destroy();
});

test('pass declines dispatch while WebGL context is lost', () => {
  const {gl, state, calls} = fixture({contextLost:true});
  const pass = WebGL2ParticleStatePass.create(gl, state, 256);
  assert.equal(pass.dispatch({
    metaTexture:{}, neighbourTexture:{}, neighbourCountTexture:{}, activeCount:1
  }), false);
  assert.equal(calls.draws, 0);
  pass.destroy();
});

test('non-finite uniforms are sanitised before GPU submission', () => {
  const {gl, state, calls} = fixture();
  const pass = WebGL2ParticleStatePass.create(gl, state, 256);
  pass.dispatch({
    metaTexture:{}, neighbourTexture:{}, neighbourCountTexture:{}, activeCount:1,
    options:{dt:NaN, strength:Infinity, maxCorrection:0.5}
  });
  assert.ok(calls.uniforms.some(([name, value]) => name === 'uDt' && value === 0));
  assert.ok(calls.uniforms.some(([name, value]) => name === 'uStrength' && value === 0));
  pass.destroy();
});

test('caller framebuffer, viewport, textures, program and enable flags are restored', () => {
  const {gl, state, calls} = fixture();
  const original = {id:'caller-framebuffer'};
  calls.framebuffer = original;
  const pass = WebGL2ParticleStatePass.create(gl, state, 256);
  pass.dispatch({
    metaTexture:{}, neighbourTexture:{}, neighbourCountTexture:{}, activeCount:1
  });
  assert.equal(calls.framebuffer, original);
  assert.deepEqual(calls.viewport, [0, 0, 640, 480]);
  assert.equal(calls.enabled.has(gl.BLEND), true);
  assert.equal(calls.enabled.has(gl.DEPTH_TEST), true);
  assert.equal(calls.enabled.has(gl.SCISSOR_TEST), false);
  pass.destroy();
});

test('diagnostics identify fragment backend and guarantee zero readback', () => {
  const {gl, state} = fixture();
  const pass = WebGL2ParticleStatePass.create(gl, state, 256);
  const diagnostics = pass.getDiagnostics();
  assert.equal(diagnostics.backend, 'webgl2-fragment-state-pass');
  assert.equal(diagnostics.gpuReadbackBytes, 0);
  assert.equal(Object.isFrozen(diagnostics), true);
  pass.destroy();
});

test('destroy releases program and VAO once', () => {
  const {gl, state, calls} = fixture();
  const pass = WebGL2ParticleStatePass.create(gl, state, 256);
  pass.destroy();
  pass.destroy();
  assert.equal(calls.deletedPrograms, 1);
  assert.equal(calls.deletedVaos, 1);
  assert.equal(pass.getDiagnostics().destroyed, true);
});
