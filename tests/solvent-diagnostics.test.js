import test from 'node:test';
import assert from 'node:assert/strict';
import {measureSolventClusters} from '../src/emergence/solvent-diagnostics.js';

const entity=(id,type,x,y,mass,vx=0,vy=0)=>({id,type,parent:null,properties:{x,y,mass,vx,vy}});

test('solvent diagnostics group nearby water around larger molecular targets',()=>{
 const entities=[
  entity('w1','water',10,10,18),entity('w2','water',12,10,18),
  entity('w3','water',80,80,18),entity('m1','molecule',11,10,40),
  entity('m2','lipid',82,80,60),entity('small','atom',10,11,12)
 ];
 const result=measureSolventClusters(entities,{radius:8,minTargetMass:18});
 assert.equal(result.waterCount,3);
 assert.equal(result.targetCount,2);
 assert.equal(result.clusterCount,2);
 assert.equal(result.attachedWaterCount,3);
 assert.equal(result.largestCluster,2);
 assert.equal(result.meanClusterSize,1.5);
 assert.deepEqual([...result.attachments.entries()].sort(),[['w1','m1'],['w2','m1'],['w3','m2']]);
});

test('solvent diagnostics count detachments and identify high-relative-speed breakups',()=>{
 const previous=new Map([['w1','m1'],['w2','m1']]);
 const entities=[entity('w1','water',30,30,18,1,0),entity('w2','water',31,30,18,0,0),entity('m1','molecule',0,0,40,0,0)];
 const result=measureSolventClusters(entities,{radius:5,minTargetMass:18,impactSpeedThreshold:.5,previousAttachments:previous});
 assert.equal(result.breakups,2);
 assert.equal(result.highSpeedBreakups,1);
 assert.equal(result.attachedWaterCount,0);
});

test('resident diagnostics ignore parented water and parented targets',()=>{
 const parented=entity('w2','water',0,0,18);parented.parent='container';
 const result=measureSolventClusters([entity('w1','water',0,0,18),parented,entity('m1','molecule',1,0,40)]);
 assert.equal(result.waterCount,1);
 assert.equal(result.targetCount,1);
 assert.equal(result.attachedWaterCount,1);
});
