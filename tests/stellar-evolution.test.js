import test from "node:test";
import assert from "node:assert/strict";
import {StellarEvolution,STELLAR_ELEMENTS} from "../src/emergence/stellar.js";

test("startup is atom-resolved hydrogen and helium gas with no earlier particles",()=>{
  const sim=new StellarEvolution({count:500,seed:7});
  assert.equal(sim.gas.length,500);
  assert.equal(sim.width,20000);
  assert.equal(sim.height,14000);
  assert.equal(sim.stars.length,0);
  assert.equal(sim.snapshot().protostars,0);
  assert.equal(sim.snapshot().clouds,0);
  assert.ok(sim.gas.every(a=>a.kind==="atom"&&(a.element==="H"||a.element==="He"||a.element==="Li")));
  const helium=sim.gas.filter(a=>a.element==="He").length;
  assert.ok(helium>20&&helium<80);
  assert.equal(sim.gas.filter(a=>a.element==="Li").length,1);
});

test("Barnes-Hut gravity accelerates two atoms toward one another",()=>{
  const sim=new StellarEvolution({count:0,width:20000,height:14000,G:20,softening:1});
  const a={id:1,kind:"atom",element:"H",mass:1,x:9000,y:7000,vx:0,vy:0};
  const b={id:2,kind:"atom",element:"H",mass:1,x:11000,y:7000,vx:0,vy:0};
  sim.gas=[a,b];sim.step(.25);
  assert.ok(a.vx>0);
  assert.ok(b.vx<0);
  assert.ok(a.x>9000&&b.x<11000);
});

test("dense gas waits through cloud collapse before forming a protostar",()=>{
  const sim=new StellarEvolution({count:0,G:.01});
  assert.equal(sim.collapseThresholdScale,2,"the default collapse threshold is doubled");
  sim.gas=Array.from({length:96},(_,i)=>({id:i+1,kind:"atom",element:i%5===0?"He":"H",mass:i%5===0?4:1,x:500+Math.cos(i*Math.PI/24)*5,y:350+Math.sin(i*Math.PI/12)*5,vx:0,vy:0}));
  sim.nextId=97;
  const before=sim.totalMass;
  sim._updateClouds(1);
  assert.equal(sim.clouds.length,0,"clouds must remain hidden during the persistence window");
  for(let i=0;i<3;i++)sim._updateClouds(1);
  assert.equal(sim.clouds.length,1,"a sustained dense cloud becomes visible");
  sim._formStars(1);
  assert.equal(sim.formedProtostars,0,"a dense cloud must not instantly become a star");
  for(let i=0;i<12;i++)sim._formStars(1);
  assert.equal(sim.formedProtostars,1);
  assert.ok(["protostar","star"].includes(sim.stars[0].kind),"core must progress through protostar formation, with ignition only after sufficient accretion");
  assert.ok(Math.abs(sim.totalMass+sim.fusionEnergy-before)<1e-9,"matter plus fusion energy should be conserved across explosive burning");
});

test("stellar fusion progresses from hydrogen to helium and records released energy",()=>{
  const sim=new StellarEvolution({count:0});
  const star={id:1,kind:"star",mass:100,initialMass:100,age:0,lifetime:100,composition:{H:100},x:500,y:350,vx:0,vy:0};
  star.kind="star";sim.stars=[star];
  const before=sim.totalMass;
  sim._evolveStars(10);
  assert.ok(star.composition.H<100);
  assert.ok(star.composition.He>0);
  assert.ok(sim.fusionEnergy>0);
  assert.ok(Math.abs(sim.totalMass+sim.fusionEnergy-before)<1e-9);
});

test("supernova ejects heavier atoms into the gas and leaves a remnant",()=>{
  const sim=new StellarEvolution({count:0});
  const star={id:1,kind:"star",mass:640,initialMass:640,age:99,lifetime:100,composition:{H:80,He:80,C:48,O:64,Ne:40,Mg:48,Si:56,Fe:224},x:500,y:350,vx:0,vy:0,fate:{type:"supernova"}};
  sim.stars=[star];const before=sim.totalMass;
  sim._supernova(star);
  assert.equal(sim.supernovae,1);
  assert.equal(star.kind,"neutron-star");
  assert.ok(sim.gas.some(a=>a.element==="C"));
  assert.ok(sim.gas.some(a=>a.element==="O"));
  assert.ok(sim.gas.some(a=>a.element==="Fe"));
  assert.ok(Math.abs(sim.totalMass+sim.fusionEnergy-before)<1,"mass plus fusion energy should be conserved within rounding");
});

test("seeded gas forms stars and returns fusion products within two simulated minutes",()=>{
  const sim=new StellarEvolution({count:640,seed:20261215,G:180,width:1000,height:700,collapseThresholdScale:1});
  const initialMass=sim.totalMass;for(let t=0;t<120;t++)sim.step(1);
  assert.ok(sim.formedProtostars>0,"gravity should first condense gas into protostars");
  assert.ok(sim.formedStars>0,"continued accretion should eventually ignite stars");
  assert.ok(sim.supernovae>0,"at least one short-lived star should reach supernova: "+JSON.stringify({formed:sim.formedStars,stars:sim.stars.map(x=>({kind:x.kind,mass:x.mass,initialMass:x.initialMass,age:x.age,lifetime:x.lifetime,fate:x.fate?.type})),events:sim.events.map(x=>x.type)}));
  assert.ok(sim.events.some(e=>e.type==="supernova"&&Object.keys(e.elements).some(k=>["C","O","Ne","Mg","Si","Fe"].includes(k))),"supernovae should eject synthesised heavy elements");
  assert.ok(Math.abs(sim.totalMass+sim.fusionEnergy-sim.inflowMass-initialMass)<5,JSON.stringify({totalMass:sim.totalMass,fusionEnergy:sim.fusionEnergy,inflowMass:sim.inflowMass,initialMass}));
});

test("primordial hydrogen and helium reservoirs replenish to their original gas counts",()=>{
  const sim=new StellarEvolution({count:200,seed:19,heliumFraction:.2});
  const target={...sim.initialGasTargets};
  sim.gas=sim.gas.filter((a,i)=>i%3===0);
  sim._replenishPrimordialGas();
  assert.equal(sim.counts.H,target.H);
  assert.equal(sim.counts.He,target.He);
  assert.ok(sim.inflowAtoms>0);
  assert.ok(sim.inflowMass>0);
});
test("stellar element catalogue extends through heavy nucleosynthesis products",()=>{
  for(const element of ["N","Na","Al","S","Ca","Ti","Cr","Mn","Co","Ni","Cu","Zn","Sr","Ba","Au","Pb","U"])assert.ok(STELLAR_ELEMENTS[element],element+" should exist in the element catalogue");
});
test("terminal stellar fates create visible remnant entity classes",()=>{
  const sim=new StellarEvolution({count:0});
  for(const [i,fate,expected] of [[1,"white-dwarf","white-dwarf"],[2,"neutron-star","neutron-star"],[3,"pulsar","pulsar"],[4,"magnetar","magnetar"],[5,"black-hole","black-hole"]]){
    const star={id:i,kind:"star",mass:100,initialMass:100,age:10,lifetime:10,composition:{H:100,He:100,C:100,O:100,Fe:100},x:500+i*10,y:500,vx:0,vy:0,fate:{type:fate}};
    sim.stars.push(star);sim._supernova(star);assert.equal(star.kind,expected);
  }
  const snap=sim.snapshot();
  assert.equal(snap.entities.whiteDwarfs,1);
  assert.equal(snap.entities.neutronStars,1);
  assert.equal(snap.entities.pulsars,1);
  assert.equal(snap.entities.magnetars,1);
  assert.equal(snap.entities.blackHoles,1);
});
test("snapshot separates current inventories from cumulative histories",()=>{
  const sim=new StellarEvolution({count:80,seed:21});
  const snap=sim.snapshot();
  assert.equal(snap.gasAtoms,80);
  assert.equal(snap.historicalEntities.protostarsFormed,0);
  assert.equal(snap.historicalElements.H+snap.historicalElements.He+(snap.historicalElements.Li||0),80);
  assert.ok(snap.currentElements.H+snap.currentElements.He+(snap.currentElements.Li||0)>=80);
});

test("cloud indicators require sustained dense clusters and resist flicker",()=>{
 const sim=new StellarEvolution({count:0});
 sim.gas=Array.from({length:32},(_,i)=>({id:i+1,kind:"atom",element:"H",mass:1,x:500+Math.cos(i*Math.PI/16)*8,y:350+Math.sin(i*Math.PI/16)*8,vx:0,vy:0}));
 sim._updateClouds(1);assert.equal(sim.clouds.length,0);
 sim._updateClouds(1);sim._updateClouds(1);assert.equal(sim.clouds.length,0);
 sim._updateClouds(1);assert.equal(sim.clouds.length,1);
 sim.gas=sim.gas.slice(0,10);sim._updateClouds(1);assert.equal(sim.clouds.length,1);
 for(let i=0;i<5;i++)sim._updateClouds(1);assert.equal(sim.clouds.length,0);
});
test("stellar step exposes per-subsystem performance timings",()=>{
 const sim=new StellarEvolution({count:80,seed:4}),snap=sim.step(.25);
 for(const key of ["gravityMs","cloudDetectionMs","discMs","accretionMs","formationMs","evolutionMs","expansionMs","totalStepMs"])assert.ok(Number.isFinite(snap.performance[key])&&snap.performance[key]>=0,key);
 assert.equal(typeof snap.performance.cloudUpdates,"number");
});
