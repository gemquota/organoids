import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {EmergenceProgression} from "../src/emergence.js";
const html=readFileSync(new URL("../accretion.html",import.meta.url),"utf8");
const source=html.match(/<script type="module">([\\s\\S]*?)<\\/script>/)[1].split("import('./src/emergence.js')")[0];
const {createRuntime}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));

test("lipid-origin scenario seeds explicit water and balanced C/H/O feedstock",()=>{
 assert.match(html,/scenario=lipid/);
 assert.match(html,/biology\.create\('water'/);
 assert.match(html,/biology\.assembleAmphiphiles/);
 assert.match(html,/biology\.selfAssembleMembranes/);
 const runtime=createRuntime({width:120,height:80,cols:12,rows:8}),biology=new EmergenceProgression(runtime,{seed:71});
 for(let i=0;i<96;i++)biology.create("atom",{x:60+(i%12)*.1,y:40,atomicNumber:6,elementSymbol:"C",mass:12,valence:4,electronegativity:2.55,heatCapacity:1},.05);
 for(let i=0;i<192;i++)biology.create("atom",{x:60+(i%12)*.1,y:40,atomicNumber:1,elementSymbol:"H",mass:1,valence:1,electronegativity:2.2,heatCapacity:1},.05);
 for(let i=0;i<24;i++)biology.create("atom",{x:60+(i%12)*.1,y:40,atomicNumber:8,elementSymbol:"O",mass:16,valence:2,electronegativity:3.44,heatCapacity:1},.05);
 for(let i=0;i<260;i++)biology.create("water",{x:Math.random()*120,y:Math.random()*80,mass:18,formula:"H2O",polar:true,dipole:1.85,catalogueId:"water",catalogueColor:"#75bde0"},.002);
 const lipids=biology.assembleAmphiphiles({radius:20});
 assert.equal(lipids,12);
 const membranes=biology.selfAssembleMembranes({radius:24,minLipids:8,permeability:.18});
 assert.ok(membranes>=1);
 const membrane=[...runtime.store.entities.values()].find(e=>e.type==="membrane");
 assert.ok(membrane);
 assert.equal(membrane.properties.bilayer,true);
 assert.equal(membrane.properties.leafletCount,2);
 assert.equal(runtime.energy.audit(runtime.store,96*.05+192*.05+24*.05+260*.002).balanced,true);
});
