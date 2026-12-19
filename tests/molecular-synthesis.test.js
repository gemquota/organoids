import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {EmergenceProgression} from "../src/emergence.js";
const html=readFileSync(new URL("../accretion.html",import.meta.url),"utf8");
const source=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].split("import('./src/emergence.js')")[0];
const {createRuntime}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));

test("molecular availability distinguishes global inventory from local reactant clusters",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime);
  const recipe=[[6,2],[1,5],[7,1],[8,2]];
  let index=0;
  for(const [z,count] of recipe)for(let i=0;i<count;i++)biology.create("atom",{x:index++*100,y:0,atomicNumber:z,mass:z});
  let report=biology.diagnoseMolecularAvailability({radius:20});
  assert.equal(report.globallyPossible.glycine,true);
  assert.equal(report.localClusters.glycine,0);
  for(const atom of runtime.store.entities.values())if(atom.type==="atom")runtime.store.transact([{op:"set",id:atom.id,key:"x",value:10+(atom.id%3)},{op:"set",id:atom.id,key:"y",value:10+(atom.id%2)}]);
  report=biology.diagnoseMolecularAvailability({radius:20});
  assert.equal(report.localClusters.glycine,1);
  assert.equal(report.freeAtomCount,10);
});

test("primordial pathway diagnostics identify elemental, intermediate and assembly stalls",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:29});
  for(const [z,count] of [[6,5],[1,10],[8,2],[15,1]])for(let i=0;i<count;i++)biology.create("atom",{x:i*100,y:0,atomicNumber:z,mass:z});
  let report=biology.diagnosePrimordialPathway({radius:20,initialEnergy:0});
  assert.equal(report.atoms.allByElement.C,5);
  assert.equal(report.atoms.allByElement.P,1);
  assert.equal(report.products.ribose,0);
  assert.ok(report.blockers.some(x=>x.stage==='ribose-synthesis'));
  assert.ok(report.blockers.some(x=>x.stage==='phosphate-synthesis'));
  assert.equal(report.intermediates.viablePrecursorTriples,0);
  assert.equal(report.energyAudit.balanced,true);
  const lipid=biology.create("lipid",{x:10,y:10,headPolarity:.9,tailHydrophobicity:.9});
  report=biology.diagnosePrimordialPathway({radius:20,initialEnergy:0});
  assert.equal(report.products.lipids,1);
  assert.equal(report.intermediates.maxConnectedLipidCluster,1);
  assert.ok(report.blockers.some(x=>x.stage==='membrane-assembly'));
  assert.equal(runtime.store.get(lipid.id).type,'lipid');
});

test("nearby unbonded hydrogen and oxygen atoms do not become water",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime);
  biology.create("atom",{x:20,y:20,atomicNumber:1,mass:1,elementSymbol:"H"});
  biology.create("atom",{x:22,y:20,atomicNumber:1,mass:1,elementSymbol:"H"});
  biology.create("atom",{x:21,y:22,atomicNumber:8,mass:16,elementSymbol:"O"});
  assert.equal(biology.assembleWater(),0);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="water").length,0);
});

test("incomplete H-O pairs remain reactive until the second hydrogen completes water",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime);
  biology.create("atom",{x:16.2,y:20,atomicNumber:1,mass:1,elementSymbol:"H"});
  biology.create("atom",{x:20,y:20,atomicNumber:8,mass:16,elementSymbol:"O"});
  assert.equal(biology.formChemicalBonds({types:["atom"],radius:5,rate:10,dt:1,energyCost:0,activationEnergy:0}),1);
  assert.equal(biology.formMolecules({types:["atom"],minSize:2}),0);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="molecule").length,0);
  biology.create("atom",{x:23.8,y:20,atomicNumber:1,mass:1,elementSymbol:"H"});
  assert.equal(biology.formChemicalBonds({types:["atom"],radius:5,rate:10,dt:1,energyCost:0,activationEnergy:0}),1);
  assert.equal(biology.assembleWater(),1);
  const water=[...runtime.store.entities.values()].find(e=>e.type==="water");
  assert.ok(water);
  assert.equal(runtime.store.descendants(water.id).length,3);
});

test("water emerges from an oxygen atom with two actual covalent hydrogen bonds",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime);
  const h1=biology.create("atom",{x:16.2,y:20,atomicNumber:1,mass:1,elementSymbol:"H"});
  const o=biology.create("atom",{x:20,y:20,atomicNumber:8,mass:16,elementSymbol:"O"});
  const h2=biology.create("atom",{x:23.8,y:20,atomicNumber:1,mass:1,elementSymbol:"H"});
  const bonds=biology.formChemicalBonds({types:["atom"],radius:5,rate:10,dt:1,energyCost:0,activationEnergy:0});
  assert.equal(bonds,2);
  assert.equal(biology.assembleWater(),1);
  const water=[...runtime.store.entities.values()].find(e=>e.type==="water");
  assert.equal(water.properties.formula,"H2O");
  assert.equal(water.properties.reaction,"covalent-association");
  assert.equal(water.properties.bondCount,2);
  assert.equal(runtime.store.descendants(water.id).length,3);
  assert.deepEqual(runtime.store.descendants(water.id).sort((a,b)=>a-b),[h1.id,h2.id,o.id].sort((a,b)=>a-b));
});

test("organic feedstock atoms assemble into an amino-acid precursor",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime);
  const atoms=[];
  for(let i=0;i<2;i++)atoms.push(biology.create("atom",{x:20+i,y:20,atomicNumber:6,mass:12}));
  for(let i=0;i<5;i++)atoms.push(biology.create("atom",{x:20+i*.5,y:22,atomicNumber:1,mass:1}));
  atoms.push(biology.create("atom",{x:21,y:21,atomicNumber:7,mass:14}));
  for(let i=0;i<2;i++)atoms.push(biology.create("atom",{x:22+i,y:21,atomicNumber:8,mass:16}));
  assert.equal(biology.assembleOrganicMolecules({radius:12}),1);
  const molecule=[...runtime.store.entities.values()].find(e=>e.type==="organic-molecule");
  assert.equal(molecule.properties.formula,"C2H5NO2");
  assert.equal(molecule.properties.moleculeName,"Glycine");
  assert.equal(runtime.store.descendants(molecule.id).length,10);
});

test("RNA translates into a folded protein and can form a ribonucleoprotein complex",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime);
  const rna=biology.create("polymer",{x:20,y:20,sequence:["A","U","G","G","C","U","U","A","A"],mass:3,length:9},1);
  const protein=biology.translateRNA(rna.id,{energyCost:.01});
  assert.equal(protein.type,"protein");
  assert.equal(protein.properties.sequence,"MA");
  assert.equal(protein.properties.folded.class,"globular");
  assert.ok(protein.properties.catalyticEfficiency>0);
  assert.equal(biology.assembleMacromolecularComplexes({radius:10}),1);
  const complex=[...runtime.store.entities.values()].find(e=>e.type==="macromolecule");
  assert.ok(runtime.store.descendants(complex.id).includes(rna.id));
  assert.ok(runtime.store.descendants(complex.id).includes(protein.id));
  assert.equal(biology.metrics.proteins,1);
  assert.equal(biology.metrics.macromolecularComplexes,1);
});

test("the integrated molecular pass synthesizes water and organic feedstock from free atoms",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:19});
  const waterH1=biology.create("atom",{x:6.2,y:10,atomicNumber:1,elementSymbol:"H",mass:1},.1);
  const waterO=biology.create("atom",{x:10,y:10,atomicNumber:8,elementSymbol:"O",mass:16},.1);
  const waterH2=biology.create("atom",{x:13.8,y:10,atomicNumber:1,elementSymbol:"H",mass:1},.1);
  assert.equal(biology.formChemicalBonds({types:["atom"],radius:5,rate:10,dt:1,energyCost:0,activationEnergy:0}),2);
  for(let i=0;i<2;i++)biology.create("atom",{x:50+i,y:50,atomicNumber:6,elementSymbol:"C",mass:12},.1);
  for(let i=0;i<5;i++)biology.create("atom",{x:49+i*.5,y:52,atomicNumber:1,elementSymbol:"H",mass:1},.1);
  biology.create("atom",{x:50,y:51,atomicNumber:7,elementSymbol:"N",mass:14},.1);
  for(let i=0;i<2;i++)biology.create("atom",{x:51+i,y:51,atomicNumber:8,elementSymbol:"O",mass:16},.1);

  const result=biology.assembleMolecularMatter({organicRadius:8,bondRadius:1,bondRate:0,bondEnergyCost:.0005});
  assert.equal(result.water,1);
  assert.equal(result.organic,1);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="water").length,1);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="organic-molecule").length,1);
  assert.equal(biology.metrics.water,1);
  assert.equal(biology.metrics.organicMolecules,1);
});

test("the molecular pass forwards live chemistry parameters to atomic bonding",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime);
  let received=null;
  biology.formChemicalBonds=options=>(received=options,0);
  biology.formMolecules=()=>0;
  biology.translateAllRNA=()=>[];
  biology.assembleMacromolecularComplexes=()=>0;
  biology.assembleWater=()=>0;
  biology.assembleOrganicMolecules=()=>0;
  biology.assembleMolecularMatter({bondRadius:27,bondRate:.73,bondEnergyCost:.004,dt:.5,activationEnergy:.01});
  assert.equal(received.radius,27);
  assert.equal(received.rate,.73);
  assert.equal(received.energyCost,.004);
  assert.equal(received.dt,.5);
  assert.equal(received.activationEnergy,.01);
});

test("organic synthesis searches for a local cluster instead of getting stuck on distant feedstock",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:23});
  biology.create("atom",{x:2,y:2,atomicNumber:6,mass:12});
  biology.create("atom",{x:50,y:50,atomicNumber:6,mass:12});
  biology.create("atom",{x:51,y:50,atomicNumber:6,mass:12});
  for(let i=0;i<5;i++)biology.create("atom",{x:49+i*.5,y:52,atomicNumber:1,mass:1});
  biology.create("atom",{x:50,y:51,atomicNumber:7,mass:14});
  for(let i=0;i<2;i++)biology.create("atom",{x:51+i,y:51,atomicNumber:8,mass:16});
  assert.equal(biology.assembleOrganicMolecules({radius:8}),1);
  const molecule=[...runtime.store.entities.values()].find(e=>e.type==="organic-molecule");
  assert.ok(molecule);
  assert.equal(runtime.store.descendants(molecule.id).length,10);
  assert.equal(runtime.store.get(1).parent,null);
});

test("complementary monomers can form a multi-unit polymer chain",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:31});
  for(const [i,monomerKind] of ["A","U","A","U"].entries())biology.create("monomer",{x:20+i*2,y:20,monomerKind,mass:1,valence:2},.1);
  const bonds=biology.formChemicalBonds({types:["monomer"],radius:3,rate:10,dt:1,energyCost:0,activationEnergy:0,complementary:true});
  assert.equal(bonds,3);
  assert.equal(biology.polymerize({minLength:3,energyCost:0}),1);
  const polymer=[...runtime.store.entities.values()].find(e=>e.type==="polymer");
  assert.deepEqual(polymer.properties.sequence,["A","U","A","U"]);
  assert.equal(runtime.store.descendants(polymer.id).length,4);
});


test("polymer sequence follows bond topology rather than entity creation order",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:61});
  const a=biology.create("monomer",{x:0,y:0,monomerKind:"A",mass:1});
  const u=biology.create("monomer",{x:1,y:0,monomerKind:"U",mass:1});
  const c=biology.create("monomer",{x:2,y:0,monomerKind:"C",mass:1});
  const g=biology.create("monomer",{x:3,y:0,monomerKind:"G",mass:1});
  runtime.store.link(a.id,c.id,"bond");runtime.store.link(c.id,u.id,"bond");runtime.store.link(u.id,g.id,"bond");
  assert.equal(biology.polymerize({minLength:3,energyCost:0}),1);
  const polymer=[...runtime.store.entities.values()].find(entity=>entity.type==="polymer");
  assert.deepEqual(polymer.properties.sequence,["A","C","U","G"]);
  assert.equal(polymer.properties.topology,"linear");
  assert.equal(polymer.properties.bondCount,3);
  assert.deepEqual(runtime.store.descendants(polymer.id),[a.id,c.id,u.id,g.id]);
});

test("branched monomer clusters are not misrepresented as linear polymers",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:67});
  const monomers=["A","U","A","U"].map((kind,i)=>biology.create("monomer",{x:i,y:0,monomerKind:kind,mass:1}));
  runtime.store.link(monomers[0].id,monomers[1].id,"bond");runtime.store.link(monomers[1].id,monomers[2].id,"bond");runtime.store.link(monomers[1].id,monomers[3].id,"bond");
  assert.equal(biology.polymerize({minLength:3,energyCost:0}),0);
  assert.equal([...runtime.store.entities.values()].filter(entity=>entity.type==="polymer").length,0);
});

test("atomic feedstock can synthesize amphiphiles that assemble into a membrane and vesicle",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:41});
  const centers=Array.from({length:8},(_,i)=>({x:80+Math.cos(i*Math.PI/4)*8,y:80+Math.sin(i*Math.PI/4)*8}));
  for(const center of centers) {
    for(let i=0;i<8;i++)biology.create("atom",{x:center.x+(i%4)*.03,y:center.y+Math.floor(i/4)*.03,atomicNumber:6,elementSymbol:"C",mass:12},.01);
    for(let i=0;i<16;i++)biology.create("atom",{x:center.x+(i%4)*.025,y:center.y+Math.floor(i/4)*.025+.2,atomicNumber:1,elementSymbol:"H",mass:1},.01);
    for(let i=0;i<2;i++)biology.create("atom",{x:center.x+i*.03,y:center.y-.2,atomicNumber:8,elementSymbol:"O",mass:16},.01);
  }
  assert.equal(biology.formFattyAcidBonds({radius:3,rate:50,dt:1,activationEnergy:.025,reactionEnergy:.012}),8);
  assert.equal(biology.assembleAmphiphiles({radius:3}),8);
  const lipids=[...runtime.store.entities.values()].filter(e=>e.type==="lipid");
  assert.equal(lipids.length,8);
  assert.ok(lipids.every(e=>e.properties.formula==="C8H16O2"&&e.properties.headPolarity>.5&&e.properties.tailHydrophobicity>.5));
  assert.equal(biology.selfAssembleMembranes({radius:18,minLipids:8}),1);
  assert.equal(biology.formVesiclesFromMembranes(),1);
  assert.equal(biology.metrics.membranes,1);
  assert.equal(biology.metrics.vesicles,1);
});

test("atomic feedstock produces nucleobase analogues that polymerise into an information chain",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:53});
  const addCluster=(x,kind)=>{
    const counts=kind==="A"?{6:5,1:5,7:5,8:0}:{6:4,1:4,7:2,8:2};
    for(const [atomicNumber,count] of Object.entries(counts))for(let i=0;i<count;i++)biology.create("atom",{x:x+(i%5)*.03,y:30+Math.floor(i/5)*.03,atomicNumber:Number(atomicNumber),mass:atomicNumber==="1"?1:atomicNumber==="6"?12:atomicNumber==="7"?14:16});
  };
  for(const [x,kind] of [[20,"A"],[26,"A"],[32,"A"],[23,"U"],[29,"U"],[35,"U"]])addCluster(x,kind);
  assert.equal(biology.assembleNucleobaseMonomers({radius:1}),6);
  const monomers=[...runtime.store.entities.values()].filter(e=>e.type==="monomer");
  assert.equal(monomers.length,6);
  assert.ok(monomers.every(e=>e.properties.sugarBackbone===false&&e.properties.phosphateGroups===0));
  let bonds=0;
  for(let i=0;i<6;i++)bonds+=biology.formChemicalBonds({types:["monomer"],radius:4,rate:10,dt:1,energyCost:0,activationEnergy:0});
  assert.ok(bonds>=5);
  assert.equal(biology.polymerize({monomerTypes:["monomer"],minLength:3,energyCost:0}),1);
  const polymer=[...runtime.store.entities.values()].find(e=>e.type==="polymer");
  assert.equal(polymer.properties.length,6);
  assert.equal(polymer.properties.polymerClass,"nucleobase-analogue-chain");
  assert.equal(polymer.properties.backboneType,"base-only");
  assert.equal(polymer.properties.translationEligible,false);
  assert.equal(runtime.store.descendants(polymer.id).filter(id=>runtime.store.get(id)?.type==="monomer").length,6);
  assert.deepEqual(biology.translateAllRNA(),[]);
});

test("nearby translated proteins can organise into a catalytic network",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:59});
  biology.create("polymer",{x:20,y:20,sequence:["A","U","A","U","A","U"],mass:6,length:6},1);
  biology.create("polymer",{x:22,y:20,sequence:["C","U","C","U","C","U"],mass:6,length:6},1);
  assert.equal(biology.translateAllRNA().length,2);
  assert.equal(biology.assembleAutocatalyticNetworks({radius:8,minimumCatalyticEfficiency:.2}),1);
  const network=[...runtime.store.entities.values()].find(e=>e.type==="autocatalytic-network");
  assert.equal(network.properties.memberCount,2);
  assert.equal(runtime.store.descendants(network.id).filter(id=>runtime.store.get(id)?.type==="protein").length,2);
});
test("ribose and phosphoric-acid precursors assemble from C/H/O and P/H/O atoms",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:73});
  const add=(x,z,count,mass)=>{for(let i=0;i<count;i++)biology.create("atom",{x:x+(i%4)*.02,y:40+Math.floor(i/4)*.02,atomicNumber:z,elementSymbol:({1:"H",6:"C",7:"N",8:"O",15:"P"})[z],mass});};
  add(10,6,5,12);add(10,8,5,16);add(10,1,10,1);
  add(40,6,5,12);add(40,1,5,1);add(40,7,5,14);
  add(70,15,1,31);add(70,8,4,16);add(70,1,3,1);
  assert.equal(biology.assembleRibose({radius:5}),1);
  assert.equal(biology.assembleNucleobaseMonomers({radius:5}),1);
  assert.equal(biology.assemblePhosphoricAcid({radius:5}),1);
  const sugar=[...runtime.store.entities.values()].find(e=>e.type==="sugar");
  const phosphate=[...runtime.store.entities.values()].find(e=>e.type==="phosphoric-acid");
  assert.equal(sugar.properties.formula,"C5H10O5");
  assert.equal(runtime.store.descendants(sugar.id).length,20);
  assert.equal(phosphate.properties.formula,"H3PO4");
  assert.equal(runtime.store.descendants(phosphate.id).length,8);
  assert.equal(biology.assembleNucleotidePrecursors({radius:40}),1);
  const precursor=[...runtime.store.entities.values()].find(e=>e.type==="nucleotide-precursor");
  assert.ok(precursor);
  assert.equal(precursor.properties.condensationRequired,true);
  assert.equal(precursor.properties.sugarBackbone,false);
  assert.equal(precursor.properties.backboneType,"uncondensed");
  assert.equal(runtime.store.outgoing(precursor.id,"contains").length,3);
  assert.equal(biology.polymerize({monomerTypes:["monomer"],minLength:2,energyCost:0}),0);
});


test("nucleotide condensation conserves atoms and releases two water molecules",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:91});
  const add=(x,z,count,mass)=>{for(let i=0;i<count;i++)biology.create("atom",{x:x+(i%4)*.02,y:40+Math.floor(i/4)*.02,atomicNumber:z,elementSymbol:({1:"H",6:"C",7:"N",8:"O",15:"P"})[z],mass});};
  add(10,6,5,12);add(10,8,5,16);add(10,1,10,1);
  add(40,6,5,12);add(40,1,5,1);add(40,7,5,14);
  add(70,15,1,31);add(70,8,4,16);add(70,1,3,1);
  assert.equal(biology.assembleRibose({radius:5}),1);
  assert.equal(biology.assembleNucleobaseMonomers({radius:5}),1);
  assert.equal(biology.assemblePhosphoricAcid({radius:5}),1);
  assert.equal(biology.assembleNucleotidePrecursors({radius:40}),1);
  assert.equal(biology.condenseNucleotidePrecursors({radius:100}),1);
  const nucleotide=[...runtime.store.entities.values()].find(e=>e.type==="monomer"&&e.properties.polymerRole==="ribonucleotide");
  const waters=[...runtime.store.entities.values()].filter(e=>e.type==="water"&&e.properties.reaction==="nucleotide-condensation");
  assert.ok(nucleotide);
  assert.equal(nucleotide.properties.formula,"C10H14N5O7P");
  assert.equal(nucleotide.properties.sugarBackbone,true);
  assert.equal(nucleotide.properties.phosphateGroups,1);
  assert.equal(runtime.store.descendants(nucleotide.id).filter(id=>runtime.store.get(id)?.type==="atom").length,37);
  assert.equal(waters.length,2);
  assert.deepEqual(waters.map(w=>runtime.store.descendants(w.id).filter(id=>runtime.store.get(id)?.type==="atom").length),[3,3]);
  assert.equal(runtime.store.descendants(nucleotide.id).filter(id=>runtime.store.get(id)?.type==="atom").length+waters.reduce((n,w)=>n+runtime.store.descendants(w.id).filter(id=>runtime.store.get(id)?.type==="atom").length,0),43);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="nucleotide-precursor").length,0);
});
test("phosphodiester-linked ribonucleotides polymerise as translation-eligible RNA",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:92});
  for(const [i,kind] of ["A","U","G"].entries())biology.create("monomer",{x:20+i*2,y:20,mass:37,monomerKind:kind,sugarBackbone:true,phosphateGroups:1,backboneType:"ribose-phosphate",polymerRole:"ribonucleotide",valence:2,bondAffinity:1},0);
  assert.equal(biology.formPhosphodiesterBonds({radius:5,rate:1,energyCost:0}),2);
  assert.equal(biology.polymerize({monomerTypes:["monomer"],minLength:3,energyCost:0}),1);
  const rna=[...runtime.store.entities.values()].find(e=>e.type==="polymer");
  assert.deepEqual(rna.properties.sequence,["A","U","G"]);
  assert.equal(rna.properties.translationEligible,true);
  assert.equal(rna.properties.backboneType,"ribose-phosphate");
  assert.equal(rna.properties.polymerClass,"rna");
});

test("nucleotide condensation conserves atoms and releases two water molecules",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:91});
  const add=(x,z,count,mass)=>{for(let i=0;i<count;i++)biology.create("atom",{x:x+(i%4)*.02,y:40+Math.floor(i/4)*.02,atomicNumber:z,elementSymbol:({1:"H",6:"C",7:"N",8:"O",15:"P"})[z],mass});};
  add(10,6,5,12);add(10,8,5,16);add(10,1,10,1);
  add(40,6,5,12);add(40,1,5,1);add(40,7,5,14);
  add(70,15,1,31);add(70,8,4,16);add(70,1,3,1);
  assert.equal(biology.assembleRibose({radius:5}),1);
  assert.equal(biology.assembleNucleobaseMonomers({radius:5}),1);
  assert.equal(biology.assemblePhosphoricAcid({radius:5}),1);
  assert.equal(biology.assembleNucleotidePrecursors({radius:40}),1);
  assert.equal(biology.condenseNucleotidePrecursors({radius:100}),1);
  const nucleotide=[...runtime.store.entities.values()].find(e=>e.type==="monomer"&&e.properties.polymerRole==="ribonucleotide");
  const waters=[...runtime.store.entities.values()].filter(e=>e.type==="water"&&e.properties.reaction==="nucleotide-condensation");
  assert.ok(nucleotide);
  assert.equal(nucleotide.properties.formula,"C10H14N5O7P");
  assert.equal(nucleotide.properties.sugarBackbone,true);
  assert.equal(nucleotide.properties.phosphateGroups,1);
  assert.equal(runtime.store.descendants(nucleotide.id).filter(id=>runtime.store.get(id)?.type==="atom").length,37);
  assert.equal(waters.length,2);
  assert.deepEqual(waters.map(w=>runtime.store.descendants(w.id).filter(id=>runtime.store.get(id)?.type==="atom").length),[3,3]);
  assert.equal(runtime.store.descendants(nucleotide.id).filter(id=>runtime.store.get(id)?.type==="atom").length+waters.reduce((n,w)=>n+runtime.store.descendants(w.id).filter(id=>runtime.store.get(id)?.type==="atom").length,0),43);
  assert.equal(runtime.store.activeLinks.filter(e=>e.properties?.kind==="phosphoester").length,1);
  assert.equal(runtime.store.activeLinks.filter(e=>e.properties?.kind==="glycosidic").length,1);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="nucleotide-precursor").length,0);
});
test("phosphodiester-linked ribonucleotides polymerise as translation-eligible RNA",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:92});
  for(const [i,kind] of ["A","U","G"].entries())biology.create("monomer",{x:20+i*2,y:20,mass:37,monomerKind:kind,sugarBackbone:true,phosphateGroups:1,backboneType:"ribose-phosphate",polymerRole:"ribonucleotide",valence:2,bondAffinity:1},0);
  assert.equal(biology.formPhosphodiesterBonds({radius:5,rate:1,energyCost:0}),2);
  assert.equal(biology.polymerize({monomerTypes:["monomer"],minLength:3,energyCost:0}),1);
  const rna=[...runtime.store.entities.values()].find(e=>e.type==="polymer");
  assert.deepEqual(rna.properties.sequence,["A","U","G"]);
  assert.equal(rna.properties.translationEligible,true);
  assert.equal(rna.properties.backboneType,"ribose-phosphate");
  assert.equal(rna.properties.polymerClass,"rna");
});

test("primordial feedstock completes the ribose-to-RNA and lipid-to-membrane chain",()=>{
  const runtime=createRuntime(),biology=new EmergenceProgression(runtime,{seed:211});
  const add=(x,y,z,count,mass)=>{for(let i=0;i<count;i++)biology.create("atom",{x:x+(i%5)*.02,y:y+Math.floor(i/5)*.02,atomicNumber:z,elementSymbol:({1:"H",6:"C",7:"N",8:"O",15:"P"})[z],mass},.01)};
  const groups=[
    {x:20,base:[[6,5],[1,5],[7,5],[8,0]]},
    {x:140,base:[[6,4],[1,4],[7,2],[8,2]]},
    {x:260,base:[[6,5],[1,5],[7,5],[8,1]]}
  ];
  for(const group of groups){
    for(const [z,n] of group.base)add(group.x,20,z,n,z===1?1:z);
    add(group.x+20,20,6,5,12);add(group.x+20,20,1,10,1);add(group.x+20,20,8,5,16);
    add(group.x+40,20,15,1,31);add(group.x+40,20,8,4,16);add(group.x+40,20,1,3,1);
  }
  add(380,20,6,2,12);add(380,20,1,5,1);add(380,20,7,1,14);add(380,20,8,2,16);
  for(let lipid=0;lipid<8;lipid++){
    const x=500+lipid*20;
    add(x,20,6,8,12);add(x,20,1,16,1);add(x,20,8,2,16);
  }
  const chemistry=biology.assembleMolecularMatter({
    radius:6,amphiphileRadius:6,organicRadius:6,monomerRadius:6,riboseRadius:6,phosphateRadius:6,
    nucleotideRadius:45,condensationRadius:45,phosphodiesterRadius:150,phosphodiesterRate:1,
    phosphodiesterEnergyCost:0,bondRadius:1,bondRate:0,polymerEnergyCost:0,dt:1
  });
  assert.ok(chemistry.monomers>=3);
  assert.ok([...runtime.store.entities.values()].filter(e=>e.type==="sugar"&&e.properties.sugarKind==="ribose").length>=3);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="phosphoric-acid").length,3);
  assert.equal([...runtime.store.entities.values()].filter(e=>e.type==="nucleotide-precursor").length,0);
  const ribonucleotides=[...runtime.store.entities.values()].filter(e=>e.type==="monomer"&&e.properties.polymerRole==="ribonucleotide");
  assert.ok(ribonucleotides.length>=3);
  for(let i=0;i<4;i++){
    biology.formPhosphodiesterBonds({radius:150,rate:1,dt:1,energyCost:0});
    biology.polymerize({monomerTypes:["monomer"],minLength:3,energyCost:0});
  }
  const rna=[...runtime.store.entities.values()].find(e=>e.type==="polymer"&&e.properties.translationEligible===true);
  assert.ok(rna);
  assert.ok(rna.properties.sequence.length>=3);
  assert.equal(biology.selfAssembleMembranes({radius:200,minLipids:8}),1);
  assert.equal(biology.formVesiclesFromMembranes(),1);
  const report=biology.diagnosePrimordialPathway({radius:100,initialEnergy:runtime.energy.inventory(runtime.store).total});
  assert.ok(report.products.rna>=1);
  assert.equal(report.products.membranes,1);
  assert.equal(report.products.vesicles,1);
  assert.equal(runtime.energy.audit(runtime.store,runtime.energy.inventory(runtime.store).total).balanced,true);
});
