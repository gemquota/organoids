import test from "node:test";
import assert from "node:assert/strict";
import {StellarEvolution} from "../src/emergence/stellar.js";

test("startup is atom-resolved hydrogen and helium gas with no earlier particles",()=>{
  const sim=new StellarEvolution({count:500,seed:7});
  assert.equal(sim.gas.length,500);
  assert.equal(sim.width,20000);
  assert.equal(sim.height,14000);
  assert.equal(sim.stars.length,0);
  assert.equal(sim.snapshot().protostars,0);
  assert.equal(sim.snapshot().clouds,0);
  assert.ok(sim.gas.every(a=>a.kind==="atom"&&(a.element==="H"||a.element==="He")));
  const helium=sim.gas.filter(a=>a.element==="He").length;
  assert.ok(helium>20&&helium<80);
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
  sim.gas=Array.from({length:48},(_,i)=>({id:i+1,kind:"atom",element:i%5===0?"He":"H",mass:i%5===0?4:1,x:500+Math.cos(i*Math.PI/24)*5,y:350+Math.sin(i*Math.PI/12)*5,vx:0,vy:0}));
  sim.nextId=49;
  const before=sim.totalMass;
  sim._updateClouds();
  assert.equal(sim.clouds.length,1);
  sim._formStars(1);
  assert.equal(sim.formedProtostars,0,"a dense cloud must not instantly become a star");
  for(let i=0;i<12;i++)sim._formStars(1);
  assert.equal(sim.formedProtostars,1);
  assert.equal(sim.stars[0].kind,"protostar");
  assert.ok(Math.abs(sim.totalMass-before)<1e-9);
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
  const star={id:1,kind:"star",mass:640,initialMass:640,age:99,lifetime:100,composition:{H:80,He:80,C:48,O:64,Ne:40,Mg:48,Si:56,Fe:224},x:500,y:350,vx:0,vy:0};
  sim.stars=[star];const before=sim.totalMass;
  sim._supernova(star);
  assert.equal(sim.supernovae,1);
  assert.equal(star.kind,"remnant");
  assert.ok(sim.gas.some(a=>a.element==="C"));
  assert.ok(sim.gas.some(a=>a.element==="O"));
  assert.ok(sim.gas.some(a=>a.element==="Fe"));
  assert.ok(Math.abs(sim.totalMass-before)<1e-9);
});

test("seeded gas forms stars and returns fusion products within two simulated minutes",()=>{
  const sim=new StellarEvolution({count:640,seed:20261215,G:180,width:1000,height:700});
  const initialMass=sim.totalMass;for(let t=0;t<120;t++)sim.step(1);
  assert.ok(sim.formedProtostars>0,"gravity should first condense gas into protostars");
  assert.ok(sim.formedStars>0,"continued accretion should eventually ignite stars");
  assert.ok(sim.supernovae>0,"at least one short-lived star should reach supernova");
  assert.ok(sim.events.some(e=>e.type==="supernova"&&Object.keys(e.elements).some(k=>["C","O","Ne","Mg","Si","Fe"].includes(k))),"supernovae should eject synthesised heavy elements");
  assert.ok(Math.abs(sim.totalMass+sim.fusionEnergy-initialMass)<1e-6,"matter plus fusion energy should remain conserved");
});
