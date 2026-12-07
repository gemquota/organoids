import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('device profiler benchmarks the current resident force shader, including atom categories', () => {
  const source = readFileSync(new URL('../gpu-profiler.html', import.meta.url), 'utf8');
  for (const token of [
    'cohesionRadius:48',
    'cohesionStrength:.025',
    'atomicCondensationRadius:180',
    'atomicCondensationStrength:.02',
    'exclusionRadius:12',
    'exclusionStrength:.22',
    'meta[k+2]=i%9===0?2:i%3===0?1:0',
    'asynchronous state readback',
    'unmaskedRenderer',
    'gpuStageMs',\n    'async function verifyInteractionForces(world)',\n    'const interactionResponse=await verifyInteractionForces(world)',\n    'atomic-condensation'
  ]) assert.ok(source.includes(token), 'profiler missing: ' + token);
  assert.match(source, /The test includes cohesion, atom-category condensation and short-range exclusion/);
});

test('parameter information reports current configuration and never invents undocumented effects', () => {
  const source = readFileSync(new URL('../src/ui/simulation-slider-drawer.js', import.meta.url), 'utf8');
  assert.match(source, /CURRENT CONFIGURATION/);
  assert.match(source, /DOCUMENTATION: NEEDS VALIDATION/);
  assert.match(source, /Direction and magnitude of the effect are not yet documented/);
  assert.match(source, /const documented=d\.length===5/);
  assert.doesNotMatch(source, /This rule currently affects the CPU backend only\. Resident GPU migration is still pending/);
});
