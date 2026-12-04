import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WEBGL2_NEIGHBOUR_PHYSICS} from '../src/emergence/webgl2-physics.js';

test('WebGL2 neighbour physics keeps state on GPU',()=>{
 assert.equal(WEBGL2_NEIGHBOUR_PHYSICS.stateReadback,false);
 assert.equal(WEBGL2_NEIGHBOUR_PHYSICS.neighbourCells,9);
 assert.deepEqual(WEBGL2_NEIGHBOUR_PHYSICS.forces,['bounded-cell-attraction','softened-repulsion','circle-collision']);
});

test('physics queries sorted cell ranges and writes a GPU state target',async()=>{
 const source=await readFile(new URL('../src/emergence/webgl2-physics.js',import.meta.url),'utf8');
 assert.match(source,/int lowerBound\(float key\)/);
 assert.match(source,/u_maxPerCell/);
 assert.match(source,/gl\.drawArrays\(g\.TRIANGLES,0,3\)/);
 assert.doesNotMatch(source,/readPixels|bufferSubData/);
});

test('simulation backend rebuilds spatial index from its current GPU state',async()=>{
 const source=await readFile(new URL('../src/emergence/webgl2-backend.js',import.meta.url),'utf8');
 assert.match(source,/stepPhysics\(dt, index/);
 assert.match(source,/this\.currentStateTexture, sorted, dt/);
 assert.match(source,/externalStateTexture/);
});
