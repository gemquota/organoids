import test from 'node:test';
import assert from 'node:assert/strict';
import {WebGL2ResidentRuntime,MAX_PARTICLES,BROADPHASE,PHYSICS,DRAW_VERTEX} from '../src/emergence/webgl2-gpu-runtime.js';

test('resident backend is bounded for mobile texture memory',()=>{
 assert.equal(MAX_PARTICLES,6144);
 assert.equal(WebGL2ResidentRuntime.create(null),null);
});

test('GPU broadphase evaluates candidate pairs from GPU state and metadata',()=>{
 assert.match(BROADPHASE,/gl_FragCoord/);
 assert.match(BROADPHASE,/texelFetch\(uState/);
 assert.match(BROADPHASE,/texelFetch\(uMeta/);
 assert.match(BROADPHASE,/outPair/);
 assert.match(BROADPHASE,/uCollisionRadius/);
});

test('GPU physics consumes the broadphase mask without CPU neighbour lists',()=>{
 assert.match(PHYSICS,/texelFetch\(uPairs/);
 assert.match(PHYSICS,/for\(int j=0;j<6144;j\+\+\)/);
 assert.match(PHYSICS,/outState=vec4\(pos,vel\)/);
 assert.doesNotMatch(PHYSICS,/uNeighbours|uNeighbourCounts/);
});

test('GPU renderer fetches particle positions directly from state texture',()=>{
 assert.match(DRAW_VERTEX,/texelFetch\(uState/);
 assert.match(DRAW_VERTEX,/gl_VertexID/);
 assert.match(DRAW_VERTEX,/texelFetch\(uMeta/);
});
