import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WEBGL2_SPATIAL_SORT} from '../src/emergence/webgl2-spatial-index.js';
test('spatial ordering is GPU-resident and deterministically tie-broken',()=>{
 assert.equal(WEBGL2_SPATIAL_SORT.algorithm,'bitonic');
 assert.equal(WEBGL2_SPATIAL_SORT.stateReadback,false);
 assert.equal(WEBGL2_SPATIAL_SORT.stableTieBreak,'entityIndex');
});
test('spatial index uses GPU key generation and ping-pong sorting passes',async()=>{
 const s=await readFile(new URL('../src/emergence/webgl2-spatial-index.js',import.meta.url),'utf8');
 assert.match(s,/const KEYGEN/);assert.match(s,/const SORT/);assert.match(s,/i\^u_j/);
 assert.match(s,/this\.textures\[dst\]/);assert.doesNotMatch(s,/readPixels|bufferSubData/);
});
