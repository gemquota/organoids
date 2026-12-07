import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enhanceSimulationSliderDrawer } from '../src/ui/simulation-slider-drawer.js';

test('simulation slider drawer exports its reusable enhancement entry point', () => {
  assert.equal(typeof enhanceSimulationSliderDrawer, 'function');
});

test('accretion runtime mounts the drawer against live simulation parameters', () => {
  const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');
  assert.match(html, /<script type="module" src="\.\/src\/ui\/simulation-slider-drawer\.js"><\/script>/);
  assert.match(html, /globalThis\.enhanceSimulationSliderDrawer\(\{root:settings,params/);
  const controls = [...html.matchAll(/<input id="([^"]+)" type="range"/g)];
  assert.equal(controls.length, 95, 'all confirmed simulation sliders must remain present');
  assert.equal(new Set(controls.map(match => match[1])).size, controls.length, 'each parameter must appear exactly once');
});

test('drawer defines nine conceptual groups and behaviour presets', () => {
  const source = readFileSync(new URL('../src/ui/simulation-slider-drawer.js', import.meta.url), 'utf8');
  assert.equal((source.match(/\['(?:initial|physics|chemistry|compartments|cellular|evolution|development|fields|performance)'/g) || []).length, 9);
  for (const preset of ['Diffuse universe','Particle condensation','Nuclear formation','Atomic formation','Fusion experiments','Molecular chemistry','Protocell formation','Metabolic activity','Symbiotic emergence','Neural development','High-energy stress test','Low-energy survival test']) {
    assert.ok(source.includes(preset), 'missing behaviour preset: ' + preset);
  }
});

test('runtime refreshes adjustable interaction, field, solver and fusion parameters live', () => {\n  const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');\n  assert.match(html, /function refreshLiveParameters\\(\\)/);\n  for (const token of ['long-range-cohesion','atomic-condensation','short-range-exclusion','sim.fields.meta.get(\'heat\').diffusion','sim.fields.meta.get(\'morphogen\').decay','sim.constraintIterations','primordialFusionChannels\\[i\\].maxPerTick']) assert.ok(html.includes(token), 'missing live parameter refresh: ' + token);\n});\n\ntest('drawer provides persistent groups, explanations, accessible range editing and reset scopes', () => {
  const source = readFileSync(new URL('../src/ui/simulation-slider-drawer.js', import.meta.url), 'utf8');
  for (const contract of ['localStorage', 'is-collapsed', 'parameter-info-trigger', 'INTERACTIONS & SYNERGIES', 'data-range-apply', 'data-slider-reset-ranges', 'data-slider-reset', 'CPU_INTERACTION_ONLY', 'RESET_REQUIRED']) {
    assert.ok(source.includes(contract), 'missing slider drawer contract: ' + contract);
  }
});
