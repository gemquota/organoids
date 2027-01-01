import test from "node:test";
import assert from "node:assert/strict";
import { StellarEvolution } from "../src/emergence/stellar.js";

test("bound compact objects form a binary and merge into one remnant",()=>{
  const sim=new StellarEvolution({count:0});
  const make=(id,x)=>({id,kind:"neutron-star",mass:40,initialMass:40,composition:{He:40},x,y:100,vx:0,vy:0,age:0});
  const a=make(101,100),b=make(102,200);
  sim.stars.push(a,b);
  sim._evolveBinaries(.25);
  assert.equal(sim.binaries.length,1);
  assert.equal(sim.history.binarySystemsFormed,1);
  b.x=120;
  sim._evolveBinaries(.25);
  assert.equal(sim.binaries.length,0);
  assert.equal(sim.stars.length,1);
  assert.equal(sim.stars[0].kind,"black-hole");
  assert.equal(sim.history.mergers,1);
  assert.equal(sim.history.neutronStarMergers,1);
  assert.equal(sim.history.blackHoles,1);
  const snapshot=sim.snapshot();
  assert.equal(snapshot.entities.blackHoles,1);
  assert.equal(snapshot.historicalEvents.mergers,1);
  assert.equal(snapshot.historicalEvents.neutronStarMergers,1);
});

test("binary event history is cumulative while current binary count is live",()=>{
  const sim=new StellarEvolution({count:0});
  const make=(id,x)=>({id,kind:"star",mass:30,initialMass:30,composition:{H:30},x,y:100,vx:0,vy:0,age:0,lifetime:100});
  sim.stars.push(make(1,100),make(2,180));
  sim._evolveBinaries(.25);
  assert.equal(sim.snapshot().binaries,1);
  assert.equal(sim.snapshot().historicalEvents.binarySystemsFormed,1);
  sim.binaries=[];
  assert.equal(sim.snapshot().binaries,0);
  assert.equal(sim.snapshot().historicalEvents.binarySystemsFormed,1);
});
