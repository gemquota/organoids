import test from "node:test";
import assert from "node:assert/strict";
import {StellarEvolution} from "../src/emergence/stellar.js";
import {StellarExpansion} from "../src/emergence/stellar-expansion.js";

test("stellar expansion partitions the galaxy into measurable gas and metallicity regions",()=>{
  const sim=new StellarEvolution({count:120,seed:8});
  const snap=sim.expansion.snapshot();
  assert.equal(snap.regions,48);
  assert.ok(snap.regionSummary.every(r=>r.gasMass>=0&&r.metalMass>=0&&r.metallicity>=0));
  assert.equal(snap.audit.invalidPlanets,0);
});

test("star formation events create regional clusters with linked stellar ancestry",()=>{
  const sim=new StellarEvolution({count:0});
  const star={id:77,kind:"star",mass:30,initialMass:30,age:0,lifetime:100,x:300,y:400,vx:0,vy:0,composition:{H:20,He:10}};
  sim.stars.push(star);
  sim.events.push({type:"star-formation",id:77,mass:30,time:0});
  sim.expansion.step(.25);
  assert.equal(sim.expansion.clusters.length,1);
  assert.equal(sim.expansion.clusters[0].members[0],77);
  assert.equal(star.expansionClusterId,sim.expansion.clusters[0].id);
});

test("black-hole accretion consumes actual gas atoms without creating mass",()=>{
  const sim=new StellarEvolution({count:0});
  const hole={id:1,kind:"black-hole",mass:50,composition:{Fe:50},x:500,y:500,vx:0,vy:0};
  sim.stars.push(hole);
  sim.gas.push({id:2,kind:"atom",element:"H",mass:1,x:510,y:500,vx:0,vy:0});
  sim.nextId=3;
  const before=sim.totalMass;
  sim.expansion.step(.5);
  assert.equal(sim.gas.length,0);
  assert.equal(hole.mass,51);
  assert.equal(hole.composition.H,1);
  assert.equal(sim.totalMass,before);
});

test("young enriched stars form disks, planets and later prebiotic windows",()=>{
  const sim=new StellarEvolution({count:0,seed:22});
  sim.stars.push({id:9,kind:"star",mass:40,initialMass:40,age:1,lifetime:100,x:500,y:500,vx:0,vy:0,composition:{H:30,He:8,C:2},lineage:{formationMetallicity:.1}});
  for(let i=0;i<100;i++)sim.expansion.step(.25);
  const snap=sim.expansion.snapshot();
  assert.ok(snap.disks>=1);
  assert.ok(snap.planets>=1);
  assert.ok(snap.planetsByKind.ocean>=1);
  assert.ok(snap.prebioticWorlds>=1);
  assert.ok(snap.audit.invalidPlanets===0);
});

test("disk and planet formation conserve the simulation mass inventory",()=>{
  const sim=new StellarEvolution({count:0,seed:22});
  sim.stars.push({id:91,kind:"star",mass:40,initialMass:40,age:1,lifetime:100,x:500,y:500,vx:0,vy:0,composition:{H:30,He:8,C:2},lineage:{formationMetallicity:.1}});
  const before=sim.totalMass;
  for(let i=0;i<100;i++)sim.expansion.step(.25);
  assert.ok(sim.expansion.planets.length>0);
  assert.ok(Math.abs(sim.totalMass-before)<1e-8, `mass drift: ${sim.totalMass-before}`);
  assert.ok(sim.expansion.history.diskMassAllocated>0);
  assert.ok(sim.expansion.history.planetaryMassFormed>0);
});

test("compact mergers record a gravitational-wave energy proxy",()=>{
  const sim=new StellarEvolution({count:0});
  sim.events.push({type:"black-hole-merger",progenitorMass:100,time:0});
  sim.expansion.step(.25);
  const snap=sim.expansion.snapshot();
  assert.equal(snap.history.compactMergers,1);
  assert.ok(snap.gravitationalWaveEnergy>0);
  assert.equal(sim.expansion.events.at(-1).type,"gravitational-wave-transient");
});

test("expansion snapshots expose cumulative histories and finite planet state",()=>{
  const sim=new StellarEvolution({count:50,seed:3});
  const snap=sim.snapshot().expansion;
  assert.ok(snap);
  assert.ok(snap.regionSummary.length===48);
  assert.ok(snap.audit.regionUpdates>=1);
  assert.ok(snap.planetSummary.every(p=>Number.isFinite(p.temperature)&&p.mass>0));
});

test("primordial stellar disks do not manufacture solid planets without metals",()=>{
  const sim=new StellarEvolution({count:0,seed:4});
  sim.stars.push({id:41,kind:"star",mass:40,initialMass:40,age:1,lifetime:100,x:200,y:200,vx:0,vy:0,composition:{H:40},lineage:{formationMetallicity:0}});
  for(let i=0;i<80;i++)sim.expansion.step(.25);
  assert.equal(sim.expansion.snapshot().planets,0);
});

test("white-dwarf cooling exposes a bounded crystallisation fraction",()=>{
  const sim=new StellarEvolution({count:0});
  sim.stars.push({id:51,kind:"white-dwarf",mass:1,composition:{C:1},x:100,y:100,coolingAge:2500,coolingTime:5000});
  sim.expansion.step(.25);
  assert.equal(sim.stars[0].crystallizationFraction,.5);
});
