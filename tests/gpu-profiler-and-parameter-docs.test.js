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
    'gpuStageMs',
    'async function verifyInteractionForces(world)',
    'const interactionResponse=await verifyInteractionForces(world)',
    'atomic-condensation'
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

test('all 95 simulation controls have parameter-specific five-part documentation', () => {
  const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/ui/simulation-slider-drawer.js', import.meta.url), 'utf8');
  const ids = [...html.matchAll(/<input id="([^"]+)" type="range"/g)].map(match => match[1]);
  const documented = new Set([...source.matchAll(/^  ([A-Za-z0-9_]+):\[/gm)].map(match => match[1]));
  assert.equal(ids.length, 95);
  assert.equal(new Set(ids).size, 95);
  assert.deepEqual(ids.filter(id => !documented.has(id)), []);
});
