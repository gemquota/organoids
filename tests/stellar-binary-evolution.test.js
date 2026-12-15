import test from "node:test";
import assert from "node:assert/strict";
import { StellarEvolution } from "../src/emergence/stellar.js";

function star(id,{mass=30,x=100,age=90,lifetime=100,kind="star",composition={H:mass},vx=0,vy=0,y=100}={}) {
  return {id,kind,mass,initialMass:mass,composition:{...composition},x,y,vx,vy,age,lifetime,generation:2};
}
function pair(sim,a,b,separation=200) {
  sim.stars.push(a,b);
  sim.binaries.push({id:sim.nextId++,primaryId:a.id,secondaryId:b.id,separation,age:0});
}

test("Roche-lobe overflow transfers envelope material to the companion",()=>{
  const sim=new StellarEvolution({count:0});
  const donor=star(101,{mass:30,x:100,age:90}),accretor=star(102,{mass:40,x:300,age:20});
  pair(sim,donor,accretor);
  const before=accretor.mass;
  sim._evolveBinaries(.25);
  assert.ok(accretor.mass>before);
  assert.ok(donor.mass<30);
  assert.ok(sim.history.massTransferred>0);
  assert.equal(sim.history.rocheLobeOverflowEvents,1);
});

test("unstable mass transfer enters a common-envelope phase and shrinks the orbit",()=>{
  const sim=new StellarEvolution({count:0});
  const donor=star(201,{mass:60,x:100,age:96}),accretor=star(202,{mass:20,x:300,age:10});
  pair(sim,donor,accretor,220);
  sim._evolveBinaries(.25);
  assert.equal(sim.history.commonEnvelopeEvents,1);
  assert.equal(sim.binaries[0].commonEnvelope,true);
  assert.equal(sim.binaries[0].phase,"common-envelope");
  assert.ok(sim.binaries[0].separation<220);
  assert.ok(Math.hypot(donor.x-accretor.x,donor.y-accretor.y)<220);
  assert.equal(sim.snapshot().historicalEvents.binaryPhaseTransitions,1);
  assert.equal(sim.snapshot().historicalEvents.binaryPhases.commonEnvelope,1);
  assert.equal(sim.events.some(e=>e.type==="common-envelope-entry"),true);
});

test("sudden supernova mass loss can disrupt a binary and records the surviving companion",()=>{
  const sim=new StellarEvolution({count:0});
  const exploding=star(301,{mass:80,x:100}),companion=star(302,{mass:25,x:260});
  pair(sim,exploding,companion,160);
  sim.random=()=>0;
  sim._resolveBinaryMassLoss(exploding,80,8,"neutron-star");
  assert.equal(companion.vx,0);
  assert.equal(companion.vy,0);
  assert.equal(sim.binaries.length,0);
  assert.equal(sim.history.supernovaDisruptions,1);
  assert.equal(sim.events.at(-1).type,"binary-disruption");
  assert.equal(sim.events.at(-1).companionId,302);
});

test("live binary population is reported separately from cumulative event counters",()=>{
  const sim=new StellarEvolution({count:0});
  const a=star(401,{mass:40,x:100,kind:"neutron-star",composition:{He:40}});
  const b=star(402,{mass:40,x:200,kind:"neutron-star",composition:{He:40}});
  pair(sim,a,b,100);
  sim._evolveBinaries(.25);
  assert.equal(sim.snapshot().binaries,1);
  assert.equal(sim.snapshot().historicalEvents.rocheLobeOverflowEvents,0);
  assert.equal(sim.snapshot().historicalEvents.mergers,0);
});

test("binary phases persist and transition back to detached when overflow ends",()=>{
  const sim=new StellarEvolution({count:0});
  const donor=star(501,{mass:30,x:100,age:90}),accretor=star(502,{mass:40,x:300,age:20});
  pair(sim,donor,accretor,200);
  sim._evolveBinaries(.25);
  assert.equal(sim.binaries[0].phase,"stable-transfer");
  assert.equal(sim.snapshot().historicalEvents.binaryPhases.stableTransfer,1);
  donor.age=0;
  sim._evolveBinaries(.25);
  assert.equal(sim.binaries[0].phase,"detached");
  assert.equal(sim.snapshot().historicalEvents.binaryPhases.detached,1);
  assert.equal(sim.snapshot().historicalEvents.binaryPhaseTransitions,2);
});

test("binary orbital diagnostics distinguish eccentric bound orbits",()=>{
  const sim=new StellarEvolution({count:0,G:10,softening:0.1});
  const a=star(601,{mass:20,x:100,y:100,vx:0,vy:-0.5,kind:"neutron-star",composition:{He:20}});
  const b=star(602,{mass:20,x:200,y:100,vx:0,vy:0.5,kind:"neutron-star",composition:{He:20}});
  pair(sim,a,b,100);
  sim._evolveBinaries(.01);
  const binary=sim.binaries[0];
  assert.equal(binary.orbitBound,true);
  assert.ok(binary.eccentricity>0&&binary.eccentricity<1);
  assert.ok(binary.semiMajorAxis>0);
  assert.ok(binary.orbitalAngularMomentum>0);
  const diagnostics=sim.snapshot().historicalEvents.binaryOrbitDiagnostics;
  assert.equal(diagnostics.bound,1);
  assert.ok(diagnostics.meanEccentricity>0);
  assert.ok(diagnostics.totalOrbitalAngularMomentum>0);
});

test("conservative Roche transfer preserves system mass and orbital angular momentum",()=>{
  const sim=new StellarEvolution({count:0,G:10});
  const donor=star(701,{mass:30,x:100,y:100,age:90,vx:0,vy:-.5});
  const accretor=star(702,{mass:40,x:300,y:100,age:20,vx:0,vy:.5});
  pair(sim,donor,accretor,200);
  const beforeMass=donor.mass+accretor.mass;
  const beforeL=(donor.mass*accretor.mass/(donor.mass+accretor.mass))*((accretor.x-donor.x)*(accretor.vy-donor.vy)-(accretor.y-donor.y)*(accretor.vx-donor.vx));
  sim._transferEnvelope(donor,accretor,.02);
  const afterL=(donor.mass*accretor.mass/(donor.mass+accretor.mass))*((accretor.x-donor.x)*(accretor.vy-donor.vy)-(accretor.y-donor.y)*(accretor.vx-donor.vx));
  assert.ok(Math.abs(donor.mass+accretor.mass-beforeMass)<1e-9);
  assert.ok(Math.abs(afterL-beforeL)<1e-8);
  assert.ok(Math.abs(sim.history.massTransferAngularMomentumResidual||0)<1e-8);
});

test("common-envelope ejecta ledger records only atom mass actually emitted",()=>{
  const sim=new StellarEvolution({count:0});
  const donor=star(801,{mass:30,composition:{H:29.5,He:.5}});
  const beforeGas=sim.totalMass,beforeDonor=donor.mass;
  sim.stars.push(donor);
  const emitted=sim._ejectBinaryEnvelope(donor,.02);
  const gasAdded=sim.gas.reduce((sum,a)=>sum+a.mass,0);
  assert.equal(emitted,sim.history.commonEnvelopeEjectaMass);
  assert.ok(Math.abs(emitted-(donor.mass+gasAdded-beforeDonor))<1e-9);
  assert.ok(sim.history.commonEnvelopeRequestedEjectaMass>=emitted);
  assert.ok(Math.abs(sim.totalMass-beforeGas-beforeDonor)<1e-9);
});

test("gradual remnant formation updates bound orbit elements without companion recoil",()=>{
  const sim=new StellarEvolution({count:0,G:10,softening:.1});
  const remnant=star(901,{mass:40,x:100,y:100,vx:0,vy:-.05,kind:"star"});
  const companion=star(902,{mass:40,x:200,y:100,vx:0,vy:.05,kind:"star"});
  pair(sim,remnant,companion,100);
  remnant.mass=30;
  sim._resolveBinaryMassLoss(remnant,40,30,"white-dwarf");
  assert.equal(sim.binaries.length,1);
  assert.equal(remnant.vx,0);
  assert.equal(companion.vx,0);
  assert.ok(sim.binaries[0].semiMajorAxis>0);
  assert.ok(sim.binaries[0].eccentricity>=0);
  assert.equal(sim.events.at(-1).type,"binary-orbit-expansion");
});

test("binary orbit audit records finite bound-orbit diagnostics and eccentricity high-water mark",()=>{
  const sim=new StellarEvolution({count:0,G:10,softening:.1});
  const a=star(1001,{mass:20,x:100,y:100,vx:0,vy:-.5,kind:"neutron-star",composition:{He:20}});
  const b=star(1002,{mass:20,x:200,y:100,vx:0,vy:.5,kind:"neutron-star",composition:{He:20}});
  pair(sim,a,b,100);
  sim._evolveBinaries(.01);
  assert.equal(sim.binaries[0].orbitValid,true);
  assert.equal(sim.binaries[0].auditValid,true);
  assert.ok(sim.binaryAudit.checks>0);
  assert.ok(sim.snapshot().historicalEvents.binaryOrbitDiagnostics.maximumHistoricalEccentricity>=sim.binaries[0].eccentricity);
  assert.equal(sim.snapshot().historicalEvents.binaryOrbitDiagnostics.invalidOrbitCount,0);
});

test("common-envelope evolution records an orbital-energy release proxy",()=>{
  const sim=new StellarEvolution({count:0,G:10,softening:.1});
  const donor=star(1101,{mass:60,x:100,y:100,age:96,vx:0,vy:-.5});
  const accretor=star(1102,{mass:20,x:300,y:100,age:10,vx:0,vy:.5});
  pair(sim,donor,accretor,200);
  sim._evolveBinaries(.25);
  assert.ok(sim.binaryAudit.commonEnvelopeOrbitalEnergyReleased>=0);
  assert.equal(sim.snapshot().historicalEvents.commonEnvelopeOrbitalEnergyReleased,sim.binaryAudit.commonEnvelopeOrbitalEnergyReleased);
});

test("binary phase duration ledger accumulates elapsed time on transition",()=>{
  const sim=new StellarEvolution({count:0});
  const donor=star(1201,{mass:30,x:100,age:90}),accretor=star(1202,{mass:40,x:300,age:20});
  pair(sim,donor,accretor,200);
  sim._evolveBinaries(.25);
  donor.age=0;
  sim._evolveBinaries(.25);
  const durations=sim.snapshot().historicalEvents.binaryOrbitDiagnostics.phaseDurations;
  assert.ok(durations["stable-transfer"]>=.25);
  assert.equal(sim.binaries[0].phase,"detached");
});
