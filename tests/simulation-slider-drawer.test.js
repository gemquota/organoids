import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enhanceSimulationSliderDrawer } from '../src/ui/simulation-slider-drawer.js';

test('simulation slider drawer exports its reusable enhancement entry point', () => {
  assert.equal(typeof enhanceSimulationSliderDrawer, 'function');
});

test('accretion runtime mounts the drawer against live simulation parameters', () => {
  const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');
  assert.match(html, /import \{ enhanceSimulationSliderDrawer \} from ["']\.\/src\/ui\/simulation-slider-drawer\.js["']/);
  assert.match(html, /enhanceSimulationSliderDrawer\(\{root:settings,params/);
  for (const id of ['electrostaticStrength','thermalConductance','bondRadius','bondRate','reactionEnergy','moleculeRadius','nuclearRadius']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
});

test('drawer provides persistence, collapsible groups, range editing and reset scopes', () => {
  const source = readFileSync(new URL('../src/ui/simulation-slider-drawer.js', import.meta.url), 'utf8');
  for (const contract of ['localStorage', 'is-collapsed', 'pointerdown', 'Minimum value', 'Maximum value', 'data-slider-reset', 'group-reset']) {
    assert.ok(source.includes(contract), 'missing slider drawer contract: ' + contract);
  }
});
