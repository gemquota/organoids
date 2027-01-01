import {StellarExpansion,STELLAR_EXPANSION_PARAMETERS} from "./stellar-expansion.js";
import { evaluateParameterInfluences } from "./parameter-influences.js";
export {STELLAR_EXPANSION_PARAMETERS };
const ELEMENTS=Object.freeze({H:{mass:1,color:"#d8efff"},He:{mass:4,color:"#ffe4a1"},Li:{mass:7,color:"#d9a7ff"},C:{mass:12,color:"#8fd3c8"},N:{mass:14,color:"#a8e6a1"},O:{mass:16,color:"#8fc4ff"},Ne:{mass:20,color:"#b6a5ff"},Na:{mass:23,color:"#d8b56c"},Mg:{mass:24,color:"#d6b6a0"},Al:{mass:27,color:"#c6c6d8"},Si:{mass:28,color:"#e8a77c"},S:{mass:32,color:"#e9df74"},Ca:{mass:40,color:"#e9c9a8"},Ti:{mass:48,color:"#b4b9c8"},Cr:{mass:52,color:"#9fc4a9"},Mn:{mass:55,color:"#c7a2a2"},Fe:{mass:56,color:"#ff806d"},Co:{mass:59,color:"#8ea9c8"},Ni:{mass:58,color:"#b8c4d8"},Cu:{mass:63,color:"#d68b62"},Zn:{mass:64,color:"#b2c4a0"},Sr:{mass:88,color:"#a8c8ff"},Ba:{mass:137,color:"#c3a6ed"},Au:{mass:197,color:"#f5cf55"},Pb:{mass:208,color:"#8e9aaf"},U:{mass:238,color:"#83d3a5"}});
const ORDER=Object.keys(ELEMENTS),isMetal=e=>e!=="H"&&e!=="He"&&e!=="Li",clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),key=(x,y,s)=>Math.floor(x/s)+","+Math.floor(y/s);
class Quad{
 constructor(x,y,size,depth=0){Object.assign(this,{x,y,size,depth,items:[],children:null,mass:0,cx:0,cy:0})}
 index(b){return(b.y>=this.y+this.size/2?2:0)+(b.x>=this.x+this.size/2?1:0)}
 split(){const h=this.size/2;this.children=[new Quad(this.x,this.y,h,this.depth+1),new Quad(this.x+h,this.y,h,this.depth+1),new Quad(this.x,this.y+h,h,this.depth+1),new Quad(this.x+h,this.y+h,h,this.depth+1)];const old=this.items;this.items=[];for(const b of old)this.children[this.index(b)].insert(b)}
 insert(b){if(!this.children&&(!this.items.length||this.depth>=14||this.size<.02)){this.items.push(b);return}if(!this.children)this.split();this.children[this.index(b)].insert(b)}
 aggregate(){if(this.children){for(const c of this.children)c.aggregate();this.mass=this.children.reduce((s,c)=>s+c.mass,0);this.cx=this.children.reduce((s,c)=>s+c.cx*c.mass,0);this.cy=this.children.reduce((s,c)=>s+c.cy*c.mass,0)}else{this.mass=this.items.reduce((s,b)=>s+b.mass,0);this.cx=this.items.reduce((s,b)=>s+b.x*b.mass,0);this.cy=this.items.reduce((s,b)=>s+b.y*b.mass,0)}if(this.mass){this.cx/=this.mass;this.cy/=this.mass}}
 force(b,theta,G,soft){if(!this.mass)return[0,0];let ax=0,ay=0;const dx=this.cx-b.x,dy=this.cy-b.y,d2=dx*dx+dy*dy+soft*soft,d=Math.sqrt(d2),inside=b.x>=this.x&&b.x<=this.x+this.size&&b.y>=this.y&&b.y<=this.y+this.size;if(!this.children){for(const o of this.items){if(o===b)continue;const x=o.x-b.x,y=o.y-b.y,r2=x*x+y*y+soft*soft,k=G*o.mass/(r2*Math.sqrt(r2));ax+=x*k;ay+=y*k}}else if(!inside&&this.size/d<theta){const k=G*this.mass/(d2*d);ax=dx*k;ay=dy*k}else for(const c of this.children){const f=c.force(b,theta,G,soft);ax+=f[0];ay+=f[1]}return[ax,ay]}
}
function stellarFate(mass){if(mass<36)return{type:"white-dwarf",core:"#ffffff",inner:"#4d9fff",outer:"#4d9fff"};if(mass<42)return{type:"neutron-star",core:"#ffd84a",inner:"#ffffff",outer:"#ffffff"};if(mass<50)return{type:"supernova",core:"#ff3b30",inner:null,outer:"#ffffff"};if(mass<58)return{type:"hypernova",core:"#ff3b30",inner:"#398cff",outer:"#398cff"};if(mass<66)return{type:"pulsar",core:"#ff3b30",inner:null,outer:"#ffd52a"};if(mass<74)return{type:"magnetar",core:"#ff3b30",inner:null,outer:"#b66cff"};return{type:"black-hole",core:"#05070b",inner:"#ffffff",outer:"#ffffff"}}
function treeFor(bodies,w,h){const t=new Quad(0,0,Math.max(w,h));for(const b of bodies)t.insert(b);t.aggregate();return t}
export class StellarEvolution{
 constructor(o={}){this.width=o.width||20000;this.height=o.height||14000;this.seed=(o.seed??20261215)>>>0;this.random=()=>{this.seed=(this.seed+0x6D2B79F5)>>>0;let t=this.seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};this.G=o.G??4000;this.theta=o.theta??.72;this.softening=o.softening??120;this.cloudCellSize=o.cloudCellSize??365;this.cloudMinSize=o.cloudMinSize??16;this.cloudVisibleCount=o.cloudVisibleCount??24;this.cloudTrackRadius=o.cloudTrackRadius??650;this.cloudMaxMembers=o.cloudMaxMembers??500;this.accretionCell=o.accretionCell??120;this.accretionScale=o.accretionScale??1;this.discRadius=o.discRadius??570;this.discInnerRadius=o.discInnerRadius??56;this.discMinAtoms=o.discMinAtoms??8;this.discBlend=o.discBlend??.025;this.formationCell=o.formationCell??152;this.formationDelay=o.formationDelay??12;this.velocityDamping=o.velocityDamping??0.999;this.boundaryBounce=o.boundaryBounce??0.7;this.normalSpeedLimit=o.normalSpeedLimit??5;this.highSpeedLimit=o.highSpeedLimit??14;this.seedVelocity=o.seedVelocity??0.8;this.replenishInterval=o.replenishInterval??2;this.replenishVelocity=o.replenishVelocity??.08;this.cloudLinkFactor=o.cloudLinkFactor??0.9;this.cloudReadinessRadius=o.cloudReadinessRadius??570;this.cloudReadinessAge=o.cloudReadinessAge??12;this.cloudProgressBase=o.cloudProgressBase??24;this.cloudProgressSpan=o.cloudProgressSpan??48;this.cloudProgressWeight=o.cloudProgressWeight??0.35;this.cloudFadeTime=o.cloudFadeTime??5;this.cloudFadeFloor=o.cloudFadeFloor??0.25;this.formationGlobalMin=o.formationGlobalMin??36;this.formationCellMin=o.formationCellMin??12;this.formationNeighbourMin=o.formationNeighbourMin??36;this.formationCandidateRadius=o.formationCandidateRadius??139;this.formationQuantization=o.formationQuantization??30;this.formationCoreRadius=o.formationCoreRadius??57;this.formationCoreMin=o.formationCoreMin??8;this.formationSelectedMax=o.formationSelectedMax??48;this.protostarMassThreshold=o.protostarMassThreshold??24;this.discSearchCells=o.discSearchCells??2;this.discTargetFloor=o.discTargetFloor??12;this.discBlendCap=o.discBlendCap??0.07;this.discRadialCap=o.discRadialCap??0.04;this.discTargetRadiusFloor=o.discTargetRadiusFloor??12;this.burnHydrogenEnd=o.burnHydrogenEnd??0.58;this.burnHeliumEnd=o.burnHeliumEnd??0.7;this.burnCarbonEnd=o.burnCarbonEnd??0.79;this.burnOxygenEnd=o.burnOxygenEnd??0.86;this.burnNeonEnd=o.burnNeonEnd??0.91;this.burnMagnesiumEnd=o.burnMagnesiumEnd??0.95;this.binaryRadiusBase=o.binaryRadiusBase??8;this.binaryRadiusGrowth=o.binaryRadiusGrowth??150;this.binaryUnstableRatio=o.binaryUnstableRatio??1.5;this.binaryOverflowLimit=o.binaryOverflowLimit??0.85;this.binaryShrinkBase=o.binaryShrinkBase??0.015;this.binaryShrinkRate=o.binaryShrinkRate??0.08;this.binaryEnvelopeBase=o.binaryEnvelopeBase??0.0015;this.binaryEnvelopeRate=o.binaryEnvelopeRate??0.006;this.binaryCompactRadius=o.binaryCompactRadius??260;this.binaryCaptureRadius=o.binaryCaptureRadius??420;this.coolingTime=o.coolingTime??5000;this.coolingTemperature=o.coolingTemperature??100000;this.whiteDwarfEjecta=o.whiteDwarfEjecta??0.72;this.supernovaEjecta=o.supernovaEjecta??0.9;this.collapseThresholdScale=clamp(Number(o.collapseThresholdScale??2),1,3);this.turbulence=clamp(Number(o.turbulence??1),0,2);this.gas=[];this.stars=[];this.clouds=[];this.cloudTracks=new Map();this.nextCloudId=1;this.cloudAccumulator=0;this.cloudInterval=o.cloudInterval??1;this.replenishAccumulator=0;this.performanceStats={gravityMs:0,cloudDetectionMs:0,discMs:0,accretionMs:0,formationMs:0,evolutionMs:0,expansionMs:0,totalStepMs:0,cloudUpdates:0};this.coreCandidates=new Map();this.influenceDiagnostics=[];this.elapsed=0;this.nextId=1;this.supernovae=0;this.formedStars=0;this.formedProtostars=0;this.fusionEnergy=0;this.events=[];this.binaries=[];this.binaryAudit={checks:0,invalidOrbits:0,maximumEccentricity:0,commonEnvelopeOrbitalEnergyReleased:0,inspiralEnergyProxy:0,phaseDurations:{}};this.initialGasTargets={H:0,He:0};this.inflowAtoms=0;this.inflowMass=0;this.maxGeneration=1;this.history={atomsCreated:{},cloudObservations:0,protostarsFormed:0,starsFormed:0,generations:{},whiteDwarfs:0,blackDwarfs:0,neutronStars:0,pulsars:0,magnetars:0,blackHoles:0,supernovae:0,hypernovae:0};this.seedGas(o.count??640,o.heliumFraction??.1);this.initialGasTargets={...this.counts};this.expansion=new StellarExpansion(this,o.expansion||{})}
 seedGas(n,heliumFraction,lithiumFraction=.001){for(let i=0;i<n;i++){const draw=this.random(),element=n>=256&&i===n-1?"Li":draw<heliumFraction?"He":"H";this.gas.push({id:this.nextId++,kind:"atom",element,mass:ELEMENTS[element].mass,x:this.random()*this.width,y:this.random()*this.height,vx:(this.random()-.5)*this.seedVelocity*this.turbulence,vy:(this.random()-.5)*this.seedVelocity*this.turbulence});this.history.atomsCreated[element]=(this.history.atomsCreated[element]||0)+1}}
 get totalMass(){return this.gas.reduce((s,b)=>s+b.mass,0)+this.stars.reduce((s,b)=>s+b.mass,0)+(this.expansion?.massInventory||0)}
 get counts(){const c={};for(const b of this.gas)c[b.element]=(c[b.element]||0)+1;return c}
 get gasMetallicity(){let total=0,metals=0;for(const b of this.gas){total+=b.mass;if(isMetal(b.element))metals+=b.mass}return total?metals/total:0}
 get stellarGeneration(){const z=this.gasMetallicity,observed=z>=.03?4:z>=.01?3:z>=.001?2:1;this.maxGeneration=Math.max(this.maxGeneration||1,observed);return this.maxGeneration}
 get unlockedProcesses(){const g=this.stellarGeneration;return ["Primordial hydrogen / helium fusion",...(g>=2?["Carbon, nitrogen and oxygen fusion"]:[]),...(g>=3?["Neon, magnesium and silicon fusion"]:[]),...(g>=4?["Iron-group fusion and neutron-capture yields"]:[])]}
 get currentElements(){const c={};for(const b of this.gas)c[b.element]=(c[b.element]||0)+1;for(const s of this.stars)for(const [e,m] of Object.entries(s.composition||{}))c[e]=(c[e]||0)+Math.floor(m/(ELEMENTS[e]?.mass||1));return c}
 get entityCounts(){const c={gasAtoms:this.gas.length,clouds:this.clouds.length,protostars:0,activeStars:0,whiteDwarfs:0,blackDwarfs:0,neutronStars:0,pulsars:0,magnetars:0,blackHoles:0,binarySystems:this.binaries.length};for(const s of this.stars){if(s.kind==="protostar")c.protostars++;else if(s.kind==="star")c.activeStars++;else if(s.kind==="white-dwarf")c.whiteDwarfs++;else if(s.kind==="black-dwarf")c.blackDwarfs++;else if(s.kind==="neutron-star")c.neutronStars++;else if(s.kind==="pulsar")c.pulsars++;else if(s.kind==="magnetar")c.magnetars++;else if(s.kind==="black-hole")c.blackHoles++}return c}
 snapshot(){return{performance:{...this.performanceStats},time:this.elapsed,gasAtoms:this.gas.length,clouds:this.clouds.length,protostars:this.entityCounts.protostars,activeStars:this.entityCounts.activeStars,remnants:this.entityCounts.whiteDwarfs+this.entityCounts.blackDwarfs+this.entityCounts.neutronStars+this.entityCounts.pulsars+this.entityCounts.magnetars+this.entityCounts.blackHoles,supernovae:this.supernovae,formedStars:this.formedStars,formedProtostars:this.formedProtostars,fusionEnergy:this.fusionEnergy,elements:this.counts,currentElements:this.currentElements,historicalElements:{...this.history.atomsCreated},entities:this.entityCounts,binaries:this.binaries.length,historicalEntities:{...this.history},influenceDiagnostics:this.influenceDiagnostics.slice(-64),historicalEvents:{binarySystemsFormed:this.history.binarySystemsFormed||0,binaryPhaseTransitions:this.history.binaryPhaseTransitions||0,binaryPhases:{detached:this.binaries.filter(b=>b.phase==="detached").length,stableTransfer:this.binaries.filter(b=>b.phase==="stable-transfer").length,commonEnvelope:this.binaries.filter(b=>b.phase==="common-envelope").length,compactInspiral:this.binaries.filter(b=>b.phase==="compact-inspiral").length},binaryOrbitDiagnostics:{bound:this.binaries.filter(b=>b.orbitBound).length,meanEccentricity:this.binaries.length?this.binaries.reduce((s,b)=>s+(b.eccentricity||0),0)/this.binaries.length:0,totalOrbitalAngularMomentum:this.binaries.reduce((s,b)=>s+(b.orbitalAngularMomentum||0),0),maximumHistoricalEccentricity:this.binaryAudit.maximumEccentricity||0,invalidOrbitCount:this.binaryAudit.invalidOrbits||0,phaseDurations:{...this.binaryAudit.phaseDurations}},binaryEnergyDiagnostics:{commonEnvelopeOrbitalEnergyReleased:this.binaryAudit.commonEnvelopeOrbitalEnergyReleased||0,inspiralEnergyProxy:this.binaryAudit.inspiralEnergyProxy||0},rocheLobeOverflowEvents:this.history.rocheLobeOverflowEvents||0,commonEnvelopeEvents:this.history.commonEnvelopeEvents||0,massTransferred:this.history.massTransferred||0,massTransferAngularMomentumResidual:this.history.massTransferAngularMomentumResidual||0,commonEnvelopeEjectaMass:this.history.commonEnvelopeEjectaMass||0,commonEnvelopeRequestedEjectaMass:this.history.commonEnvelopeRequestedEjectaMass||0,commonEnvelopeOrbitalEnergyReleased:this.history.commonEnvelopeOrbitalEnergyReleased||0,inspiralEnergyProxy:this.history.inspiralEnergyProxy||0,supernovaDisruptions:this.history.supernovaDisruptions||0,mergers:this.history.mergers||0,whiteDwarfMergers:this.history.whiteDwarfMergers||0,neutronStarMergers:this.history.neutronStarMergers||0,blackHoleMergers:this.history.blackHoleMergers||0,neutronStarBlackHoleMergers:this.history.neutronStarBlackHoleMergers||0,typeIaSupernovae:this.history.typeIaSupernovae||0,typeIaResidualMassToEnergy:this.history.typeIaResidualMassToEnergy||0},metallicity:this.gasMetallicity,generation:this.stellarGeneration,unlockedProcesses:this.unlockedProcesses,inflowAtoms:this.inflowAtoms,inflowMass:this.inflowMass,totalMass:this.totalMass,expansion:this.expansion?.snapshot()||null}}
 step(delta,options={}){const wantsSnapshot=options.snapshot!==false,dt=clamp(Number(delta)||0,0,2);if(!dt)return wantsSnapshot?this.snapshot():null;const maxSubstep=clamp(Number(options.maxSubstep??.25),.05,1),now=()=>globalThis.performance?.now?.()??Date.now(),totalStart=now(),n=Math.max(1,Math.ceil(dt/maxSubstep)),h=dt/n,stats=this.performanceStats;for(const key of ["gravityMs","cloudDetectionMs","discMs","accretionMs","formationMs","evolutionMs","expansionMs","totalStepMs","cloudUpdates"])stats[key]=0;for(let i=0;i<n;i++){let mark=now();this._gravity(h);stats.gravityMs+=now()-mark;this.cloudAccumulator+=h;if(this.cloudAccumulator>=this.cloudInterval){mark=now();this._updateClouds(this.cloudAccumulator);stats.cloudDetectionMs+=now()-mark;stats.cloudUpdates++;this.cloudAccumulator=0}mark=now();this._shapeDiscs(h);stats.discMs+=now()-mark;mark=now();this._accrete();stats.accretionMs+=now()-mark;mark=now();this._formStars(h);stats.formationMs+=now()-mark;mark=now();this._evolveStars(h);this._evolveRemnants(h);this._evolveBinaries(h);this.replenishAccumulator+=h;if(this.replenishAccumulator>=this.replenishInterval){this._replenishPrimordialGas();this.replenishAccumulator%=this.replenishInterval}stats.evolutionMs+=now()-mark;mark=now();this.expansion?.step(h);stats.expansionMs+=now()-mark;this.elapsed+=h}stats.totalStepMs=now()-totalStart;return wantsSnapshot?this.snapshot():null}
 _gravity(dt){const bodies=[...this.gas,...this.stars],tree=treeFor(bodies,this.width,this.height);for(const b of bodies){const[aX,aY]=tree.force(b,this.theta,this.G,this.softening);const speedLimit=this.G>100000?this.highSpeedLimit:this.normalSpeedLimit;b.vx=clamp((b.vx+aX*dt)*this.velocityDamping,-speedLimit,speedLimit);b.vy=clamp((b.vy+aY*dt)*this.velocityDamping,-speedLimit,speedLimit);b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.x<0){b.x=0;b.vx=Math.abs(b.vx)*this.boundaryBounce}else if(b.x>this.width){b.x=this.width;b.vx=-Math.abs(b.vx)*this.boundaryBounce}if(b.y<0){b.y=0;b.vy=Math.abs(b.vy)*this.boundaryBounce}else if(b.y>this.height){b.y=this.height;b.vy=-Math.abs(b.vy)*this.boundaryBounce}}}
 _updateClouds(dt=1){const cell=this.cloudCellSize,grid=new Map(),seen=new Set(),clusters=[];for(const b of this.gas){const k=key(b.x,b.y,cell);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(b)}for(const seed of this.gas){if(seen.has(seed.id))continue;const members=[],q=[seed];seen.add(seed.id);while(q.length&&members.length<this.cloudMaxMembers){const b=q.pop();members.push(b);const cx=Math.floor(b.x/cell),cy=Math.floor(b.y/cell);for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)for(const o of grid.get((cx+x)+","+ (cy+y))||[])if(!seen.has(o.id)&&Math.hypot(o.x-b.x,o.y-b.y)<cell*this.cloudLinkFactor){seen.add(o.id);q.push(o)}}if(members.length>=this.cloudMinSize){const mass=members.reduce((v,b)=>v+b.mass,0),x=members.reduce((v,b)=>v+b.x*b.mass,0)/mass,y=members.reduce((v,b)=>v+b.y*b.mass,0)/mass;clusters.push({x,y,mass,count:members.length})}}const matched=new Set();for(const c of clusters){let track=null,best=this.cloudTrackRadius;for(const candidate of this.cloudTracks.values()){if(matched.has(candidate.id))continue;const d=Math.hypot(candidate.x-c.x,candidate.y-c.y);if(d<best){best=d;track=candidate}}if(!track){track={id:this.nextCloudId++,x:c.x,y:c.y,age:0,visible:false,visibleAge:0,missingAge:0,count:c.count,mass:c.mass,progress:0};this.cloudTracks.set(track.id,track)}matched.add(track.id);track.x=c.x;track.y=c.y;track.age+=dt;track.missingAge=0;track.count=c.count;track.mass=c.mass;if(track.visible)track.visibleAge+=dt;else if(c.count>=this.cloudVisibleCount&&track.age>=4){track.visible=true;track.visibleAge=0}let readiness=0;for(const candidate of this.coreCandidates.values()){const d=Math.hypot(candidate.x-c.x,candidate.y-c.y);if(d<this.cloudReadinessRadius)readiness=Math.max(readiness,clamp(candidate.age/this.cloudReadinessAge,0,1))}track.progress=Math.max(readiness,clamp((c.count-this.cloudProgressBase)/this.cloudProgressSpan,0,1)*this.cloudProgressWeight)}for(const track of this.cloudTracks.values()){if(!matched.has(track.id)){track.missingAge+=dt;if(track.visible)track.visibleAge+=dt;if(!track.visible||(track.visibleAge>=this.cloudFadeTime&&track.missingAge>=this.cloudFadeTime))this.cloudTracks.delete(track.id)}}this.clouds=[...this.cloudTracks.values()].filter(c=>c.visible).map(c=>({...c,alpha:clamp(1-c.missingAge/this.cloudFadeTime,this.cloudFadeFloor,1)}));this.history.cloudObservations+=clusters.length}
 _replenishPrimordialGas(){let h=0,he=0;for(const atom of this.gas){if(atom.element==="H")h++;else if(atom.element==="He")he++}for(const [element,current] of [["H",h],["He",he]]){const missing=Math.max(0,(this.initialGasTargets[element]||0)-current);for(let i=0;i<missing;i++){this.gas.push({id:this.nextId++,kind:"atom",element,mass:ELEMENTS[element].mass,x:this.random()*this.width,y:this.random()*this.height,vx:(this.random()-.5)*this.replenishVelocity,vy:(this.random()-.5)*this.replenishVelocity});this.inflowAtoms++;this.inflowMass+=ELEMENTS[element].mass;this.history.atomsCreated[element]=(this.history.atomsCreated[element]||0)+1}}}
 _recordInfluence(result,entityId){if(!result.influences.length)return;this.influenceDiagnostics.push({time:this.elapsed,entityId,...result});if(this.influenceDiagnostics.length>128)this.influenceDiagnostics.splice(0,this.influenceDiagnostics.length-128)}
 _shapeDiscs(dt){if(!this.stars.some(p=>p.kind==="protostar"))return;const cell=this.discRadius,grid=new Map();for(const atom of this.gas){const k=key(atom.x,atom.y,cell);let bucket=grid.get(k);if(!bucket)grid.set(k,bucket=[]);bucket.push(atom)}for(const p of this.stars){if(p.kind!=="protostar")continue;const cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell),near=[];for(let y=-this.discSearchCells;y<=this.discSearchCells;y++)for(let x=-this.discSearchCells;x<=this.discSearchCells;x++)for(const atom of grid.get((cx+x)+","+(cy+y))||[])if(Math.hypot(atom.x-p.x,atom.y-p.y)<this.discRadius)near.push(atom);if(near.length<this.discMinAtoms)continue;let L=0,Labs=0;for(const atom of near){const l=(atom.x-p.x)*(atom.vy-p.vy)-(atom.y-p.y)*(atom.vx-p.vx);L+=l;Labs+=Math.abs(l)}const coherence=Labs>0?clamp(Math.abs(L)/Labs,0,1):0,blendResult=evaluateParameterInfluences("discBlend",this.discBlend,{angularMomentumCoherence:coherence});this._recordInfluence(blendResult,p.id);const activeBlend=blendResult.effectiveValue,sign=L<0?-1:1;for(const atom of near){const dx=atom.x-p.x,dy=atom.y-p.y,r=Math.hypot(dx,dy);if(r<this.discInnerRadius||r>this.discRadius)continue;const radial=(dx*(atom.vy-p.vy)-dy*(atom.vx-p.vx))/r,tx=-dy/r*sign,ty=dx/r*sign,target=Math.max(this.discTargetFloor,Math.sqrt(this.G*Math.max(1,p.mass)/Math.max(this.discTargetRadiusFloor,r))),blend=Math.min(this.discBlendCap,dt*activeBlend);atom.vx+=(tx*target-(atom.vx-p.vx))*blend;atom.vy+=(ty*target-(atom.vy-p.vy))*blend;atom.vx-=dx/r*radial*Math.min(this.discRadialCap,dt*this.discBlend*.32);atom.vy-=dy/r*radial*Math.min(this.discRadialCap,dt*this.discBlend*.32)}}}
 _accrete(){if(!this.gas.length||!this.stars.some(s=>s.kind==="protostar"||s.kind==="star"))return;const cell=this.accretionCell,grid=new Map(),used=new Set();for(const atom of this.gas){const k=key(atom.x,atom.y,cell);let bucket=grid.get(k);if(!bucket)grid.set(k,bucket=[]);bucket.push(atom)}for(const s of this.stars){if(s.kind!=="protostar"&&s.kind!=="star")continue;const nearby=grid.get(key(s.x,s.y,cell))||[],density=clamp(nearby.length/32,0,1),accretionResult=evaluateParameterInfluences("accretionScale",this.accretionScale,{localGasDensity:density});this._recordInfluence(accretionResult,s.id);const radius=Math.max(16,Math.min(164,(s.kind==="protostar"?32:51)+Math.sqrt(s.mass)*2.2)*accretionResult.effectiveValue),cx=Math.floor(s.x/cell),cy=Math.floor(s.y/cell);for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)for(const atom of grid.get((cx+x)+","+(cy+y))||[]){if(used.has(atom)||Math.hypot(atom.x-s.x,atom.y-s.y)>radius)continue;this._add(s,atom.element,atom.mass);s.mass+=atom.mass;s.x+=(atom.x-s.x)*atom.mass/s.mass;s.y+=(atom.y-s.y)*atom.mass;used.add(atom)}}if(used.size)this.gas=this.gas.filter(atom=>!used.has(atom))}
 _formStars(dt){const threshold=this.collapseThresholdScale;if(this.gas.length<this.formationGlobalMin*threshold)return;const cell=this.formationCell,grid=new Map();for(const b of this.gas){const k=key(b.x,b.y,cell);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(b)}const candidates=[];for(const [k,items] of grid){if(items.length<this.formationCellMin*threshold)continue;const [cx,cy]=k.split(",").map(Number),members=[];for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)members.push(...(grid.get((cx+x)+","+ (cy+y))||[]));if(members.length<this.formationNeighbourMin*threshold)continue;const mass=members.reduce((v,b)=>v+b.mass,0),x=members.reduce((v,b)=>v+b.x*b.mass,0)/mass,y=members.reduce((v,b)=>v+b.y*b.mass,0)/mass;if(members.filter(b=>Math.hypot(b.x-x,b.y-y)<this.formationCandidateRadius).length>=30*threshold)candidates.push({key:Math.round(x/this.formationQuantization)+","+Math.round(y/this.formationQuantization),members,x,y})}const live=new Set();for(const c of candidates){live.add(c.key);const old=this.coreCandidates.get(c.key)||{age:0,x:c.x,y:c.y};old.age+=dt;old.x=c.x;old.y=c.y;this.coreCandidates.set(c.key,old);const candidateMass=c.members.reduce((sum,b)=>sum+b.mass,0),candidateMetallicity=c.members.reduce((sum,b)=>sum+(isMetal(b.element)?b.mass:0),0)/Math.max(1e-9,candidateMass),formationDelayResult=evaluateParameterInfluences("formationDelay",this.formationDelay,{localMetallicity:candidateMetallicity});this._recordInfluence(formationDelayResult,null);if(old.age<formationDelayResult.effectiveValue)continue;const core=c.members.filter(b=>Math.hypot(b.x-c.x,b.y-c.y)<this.formationCoreRadius);if(core.length<this.formationCoreMin*threshold)continue;const selected=core.slice(0,Math.min(this.formationSelectedMax,core.length)),localMetallicity=selected.reduce((sum,b)=>sum+(isMetal(b.element)?b.mass:0),0)/Math.max(1e-9,selected.reduce((sum,b)=>sum+b.mass,0)),generation=localMetallicity>=.03?4:localMetallicity>=.01?3:localMetallicity>=.001?2:1,mass=selected.reduce((v,b)=>v+b.mass,0),p={id:this.nextId++,kind:"protostar",generation,mass,x:selected.reduce((v,b)=>v+b.x*b.mass,0)/mass,y:selected.reduce((v,b)=>v+b.y*b.mass,0)/mass,vx:selected.reduce((v,b)=>v+b.vx*b.mass,0)/mass,vy:selected.reduce((v,b)=>v+b.vy*b.mass,0)/mass,age:0,lifetime:80+this.random()*40,composition:{},generation,initialMass:mass,discRadius:570,fate:stellarFate(mass),lineage:{progenitorId:null,progenitorMass:mass,generation:generation===1?1:generation===2?2:3,cosmicPopulation:generation===1?"Pop III":generation===2?"Pop II":"Pop I",formationMetallicity:localMetallicity,stageHistory:[{taxonomyId:"protostar",time:this.elapsed,duration:0}],finalRemnantClass:null,eventHistory:[],elementalYield:{}}};for(const b of selected)this._add(p,b.element,b.mass);const ids=new Set(selected.map(b=>b.id));this.gas=this.gas.filter(b=>!ids.has(b.id));this.stars.push(p);this.formedProtostars++;this.history.protostarsFormed++;this.events.push({type:"protostar-formation",time:this.elapsed,id:p.id,mass,atoms:selected.length,generation});this.coreCandidates.delete(c.key)}for(const k of [...this.coreCandidates.keys()])if(!live.has(k))this.coreCandidates.delete(k);for(const p of this.stars){if(p.kind==="protostar"&&p.mass>=this.protostarMassThreshold){p.kind="star";p.age=0;p.initialMass=p.mass;p.fate=stellarFate(p.initialMass);if(p.lineage)p.lineage.stageHistory.push({taxonomyId:"main-sequence",time:this.elapsed,duration:0});p.lifetime=35+this.random()*20;this.formedStars++;this.history.starsFormed++;this.history.generations[p.generation]=(this.history.generations[p.generation]||0)+1;this.events.push({type:"star-formation",time:this.elapsed,id:p.id,mass:p.mass,atoms:Object.values(p.composition).reduce((v,n)=>v+n,0),generation:p.generation,metallicity:this.gasMetallicity,from:"protostar"})}}}
 _add(s,e,m){s.composition[e]=(s.composition[e]||0)+m}
 _burn(s,from,to,amount,efficiency){const burn=Math.min(s.composition[from]||0,Math.max(0,amount));if(!burn)return;s.composition[from]-=burn;s.composition[to]=(s.composition[to]||0)+burn*efficiency;this.fusionEnergy+=burn*(1-efficiency);s.mass-=burn*(1-efficiency)}
 _evolveStars(dt){for(const s of this.stars){if(s.kind!=="star")continue;s.age+=dt;const t=s.age/s.lifetime,m=s.initialMass,g=s.generation||1;if(t<this.burnHydrogenEnd)this._burn(s,"H","He",m*.7*dt/(s.lifetime*.58),.993);else if(t<this.burnHeliumEnd)this._burn(s,"He","C",m*.30*dt/(s.lifetime*.12),.99);else if(m>=36&&t<this.burnCarbonEnd)this._burn(s,"C","O",m*.22*dt/(s.lifetime*.09),.985);else if(m>=36&&t<this.burnOxygenEnd)this._burn(s,"O","Ne",m*.12*dt/(s.lifetime*.07),.98);else if(m>=42&&t<this.burnNeonEnd)this._burn(s,"Ne","Mg",m*.09*dt/(s.lifetime*.05),.975);else if(m>=42&&t<this.burnMagnesiumEnd)this._burn(s,"Mg","Si",m*.07*dt/(s.lifetime*.04),.97);else if(m>=50&&t<.985){this._burn(s,"Si","Fe",m*.08*dt/(s.lifetime*.035),.96);this._burn(s,"C","N",m*.025*dt/(s.lifetime*.035),.99)}else if(m>=50){this._burn(s,"Fe","Ni",m*.012*dt/(s.lifetime*.015),.95);this._burn(s,"O","S",m*.02*dt/(s.lifetime*.015),.97);this._burn(s,"Si","Ca",m*.012*dt/(s.lifetime*.015),.97)}if(s.age>=s.lifetime)this._supernova(s)}}
 _transferEnvelope(donor,receiver,fraction){
  const amount=Math.max(0,Math.min(donor.mass*.04,donor.mass*fraction));
  if(!amount)return 0;
  const binary=this.binaries.find(item=>(item.primaryId===donor.id&&item.secondaryId===receiver.id)||(item.secondaryId===donor.id&&item.primaryId===receiver.id));
  const dx=receiver.x-donor.x,dy=receiver.y-donor.y,r=Math.max(1e-9,Math.hypot(dx,dy));
  const beforeTotal=donor.mass+receiver.mass,beforeReduced=donor.mass*receiver.mass/Math.max(1e-9,beforeTotal);
  const beforeL=binary?.orbitalAngularMomentum??beforeReduced*(dx*(receiver.vy-donor.vy)-dy*(receiver.vx-donor.vx));
  const total=Math.max(1,donor.mass),ratio=amount/total;
  for(const [element,mass] of Object.entries(donor.composition||{})){
    const moved=mass*ratio;if(moved<=0)continue;
    donor.composition[element]-=moved;
    receiver.composition=receiver.composition||{};
    receiver.composition[element]=(receiver.composition[element]||0)+moved;
  }
  donor.mass-=amount;receiver.mass+=amount;
  if(binary){
    // Conservative transfer: retain orbital angular momentum while the reduced mass changes.
    const totalMass=donor.mass+receiver.mass,reduced=donor.mass*receiver.mass/Math.max(1e-9,totalMass);
    const ux=dx/r,uy=dy/r,tx=-uy,ty=ux;
    const dvx=receiver.vx-donor.vx,dvy=receiver.vy-donor.vy;
    const radial=dvx*ux+dvy*uy;
    const oldTangential=dvx*tx+dvy*ty;
    const desiredTangential=beforeL/Math.max(1e-9,reduced*r);
    const delta=desiredTangential-oldTangential;
    const comX=(donor.vx*donor.mass+receiver.vx*receiver.mass)/Math.max(1e-9,totalMass);
    const comY=(donor.vy*donor.mass+receiver.vy*receiver.mass)/Math.max(1e-9,totalMass);
    const relativeX=radial*ux+desiredTangential*tx,relativeY=radial*uy+desiredTangential*ty;
    donor.vx=comX-receiver.mass/totalMass*relativeX;donor.vy=comY-receiver.mass/totalMass*relativeY;
    receiver.vx=comX+donor.mass/totalMass*relativeX;receiver.vy=comY+donor.mass/totalMass*relativeY;
    const afterL=reduced*(dx*(receiver.vy-donor.vy)-dy*(receiver.vx-donor.vx));
    binary.massTransferAngularMomentumResidual=(binary.massTransferAngularMomentumResidual||0)+(afterL-beforeL);
    binary.orbitalAngularMomentum=afterL;
    this.history.massTransferAngularMomentumResidual=(this.history.massTransferAngularMomentumResidual||0)+(afterL-beforeL);
  }
  if(receiver.kind==="star"){
    receiver.initialMass=(receiver.initialMass||receiver.mass-amount)+amount*.25;
    receiver.age=Math.max(0,(receiver.age||0)-amount/Math.max(1,receiver.mass)*receiver.lifetime*.35);
  }
  this.history.massTransferred=(this.history.massTransferred||0)+amount;
  return amount;
}
_ejectBinaryEnvelope(donor,fraction){
  const amount=Math.max(0,Math.min(donor.mass*.025,donor.mass*fraction));
  if(!amount)return 0;
  const total=Math.max(1,donor.mass),ratio=amount/total;
  let actualEjected=0;
  for(const [element,mass] of Object.entries(donor.composition||{})){
    const unit=ELEMENTS[element].mass,count=Math.floor(mass*ratio/unit);
    if(!count)continue;
    const moved=count*unit;donor.composition[element]-=moved;actualEjected+=moved;
    for(let i=0;i<count;i++){const angle=this.random()*Math.PI*2,speed=1.2+this.random();this.gas.push({id:this.nextId++,kind:"atom",element,mass:unit,x:clamp(donor.x+Math.cos(angle)*7,0,this.width),y:clamp(donor.y+Math.sin(angle)*7,0,this.height),vx:donor.vx+Math.cos(angle)*speed,vy:donor.vy+Math.sin(angle)*speed});this.history.atomsCreated[element]=(this.history.atomsCreated[element]||0)+1}
  }
  donor.mass=Object.values(donor.composition).reduce((sum,value)=>sum+value,0);
  this.history.commonEnvelopeEjectaMass=(this.history.commonEnvelopeEjectaMass||0)+actualEjected;
  this.history.commonEnvelopeRequestedEjectaMass=(this.history.commonEnvelopeRequestedEjectaMass||0)+amount;
  return actualEjected;
}
 _resolveBinaryMassLoss(star,preMass,postMass,kind){
  const binary=this.binaries.find(item=>item.primaryId===star.id||item.secondaryId===star.id);
  if(!binary)return;
  const partnerId=binary.primaryId===star.id?binary.secondaryId:binary.primaryId;
  const partner=this.stars.find(item=>item.id===partnerId);
  if(!partner){this.binaries=this.binaries.filter(item=>item!==binary);return}
  const totalBefore=preMass+partner.mass,totalAfter=postMass+partner.mass,lost=Math.max(0,preMass-postMass);
  const sudden=kind!=="white-dwarf"&&kind!=="black-hole";
  const kick=sudden?(.4+this.random()*2.2):0,angle=this.random()*Math.PI*2;
  const kickX=Math.cos(angle)*kick,kickY=Math.sin(angle)*kick;
  // A natal kick acts on the compact remnant, not directly on its companion.
  star.vx+=kickX;star.vy+=kickY;
  const dx=partner.x-star.x,dy=partner.y-star.y,r=Math.max(1,Math.hypot(dx,dy));
  const dvx=partner.vx-star.vx,dvy=partner.vy-star.vy;
  const postSpecificEnergy=.5*(dvx*dvx+dvy*dvy)-this.G*totalAfter/Math.sqrt(r*r+this.softening*this.softening);
  const disrupted=postSpecificEnergy>=0||(sudden&&lost>totalBefore*.5);
  if(disrupted){
    this.binaries=this.binaries.filter(item=>item!==binary);
    this.history.supernovaDisruptions=(this.history.supernovaDisruptions||0)+1;
    this.events.push({type:"binary-disruption",time:this.elapsed,explodingStarId:star.id,companionId:partner.id,massLost:lost,natalKick:kick,postSpecificOrbitalEnergy:postSpecificEnergy});
  }else{
    binary.lastMassLoss=lost;
    binary.lastNatalKick=kick;
    this._measureBinaryOrbit(binary,star,partner);
    this.events.push({type:"binary-orbit-expansion",time:this.elapsed,starId:star.id,massLost:lost,natalKick:kick,newSeparation:binary.separation,semiMajorAxis:binary.semiMajorAxis,eccentricity:binary.eccentricity});
  }
}
 _measureBinaryOrbit(binary,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1e-9,Math.hypot(dx,dy));
  const dvx=b.vx-a.vx,dvy=b.vy-a.vy,relativeSpeed2=dvx*dvx+dvy*dvy;
  const total=Math.max(1e-9,a.mass+b.mass),gravitational=this.G*total;
  const specificEnergy=.5*relativeSpeed2-gravitational/Math.sqrt(d*d+this.softening*this.softening);
  const specificAngularMomentum=dx*dvy-dy*dvx;
  const eccentricity=Math.sqrt(Math.max(0,1+(2*specificEnergy*specificAngularMomentum*specificAngularMomentum)/(gravitational*gravitational)));
  const reducedMass=a.mass*b.mass/total;
  const semiMajorAxis=specificEnergy<0?-gravitational/(2*specificEnergy):Infinity;
  binary.separation=d;binary.specificOrbitalEnergy=specificEnergy;
  binary.specificAngularMomentum=specificAngularMomentum;
  binary.orbitalAngularMomentum=reducedMass*specificAngularMomentum;
  binary.eccentricity=Number.isFinite(eccentricity)?eccentricity:0;
  binary.semiMajorAxis=Number.isFinite(semiMajorAxis)?semiMajorAxis:0;
  binary.orbitalPeriod=semiMajorAxis>0?2*Math.PI*Math.sqrt(semiMajorAxis**3/gravitational):0;
  binary.orbitBound=specificEnergy<0;
  this.binaryAudit.maximumEccentricity=Math.max(this.binaryAudit.maximumEccentricity||0,binary.eccentricity);
  this.binaryAudit.checks++;
  if(![d,specificEnergy,specificAngularMomentum,binary.eccentricity,binary.orbitalAngularMomentum].every(Number.isFinite)||binary.eccentricity<0){this.binaryAudit.invalidOrbits++;binary.orbitValid=false}else binary.orbitValid=true;
  return {distance:d,specificEnergy,specificAngularMomentum,eccentricity:binary.eccentricity,semiMajorAxis:binary.semiMajorAxis,orbitalAngularMomentum:binary.orbitalAngularMomentum};
}
_setBinaryPhase(binary,phase,details={}){
  if(binary.phase===phase)return;
  const previous=binary.phase||"detached",elapsedInPreviousPhase=binary.phaseAge||0;
  binary.phase=phase;binary.phaseAge=0;binary.phaseChangedAt=this.elapsed;
  binary.phaseHistory=binary.phaseHistory||[];
  binary.phaseHistory.push({from:previous,to:phase,time:this.elapsed,...details});
  binary.phaseDurationByPhase=binary.phaseDurationByPhase||{};
  this.binaryAudit.phaseDurations[previous]=(this.binaryAudit.phaseDurations[previous]||0)+elapsedInPreviousPhase;
  binary.phaseDurationByPhase[previous]=(binary.phaseDurationByPhase[previous]||0)+elapsedInPreviousPhase;
  this.history.binaryPhaseTransitions=(this.history.binaryPhaseTransitions||0)+1;
  this.events.push({type:"binary-phase-transition",time:this.elapsed,binaryId:binary.id,from:previous,to:phase,...details});
}
_auditBinaryOrbit(binary,a,b){
  const values=[a.mass,b.mass,a.x,a.y,b.x,b.y,a.vx,a.vy,b.vx,b.vy,binary.separation,binary.eccentricity,binary.semiMajorAxis];
  const valid=values.every(Number.isFinite)&&a.mass>0&&b.mass>0&&binary.separation>0&&binary.eccentricity>=0;
  binary.auditValid=valid;
  if(!valid){this.binaryAudit.invalidOrbits++;this.events.push({type:"binary-orbit-audit-warning",time:this.elapsed,binaryId:binary.id,primaryId:a.id,secondaryId:b.id});}
  return valid;
}
_contractBinaryOrbit(a,b,factor){
  const cx=(a.x*a.mass+b.x*b.mass)/Math.max(1,a.mass+b.mass);
  const cy=(a.y*a.mass+b.y*b.mass)/Math.max(1,a.mass+b.mass);
  a.x=cx+(a.x-cx)*factor;a.y=cy+(a.y-cy)*factor;
  b.x=cx+(b.x-cx)*factor;b.y=cy+(b.y-cy)*factor;
}
_evolveBinaries(dt){
  const byId=new Map(this.stars.map(s=>[s.id,s]));
  const active=[],occupied=new Set();
  for(const binary of this.binaries){
    const a=byId.get(binary.primaryId),b=byId.get(binary.secondaryId);
    if(!a||!b)continue;
    occupied.add(a.id);occupied.add(b.id);
    let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    this._measureBinaryOrbit(binary,a,b);binary.age=(binary.age||0)+dt;
    binary.phase=binary.phase||"detached";binary.phaseAge=(binary.phaseAge||0)+dt;
    const compact=new Set(["white-dwarf","black-dwarf","neutron-star","pulsar","magnetar","black-hole"]);
    // Roche-lobe overflow: a late main-sequence star expands and transfers its envelope.
    if(a.kind==="star"&&b.kind==="star"){
      const phaseA=clamp((a.age||0)/Math.max(1,a.lifetime||1),0,1),phaseB=clamp((b.age||0)/Math.max(1,b.lifetime||1),0,1);
      const radiusA=this.binaryRadiusBase+this.binaryRadiusGrowth*Math.pow(phaseA,3),radiusB=this.binaryRadiusBase+this.binaryRadiusGrowth*Math.pow(phaseB,3);
      const qA=a.mass/Math.max(.1,b.mass),qB=1/qA;
      const rocheA=.49*Math.pow(qA,2/3)/( .6*Math.pow(qA,2/3)+Math.log(1+Math.pow(qA,1/3)) )*d;
      const rocheB=.49*Math.pow(qB,2/3)/( .6*Math.pow(qB,2/3)+Math.log(1+Math.pow(qB,1/3)) )*d;
      const donor=radiusA>rocheA?a:radiusB>rocheB?b:null;
      const receiver=donor===a?b:a;
      if(donor){
        const donorRadius=donor===a?radiusA:radiusB,roche=donor===a?rocheA:rocheB;
        const overflow=clamp((donorRadius/Math.max(1,roche)-1),0,2);
        const ratio=donor.mass/Math.max(.1,receiver.mass);
        const unstable=ratio>this.binaryUnstableRatio||overflow>this.binaryOverflowLimit;
        if(unstable){
          if(!binary.commonEnvelope)this._setBinaryPhase(binary,"common-envelope",{donorId:donor.id,accretorId:receiver.id});
          binary.commonEnvelope=true;binary.commonEnvelopeAge=(binary.commonEnvelopeAge||0)+dt;
          const shrink=clamp(dt*(this.binaryShrinkBase+this.binaryShrinkRate*overflow),0,.12);
          const beforeOrbitalEnergy=binary.specificOrbitalEnergy*(a.mass*b.mass/Math.max(1,a.mass+b.mass));
          this._contractBinaryOrbit(a,b,1-shrink);
          this._measureBinaryOrbit(binary,a,b);
          const afterOrbitalEnergy=binary.specificOrbitalEnergy*(a.mass*b.mass/Math.max(1,a.mass+b.mass));
          const released=Math.max(0,beforeOrbitalEnergy-afterOrbitalEnergy);
          binary.commonEnvelopeOrbitalEnergyReleased=(binary.commonEnvelopeOrbitalEnergyReleased||0)+released;
          this.binaryAudit.commonEnvelopeOrbitalEnergyReleased+=released;
          this.history.commonEnvelopeOrbitalEnergyReleased=(this.history.commonEnvelopeOrbitalEnergyReleased||0)+released;
          binary.separation=Math.hypot(b.x-a.x,b.y-a.y);binary.semiMajorAxis=binary.separation;
          const envelopeFraction=clamp(dt*(this.binaryEnvelopeBase+this.binaryEnvelopeRate*overflow),0,.08);
          this._transferEnvelope(donor,receiver,envelopeFraction*.35);
          const ejectFraction=envelopeFraction*.65;
          this._ejectBinaryEnvelope(donor,ejectFraction);
          if(!binary.commonEnvelopeRecorded){binary.commonEnvelopeRecorded=true;this.history.commonEnvelopeEvents=(this.history.commonEnvelopeEvents||0)+1;this.events.push({type:"common-envelope-entry",time:this.elapsed,donorId:donor.id,accretorId:receiver.id,separation:d})}
        }else{
          this._setBinaryPhase(binary,"stable-transfer",{donorId:donor.id,accretorId:receiver.id});
          binary.commonEnvelope=false;
          const transfer=clamp(dt*(.002+.018*overflow),0,.04);
          this._transferEnvelope(donor,receiver,transfer);
          binary.massTransferRate=transfer/Math.max(dt,1e-9);
          if(!binary.massTransferRecorded){binary.massTransferRecorded=true;this.history.rocheLobeOverflowEvents=(this.history.rocheLobeOverflowEvents||0)+1;this.events.push({type:"roche-lobe-overflow",time:this.elapsed,donorId:donor.id,accretorId:receiver.id,separation:d})}
        }
      }else if(binary.phase==="stable-transfer"||binary.phase==="common-envelope"){
        binary.massTransferRate=0;this._setBinaryPhase(binary,"detached");
      }
    }
    if(compact.has(a.kind)&&compact.has(b.kind)&&d<this.binaryCompactRadius){
      this._setBinaryPhase(binary,"compact-inspiral");
      const massFactor=Math.max(.25,(a.mass*b.mass)/1600);
      const decay=clamp(dt/Math.max(30,1800*Math.pow(d/260,4)/massFactor),0,.15);
      const separationBefore=d;
      const total=Math.max(1,a.mass+b.mass),cx=(a.x*a.mass+b.x*b.mass)/total,cy=(a.y*a.mass+b.y*b.mass)/total;
      a.x=cx+(a.x-cx)*(1-decay);a.y=cy+(a.y-cy)*(1-decay);
      b.x=cx+(b.x-cx)*(1-decay);b.y=cy+(b.y-cy)*(1-decay);
      const vx=(a.vx*a.mass+b.vx*b.mass)/total,vy=(a.vy*a.mass+b.vy*b.mass)/total;
      a.vx=vx+(a.vx-vx)*(1+decay*.5);a.vy=vy+(a.vy-vy)*(1+decay*.5);
      b.vx=vx+(b.vx-vx)*(1+decay*.5);b.vy=vy+(b.vy-vy)*(1+decay*.5);
      binary.separation=Math.hypot(b.x-a.x,b.y-a.y);binary.semiMajorAxis=binary.separation;
      const energyProxy=Math.max(0,(1/Math.max(1,binary.separation)-1/Math.max(1,separationBefore))*a.mass*b.mass);
      binary.inspiralEnergyProxy=(binary.inspiralEnergyProxy||0)+energyProxy;
      this.binaryAudit.inspiralEnergyProxy+=energyProxy;
      this.history.inspiralEnergyProxy=(this.history.inspiralEnergyProxy||0)+energyProxy;
    }
    if(binary.phase==="compact-inspiral"&&!(compact.has(a.kind)&&compact.has(b.kind)))this._setBinaryPhase(binary,"detached");
    if(binary.separation<=38){this._mergeBinary(binary,a,b);continue}
    this._auditBinaryOrbit(binary,a,b);
    active.push(binary);
  }
  this.binaries=active;
  const eligible=this.stars.filter(s=>s.kind==="star"||["white-dwarf","black-dwarf","neutron-star","pulsar","magnetar","black-hole"].includes(s.kind));
  for(let i=0;i<eligible.length;i++){
    const a=eligible[i];if(occupied.has(a.id))continue;
    for(let j=i+1;j<eligible.length;j++){
      const b=eligible[j];if(occupied.has(b.id))continue;
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
      if(d>this.binaryCaptureRadius||d<1)continue;
      const dvx=b.vx-a.vx,dvy=b.vy-a.vy,specific=.5*(dvx*dvx+dvy*dvy)-this.G*(a.mass+b.mass)/Math.sqrt(d*d+this.softening*this.softening);
      if(specific>=0)continue;
      const binary={id:this.nextId++,primaryId:a.id,secondaryId:b.id,formedAt:this.elapsed,age:0,separation:d,semiMajorAxis:d,eccentricity:0,phase:"detached",phaseAge:0,phaseChangedAt:this.elapsed,phaseHistory:[],specificOrbitalEnergy:specific};
      this._measureBinaryOrbit(binary,a,b);this.binaries.push(binary);
      occupied.add(a.id);occupied.add(b.id);
      this.history.binarySystemsFormed=(this.history.binarySystemsFormed||0)+1;
      this.events.push({type:"binary-formation",time:this.elapsed,primaryId:a.id,secondaryId:b.id,separation:d});
      break;
    }
  }
}
_mergeBinary(binary,a,b){
  const kinds=[a.kind,b.kind],hasBH=kinds.includes("black-hole"),hasNS=kinds.some(k=>["neutron-star","pulsar","magnetar"].includes(k)),bothWD=kinds.every(k=>["white-dwarf","black-dwarf"].includes(k)),bothNS=kinds.every(k=>["neutron-star","pulsar","magnetar"].includes(k)),total=a.mass+b.mass;
  const eventType=bothWD?"white-dwarf-merger":bothNS?"neutron-star-merger":hasBH&&hasNS?"neutron-star-black-hole-merger":hasBH?"black-hole-merger":"stellar-merger";
  const composition={};for(const source of [a.composition||{},b.composition||{}])for(const [e,m] of Object.entries(source))composition[e]=(composition[e]||0)+m;
  const typeIa=bothWD&&total>=68;
  const productKind=typeIa?null:hasBH||(bothNS&&total>=78)?"black-hole":bothNS?"neutron-star":bothWD?"white-dwarf":"star";
  const ejectFraction=typeIa?1:bothWD?.12:bothNS?.04:hasBH?.015:.08;
  for(const e of ORDER){
    const unit=ELEMENTS[e].mass,n=Math.floor((composition[e]||0)*ejectFraction/unit);
    if(!n)continue;
    const mass=n*unit;composition[e]-=mass;
    for(let i=0;i<n;i++){const angle=this.random()*Math.PI*2,speed=typeIa?5:2;this.gas.push({id:this.nextId++,kind:"atom",element:e,mass:unit,x:clamp((a.x+b.x)/2+Math.cos(angle)*8,0,this.width),y:clamp((a.y+b.y)/2+Math.sin(angle)*8,0,this.height),vx:(a.vx+b.vx)/2+Math.cos(angle)*speed,vy:(a.vy+b.vy)/2+Math.sin(angle)*speed});this.history.atomsCreated[e]=(this.history.atomsCreated[e]||0)+1}
  }
  const mass=Object.values(composition).reduce((sum,value)=>sum+value,0);
  const index=this.stars.findIndex(s=>s.id===b.id);if(index>=0)this.stars.splice(index,1);
  const primaryIndex=this.stars.findIndex(s=>s.id===a.id);
  if(typeIa){
    // Whole-system disruption leaves fractional sub-particle remainders after integer atom emission.
    // Fold only that discretisation remainder into the energy ledger so total mass+energy closes.
    this.fusionEnergy+=mass;
    this.history.typeIaResidualMassToEnergy=(this.history.typeIaResidualMassToEnergy||0)+mass;
    if(primaryIndex>=0)this.stars.splice(primaryIndex,1);
  }
  else{
    const combined={...a,kind:productKind,mass,composition,x:(a.x*a.mass+b.x*b.mass)/Math.max(1,total),y:(a.y*a.mass+b.y*b.mass)/Math.max(1,total),vx:(a.vx*a.mass+b.vx*b.mass)/Math.max(1,total),vy:(a.vy*a.mass+b.vy*b.mass)/Math.max(1,total),age:0,initialMass:total,remnantAge:0};
    if(productKind==="white-dwarf"){combined.coolingAge=0;combined.coolingTime=this.coolingTime;combined.initialTemperature=this.coolingTemperature;combined.temperature=100000;combined.luminosity=1}
    if(productKind==="star"){combined.lifetime=35+this.random()*20;combined.fate=stellarFate(total)}
    if(combined.lineage){combined.lineage.finalRemnantClass=productKind;combined.lineage.eventHistory=[...(combined.lineage.eventHistory||[]),{type:eventType,time:this.elapsed,partnerId:b.id}]}
    if(primaryIndex>=0)this.stars[primaryIndex]=combined;else this.stars.push(combined);
  }
  this.history.mergers=(this.history.mergers||0)+1;
  const counter=eventType==="white-dwarf-merger"?"whiteDwarfMergers":eventType==="neutron-star-merger"?"neutronStarMergers":eventType==="black-hole-merger"?"blackHoleMergers":eventType==="neutron-star-black-hole-merger"?"neutronStarBlackHoleMergers":null;
  if(counter)this.history[counter]=(this.history[counter]||0)+1;
  if(productKind==="black-hole")this.history.blackHoles=(this.history.blackHoles||0)+1;else if(productKind==="neutron-star")this.history.neutronStars=(this.history.neutronStars||0)+1;else if(productKind==="white-dwarf")this.history.whiteDwarfs=(this.history.whiteDwarfs||0)+1;if(typeIa){this.history.typeIaSupernovae=(this.history.typeIaSupernovae||0)+1;this.history.supernovae=(this.history.supernovae||0)+1;this.supernovae++}
  this.events.push({type:typeIa?"type-ia-supernova":eventType,time:this.elapsed,primaryId:a.id,secondaryId:b.id,progenitorMass:total,ejectaMass:total-mass,remnant:productKind});
}
_evolveRemnants(dt){for(const s of this.stars){if(s.kind==="white-dwarf"||s.kind==="black-dwarf"){s.coolingAge=(s.coolingAge||0)+dt;s.temperature=Math.max(.0001,(s.initialTemperature||this.coolingTemperature)*Math.exp(-s.coolingAge/(s.coolingTime||this.coolingTime)));s.luminosity=Math.pow(s.temperature/100000,4);if(s.kind==="white-dwarf"&&s.coolingAge>=(s.coolingTime||this.coolingTime)){s.kind="black-dwarf";this.history.blackDwarfs=(this.history.blackDwarfs||0)+1;this.events.push({type:"black-dwarf-formation",time:this.elapsed,progenitorId:s.id,mass:s.mass})}}else if(["neutron-star","pulsar","magnetar","black-hole"].includes(s.kind)){s.remnantAge=(s.remnantAge||0)+dt}}}
 _supernova(s){const g=s.generation||1;if(g>=1)this._burn(s,"He","C",(s.composition.He||0)*.75,.99);if(s.initialMass>=36){this._burn(s,"C","O",(s.composition.C||0)*.35,.985);this._burn(s,"O","Ne",(s.composition.O||0)*.2,.98)}if(s.initialMass>=42){this._burn(s,"Ne","Mg",(s.composition.Ne||0)*.25,.975);this._burn(s,"Mg","Si",(s.composition.Mg||0)*.2,.97)}if(s.initialMass>=50){this._burn(s,"Fe","Co",(s.composition.Fe||0)*.04,.995);this._burn(s,"Co","Ni",(s.composition.Co||0)*.08,.995);this._burn(s,"Ni","Cu",(s.composition.Ni||0)*.06,.995);this._burn(s,"Fe","Zn",(s.composition.Fe||0)*.025,.995);this._burn(s,"Fe","Sr",(s.composition.Fe||0)*.015,.99);this._burn(s,"Sr","Ba",(s.composition.Sr||0)*.1,.99);this._burn(s,"Ba","Au",(s.composition.Ba||0)*.05,.99);this._burn(s,"Ba","Pb",(s.composition.Ba||0)*.05,.99);this._burn(s,"Pb","U",(s.composition.Pb||0)*.02,.99)}const compositionBefore={...s.composition},fate=s.fate?.type||stellarFate(s.initialMass).type,quiet=fate==="white-dwarf",direct=fate==="black-hole",fraction=direct?0:quiet?this.whiteDwarfEjecta:this.supernovaEjecta,out=[];for(const e of ORDER){const unit=ELEMENTS[e].mass,n=Math.floor((s.composition[e]||0)*fraction/unit);if(!n)continue;const mass=n*unit;s.composition[e]-=mass;for(let i=0;i<n;i++){const a=this.random()*Math.PI*2,v=direct?0:2+this.random()*(fate==="hypernova"?7:3);out.push({id:this.nextId++,kind:"atom",element:e,mass:unit,x:clamp(s.x+Math.cos(a)*5,0,this.width),y:clamp(s.y+Math.sin(a)*5,0,this.height),vx:s.vx+Math.cos(a)*v,vy:s.vy+Math.sin(a)*v});this.history.atomsCreated[e]=(this.history.atomsCreated[e]||0)+1}}this.gas.push(...out);const preCollapseMass=Object.values(compositionBefore).reduce((a,b)=>a+b,0);s.mass=Object.values(s.composition).reduce((a,b)=>a+b,0);s.kind=fate==="white-dwarf"?"white-dwarf":fate==="neutron-star"||fate==="supernova"?"neutron-star":fate==="pulsar"?"pulsar":fate==="magnetar"?"magnetar":"black-hole";s.age=0;s.remnantAge=0;this._resolveBinaryMassLoss(s,preCollapseMass,s.mass,s.kind);if(s.lineage){s.lineage.finalRemnantClass=s.kind;s.lineage.stageHistory.push({taxonomyId:s.kind,time:this.elapsed,duration:0});s.lineage.eventHistory.push({type:quiet?"stellar-envelope-ejection":direct?"direct-collapse":fate,time:this.elapsed});for(const [element,mass] of Object.entries(compositionBefore)){const returned=compositionBefore[element]-(s.composition[element]||0);if(returned>0)s.lineage.elementalYield[element]=(s.lineage.elementalYield[element]||0)+returned;}}if(s.kind==="white-dwarf"){s.coolingAge=0;s.coolingTime=this.coolingTime;s.initialTemperature=this.coolingTemperature;s.temperature=100000;s.luminosity=1;this.history.whiteDwarfs++;}if(s.kind==="neutron-star")this.history.neutronStars++;if(s.kind==="pulsar")this.history.pulsars++;if(s.kind==="magnetar")this.history.magnetars++;if(s.kind==="black-hole")this.history.blackHoles++;if(!quiet&&!direct){this.supernovae++;this.history.supernovae++;if(fate==="hypernova")this.history.hypernovae++;this.events.push({type:fate==="hypernova"?"hypernova":"supernova",time:this.elapsed,massEjected:out.reduce((a,b)=>a+b.mass,0),elements:out.reduce((o,b)=>(o[b.element]=(o[b.element]||0)+1,o),{}),initialMass:s.initialMass,remnant:s.kind})}else this.events.push({type:s.kind+"-formation",time:this.elapsed,initialMass:s.initialMass,remnantMass:s.mass})}
}
export const STELLAR_ELEMENTS=ELEMENTS;
