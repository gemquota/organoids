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

test("planetary gravity perturbs interacting orbits while preserving finite states",()=>{
  const sim=new StellarEvolution({count:0,G:4000});
  const star={id:101,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0};
  sim.stars.push(star);
  const make=(id,mass,r)=>({id,starId:101,mass,kind:"rocky",orbitRadius:r,angle:0,orbitalX:r,orbitalY:0,orbitalVx:0,orbitalVy:Math.sqrt(sim.G*star.mass/r),orbitalSpeed:0,radius:2,temperature:1,atmosphereMass:.01,waterFraction:.1,metallicity:.1,age:0,chemistryStage:0,composition:{silicate:mass},habitability:0,impactCount:0});
  sim.expansion.planets.push(make(1,12,120),make(2,8,145));
  const initial=sim.expansion.planets.map(p=>p.orbitalVy);
  for(let i=0;i<80;i++)sim.expansion.step(.25);
  assert.ok(sim.expansion.history.planetaryEncounters>0);
  assert.ok(sim.expansion.planets.every(p=>[p.orbitalX,p.orbitalY,p.orbitalVx,p.orbitalVy,p.orbitRadius].every(Number.isFinite)));
  assert.ok(sim.expansion.planets.some((p,i)=>Math.abs(p.orbitalVy-initial[i])>1e-5));
});

test("planetary collision merges mass, composition and momentum without losing inventory",()=>{
  const sim=new StellarEvolution({count:0,G:4000});
  sim.stars.push({id:102,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
  const make=(id,mass,x,vx)=>({id,starId:102,mass,kind:"rocky",orbitRadius:100,angle:0,orbitalX:x,orbitalY:0,orbitalVx:vx,orbitalVy:0,orbitalSpeed:0,radius:5,temperature:1,atmosphereMass:mass*.01,waterFraction:.2,metallicity:.1,age:0,chemistryStage:0,composition:{silicate:mass*.6,metal:mass*.4},habitability:0,impactCount:0});
  sim.expansion.planets.push(make(1,2,97,1),make(2,3,103,-1));
  const before=sim.totalMass;
  sim.expansion.step(.001);
  assert.equal(sim.expansion.planets.length,1);
  const survivor=sim.expansion.planets[0];
  assert.ok(Math.abs(survivor.mass-5)<1e-8);
  assert.ok(Math.abs(survivor.orbitalVx-(-.2))<.03);
  assert.equal(survivor.composition.silicate,3);
  assert.equal(survivor.composition.metal,2);
  assert.ok(Math.abs(sim.totalMass-before)<1e-9);
  assert.equal(sim.expansion.history.planetaryMergers,1);
  assert.equal(sim.expansion.events.at(-1).type,"planetary-merger");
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

test("impact debris accretes into moons while conserving total mass",()=>{
 const sim=new StellarEvolution({count:0,G:4000});sim.stars.push({id:202,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const make=(id,mass,x,vx)=>({id,starId:202,mass,kind:"rocky",orbitRadius:100,angle:0,orbitalX:x,orbitalY:0,orbitalVx:vx,orbitalVy:0,orbitalSpeed:0,radius:5,temperature:1,atmosphereMass:0,waterFraction:.2,metallicity:.1,age:0,chemistryStage:0,composition:{silicate:mass},habitability:0,impactCount:0});
 sim.expansion.planets.push(make(11,5,97,2),make(12,5,103,-2));const before=sim.totalMass;sim.expansion.step(.001);
 assert.ok(sim.expansion.rings.some(r=>r.mass>0));for(let i=0;i<8;i++)sim.expansion.step(.25);
 assert.ok(sim.expansion.moons.length>0);assert.ok(Math.abs(sim.totalMass-before)<1e-8);
});
test("Roche disruption transfers moon mass into a ring reservoir",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:203,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 sim.expansion.planets.push({id:21,starId:203,mass:10,kind:"rocky",orbitRadius:100,orbitalX:100,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:2,temperature:1,atmosphereMass:0,waterFraction:.1,metallicity:.1,age:0,chemistryStage:0,composition:{silicate:10},habitability:0,impactCount:0});
 sim.expansion.moons.push({id:1,planetId:21,starId:203,mass:1,radius:1,orbitalX:2,orbitalY:0,orbitalVx:0,orbitalVy:0,age:0});const before=sim.totalMass;sim.expansion.step(.001);
 assert.equal(sim.expansion.moons.length,0);assert.ok(Math.abs(sim.totalMass-before)<1e-9);assert.ok(sim.expansion.rings.some(r=>r.mass===1));
});
test("near-commensurate planetary periods are recorded as resonance candidates",()=>{
 const sim=new StellarEvolution({count:0});sim.stars.push({id:204,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 sim.expansion.planets.push({id:31,starId:204,mass:1,orbitRadius:100,orbitalX:100,orbitalY:0,orbitalVx:0,orbitalVy:1,radius:1},{id:32,starId:204,mass:1,orbitRadius:100*Math.pow(2,2/3),orbitalX:159,orbitalY:0,orbitalVx:0,orbitalVy:.8,radius:1});
 sim.expansion._detectResonances();assert.equal(sim.expansion.history.resonancesDetected,1);
});

test("planetary climate, atmosphere escape and geology evolve without losing mass",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:301,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:41,starId:301,mass:10,kind:"ocean",orbitRadius:150,orbitalX:150,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,atmosphereMass:.08,waterFraction:.45,metallicity:.1,age:10,chemistryStage:0,composition:{silicate:5,volatile:5},habitability:0,impactCount:0,internalHeat:1,geologicalActivity:.8};
 sim.expansion.planets.push(p);const before=sim.totalMass;
 sim.expansion._evolvePlanetEnvironments(500);
 assert.ok(Number.isFinite(p.climateTemperature)&&p.climateTemperature>0);
 assert.ok(p.atmosphereMass>=0&&p.atmospherePressure>=0);
 assert.ok(p.geologicalActivity>=0&&p.geologicalActivity<=1);
 assert.ok(p.habitability>=0&&p.habitability<=1);
 assert.ok(Math.abs(sim.totalMass-before)<1e-8);
 assert.ok(sim.expansion.escapedAtmosphereMass>=0);
});
test("atmosphere escape is transferred into the explicit escaped reservoir",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:302,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:42,starId:302,mass:10,kind:"rocky",orbitRadius:30,orbitalX:30,orbitalY:0,radius:2,temperature:1,atmosphereMass:.5,waterFraction:.1,metallicity:.1,age:10,composition:{silicate:9.5,volatile:.5},habitability:0,impactCount:0,internalHeat:.1,geologicalActivity:.1};
 sim.expansion.planets.push(p);const before=sim.totalMass;sim.expansion._evolvePlanetEnvironments(1000);
 assert.ok(p.atmosphereMass<.5);assert.ok(sim.expansion.escapedAtmosphereMass>0);
 assert.ok(Math.abs(sim.totalMass-before)<1e-8);
});


test("planetary chemistry partitions atmospheric mass and evolves photochemistry and oceans",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:401,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:51,starId:401,mass:10,kind:"ocean",orbitRadius:150,orbitalX:150,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,climateTemperature:288,atmosphereMass:.08,waterFraction:.45,oceanMass:2,metallicity:.1,age:40,composition:{silicate:5,metal:3,volatile:2},habitability:0,internalHeat:1,geologicalActivity:.8,greenhouseGas:.3};
 sim.expansion.planets.push(p);const before=sim.totalMass;
 sim.expansion._evolvePlanetEnvironments(500);
 const species=Object.values(p.atmosphereComposition).reduce((a,b)=>a+b,0);
 assert.ok(species<=p.atmosphereMass+1e-9);assert.ok(p.atmosphereComposition.H2>=0);
 assert.ok(p.oceanChemistry.dissolvedMinerals>0);assert.ok(p.oceanChemistry.hydrothermalFlux>0);
 assert.ok(p.chemistryHistory.photolysis>=0);assert.ok(Number.isFinite(p.oceanChemistry.pH));
 assert.ok(Math.abs(sim.totalMass-before)<1e-8);
});
test("organic precursor synthesis consumes reactants and sterilisation can recover",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:402,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:52,starId:402,mass:10,kind:"ocean",orbitRadius:150,orbitalX:150,orbitalY:0,radius:3,temperature:1,climateTemperature:288,atmosphereMass:.5,waterFraction:.5,oceanMass:3,metallicity:.1,age:40,composition:{silicate:5,metal:3,volatile:2},habitability:0,internalHeat:1,geologicalActivity:.9,greenhouseGas:.3};
 sim.expansion.planets.push(p);sim.expansion._initializePlanetChemistry(p);
 p.atmosphereComposition.CH4=.2;p.atmosphereComposition.CO2=.2;p.oceanChemistry.nutrients=1;
 sim.expansion._evolvePlanetChemistry(p,1000,2);
 assert.ok(p.organicPrecursors>0);assert.ok(p.chemistryHistory.organicSynthesis>0);
 p.climateTemperature=800;sim.expansion._evolvePlanetChemistry(p,1,20);assert.equal(p.chemistrySterilised,true);
 p.climateTemperature=300;sim.expansion._evolvePlanetChemistry(p,1,1);assert.equal(p.chemistrySterilised,false);
 assert.equal(sim.expansion.history.chemistrySterilisations,1);assert.equal(sim.expansion.history.chemistryRecoveries,1);
});

test("stellar flares erode atmospheres and expose worlds to episodic photochemistry",()=>{
 const sim=new StellarEvolution({count:0,G:1});
 sim.stars.push({id:1,kind:"star",mass:40,age:10,lifetime:1000,x:0,y:0});
 const p={id:71,starId:1,mass:10,kind:"ocean",orbitRadius:150,orbitalX:150,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,climateTemperature:288,atmosphereMass:.5,waterFraction:.45,oceanMass:2,metallicity:.1,age:40,composition:{silicate:5,metal:3,volatile:2},habitability:0,internalHeat:1,geologicalActivity:.8,greenhouseGas:.3};
 sim.expansion.planets.push(p);sim.expansion.elapsed=1180;const before=p.atmosphereMass;
 sim.expansion._evolvePlanetEnvironments(1);
 assert.equal(p.stellarFlareExposure,1);
 assert.equal(sim.expansion.history.stellarFlareImpacts,1);
 assert.ok(p.atmosphereMass<before);
 assert.ok(sim.expansion.events.some(e=>e.type==="stellar-flare-impact"));
});
test("eccentric planetary orbits generate tidal heat and climate regimes transition explicitly",()=>{
 const sim=new StellarEvolution({count:0,G:1});
 sim.stars.push({id:2,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:72,starId:2,mass:10,kind:"rocky",orbitRadius:100,orbitalX:100,orbitalY:0,orbitalVx:.4,orbitalVy:0,radius:3,temperature:1,climateTemperature:288,atmosphereMass:.1,waterFraction:.1,oceanMass:0,metallicity:.1,age:40,composition:{silicate:8,metal:2},habitability:0,internalHeat:1,geologicalActivity:.4,greenhouseGas:.2,climateRegime:"global-ice"};
 sim.expansion.planets.push(p);const heat=p.internalHeat;
 sim.expansion._evolvePlanetEnvironments(10);
 assert.ok(p.internalHeat>heat);
 assert.ok(p.tidalHeatingEnergy>0);
 assert.equal(p.tidalHeatingActive,true);
 assert.ok(sim.expansion.history.tidalHeatingEvents>=1);
 assert.ok(["runaway-greenhouse","global-ice","desiccated","hot-arid","temperate","transitional"].includes(p.climateRegime));
 assert.ok(sim.expansion.events.some(e=>e.type==="tidal-heating-onset"));
 assert.ok(sim.expansion.events.some(e=>e.type==="climate-regime-transition"));
});


test("magnetic dynamos shield atmospheres during stellar flare events",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:81,kind:"star",mass:40,age:10,lifetime:1000,x:0,y:0});
 const p={id:81,starId:81,mass:10,kind:"rocky",orbitRadius:150,orbitalX:150,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,climateTemperature:288,atmosphereMass:.5,waterFraction:.1,oceanMass:0,metallicity:.1,age:40,composition:{silicate:8,metal:2},habitability:0,internalHeat:10,geologicalActivity:.4,greenhouseGas:.2,rotationPeriod:.1};
 sim.expansion.planets.push(p);sim.expansion.elapsed=1180;sim.expansion._evolvePlanetEnvironments(1);
 assert.ok(p.magneticMoment>.9);assert.ok(p.magnetosphereShielding>.65);
 assert.equal(sim.expansion.history.magnetosphereEvents,1);
 assert.ok(sim.expansion.events.some(e=>e.type==="magnetosphere-established"));
});
test("axial tilt produces orbital-phase seasonal forcing",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:82,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:82,starId:82,mass:10,kind:"rocky",orbitRadius:150,orbitalX:0,orbitalY:150,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,climateTemperature:288,atmosphereMass:.1,waterFraction:.1,oceanMass:0,metallicity:.1,age:40,composition:{silicate:8,metal:2},habitability:0,internalHeat:1,geologicalActivity:.4,greenhouseGas:.2,axialTilt:1.2};
 sim.expansion.planets.push(p);sim.expansion._evolvePlanetEnvironments(1);
 assert.ok(Math.abs(p.seasonalTemperatureOffset)>12);
 assert.ok(Number.isFinite(p.climateTemperature));
});
test("hydrological cycling transfers water between oceans and atmosphere",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:83,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:83,starId:83,mass:10,kind:"ocean",orbitRadius:150,orbitalX:150,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,climateTemperature:360,atmosphereMass:.2,waterFraction:.45,oceanMass:2,metallicity:.1,age:40,composition:{silicate:5,metal:3,volatile:2},habitability:0,internalHeat:1,geologicalActivity:.4,greenhouseGas:.2};
 sim.expansion.planets.push(p);sim.expansion._evolvePlanetEnvironments(100);
 assert.ok(sim.expansion.history.hydrologyTransfers>0);
 assert.ok(p.atmosphereComposition.H2O>=0&&p.oceanMass>=0);
 assert.ok(Number.isFinite(p.atmosphereMass));
});
test("carbon-silicate weathering draws atmospheric carbon into crustal reservoirs",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:84,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:84,starId:84,mass:10,kind:"ocean",orbitRadius:150,orbitalX:150,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,climateTemperature:320,atmosphereMass:.8,waterFraction:.45,oceanMass:2,metallicity:.1,age:40,composition:{silicate:5,metal:3,volatile:2},habitability:0,internalHeat:1,geologicalActivity:.4,greenhouseGas:.2};
 sim.expansion.planets.push(p);sim.expansion._initializePlanetChemistry(p);p.atmosphereComposition.CO2=.6;
 const crust=p.crustCarbon;sim.expansion._evolvePlanetEnvironments(100);
 assert.ok(p.crustCarbon>crust);assert.ok(sim.expansion.history.weatheringMass>0);
});
test("major impacts create atmospheric loss and chemistry shocks without mass injection",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:85,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:85,starId:85,mass:10,kind:"rocky",orbitRadius:150,orbitalX:150,orbitalY:0,orbitalVx:0,orbitalVy:0,radius:3,temperature:1,climateTemperature:288,atmosphereMass:.5,waterFraction:.1,oceanMass:0,metallicity:.1,age:40,composition:{silicate:8,metal:2},habitability:0,internalHeat:1,geologicalActivity:.4,greenhouseGas:.2,organicPrecursors:.1,lastMajorImpactCycle:0};
 sim.expansion.planets.push(p);sim.expansion.elapsed=2400;const before=sim.totalMass;sim.expansion._evolvePlanetEnvironments(1);
 assert.equal(sim.expansion.history.majorImpacts,1);assert.equal(p.chemistrySterilised,true);
 assert.ok(p.impactEnergy>0);assert.ok(sim.expansion.escapedAtmosphereMass>0);
 assert.ok(Math.abs(sim.totalMass-before)<1e-8);
});
test("tidal heating melts subsurface ice and triggers cryovolcanic events",()=>{
 const sim=new StellarEvolution({count:0,G:1});sim.stars.push({id:86,kind:"star",mass:40,age:100,lifetime:1000,x:0,y:0});
 const p={id:86,starId:86,mass:10,kind:"ice",orbitRadius:100,orbitalX:100,orbitalY:0,orbitalVx:.4,orbitalVy:0,radius:3,temperature:1,climateTemperature:260,atmosphereMass:.1,waterFraction:.2,oceanMass:.1,metallicity:.1,age:40,composition:{silicate:8,metal:2},habitability:0,internalHeat:1,geologicalActivity:.4,greenhouseGas:.2,iceReservoir:.5,tidalHeatingActive:true,tidalHeatingEnergy:10};
 sim.expansion.planets.push(p);sim.expansion._evolvePlanetEnvironments(1000);
 assert.ok(p.iceReservoir<.5);assert.ok(p.oceanMass>.1);assert.ok(sim.expansion.history.cryovolcanicEvents>0);
 assert.ok(sim.expansion.events.some(e=>e.type==="cryovolcanic-eruption"));
});
