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
    'probeCapacity=32',
    'let syncFrame=8',
    'syncFrame++,8',
    'probe.syncEntities(entities,syncFrame++,8)',
    'probe.syncEntities(entities,syncFrame++,1)',
    'async function verifyInteractionForces(world,sortMode=\'merge\')',
    'const interactionResponse=await verifyInteractionForces(world,sortMode)',
    'atomic-condensation'
  ]) assert.ok(source.includes(token), 'profiler missing: ' + token);
  assert.equal(source.match(/probe\.syncEntities\(entities,syncFrame\+\+,8\)/g)?.length, 2, 'parity readback polling must advance its frame token');
  assert.doesNotMatch(source, /probe\.syncEntities\(entities,8,8\)/, 'constant frame tokens can throttle subsequent readbacks');
  const interaction=source.slice(source.indexOf('async function verifyInteractionForces'),source.indexOf('function summarize'));
  assert.equal(interaction.match(/probe\.syncEntities\(entities,syncFrame\+\+,1\)/g)?.length, 2, 'interaction probes must bypass the eight-frame interval between scenarios');
  assert.doesNotMatch(interaction, /probe\.syncEntities\(entities,syncFrame\+\+,8\)/, 'the shared eight-frame interval can suppress later scenarios');
  assert.match(source, /The test includes cohesion, atom-category condensation and short-range exclusion/);
});

test('device profilers expose the resident runtime capacity ceiling', () => {
  for (const path of ['../profiler.html', '../gpu-profiler.html']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /<option>6144<\/option>/, path + ' must expose the 6144-particle runtime ceiling');
  }
});

test('parameter information reports current configuration and never invents undocumented effects', () => {
  const source = readFileSync(new URL('../src/ui/simulation-slider-drawer.js', import.meta.url), 'utf8');
  assert.match(source, /CURRENT CONFIGURATION/);
  assert.match(source, /DOCUMENTATION: NEEDS VALIDATION/);
  assert.match(source, /Direction and magnitude of the effect are not yet documented/);
  assert.match(source, /const documented=d\.length===5/);
  assert.doesNotMatch(source, /probe\.syncEntities\(entities,8,8\)/, 'constant frame tokens can throttle subsequent readbacks');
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

test('all slider controls have a runtime parameter binding and all preset values fit their authored ranges', () => {
  const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/ui/simulation-slider-drawer.js', import.meta.url), 'utf8');
  const controls = new Map([...html.matchAll(/<input id="([^"]+)" type="range" min="([^"]+)" max="([^"]+)"/g)].map(match => [match[1], { min: Number(match[2]), max: Number(match[3]) }]));
  assert.match(source, /params\[input\.id\]=Number\(input\.value\)/);
  for (const id of controls.keys()) assert.ok(html.includes('id="' + id + '"'), 'missing authored control for ' + id);
  for (const preset of source.matchAll(/values:\{([^}]*)\}/g)) {
    for (const assignment of preset[1].split(',')) {
      if (!assignment.trim()) continue;
      const [id, raw] = assignment.split(':');
      const range = controls.get(id.trim());
      const value = Number(raw);
      assert.ok(range, 'preset references unknown parameter ' + id);
      assert.ok(Number.isFinite(value) && value >= range.min && value <= range.max, 'preset value outside range for ' + id);
    }
  }
});


test('runtime reports CPU submission timings separately from asynchronous GPU timings', async () => {
  const source = readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js', import.meta.url), 'utf8');
  assert.match(source, /cpuSubmissionTimings=\{spatialIndexBuild:/);
  assert.match(source, /_recordCpuSubmission\('spatialIndexBuild',buildStarted\)/);
  assert.match(source, /_recordCpuSubmission\('physicsDispatch',physicsStarted\)/);
  assert.match(source, /cpuSubmissionTimings:Object\.freeze/);
  assert.match(source, /gpuTimings:Object\.freeze/);
});


test('GPU profiler runs the six-size Adreno population scaling batch and exposes combined copy output', async () => {
  const source = readFileSync(new URL('../gpu-profiler.html', import.meta.url), 'utf8');
  assert.match(source, /async function runBatch\(\)/);
  assert.match(source, /const sizes=\[2048,4096,5600,6144,6790,8192\],sortModes=\['merge'\]/);
  assert.match(source, /\$\('sortMode'\)\.value='merge'/);
  assert.match(source, /for\(const count of sizes\)/);
  assert.match(source, /id="batch"/);
  assert.match(source, /id="copy"/);
  assert.match(source, /<textarea id="report" readonly/);
  assert.match(source, /navigator\.clipboard\.writeText\(value\)/);
  assert.match(source, /results:batchReports/);
  assert.match(source, /completed:batchReports\.length,stopped:stopRequested,failed/);\n  assert.match(source, /observedFps:/);\n  assert.match(source, /measuredFrames:Number\(\$\('frames'\)\.value\)/);
  assert.match(source, /\$\('count'\)\.value=originalCount/);
});


test('GPU spatial index builds compact per-cell ranges for resident physics', () => {
  const grid = readFileSync(new URL('../src/emergence/webgl2-spatial-grid.js', import.meta.url), 'utf8');
  const runtime = readFileSync(new URL('../src/emergence/webgl2-gpu-runtime.js', import.meta.url), 'utf8');
  assert.match(grid, /const RANGE_FRAGMENT =/);
  assert.match(grid, /outRange=vec4\(float\(start\),float\(lo\)/);
  assert.match(grid, /rangeDispatches\+\+/);
  assert.match(grid, /getCellRangesTexture\(\)/);
  assert.match(grid, /int first=int\(cellRange\.x\),last=int\(cellRange\.y\)/);
  assert.match(grid, /for\(int slot=first;slot<last;slot\+\+\)/);
  const physics = grid.slice(grid.indexOf('export function buildGridPhysicsShader'));
  assert.doesNotMatch(physics, /for\(int search=0;search<13;search\+\+\)/);
  assert.match(runtime, /\[3,this\.spatialIndex\.getCellRangesTexture\(\),'uCellRanges'\]/);
  assert.match(runtime, /concat\(\['uSorted','uCellRanges'/);
  assert.match(runtime, /for\(let unit=0;unit<4;unit\+\+\)/);
});


test('profiler correctness probes exercise the selected spatial sort mode',()=>{
 const source=readFileSync(new URL('../gpu-profiler.html',import.meta.url),'utf8');
 assert.match(source,/verifyParity\(world,options,sortMode='merge'\)/);
 assert.match(source,/verifyInteractionForces\(world,sortMode='merge'\)/);
 assert.match(source,/verifyParity\(world,options,sortMode\)/);
 assert.match(source,/verifyInteractionForces\(world,sortMode\)/);
 assert.equal((source.match(/spatialSortMode:sortMode/g)||[]).length,4);
});
