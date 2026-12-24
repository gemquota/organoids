import test from 'node:test';
import assert from 'node:assert/strict';
import {StellarEvolution} from '../src/emergence/stellar.js';

test('primordial gas includes a trace lithium inventory alongside hydrogen and helium',()=>{
  const sim=new StellarEvolution({count:640,seed:7});
  const counts=sim.counts;
  assert.ok(counts.H>0);
  assert.ok(counts.He>0);
  assert.equal(counts.Li,1);
  assert.ok(counts.Li<counts.H);
});

test('metal-free Population III stars do not receive an artificial dust inventory',()=>{
  const sim=new StellarEvolution({count:0,seed:11});
  sim.stars.push({
    id:1,kind:'star',age:0,lifetime:50,mass:50,x:1000,y:1000,
    lineage:{formationMetallicity:0}
  });
  sim.expansion._formDisks(1);
  assert.equal(sim.expansion.disks.length,1);
  assert.equal(sim.expansion.disks[0].dustMass,0);
});

test('chemically enriched stellar systems receive dust proportional to inherited metallicity',()=>{
  const sim=new StellarEvolution({count:0,seed:13});
  sim.stars.push({
    id:1,kind:'star',age:0,lifetime:50,mass:50,x:1000,y:1000,
    lineage:{formationMetallicity:.01}
  });
  sim.expansion._formDisks(1);
  assert.ok(sim.expansion.disks[0].dustMass>0);
  assert.ok(sim.expansion.disks[0].metallicity>0);
});
