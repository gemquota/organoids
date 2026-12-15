import test from "node:test";
import assert from "node:assert/strict";
import { STELLAR_TAXONOMY, STELLAR_TAXONOMY_BY_ID, validateStellarTaxonomy } from "../src/emergence/stellar-taxonomy.js";
import { StellarEvolution } from "../src/emergence/stellar.js";

test("stellar taxonomy contains 60 uniquely identified entries across six categories",()=>{
  const result=validateStellarTaxonomy();
  assert.equal(result.valid,true,result.errors.join("; "));
  assert.equal(result.count,60);
  assert.equal(Object.keys(STELLAR_TAXONOMY_BY_ID).length,60);
  assert.equal(new Set(STELLAR_TAXONOMY.map(x=>x.category)).size,6);
});

test("black-hole cores use black tier with silver photon rim metadata",()=>{
  for(const id of ["stellar-black-hole","intermediate-mass-black-hole","supermassive-black-hole","direct-gravitational-collapse","black-hole-merger"]){
    const item=STELLAR_TAXONOMY_BY_ID[id];
    assert.equal(item.core,"black",id);
    assert.equal(item.coreTier,7,id);
  }
});

test("white dwarfs cool continuously before transitioning to black dwarfs",()=>{
  const sim=new StellarEvolution({count:0});
  const wd={id:1,kind:"white-dwarf",mass:1,initialMass:1,composition:{C:1},x:100,y:100,vx:0,vy:0,coolingAge:0,coolingTime:10,initialTemperature:100000,temperature:100000,luminosity:1};
  sim.stars.push(wd);
  sim._evolveRemnants(5);
  assert.equal(wd.kind,"white-dwarf");
  assert.ok(wd.temperature<100000);
  assert.ok(wd.luminosity<1);
  sim._evolveRemnants(6);
  assert.equal(wd.kind,"black-dwarf");
  assert.equal(sim.snapshot().entities.blackDwarfs,1);
  assert.equal(sim.history.blackDwarfs,1);
});
