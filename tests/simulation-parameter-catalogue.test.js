import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../accretion.html', import.meta.url), 'utf8');
const ids = [
  'electrostaticStrength','thermalConductance','cohesionRadius','cohesionStrength','atomicCondensationRadius','atomicCondensationStrength','exclusionRadius','exclusionStrength','electrostaticRadius','electrostaticSoftening','maxAcceleration','nuclearAttractionRadius','nuclearForceStrength','nuclearForceRange','nuclearMaxForce','collisionRadius','collisionRestitution','collisionMaxCorrection','thermalRadius','bondRadius','bondRate','reactionEnergy','moleculeRadius','nuclearRadius',
  'hadronRadius','atomRadius','fusionRadius','fusionProbability','maxFusionSpeed','maxAtomicNumber','atomizationDelay',
  'polymerEnergyCost','micelleRadius','membraneRadius','membranePermeability','protocellRadius',
  'uptakeRadius','uptakeAmount','metabolismAmount','metabolicEfficiency','growthAmount','reproductionInterval','reproductionCost',
  'minimumMetabolicEvents','symbiosisRadius','symbiosisRate','adhesionRadius','minimumCells','morphogenesisRadius',
  'neuralRadius','neuralConnections','learningRate','neuralEnergyCost','minFusionAtomicNumber','smallNucleusFraction','minMicelleLipids','maxMicelleLipids','minMembraneLipids','growthCost','maturityThreshold','reproductionShare','minimumEvolutionEnergy','velocityDamping','boundaryBounce','maintenanceEnergySource','maintenanceEnergyDrain','heatDiffusion','morphogenDiffusion','morphogenDecay','stimulusDiffusion','stimulusDecay','initialStimulusStrength','constraintIterations','spatialCellSize','fusionThroughput',
  'initialUpQuarks','initialDownQuarks','initialGluons','initialElectrons','initialMatterSpread','initialVelocity','initialQuarkEnergy','initialGluonEnergy','initialElectronEnergy','randomSeed',
  'spatialGridCols','spatialGridRows','physicsInterval','cellularInterval','evolutionInterval','developmentInterval','neuralInterval','assemblyInterval','statisticsInterval','maxFrameDelta'
];

test('all catalogue controls have unique ids and output readouts', () => {
  for (const id of ids) {
    assert.equal((html.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id + ' input must be unique');
    assert.match(html, new RegExp('id="' + id + 'Value"'), id + ' output is missing');
  }
});

test('all catalogue parameters are initialised and wired into live simulation calls', () => {
  const paramsMatch = html.match(/const params=\{([^}]+)\}/);
  assert.ok(paramsMatch, 'parameter object missing');
  assert.doesNotMatch(paramsMatch[1], /params\\./, 'defaults must not reference the params object during its own initialization');
  for (const id of ids) {
    assert.match(paramsMatch[1], new RegExp('(?:^|[,])' + id + ':'), id + ' default missing');
    assert.ok(html.includes('params.' + id), id + ' is not consumed by simulation code');
  }
});

test('atomic, molecular, cellular, evolutionary, developmental and neural stages are configurable', () => {
  for (const stage of ['assembleAtomicMatter','assembleMolecularMatter','advanceCellularProcesses','advanceEvolutionaryTransitions','advanceMulticellularProcesses','advanceNeuralProcesses']) {
    assert.ok(html.includes(stage), 'missing simulation stage ' + stage);
  }
});
