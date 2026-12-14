#!/usr/bin/env node
import {readFileSync, writeFileSync} from 'node:fs';
import {EmergenceProgression} from '../src/emergence.js';

const html=readFileSync(new URL('../accretion.html',import.meta.url),'utf8');
const start=html.indexOf('<script type="module">')+'<script type="module">'.length;
const end=html.indexOf('</script>',start);
const inline=start>=0&&end>=start?html.slice(start,end):null;
if(!inline) throw new Error('Could not locate the simulation runtime source in accretion.html');
const runtimeSource=inline.split("import('./src/emergence.js')")[0];
const {createRuntime}=await import('data:text/javascript;base64,'+Buffer.from(runtimeSource).toString('base64'));

const args=Object.fromEntries(process.argv.slice(2).map(arg=>{const [k,...v]=arg.replace(/^--/,'').split('=');return[k,v.join('=')]}));
const seed=Number(args.seed??20261115)>>>0;
const steps=Math.max(1,Math.floor(Number(args.steps??12000)));
const sampleEvery=Math.max(1,Math.floor(Number(args.sampleEvery??300)));
const spread=Math.max(.01,Math.min(1,Number(args.spread??.3)));
const fusionProbability=Math.max(0,Math.min(1,Number(args.fusionProbability??.01)));
const fusionRadius=Math.max(1,Number(args.fusionRadius??80));
const minFusionAtomicNumber=Math.max(1,Math.floor(Number(args.minFusionAtomicNumber??1)));
const atomizationDelay=Math.max(0,Number(args.atomizationDelay??180));
const atomizationRadius=Math.max(1,Number(args.atomizationRadius??420));
const populationScale=Math.max(.1,Number(args.populationScale??10));
const physicsEvery=Math.max(1,Math.floor(Number(args.physicsEvery??1)));

const smallNucleusFraction=Math.max(0,Math.min(1,Number(args.smallNucleusFraction??.08)));
const fusionChannels=[{reactants:[1,1],maxPerTick:Math.max(80,8*populationScale),maxProducts:Math.max(800,Math.round(80*populationScale))},{reactants:[2,2],maxPerTick:Math.max(40,6*populationScale),maxProducts:Math.max(160,Math.round(16*populationScale))},{reactants:[4,4],maxPerTick:Math.max(20,2*populationScale),maxProducts:Math.max(40,Math.round(4*populationScale))},{reactants:[1,2],maxPerTick:Math.max(30,2.5*populationScale),maxProducts:Math.max(80,Math.round(8*populationScale)),reserveReactants:{1:Math.max(6,Math.round(2*populationScale))}},{reactants:[2,4],maxPerTick:Math.max(20,1.5*populationScale),maxProducts:Math.max(40,Math.round(4*populationScale))},{reactants:[3,4],maxPerTick:Math.max(20,.5*populationScale),maxProducts:Math.max(40,Math.round(4*populationScale))},{reactants:[7,8],maxPerTick:Math.max(10,.2*populationScale),maxProducts:10,reserveReactants:{7:5,8:10}}];
const output=args.output||'';
const W=14700,H=29115,scale=15,distance=n=>n*scale,velocity=n=>n*scale;
const sim=createRuntime({width:W,height:H,cols:120,rows:68,cellSize:distance(24),constraintIterations:2});
const biology=new EmergenceProgression(sim,{seed});
// This experiment invokes every chemistry pathway explicitly. Generic GolfCore
// and declarative-rule scans are unrelated to primordial synthesis, so omit
// those phases while retaining scheduler time/tick progression.
sim.scheduler.phases.length=0;
sim.fields.add('stimulus',W*.5,H*.5,.8);
sim.interactions.register({id:'long-range-cohesion',a:'*',b:'*',radius:distance(150),strength:.045,mode:'attract'})
 .register({id:'atomic-condensation',a:'atom',b:'atom',radius:distance(420),strength:.012,mode:'attract'})
 .register({id:'short-range-exclusion',a:'*',b:'*',radius:distance(.2),strength:.28,mode:'repel'});
const spawn=(type,properties,energy)=>biology.create(type,{x:W*(.5+(biology.rng.next()-.5)*spread),y:H*(.5+(biology.rng.next()-.5)*spread),vx:(biology.rng.next()-.5)*velocity(.12),vy:(biology.rng.next()-.5)*velocity(.12),...properties},energy);
for(let i=0;i<Math.round(120*populationScale);i++)spawn('quark',{flavor:'up',colorCharge:['red','green','blue'][i%3],charge:2/3,mass:1},.1);
for(let i=0;i<Math.round(120*populationScale);i++)spawn('quark',{flavor:'down',colorCharge:['red','green','blue'][i%3],charge:-1/3,mass:1},.1);
for(let i=0;i<Math.round(240*populationScale);i++)spawn('gluon',{colorCharge:['red-antigreen','red-antiblue','green-antired','green-antiblue','blue-antired','blue-antigreen'][i%6],mass:.1},.01);
for(let i=0;i<Math.round(80*populationScale);i++)spawn('lepton',{leptonKind:'electron',charge:-1,mass:.0005},.05);
const initialSeedCounts=[...sim.store.entities.values()].reduce((counts,e)=>{if(e.state==='active'||e.state==='bound')counts[e.type]=(counts[e.type]||0)+1;return counts;},{});
if((initialSeedCounts.atom||0)!==0||(initialSeedCounts.water||0)!==0)throw new Error('Primordial test must not seed atoms or water');
const initialEnergy=sim.energy.inventory(sim.store).total;

const symbols={1:'H',2:'He',3:'Li',4:'Be',5:'B',6:'C',7:'N',8:'O',15:'P',16:'S'};
const countTypes=()=>{const out={};for(const e of sim.store.entities.values())if(e.state==='active'||e.state==='bound')out[e.type]=(out[e.type]||0)+1;return out};
function atomInventory(){
 const all=[...sim.store.entities.values()].filter(e=>e.type==='atom'&&(e.state==='active'||e.state==='bound'));
 const free=all.filter(e=>!e.parent),counts={},freeCounts={};
 for(const e of all){const z=e.properties.atomicNumber,k=symbols[z]||String(z);counts[k]=(counts[k]||0)+1;if(!e.parent)freeCounts[k]=(freeCounts[k]||0)+1}
 return{all:counts,free:freeCounts,total:all.length,freeTotal:free.length};
}
function waterInventory(){
 const waters=[...sim.store.entities.values()].filter(e=>e.type==='water'&&(e.state==='active'||e.state==='bound'));
 let atomCount=0,totalMass=0,validComposition=0;
 const compositions=[];
 for(const water of waters){
  const atoms=sim.store.descendants(water.id).map(id=>sim.store.get(id)).filter(e=>e?.type==='atom');
  atomCount+=atoms.length;totalMass+=Math.max(0,Number(water.properties.mass)||0);
  const hydrogen=atoms.filter(e=>Number(e.properties.atomicNumber)===1).length;
  const oxygen=atoms.filter(e=>Number(e.properties.atomicNumber)===8).length;
  const valid=water.properties.formula==='H2O'&&atoms.length===3&&hydrogen===2&&oxygen===1;
  if(valid)validComposition++;
  compositions.push({id:water.id,formula:water.properties.formula,atoms:atoms.length,hydrogen,oxygen,valid});
 }
 const genericWater=[...sim.store.entities.values()].filter(e=>e.type==='molecule'&&e.properties.formula==='H2O').map(molecule=>{
  const atoms=sim.store.descendants(molecule.id).map(id=>sim.store.get(id)).filter(e=>e?.type==='atom');
  return{id:molecule.id,atoms:atoms.length,hydrogen:atoms.filter(e=>Number(e.properties.atomicNumber)===1).length,oxygen:atoms.filter(e=>Number(e.properties.atomicNumber)===8).length};
 });
 return{molecules:waters.length,boundAtoms:atomCount,totalMass,validComposition,compositions,genericH2O:genericWater.length,genericWater};
}
function pathwaySnapshot(step,atomic={},chemistry={}){
 const types=countTypes(),atoms=atomInventory(),water=waterInventory(),pathway=biology.diagnosePrimordialPathway({radius:distance(48),initialEnergy}),availability=pathway.atoms.availability,atomicFusion=biology.diagnoseAtomicFusion({fusionRadius:distance(fusionRadius),maxFusionSpeed:velocity(3),maxAtomicNumber:18,minFusionAtomicNumber,fusionChannels,atomizationDelay});
 const products=pathway.products;
 const atomization=biology.diagnoseAtomization({radius:distance(atomizationRadius),atomizationDelay});
 const stage={
  elements:{carbon:atoms.all.C||0,nitrogen:atoms.all.N||0,oxygen:atoms.all.O||0,phosphorus:atoms.all.P||0},
  freeElements:{carbon:atoms.free.C||0,nitrogen:atoms.free.N||0,oxygen:atoms.free.O||0,phosphorus:atoms.free.P||0},
  feedstock:{global:availability.globallyPossible,localClusters:availability.localClusters,freeAtomsByElement:availability.freeAtomsByElement},pathwayDiagnostics:pathway,
  products,water,atomicFusion,atomization,atomicEvents:atomic,atomicEventsCumulative:{...atomicEventTotals},chemistryEvents:chemistry,chemistryEventsCumulative:{...chemistryEventTotals},
  blockers:pathway.blockers,
  energy:sim.energy.inventory(sim.store),energyAudit:sim.energy.audit(sim.store,initialEnergy),
  entities:types,metrics:biology.metrics
 };
 return{step,...stage};
}
const snapshots=[],atomicEventTotals={},chemistryEventTotals={};
const accumulate=(totals,events)=>{for(const [key,value] of Object.entries(events))if(typeof value==='number'&&Number.isFinite(value))totals[key]=(totals[key]||0)+value};
for(let step=1;step<=steps;step++){
 if(step%physicsEvery===0){
  sim.step(1);
  biology.applyElectrostatics({radius:distance(180),strength:3,softening:8,maxAcceleration:.04,dt:1});
  biology.applyNuclearAttraction({radius:distance(32),range:distance(12),strength:.08,maxAcceleration:.04,dt:1});
 }else sim.scheduler.step(1,sim);
 if(step%4===0)biology.exchangeThermalEnergy({radius:distance(26),conductance:.025,dt:1});
 let atomic={},chemistry={};
 if(step%2===0){
  const before=sim.store.entities.size;
  chemistry=biology.assembleMolecularMatter({radius:distance(48),waterRadius:distance(48),organicRadius:distance(48),amphiphileRadius:distance(48),monomerRadius:distance(48),riboseRadius:distance(48),phosphateRadius:distance(48),nucleotideRadius:distance(48),condensationRadius:distance(48),phosphodiesterRadius:distance(48),bondRadius:distance(24),bondRate:.22,bondEnergyCost:.0005,polymerEnergyCost:.002,dt:1});
  biology.selfAssembleMicelles({radius:distance(12),minLipids:3,maxLipids:7});
  biology.selfAssembleMembranes({radius:distance(18),minLipids:8,permeability:.15});
  biology.formVesiclesFromMembranes();
  biology.formProtocellsFromAssemblies({radius:distance(14)});
  const afterChem=sim.store.entities.size;
  sim.spatial.rebuild(sim.store.entities.values());
  atomic=biology.assembleAtomicMatter({hadronRadius:distance(24),nuclearRadius:distance(16),atomRadius:distance(atomizationRadius),fusionRadius:distance(fusionRadius),maxFusionSpeed:velocity(3),fusionProbability,maxAtomicNumber:18,minFusionAtomicNumber,fusionChannels,smallNucleusFraction,atomizationDelay});
  accumulate(chemistryEventTotals,chemistry);accumulate(atomicEventTotals,atomic);
  const afterAtomic=sim.store.entities.size;
  chemistry.entityDelta=afterChem-before;atomic.entityDelta=afterAtomic-afterChem;
 }
 biology.tick(1);
 for(const e of sim.store.entities.values()){
  if(e.state!=='active'&&e.state!=='bound')continue;
  const p=e.properties;p.vx=(Number(p.vx)||0)*.994;p.vy=(Number(p.vy)||0)*.994;
  if(p.x<0||p.x>W)p.vx*=-.8;if(p.y<0||p.y>H)p.vy*=-.8;
  p.x=Math.max(0,Math.min(W,p.x));p.y=Math.max(0,Math.min(H,p.y));
  sim.energy.source(e,.00008);if(step%3===0)sim.energy.dissipate(e,.00008);
 }
 if(step%sampleEvery===0||step===steps){const s=pathwaySnapshot(step,atomic,chemistry);snapshots.push(s);process.stdout.write(JSON.stringify(s)+'\n')}
}
const final=snapshots.at(-1);
const bondingEvents=biology.lineage.events.filter(event=>event.kind==='bonding');
const bondingPairs=bondingEvents.map(event=>{
 const a=sim.store.get(event.parents?.[0]),b=sim.store.get(event.parents?.[1]);
 return{a:a?.properties?.elementSymbol||a?.properties?.atomicNumber,b:b?.properties?.elementSymbol||b?.properties?.atomicNumber,kind:event.properties?.kind,order:event.properties?.order};
});
const moleculeFormulas=biology.lineage.events.filter(event=>event.kind==='molecular-formation').reduce((counts,event)=>{const formula=event.formula||'unknown';counts[formula]=(counts[formula]||0)+1;return counts;},{});
const result={seed,steps,sampleEvery,spread,physicsEvery,fusionProbability,fusionRadius,minFusionAtomicNumber,atomizationDelay,atomizationRadius,populationScale,smallNucleusFraction,fusionChannels,initialSeedCounts,initialEnergy,snapshots,final,bondingPairs,moleculeFormulas};
process.stdout.write('PRIMORDIAL_DIAGNOSTICS '+JSON.stringify({bondingPairs,moleculeFormulas,water:final.water,metrics:final.metrics})+'\\n');
if(args.requireWater==='true'){
 const required=['hadrons','nuclei','isotopes','atoms','water'];
 const missing=required.filter(stage=>!(final.metrics?.[stage]>0));
 if(missing.length)throw new Error('Primordial pathway did not reach every required stage: '+missing.join(', '));
 if(!(final.water.validComposition>0))throw new Error('Water entities formed, but none has verified H2O composition (two hydrogen atoms and one oxygen atom)');
 result.assertions={passed:true,initialAtoms:initialSeedCounts.atom||0,initialWater:initialSeedCounts.water||0,stages:Object.fromEntries(required.map(stage=>[stage,final.metrics[stage]])),waterMolecules:final.water.molecules,validH2O:final.water.validComposition};
 process.stdout.write('PRIMORDIAL_WATER_ASSERTIONS '+JSON.stringify(result.assertions)+'\\n');
}
if(output)writeFileSync(output,JSON.stringify(result,null,2)+'\n');
