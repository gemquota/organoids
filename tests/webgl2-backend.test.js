import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WEBGL2_STATE_LAYOUT} from '../src/emergence/webgl2-backend.js';

test('WebGL2 simulation state is packed as one RGBA32F texel per entity', () => {
  assert.equal(WEBGL2_STATE_LAYOUT.format, 'RGBA32F');
  assert.equal(WEBGL2_STATE_LAYOUT.texelsPerEntity, 1);
  assert.deepEqual(WEBGL2_STATE_LAYOUT.channels, ['positionX','positionY','velocityX','velocityY']);
  assert.equal(WEBGL2_STATE_LAYOUT.readbackDuringStep, false);
});

test('WebGL2 simulation step ping-pongs state textures without CPU readback', async () => {
  const source = await readFile(new URL('../src/emergence/webgl2-backend.js', import.meta.url), 'utf8');
  assert.match(source, /this\.state = \[/);
  assert.match(source, /const next = 1 - this\.current/);
  assert.match(source, /gl\.drawArrays\(gl\.TRIANGLES, 0, 3\)/);
  assert.doesNotMatch(source, /readPixels|copyTexImage|bufferSubData/);
  assert.match(source, /EXT_color_buffer_float/);
});
