import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WEBGL2_STATE_RENDERER} from '../src/emergence/webgl2-state-renderer.js';

test('state renderer consumes the GPU state texture directly',()=>{
 assert.equal(WEBGL2_STATE_RENDERER.vertexSource,'state-texture-texelFetch');
 assert.equal(WEBGL2_STATE_RENDERER.cpuParticlePacking,false);
 assert.equal(WEBGL2_STATE_RENDERER.perFrameStateUpload,false);
 assert.equal(WEBGL2_STATE_RENDERER.stateReadback,false);
});
test('state renderer has no CPU vertex buffer or readback path',async()=>{
 const source=await readFile(new URL('../src/emergence/webgl2-state-renderer.js',import.meta.url),'utf8');
 assert.match(source,/texelFetch\(u_state,p,0\)/);
 assert.match(source,/gl\.drawArrays\(g\.POINTS,0,this\.count\)/);
 assert.doesNotMatch(source,/gl\\.(?:readPixels|bufferSubData|createBuffer)\\s*\\(|bufferSubData|createBuffer/);
});
