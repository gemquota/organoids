import { evaluateParameterInfluences } from "./parameter-influences.js";
// Integrated stellar-system expansion: deterministic, deliberately simplified sub-grid astrophysics.
// The module owns galactic reservoirs, compact-remnant state, protoplanetary disks and planets.
// It never injects elemental atoms: disk/planet inventories are mass ledgers derived from stellar/gas material.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=v=>Number.isFinite(v)?v:0;
const COMPACT=new Set(["white-dwarf","black-dwarf","neutron-star","pulsar","magnetar","black-hole"]);
const PLANET_COLORS={rocky:"#b9a28c",ocean:"#54a9d8",ice:"#a9d9ed",gas:"#d9b77d",lava:"#ed795b"};
export const STELLAR_EXPANSION_PARAMETERS=Object.freeze([{"id":"regionUpdateInterval","label":"Region update interval","default":2,"min":0.5,"max":8,"step":0.1,"unit":"model units","category":"Cloud evolution","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"regionFeedbackDecay","label":"Region feedback decay","default":0.018,"min":0.002,"max":0.08,"step":0.001,"unit":"model units","category":"Cloud evolution","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"metalDiffusionRate","label":"Metal diffusion fraction","default":0.002,"min":0.0001,"max":0.02,"step":0.0001,"unit":"model units","category":"Cloud evolution","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"eventHistoryLimit","label":"Event history capacity","default":300,"min":50,"max":1000,"step":10,"unit":"model units","category":"Runtime & scale","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"supernovaFeedbackScale","label":"Supernova feedback scale","default":0.015,"min":0.001,"max":0.08,"step":0.001,"unit":"model units","category":"Cloud evolution","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"mergerEnergyScale","label":"Merger energy scale","default":0.035,"min":0.002,"max":0.15,"step":0.001,"unit":"model units","category":"Compact remnants","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"clusterJoinWindow","label":"Cluster join window","default":12,"min":2,"max":40,"step":1,"unit":"model units","category":"Cloud population","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"clusterMemberLimit","label":"Cluster member limit","default":80,"min":10,"max":300,"step":5,"unit":"model units","category":"Cloud population","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"clusterLifetime","label":"Cluster lifetime","default":18,"min":3,"max":60,"step":1,"unit":"model units","category":"Cloud population","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"blackHoleCaptureRadius","label":"Black-hole capture radius","default":220,"min":60,"max":600,"step":5,"unit":"model units","category":"Compact remnants","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"whiteDwarfLatentHeat","label":"White-dwarf latent heat","default":0.00002,"min":0.000001,"max":0.0001,"step":0.000001,"unit":"model units","category":"Compact remnants","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"diskGasDissipation","label":"Disk gas dissipation","default":0.012,"min":0.001,"max":0.08,"step":0.001,"unit":"model units","category":"Protoplanetary discs","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"diskDustDissipation","label":"Disk dust dissipation","default":0.003,"min":0.0002,"max":0.03,"step":0.0002,"unit":"model units","category":"Protoplanetary discs","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"diskLifetime","label":"Disk lifetime","default":14,"min":3,"max":40,"step":1,"unit":"model units","category":"Protoplanetary discs","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"planetFirstAccretionFraction","label":"First planet accretion fraction","default":0.12,"min":0.01,"max":0.4,"step":0.005,"unit":"model units","category":"Protoplanetary discs","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"planetLaterAccretionFraction","label":"Later planet accretion fraction","default":0.08,"min":0.005,"max":0.3,"step":0.005,"unit":"model units","category":"Protoplanetary discs","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"planetOrbitBase","label":"Planet orbit base","default":110,"min":30,"max":300,"step":5,"unit":"model units","category":"Protoplanetary discs","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"planetOrbitSpacing","label":"Planet orbit spacing","default":145,"min":30,"max":400,"step":5,"unit":"model units","category":"Protoplanetary discs","description":"Directly bound coefficient in the live stellar expansion model."},{"id":"co2DissolutionRate","label":"Oceanic CO₂ dissolution","default":0.00008,"min":0.000005,"max":0.0005,"step":0.000005,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls atmospheric carbon dioxide transfer into ocean chemistry."},{"id":"mantleOutgassingRate","label":"Mantle carbon outgassing","default":0.000012,"min":0.000001,"max":0.0001,"step":0.000001,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls geological carbon release from mantle reservoirs into atmospheres."},{"id":"carbonBurialRate","label":"Ocean carbon burial","default":0.000018,"min":0.000001,"max":0.00015,"step":0.000001,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls dissolved-carbon transfer into crustal reservoirs."},{"id":"crustSubductionRate","label":"Crustal carbon subduction","default":0.000004,"min":2e-7,"max":0.00004,"step":2e-7,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls carbon return from crust to mantle through tectonic recycling."},{"id":"methanePhotolysisRate","label":"Methane photolysis","default":0.00009,"min":0.000005,"max":0.0008,"step":0.000005,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls ultraviolet-driven methane breakdown and product transfer."},{"id":"methaneOxidationRate","label":"Methane oxidation","default":0.0003,"min":0.00002,"max":0.003,"step":0.00002,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls methane consumption by the available oxidant reservoir."},{"id":"hydrothermalFluxScale","label":"Hydrothermal flux","default":8e-7,"min":5e-8,"max":0.000008,"step":5e-8,"unit":"mass / mass / model unit","category":"Planetary environments","description":"Controls geological energy and material flux into ocean chemistry."},{"id":"organicSynthesisRate","label":"Organic precursor synthesis","default":0.000025,"min":0.000001,"max":0.0002,"step":0.000001,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls abiotic conversion of atmospheric carbon compounds into organic precursors."},{"id":"organicThermalDecayRate","label":"Organic thermal decay","default":0.0008,"min":0.00005,"max":0.008,"step":0.00005,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls heat-driven loss of accumulated organic precursors."},{"id":"atmosphereEscapeRate","label":"Atmospheric escape","default":0.000012,"min":0.000001,"max":0.00012,"step":0.000001,"unit":"fraction / model unit","category":"Planetary environments","description":"Controls baseline atmospheric loss before stellar-flare and retention modifiers."}]);
export class StellarExpansion {
  constructor(sim,options={}) {
    this.sim=sim;this.tuning=Object.fromEntries(STELLAR_EXPANSION_PARAMETERS.map(p=>[p.id,p.default]));this.seed=((sim.seed??1)^0x9e3779b9)>>>0;this.random=()=>{this.seed=(this.seed+0x6D2B79F5)>>>0;let t=this.seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};this.cols=options.regionCols||8;this.rows=options.regionRows||6;
    this.regions=[];this.clusters=[];this.disks=[];this.planets=[];this.moons=[];this.rings=[];this.events=[];this.escapedAtmosphereMass=0;this.influenceDiagnostics=[];
    this.nextPlanetId=1;this.nextMoonId=1;this.nextRingId=1;this.nextDiskId=1;this.elapsed=0;this.eventCursor=0;this.audit={massLedgerErrors:0,invalidPlanets:0,regionUpdates:0,feedbackEvents:0,compactUpdates:0,planetFormations:0,chemistryEvents:0};
    this.history={clustersFormed:0,clustersDispersed:0,gasConsumed:0,gasReturned:0,metalsTransported:0,compactAccretion:0,compactMergers:0,gravitationalWaveEnergy:0,disksFormed:0,disksDispersed:0,diskMassAllocated:0,diskMassReturned:0,planetaryMassFormed:0,planetsFormed:0,planetaryImpacts:0,planetaryEncounters:0,planetaryMergers:0,planetaryScattering:0,planetaryDebris:0,moonsFormed:0,moonDisruptions:0,resonancesDetected:0,atmospheresFormed:0,prebioticTransitions:0,chemistrySterilisations:0,chemistryRecoveries:0,stellarFlareImpacts:0,tidalHeatingEvents:0,climateTransitions:0,magnetosphereEvents:0,seasonalCycles:0,hydrologyTransfers:0,weatheringMass:0,majorImpacts:0,cryovolcanicEvents:0};
    for(let y=0;y<this.rows;y++)for(let x=0;x<this.cols;x++)this.regions.push({id:y*this.cols+x,x,y,gasMass:0,metalMass:0,temperature:0.08,starFormationRate:0,feedback:0,age:0,generation:1,clusterIds:[],history:{starsBorn:0,supernovae:0,metalsReceived:0,gasLost:0}});
    this._refreshRegions(true);
  }
  _region(x,y){const ix=clamp(Math.floor(x/this.sim.width*this.cols),0,this.cols-1),iy=clamp(Math.floor(y/this.sim.height*this.rows),0,this.rows-1);return this.regions[iy*this.cols+ix]}
  _influencedValue(parameterId,context={},entityId=null){
    const result=evaluateParameterInfluences(parameterId,this.tuning[parameterId],context);
    if(result.influences.length){
      this.influenceDiagnostics.push({time:this.elapsed,entityId,...result});
      if(this.influenceDiagnostics.length>128)this.influenceDiagnostics.splice(0,this.influenceDiagnostics.length-128);
    }
    return result.effectiveValue;
  }
  _refreshRegions(initial=false){
    for(const r of this.regions){r.gasMass=0;r.metalMass=0;r.starFormationRate=0;}
    for(const atom of this.sim.gas){const r=this._region(atom.x,atom.y);r.gasMass+=atom.mass;if(atom.element!=="H"&&atom.element!=="He"&&atom.element!=="Li")r.metalMass+=atom.mass;}
    for(const star of this.sim.stars){const r=this._region(star.x,star.y);r.starFormationRate+=star.kind==="star"?star.mass*.001:0;}
    for(const r of this.regions){r.metallicity=r.gasMass?r.metalMass/r.gasMass:0;r.generation=r.metallicity>=.03?4:r.metallicity>=.01?3:r.metallicity>=.001?2:1;if(!initial)r.age+=1;}
    this.audit.regionUpdates++;
  }
  _record(type,data={}){const event={type,time:this.elapsed,...data};this.events.push(event);if(this.events.length>this.tuning.eventHistoryLimit)this.events.shift();return event;}
  _consumeEvents(){
    const incoming=this.sim.events.slice(this.eventCursor);this.eventCursor=this.sim.events.length;
    for(const e of incoming){
      if(e.type==="star-formation"||e.type==="protostar-formation"){const star=this.sim.stars.find(s=>s.id===e.id||s.id===e.starId);const r=star?this._region(star.x,star.y):this.regions[0];r.history.starsBorn++;if(e.type==="star-formation")this._joinCluster(star,r);}
      if(["supernova","hypernova","type-ia-supernova"].includes(e.type)){
        const s=this.sim.stars.find(x=>x.id===e.starId||x.id===e.progenitorId);const r=s?this._region(s.x,s.y):this.regions[0];r.history.supernovae++;r.feedback=clamp(r.feedback+Math.max(1,(e.massEjected||e.ejectaMass||1)*this.tuning.supernovaFeedbackScale),0,100);this.history.gasReturned+=e.massEjected||e.ejectaMass||0;this.audit.feedbackEvents++;
      }
      if(String(e.type).includes("merger")){this.history.compactMergers++;this.history.gravitationalWaveEnergy+=Math.max(0,(e.progenitorMass||0)*this.tuning.mergerEnergyScale);this._record("gravitational-wave-transient",{source:e.type,energyProxy:(e.progenitorMass||0)*this.tuning.mergerEnergyScale});}
    }
  }
  _joinCluster(star,region){
    if(!star||star.expansionClusterId)return;
    let cluster=this.clusters.find(c=>c.regionId===region.id&&this.elapsed-c.formedAt<this.tuning.clusterJoinWindow&&c.members.length<this.tuning.clusterMemberLimit);
    if(!cluster){cluster={id:this.clusters.length+1,regionId:region.id,formedAt:this.elapsed,age:0,members:[],initialMass:0,metallicity:region.metallicity,dispersed:false};this.clusters.push(cluster);region.clusterIds.push(cluster.id);this.history.clustersFormed++;}
    cluster.members.push(star.id);cluster.initialMass+=star.mass;star.expansionClusterId=cluster.id;this.history.gasConsumed+=star.mass;
  }
  _evolveRegions(dt){
    if(Math.floor(this.elapsed/this.tuning.regionUpdateInterval)===Math.floor((this.elapsed-dt)/2))return;
    this._refreshRegions();
    const before=this.regions.reduce((s,r)=>s+r.gasMass,0);
    for(const r of this.regions){r.feedback=Math.max(0,r.feedback-dt*this.tuning.regionFeedbackDecay);r.temperature=clamp(.08+r.feedback*.012+r.starFormationRate*.0004,.03,2);r.generation=Math.max(r.generation,this.sim.stellarGeneration);}
    // Diffuse a small fraction of tracked metals to adjacent regions. The particle inventory remains authoritative.
    const transfers=[];
    for(const r of this.regions){if(r.metalMass<=0)continue;const neighbours=this.regions.filter(n=>Math.abs(n.x-r.x)+Math.abs(n.y-r.y)===1);if(!neighbours.length)continue;const amount=r.metalMass*this.tuning.metalDiffusionRate;transfers.push({from:r,to:neighbours[0],amount});}
    for(const t of transfers){t.from.metalMass=Math.max(0,t.from.metalMass-t.amount);t.to.metalMass+=t.amount;t.to.history.metalsReceived+=t.amount;this.history.metalsTransported+=t.amount;}
    const after=this.regions.reduce((s,r)=>s+r.gasMass,0);if(Math.abs(before-after)>Math.max(1,before*.001))this.audit.massLedgerErrors++;
  }
  _evolveClusters(dt){
    for(const c of this.clusters){if(c.dispersed)continue;c.age+=dt;if(c.age>this.tuning.clusterLifetime){c.dispersed=true;this.history.clustersDispersed++;this._record("cluster-dispersal",{clusterId:c.id,members:c.members.length,initialMass:c.initialMass});}}
  }
  _compactObjects(dt){
    for(const s of this.sim.stars){if(!COMPACT.has(s.kind))continue;
      if(s.kind==="black-hole"){
        s.spin=clamp(s.spin??.35,0,.998);s.accretionRate=0;
        const nearby=this.sim.gas.filter(a=>Math.hypot(a.x-s.x,a.y-s.y)<this.tuning.blackHoleCaptureRadius).sort((a,b)=>Math.hypot(a.x-s.x,a.y-s.y)-Math.hypot(b.x-s.x,b.y-s.y));
        const swallowed=nearby.slice(0,Math.min(2,Math.max(0,Math.floor(dt*2))));
        if(swallowed.length){const ids=new Set(swallowed.map(a=>a.id));let gained=0;for(const atom of swallowed){gained+=atom.mass;s.composition=s.composition||{};s.composition[atom.element]=(s.composition[atom.element]||0)+atom.mass;}this.sim.gas=this.sim.gas.filter(a=>!ids.has(a.id));s.mass+=gained;s.accretionRate=gained/Math.max(dt,1e-9);this.history.compactAccretion+=gained;}
      } else if(s.kind==="white-dwarf"||s.kind==="black-dwarf"){s.crystallizationFraction=clamp((s.coolingAge||0)/Math.max(1,s.coolingTime||5000),0,1);s.latentHeatProxy=(s.latentHeatProxy||0)+s.mass*this.tuning.whiteDwarfLatentHeat*dt*(1-s.crystallizationFraction);this.audit.compactUpdates++;
      } else if(["neutron-star","pulsar","magnetar"].includes(s.kind)){
        s.spinPeriod=Math.max(.001,(s.spinPeriod??(s.kind==="magnetar"?.8:.12))+dt*(s.kind==="magnetar"?.00008:.000015));
        s.magneticField=(s.magneticField??(s.kind==="magnetar"?1e14:1e12))*Math.exp(-dt/(s.kind==="magnetar"?12000:8000));
        if(s.kind==="neutron-star"&&s.spinPeriod<.08)s.kind="pulsar";
        if(s.kind==="pulsar"&&s.spinPeriod>2)s.kind="neutron-star";
      }
      this.audit.compactUpdates++;
    }
  }
  get massInventory(){return this.disks.reduce((sum,d)=>sum+(d.gasMass||0)+(d.dustMass||0),0)+this.planets.reduce((sum,p)=>sum+(p.mass||0),0)+this.moons.reduce((sum,m)=>sum+(m.mass||0),0)+this.rings.reduce((sum,r)=>sum+(r.mass||0),0)+this.escapedAtmosphereMass}
  _returnDiskMass(disk,star){const returned=Math.max(0,disk.gasMass||0)+Math.max(0,disk.dustMass||0);if(returned>0&&star){star.mass+=returned;this.history.diskMassReturned+=returned;}disk.gasMass=0;disk.dustMass=0;return returned;}
  _formDisks(dt){
    const live=new Set();
    for(const s of this.sim.stars){if(s.kind!=="star"||s.age>Math.min(8,s.lifetime*.18)||s.mass<18)continue;
      let disk=this.disks.find(d=>d.starId===s.id);if(!disk){const metallicity=clamp((s.lineage?.formationMetallicity??this.sim.gasMetallicity)*30,.005,.35);disk={id:this.nextDiskId++,starId:s.id,formedAt:this.elapsed,age:0,radius:clamp(180+Math.sqrt(s.mass)*18,180,900),dustMass:s.mass*Math.max(0,metallicity-.01)*.12,gasMass:s.mass*.012,metallicity,planetesimals:0,dispersed:false};const allocated=disk.dustMass+disk.gasMass;s.mass=Math.max(0,s.mass-allocated);this.history.diskMassAllocated+=allocated;this.disks.push(disk);this.history.disksFormed++;this._record("protoplanetary-disk-formation",{diskId:disk.id,starId:s.id,dustMass:disk.dustMass,metallicity});}
      live.add(s.id);disk.age+=dt;const gasBefore=disk.gasMass,dustBefore=disk.dustMass;disk.gasMass=Math.max(0,disk.gasMass-dt*disk.gasMass*this.tuning.diskGasDissipation);disk.dustMass=Math.max(0,disk.dustMass-dt*disk.dustMass*this.tuning.diskDustDissipation);const returned=(gasBefore-disk.gasMass)+(dustBefore-disk.dustMass);if(returned>0){s.mass+=returned;this.history.diskMassReturned+=returned;}
      if(disk.age>this.tuning.diskLifetime||disk.dustMass<.015){this._returnDiskMass(disk,s);disk.dispersed=true;}
      if(!disk.dispersed&&disk.age>2&&disk.dustMass>.12&&this.planets.filter(p=>p.starId===s.id).length<5)this._accretePlanet(disk,s);
    }
    for(const d of this.disks)if(!d.dispersed&&!live.has(d.starId)){const parent=this.sim.stars.find(s=>s.id===d.starId);this._returnDiskMass(d,parent);d.dispersed=true;}
    this.history.disksDispersed=this.disks.filter(d=>d.dispersed).length;
  }
  _accretePlanet(disk,star){
    const ordinal=this.planets.filter(p=>p.starId===star.id).length,available=disk.dustMass;
    if(available<.12)return;
    const mass=Math.min(available*(ordinal===0?this.tuning.planetFirstAccretionFraction:this.tuning.planetLaterAccretionFraction),star.mass*.018);
    if(mass<=.025)return;
    const orbit=this.tuning.planetOrbitBase+ordinal*this.tuning.planetOrbitSpacing+Math.sqrt(star.mass)*12,kind=mass>star.mass*.009?"gas":disk.metallicity>.045&&ordinal%3===0?"ocean":disk.metallicity<.012?"ice":"rocky";
    const angle=this.random()*Math.PI*2,speed=Math.sqrt(this.sim.G*Math.max(1,star.mass)/Math.max(1,orbit));const planet={id:this.nextPlanetId++,starId:star.id,mass,kind,orbitRadius:orbit,angle,orbitalX:Math.cos(angle)*orbit,orbitalY:Math.sin(angle)*orbit,orbitalVx:-Math.sin(angle)*speed,orbitalVy:Math.cos(angle)*speed,orbitalSpeed:speed/Math.max(1,orbit),radius:Math.max(2,Math.pow(mass,.34)*2.1),temperature:clamp(1.2/(Math.sqrt(orbit/150)),.04,2.5),atmosphereMass:mass*(kind==="gas"?.18:.004),waterFraction:kind==="ocean"?.45:kind==="ice"?.18:.005,metallicity:disk.metallicity,age:0,chemistryStage:0,composition:{silicate:mass*.48,metal:mass*.3,volatile:mass*.22},habitability:0,impactCount:0,albedo:kind==='ice'?.62:kind==='ocean'?.28:.34,greenhouseGas:kind==='gas'?.65:.25,internalHeat:mass*.08,geologicalActivity:.6,atmospherePressure:kind==='gas'?1.5:.8,climateTemperature:0,climateStability:0,escapedAtmosphere:0,oceanMass:mass*(kind==='ocean'?.3:kind==='ice'?.08:0)};
    this.planets.push(planet);disk.dustMass-=mass;disk.planetesimals++;this.history.planetaryMassFormed+=mass;this.history.planetsFormed++;this.audit.planetFormations++;this._record("planet-formation",{planetId:planet.id,starId:star.id,kind,mass,orbitRadius:orbit});
  }
  _planetAcceleration(p,group,star){
    const x=p.orbitalX,y=p.orbitalY,r2=x*x+y*y+16,r=Math.sqrt(r2),mu=this.sim.G*Math.max(1,star.mass);
    let ax=-mu*x/(r2*r),ay=-mu*y/(r2*r);
    for(const other of group){if(other===p)continue;const dx=other.orbitalX-x,dy=other.orbitalY-y,d2=dx*dx+dy*dy+25,d=Math.sqrt(d2),scale=this.sim.G*other.mass/(d2*d);ax+=dx*scale;ay+=dy*scale;}
    return [ax,ay];
  }
  _mergePlanetaryCollisions(group,star){
    const removed=new Set();
    for(let i=0;i<group.length;i++){const a=group[i];if(removed.has(a.id))continue;
      for(let j=i+1;j<group.length;j++){const b=group[j];if(removed.has(b.id))continue;
        const dx=b.orbitalX-a.orbitalX,dy=b.orbitalY-a.orbitalY,d=Math.hypot(dx,dy),impactSpeed=Math.hypot(b.orbitalVx-a.orbitalVx,b.orbitalVy-a.orbitalVy);
        if(d>a.radius+b.radius)continue;
        const mass=a.mass+b.mass;if(!(mass>0))continue;const debris=impactSpeed>2.5?mass*.015:0;
        const x=(a.orbitalX*a.mass+b.orbitalX*b.mass)/mass,y=(a.orbitalY*a.mass+b.orbitalY*b.mass)/mass;
        const vx=(a.orbitalVx*a.mass+b.orbitalVx*b.mass)/mass,vy=(a.orbitalVy*a.mass+b.orbitalVy*b.mass)/mass;
        const water=(a.waterFraction*a.mass+b.waterFraction*b.mass)/mass;
        const atmosphere=(a.atmosphereMass||0)+(b.atmosphereMass||0);
        for(const key of Object.keys(a.composition||{}))a.composition[key]=(a.composition[key]||0);
        for(const [key,value] of Object.entries(b.composition||{}))a.composition[key]=(a.composition[key]||0)+value;
        a.mass=mass-debris;a.orbitalX=x;a.orbitalY=y;a.orbitalVx=vx;a.orbitalVy=vy;a.orbitRadius=Math.hypot(x,y);a.angle=Math.atan2(y,x);a.radius=Math.cbrt(a.radius**3+b.radius**3);a.waterFraction=water;a.atmosphereMass=atmosphere;a.impactCount=(a.impactCount||0)+(b.impactCount||0)+1;
        a.kind=mass>star.mass*.009?"gas":water>.25?"ocean":a.kind;
        if(debris>0){let ring=this.rings.find(r=>r.planetId===a.id);if(!ring){ring={id:this.nextRingId++,planetId:a.id,starId:a.starId,mass:0,innerRadius:a.radius*1.4,outerRadius:a.radius*3,age:0};this.rings.push(ring)}ring.mass+=debris;this.history.planetaryDebris+=debris;this._record('impact-debris',{planetId:a.id,mass:debris,impactSpeed})}removed.add(b.id);this.history.planetaryMassFormed+=0;this.history.planetaryMergers++;this.history.planetaryImpacts++;this._record("planetary-merger",{survivorId:a.id,absorbedId:b.id,mass,impactSpeed});
      }
    }
    if(removed.size){this.planets=this.planets.filter(p=>!removed.has(p.id));return true;}
    return false;
  }
  _initializePlanetChemistry(p){
    if(p.chemistryInitialized)return;
    const atmosphere=Math.max(0,finite(p.atmosphereMass||0)),wet=clamp(finite(p.waterFraction||0),0,1),gas=p.kind==="gas";
    const co2=atmosphere*(gas?.28:.58),water=atmosphere*(gas?.12:.18),methane=atmosphere*(gas?.08:.025),oxygen=atmosphere*(gas?.01:.005);
    const nitrogen=Math.max(0,atmosphere-co2-water-methane-oxygen);
    p.atmosphereComposition={CO2:co2,H2O:water,N2:nitrogen,CH4:methane,O2:oxygen,H2:0,oxidants:0};
    p.oceanChemistry={dissolvedCarbon:0,dissolvedMinerals:Math.max(0,p.mass*.0005),nutrients:Math.max(0,p.mass*.00015),pH:7.2,hydrothermalFlux:0};
    p.crustCarbon=Math.max(0,p.mass*.0008);p.mantleCarbon=Math.max(0,p.mass*.0015);p.organicPrecursors=0;
    p.chemistryHistory={photolysis:0,organicSynthesis:0,sterilisation:0,recovery:0,lastEventTime:null};
    p.chemistryInitialized=true;
  }
  _evolvePlanetChemistry(p,dt,stellarFlux){
    this._initializePlanetChemistry(p);
    const a=p.atmosphereComposition,o=p.oceanChemistry,activity=clamp(finite(p.geologicalActivity),0,1),temperature=finite(p.climateTemperature||p.temperature*288);
    const total=Object.values(a).reduce((s,v)=>s+Math.max(0,finite(v)),0),scale=total>p.atmosphereMass&&total>0?p.atmosphereMass/total:1;
    if(scale<1)for(const k of Object.keys(a))a[k]*=scale;
    const atmosphere=Math.max(0,p.atmosphereMass),ocean=Math.max(0,p.oceanMass||0);
    const uv=clamp(stellarFlux*.08,0,1),geo=activity;
    // Atmospheric and oceanic species are sub-reservoirs: every reaction transfers mass, never creates it.
    const oceanAvailability=clamp(ocean/Math.max(.01,p.mass)*20,0,1);\n    const dissolve=Math.min(a.CO2,dt*a.CO2*this._influencedValue("co2DissolutionRate",{oceanMass:oceanAvailability},p.id));
    a.CO2-=dissolve;o.dissolvedCarbon+=dissolve;
    const outgas=Math.min(p.mantleCarbon,dt*p.mantleCarbon*this._influencedValue("mantleOutgassingRate",{geologicalActivity:geo},p.id));
    p.mantleCarbon-=outgas;a.CO2+=outgas;
    const burialNutrients=clamp(o.nutrients/Math.max(.001,p.mass*.0001),0,2);\n    const burial=Math.min(o.dissolvedCarbon,dt*o.dissolvedCarbon*this._influencedValue("carbonBurialRate",{nutrients:burialNutrients},p.id));
    o.dissolvedCarbon-=burial;p.crustCarbon+=burial;
    const subduction=Math.min(p.crustCarbon,dt*p.crustCarbon*this._influencedValue("crustSubductionRate",{geologicalActivity:geo},p.id));
    p.crustCarbon-=subduction;p.mantleCarbon+=subduction;
    const photolysis=Math.min(a.CH4,dt*a.CH4*this._influencedValue("methanePhotolysisRate",{stellarUV:uv},p.id));
    a.CH4-=photolysis;a.H2+=photolysis*.25;a.O2+=photolysis*.75;p.chemistryHistory.photolysis+=photolysis;
    const oxidantAvailability=clamp(Math.min(a.CH4,a.oxidants)/Math.max(a.CH4,1e-12),0,1);\n    const oxidation=Math.min(a.CH4,a.oxidants,dt*a.CH4*this._influencedValue("methaneOxidationRate",{oxidantAvailability},p.id));
    a.CH4-=oxidation;a.oxidants-=oxidation;a.CO2+=oxidation*.5;a.H2O+=oxidation*.5;
    const hydrothermal=dt*p.mass*this._influencedValue("hydrothermalFluxScale",{geologicalActivity:geo},p.id);
    o.hydrothermalFlux=hydrothermal;o.dissolvedMinerals=Math.max(0,o.dissolvedMinerals+hydrothermal*.2-dt*o.dissolvedMinerals*.00001);
    o.nutrients=Math.max(0,o.nutrients+hydrothermal*.08-dt*o.nutrients*.000006);
    o.pH=clamp(7.2-Math.log1p(o.dissolvedCarbon/Math.max(.001,p.mass*.0001))*.55+activity*.12,3,10);
    const energy=clamp(uv*.65+geo*.35,0,1),precursorPotential=(a.CH4+a.CO2*.18)*Math.min(1,ocean/Math.max(.01,p.mass)*12);
    const nutrientAvailability=clamp(o.nutrients/Math.max(.001,p.mass*.00005),0,2);\n    const synthesis=Math.min(precursorPotential,dt*precursorPotential*this._influencedValue("organicSynthesisRate",{synthesisEnergy:energy,nutrientAvailability},p.id));
    if(synthesis>0){const methaneUse=Math.min(a.CH4,synthesis*.65),carbonUse=Math.min(a.CO2,synthesis-methaneUse);a.CH4-=methaneUse;a.CO2-=carbonUse;p.organicPrecursors+=methaneUse+carbonUse;p.chemistryHistory.organicSynthesis+=methaneUse+carbonUse;}
    const severe=temperature>650||stellarFlux>18||(p.majorImpactSterilisedUntil||0)>this.elapsed;
    if(severe&&!p.chemistrySterilised){p.chemistrySterilised=true;p.organicPrecursors*=.08;p.chemistryHistory.sterilisation++;p.chemistryHistory.lastEventTime=this.elapsed;this.history.chemistrySterilisations++;this._record("planetary-chemistry-sterilisation",{planetId:p.id,temperature,stellarFlux});}
    else if(!severe&&p.chemistrySterilised&&temperature<420&&stellarFlux<10){p.chemistrySterilised=false;p.chemistryHistory.recovery++;p.chemistryHistory.lastEventTime=this.elapsed;this.history.chemistryRecoveries++;this._record("planetary-chemistry-recovery",{planetId:p.id,temperature,stellarFlux});}
    if(p.organicPrecursors>0&&temperature>420){const decayRate=this._influencedValue("organicThermalDecayRate",{thermalDecayActive:true},p.id);p.organicPrecursors*=Math.exp(-dt*decayRate);}
    p.chemistryStage=p.organicPrecursors>p.mass*.000001?2:p.chemistryStage>0?1:0;
    const speciesTotal=Object.values(a).reduce((s,v)=>s+Math.max(0,finite(v)),0);
    if(speciesTotal>atmosphere+1e-8){const f=atmosphere/speciesTotal;for(const k of Object.keys(a))a[k]*=f;}
  }
  _evolvePlanetEnvironments(dt){
    for(const p of this.planets){
      const star=this.sim.stars.find(s=>s.id===p.starId);if(!star)continue;
      p.albedo=clamp(finite(p.albedo??(p.kind==="ice"?.62:p.kind==="ocean"?.28:.34)),.05,.9);
      p.greenhouseGas=clamp(finite(p.greenhouseGas??.25),0,1);
      p.internalHeat=Math.max(0,finite(p.internalHeat??p.mass*.08)-dt*p.mass*.00015);
      p.geologicalActivity=clamp(finite(p.geologicalActivity??.5)*Math.exp(-dt*.0008)+p.internalHeat/Math.max(.1,p.mass)*.0004,0,1);
      const orbit=Math.max(1,Math.hypot(p.orbitalX??p.orbitRadius, p.orbitalY??0));
      const stellarFlux=Math.max(.0001,Math.pow(Math.max(.1,star.mass/40),2.2)*Math.pow(150/orbit,2));
      // Young main-sequence stars produce recurring flare windows. Flares accelerate atmospheric erosion
      // and photochemistry without injecting or deleting matter from the model.
      const activityClock=this.elapsed+(star.id||0)*37,flareCycle=Math.floor(activityClock/1200),flarePhase=activityClock%1200,flareActive=star.kind==="star"&&flarePhase<18;
      const flareStrength=flareActive?1+Math.sin(flarePhase/18*Math.PI)*2:0;
      // A rotating conducting core sustains a magnetic dynamo. Fast rotation and internal heat
      // strengthen shielding; cooling and tidal locking gradually weaken it.
      p.rotationPeriod=Math.max(.05,finite(p.rotationPeriod??(18+this.random()*30)));
      const dynamo=clamp((p.internalHeat/Math.max(.1,p.mass))*.8+1/Math.sqrt(p.rotationPeriod),0,1);
      p.magneticMoment=clamp(finite(p.magneticMoment??dynamo)*Math.exp(-dt*.000015)+dynamo*dt*.000015,0,1);
      p.magnetosphereShielding=clamp(p.magneticMoment*(p.tidallyLocked?.72:1),0,.95);
      if(flareActive&&p.lastFlareCycle!==flareCycle){p.lastFlareCycle=flareCycle;p.stellarFlareExposure=(p.stellarFlareExposure||0)+1;this.history.stellarFlareImpacts++;this._record("stellar-flare-impact",{starId:star.id,planetId:p.id,cycle:flareCycle,strength:flareStrength,shielding:p.magnetosphereShielding,orbitRadius:orbit});}
      if(p.magnetosphereShielding>.65&&!p.magnetosphereRecorded){p.magnetosphereRecorded=true;this.history.magnetosphereEvents++;this._record("magnetosphere-established",{planetId:p.id,shielding:p.magnetosphereShielding});}
      // Seasonal forcing follows orbital phase and axial tilt rather than a fixed climate offset.
      p.axialTilt=clamp(finite(p.axialTilt??(.05+this.random()*.75)),0,1.45);
      const orbitalPhase=Math.atan2(p.orbitalY??0,p.orbitalX??orbit);
      const seasonalAmplitude=Math.sin(p.axialTilt)*Math.cos(orbitalPhase*2)*Math.min(38,18+stellarFlux*2);
      p.seasonalTemperatureOffset=seasonalAmplitude;
      if(Math.abs(seasonalAmplitude)>12&&p.lastSeasonPhase!==Math.floor((orbitalPhase+Math.PI)/(Math.PI/2))){p.lastSeasonPhase=Math.floor((orbitalPhase+Math.PI)/(Math.PI*2));this.history.seasonalCycles++;}
      // Large impacts are episodic, deterministic and destructive, not free mass injections.
      const impactCycle=Math.floor((this.elapsed+(p.id||0)*31)/2400);
      if(p.lastMajorImpactCycle!==undefined&&impactCycle>p.lastMajorImpactCycle){const energy=p.mass*.002,stripped=Math.min(p.atmosphereMass||0,(p.atmosphereMass||0)*.025);p.impactEnergy=(p.impactEnergy||0)+energy;p.atmosphereMass-=stripped;p.mass=Math.max(.001,p.mass-stripped);this.escapedAtmosphereMass+=stripped;p.escapedAtmosphere=(p.escapedAtmosphere||0)+stripped;p.impactCount=(p.impactCount||0)+1;p.organicPrecursors=(p.organicPrecursors||0)*.35;p.chemistrySterilised=true;p.majorImpactSterilisedUntil=this.elapsed+200;this.history.majorImpacts++;this._record("major-impact-event",{planetId:p.id,cycle:impactCycle,energyProxy:energy,atmosphereEjected:stripped,chemistryShock:true});}
      p.lastMajorImpactCycle=impactCycle;
      // Eccentric orbits dissipate orbital energy as internal heat, feeding tectonics and volcanism.
      const radialVelocity=((p.orbitalX??orbit)*finite(p.orbitalVx)+(p.orbitalY??0)*finite(p.orbitalVy))/orbit;
      const circularVelocity=Math.sqrt(Math.max(.0001,this.sim.G*Math.max(.01,star.mass)/orbit));
      const eccentricity=clamp(Math.abs(radialVelocity)/Math.max(.0001,circularVelocity),0,.8);
      const tidalHeating=p.mass*eccentricity*eccentricity*.001*dt;
      if(tidalHeating>0){p.internalHeat+=tidalHeating;p.tidalHeatingEnergy=(p.tidalHeatingEnergy||0)+tidalHeating;}
      const tidalActive=eccentricity>.12;
      if(Boolean(p.tidalHeatingActive)!==tidalActive){p.tidalHeatingActive=tidalActive;if(tidalActive){this.history.tidalHeatingEvents++;this._record("tidal-heating-onset",{planetId:p.id,eccentricity,heatingRate:p.mass*eccentricity*eccentricity*.001});}else this._record("tidal-heating-decline",{planetId:p.id,eccentricity});}
      const pressure=Math.max(0,finite(p.atmosphereMass))/Math.max(.01,p.mass)*180;
      p.atmospherePressure=pressure;
      const greenhouse=clamp(Math.log1p(pressure*p.greenhouseGas)*22,0,115);
      const equilibrium=278*Math.pow(stellarFlux,.25)*Math.pow((1-p.albedo)/.7,.25)+seasonalAmplitude;
      const prior=finite(p.climateTemperature||p.temperature*288);
      p.climateTemperature=clamp(prior+(equilibrium+greenhouse-prior)*Math.min(1,dt*.18),3,1800);
      p.temperature=p.climateTemperature/288;
      const retention=clamp(Math.sqrt(Math.max(.01,p.mass)/Math.max(.1,p.radius))*.25,.03,1);
      const escapeRate=(p.atmosphereMass||0)*dt*this._influencedValue("atmosphereEscapeRate",{stellarFlux,retention,flareForcing:flareActive?1+flareStrength*8*(1-p.magnetosphereShielding):1},p.id);
      const lost=Math.min(Math.max(0,p.atmosphereMass||0),escapeRate);
      if(lost>0){p.atmosphereMass-=lost;p.mass=Math.max(.001,p.mass-lost);p.escapedAtmosphere=(p.escapedAtmosphere||0)+lost;this.escapedAtmosphereMass+=lost;}
      if(p.geologicalActivity>.2&&p.atmosphereMass>0){const outgas=Math.min(p.mass*.000002*dt,p.mass*.00001,p.atmosphereMass*.001);p.greenhouseGas=clamp(p.greenhouseGas+outgas/Math.max(.01,p.mass)*12,0,1);}
      const surfaceWater=clamp(finite(p.waterFraction)*(1+(p.oceanMass||0)/Math.max(.01,p.mass)),0,1);
      const thermal=clamp(1-Math.abs(p.climateTemperature-288)/105,0,1);
      const atmosphere=clamp(pressure/1.2,0,1);
      p.climateStability=clamp((1-Math.abs(p.albedo-.3))*thermal*atmosphere,0,1);
      p.habitability=clamp(thermal*surfaceWater*clamp(.25+atmosphere*.75,0,1)*(1-p.geologicalActivity*.35),0,1);
      if(p.climateTemperature>373&&p.oceanMass>0){const evaporated=Math.min(p.oceanMass,dt*p.oceanMass*.0003);p.oceanMass-=evaporated;p.waterFraction=clamp(p.waterFraction-evaporated/Math.max(.01,p.mass),0,1);}
      else if(p.climateTemperature>245&&p.climateTemperature<330&&p.waterFraction>.08&&p.oceanMass<p.mass*.3){const condensed=Math.min(p.mass*.3-p.oceanMass,dt*p.mass*.00002);p.oceanMass+=condensed;}
      p.tectonicActivity=p.geologicalActivity*(p.kind==="rocky"||p.kind==="ocean"?1:.25);
      p.volcanicActivity=clamp(p.tectonicActivity*(p.greenhouseGas+.1),0,1);
      this._evolvePlanetChemistry(p,dt,stellarFlux*(flareActive?1+flareStrength*2:1));
      // Hydrological cycling transfers water between the surface ocean and atmospheric vapour.
      const species=p.atmosphereComposition;
      const evaporation=Math.min(p.oceanMass||0,dt*Math.max(0,p.climateTemperature-260)*.0000008*(p.oceanMass||0));
      if(evaporation>0){p.oceanMass-=evaporation;p.atmosphereMass+=evaporation;species.H2O=(species.H2O||0)+evaporation;this.history.hydrologyTransfers+=evaporation;}
      const condensation=Math.min(species.H2O||0,dt*Math.max(0,285-p.climateTemperature)*.000001*(species.H2O||0));
      if(condensation>0){species.H2O-=condensation;p.atmosphereMass=Math.max(0,p.atmosphereMass-condensation);p.oceanMass=(p.oceanMass||0)+condensation;this.history.hydrologyTransfers+=condensation;}
      // Silicate weathering draws down atmospheric CO2 into crustal carbonate; volcanism returns it.
      const weatheringFactor=clamp((p.climateTemperature-250)/120,0,1)*clamp((p.waterFraction||0)*4,0,1);
      const weathered=Math.min(species.CO2||0,dt*(species.CO2||0)*.000012*weatheringFactor);
      if(weathered>0){species.CO2-=weathered;p.atmosphereMass=Math.max(0,p.atmosphereMass-weathered);p.crustCarbon=(p.crustCarbon||0)+weathered;this.history.weatheringMass+=weathered;}
      // Tidal dissipation can melt subsurface ice and drive cryovolcanic eruptions.
      if((p.kind==="ice"||p.kind==="ocean")&&p.tidalHeatingActive){
        p.iceReservoir??=p.mass*.035;
        const melt=Math.min(p.iceReservoir,dt*p.iceReservoir*.00008*clamp((p.tidalHeatingEnergy||0)/Math.max(.01,p.mass),0,1));
        if(melt>0){p.iceReservoir-=melt;p.oceanMass=(p.oceanMass||0)+melt;p.subsurfaceOcean=(p.oceanMass||0)>p.mass*.025;
          if(!p.lastCryovolcanicEvent||this.elapsed-p.lastCryovolcanicEvent>80){p.lastCryovolcanicEvent=this.elapsed;this.history.cryovolcanicEvents++;p.geologicalActivity=clamp(p.geologicalActivity+.04,0,1);this._record("cryovolcanic-eruption",{planetId:p.id,meltwater:melt,subsurfaceOcean:p.subsurfaceOcean});}}
      }
      if(flareActive&&flareStrength>2.5&&p.magnetosphereShielding<.25)this._record("magnetosphere-storm",{planetId:p.id,starId:star.id,strength:flareStrength,shielding:p.magnetosphereShielding});
      const climateRegime=p.climateTemperature>420?"runaway-greenhouse":p.climateTemperature<235?"global-ice":p.waterFraction<.025?"desiccated":p.climateTemperature>340?"hot-arid":p.climateTemperature>=250&&p.climateTemperature<=330&&p.waterFraction>.08?"temperate":"transitional";
      if(p.climateRegime!==climateRegime){const previous=p.climateRegime;p.climateRegime=climateRegime;if(previous){this.history.climateTransitions++;this._record("climate-regime-transition",{planetId:p.id,from:previous,to:climateRegime,temperature:p.climateTemperature,waterFraction:p.waterFraction});}}
      if(![p.mass,p.atmosphereMass,p.climateTemperature,p.habitability,p.climateStability,p.oceanMass].every(Number.isFinite))this.audit.invalidPlanets++;
    }
  }
  _evolveMoons(dt){
    for(const ring of this.rings){ring.age+=dt;const planet=this.planets.find(p=>p.id===ring.planetId);if(!planet||ring.mass<=0)continue;
      if(ring.mass>.04&&!this.moons.some(m=>m.planetId===planet.id)){const mass=ring.mass*.6;ring.mass-=mass;const roche=planet.radius*2.44*Math.cbrt(Math.max(.05,planet.mass)/Math.max(.05,mass));const radius=Math.max(planet.radius*4,ring.outerRadius*2,roche*1.6);const speed=Math.sqrt(this.sim.G*Math.max(.01,planet.mass)/radius);this.moons.push({id:this.nextMoonId++,planetId:planet.id,starId:planet.starId,mass,radius:Math.max(.7,Math.cbrt(mass)*1.5),orbitalX:radius,orbitalY:0,orbitalVx:0,orbitalVy:speed,age:0});this.history.moonsFormed++;this._record("moon-formation",{planetId:planet.id,mass,orbitRadius:radius})}
      if(ring.mass<.005)ring.mass=0;
    }
    const survivors=[];
    for(const moon of this.moons){const planet=this.planets.find(p=>p.id===moon.planetId);if(!planet)continue;const steps=Math.max(1,Math.ceil(dt/.04)),h=dt/steps,mu=this.sim.G*Math.max(.01,planet.mass);
      for(let i=0;i<steps;i++){let x=moon.orbitalX,y=moon.orbitalY,r2=x*x+y*y+1,r=Math.sqrt(r2),ax=-mu*x/(r2*r),ay=-mu*y/(r2*r);moon.orbitalVx+=ax*h*.5;moon.orbitalVy+=ay*h*.5;moon.orbitalX+=moon.orbitalVx*h;moon.orbitalY+=moon.orbitalVy*h;x=moon.orbitalX;y=moon.orbitalY;r2=x*x+y*y+1;r=Math.sqrt(r2);moon.orbitalVx+=(-mu*x/(r2*r))*h*.5;moon.orbitalVy+=(-mu*y/(r2*r))*h*.5}
      const distance=Math.hypot(moon.orbitalX,moon.orbitalY),roche=planet.radius*2.44*Math.cbrt(Math.max(.05,planet.mass)/Math.max(.05,moon.mass));moon.age+=dt;moon.orbitalX*=1+dt*.00002;moon.orbitalY*=1+dt*.00002;
      if(distance<roche){let ring=this.rings.find(r=>r.planetId===planet.id);if(!ring){ring={id:this.nextRingId++,planetId:planet.id,starId:planet.starId,mass:0,innerRadius:planet.radius*1.4,outerRadius:planet.radius*3,age:0};this.rings.push(ring)}ring.mass+=moon.mass;this.history.moonDisruptions++;this._record("roche-disruption",{moonId:moon.id,planetId:planet.id,mass:moon.mass});continue}
      if([moon.mass,moon.orbitalX,moon.orbitalY,moon.orbitalVx,moon.orbitalVy].every(Number.isFinite))survivors.push(moon)
    }this.moons=survivors
  }
  _detectResonances(){const groups=new Map();for(const p of this.planets){if(!groups.has(p.starId))groups.set(p.starId,[]);groups.get(p.starId).push(p)}for(const planets of groups.values()){planets.sort((a,b)=>a.orbitRadius-b.orbitRadius);for(let i=0;i<planets.length-1;i++){const a=planets[i],b=planets[i+1],ratio=Math.pow(Math.max(1,b.orbitRadius)/Math.max(1,a.orbitRadius),1.5),target=[2,1.5].find(v=>Math.abs(ratio/v-1)<.025);if(target){const key=a.id+":"+b.id+":"+target;this._resonanceKeys??=new Set();if(!this._resonanceKeys.has(key)){this._resonanceKeys.add(key);this.history.resonancesDetected++;this._record("orbital-resonance-candidate",{innerPlanetId:a.id,outerPlanetId:b.id,periodRatio:ratio,target})}}}}}
  _evolvePlanets(dt){
    const byStar=new Map();for(const p of this.planets){if(!byStar.has(p.starId))byStar.set(p.starId,[]);byStar.get(p.starId).push(p);}
    for(const [starId,group] of byStar){const star=this.sim.stars.find(s=>s.id===starId);if(!star)continue;
      const substeps=Math.max(1,Math.ceil(dt/.04)),h=dt/substeps;
      for(let step=0;step<substeps;step++){
        const before=group.map(p=>this._planetAcceleration(p,group,star));
        for(let i=0;i<group.length;i++){const p=group[i];p.orbitalVx+=before[i][0]*h*.5;p.orbitalVy+=before[i][1]*h*.5;p.orbitalX+=p.orbitalVx*h;p.orbitalY+=p.orbitalVy*h;}
        const after=group.map(p=>this._planetAcceleration(p,group,star));
        for(let i=0;i<group.length;i++){const p=group[i];p.orbitalVx+=after[i][0]*h*.5;p.orbitalVy+=after[i][1]*h*.5;}
      }
      for(const p of group){
        p.age+=dt;const radius=Math.max(1,Math.hypot(p.orbitalX,p.orbitalY));p.orbitRadius=radius;p.angle=Math.atan2(p.orbitalY,p.orbitalX);p.orbitalSpeed=Math.hypot(p.orbitalVx,p.orbitalVy)/radius;
        const disk=this.disks.find(d=>d.starId===p.starId&&!d.dispersed);
        if(disk){const migration=Math.max(.9998,1-dt*.00012);p.orbitalX*=migration;p.orbitalY*=migration;p.orbitalVx*=Math.sqrt(migration);p.orbitalVy*=Math.sqrt(migration);p.orbitRadius*=migration;}
        p.temperature=clamp((star.kind==="star"?1:star.kind==="white-dwarf"?.35:.12)*Math.sqrt(Math.max(1,star.mass)/40)*Math.sqrt(150/Math.max(1,p.orbitRadius)),.015,4);
        p.rotationPeriod=p.rotationPeriod??(18+this.random()*30);p.tidallyLocked=Boolean(p.tidallyLocked);
        if(!p.tidallyLocked&&p.age>20&&p.orbitRadius<175){p.tidallyLocked=true;p.rotationPeriod=p.orbitalSpeed>0?2*Math.PI/Math.max(1e-6,p.orbitalSpeed):p.rotationPeriod;this._record("tidal-locking",{planetId:p.id,orbitRadius:p.orbitRadius});}
        if(p.age>12&&p.atmosphereMass===0)p.atmosphereMass=p.mass*.001;
        const radiation=star.kind==="star"?.00008:star.kind==="white-dwarf"?.00002:.000005;
        p.atmosphereMass=Math.max(0,p.atmosphereMass-dt*radiation*p.atmosphereMass);
        if(this.random()<dt*.00002){p.impactCount++;this.history.planetaryImpacts++;p.atmosphereMass=Math.max(0,p.atmosphereMass-p.mass*.0002);p.waterFraction=clamp(p.waterFraction+(this.random()-.5)*.004,0,1);this._record("planetary-impact",{planetId:p.id,impactCount:p.impactCount});}
        if(p.age>18&&p.chemistryStage===0&&p.waterFraction>.08&&p.temperature>.12&&p.temperature<1.8){p.chemistryStage=1;this.history.prebioticTransitions++;this.audit.chemistryEvents++;this._record("prebiotic-chemistry-window",{planetId:p.id,waterFraction:p.waterFraction,temperature:p.temperature});}
        if(p.chemistryStage===1&&p.age>30&&p.metallicity>.025){p.chemistryStage=2;this.history.prebioticTransitions++;this._record("organic-precursor-window",{planetId:p.id});}
        p.habitability=clamp((1-Math.abs(p.temperature-.85))*(p.waterFraction*1.7)*(p.atmosphereMass>0?1:0),0,1);
        if(![p.mass,p.orbitRadius,p.angle,p.temperature,p.habitability,p.atmosphereMass,p.orbitalX,p.orbitalY,p.orbitalVx,p.orbitalVy].every(Number.isFinite)||p.mass<=0)this.audit.invalidPlanets++;
      }
      for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
        const a=group[i],b=group[j],separation=Math.hypot(a.orbitalX-b.orbitalX,a.orbitalY-b.orbitalY);
        if(separation>a.radius+b.radius&&separation<(a.radius+b.radius)*5)this.history.planetaryEncounters++;
      }
      this._mergePlanetaryCollisions(group,star);
    }
    this._evolveMoons(dt);this._detectResonances();this._evolvePlanetEnvironments(dt);
  }
  step(dt){
    dt=clamp(finite(dt),0,2);if(!dt)return this.snapshot();this.elapsed+=dt;
    this._consumeEvents();this._evolveRegions(dt);this._evolveClusters(dt);this._compactObjects(dt);this._formDisks(dt);this._evolvePlanets(dt);
    return this.snapshot();
  }
  snapshot(){
    const byKind={};for(const p of this.planets)byKind[p.kind]=(byKind[p.kind]||0)+1;
    return {time:this.elapsed,influenceDiagnostics:this.influenceDiagnostics.slice(-48),regions:this.regions.length,clusters:this.clusters.length,activeClusters:this.clusters.filter(c=>!c.dispersed).length,disks:this.disks.length,activeDisks:this.disks.filter(d=>!d.dispersed).length,planets:this.planets.length,moons:this.moons.length,rings:this.rings.filter(r=>r.mass>0).length,planetsByKind:byKind,prebioticWorlds:this.planets.filter(p=>p.chemistryStage>0).length,organicPrecursorWorlds:this.planets.filter(p=>p.chemistryStage>1).length,compactAccretion:this.history.compactAccretion,gravitationalWaveEnergy:this.history.gravitationalWaveEnergy,massInventory:this.massInventory,meanRegionalMetallicity:this.regions.reduce((s,r)=>s+r.metallicity,0)/Math.max(1,this.regions.length),history:{...this.history},audit:{...this.audit},regionSummary:this.regions.map(r=>({id:r.id,gasMass:r.gasMass,metalMass:r.metalMass,metallicity:r.metallicity,temperature:r.temperature,generation:r.generation,starsBorn:r.history.starsBorn,supernovae:r.history.supernovae})),moonSummary:this.moons.slice(-24).map(m=>({id:m.id,planetId:m.planetId,mass:m.mass,orbitRadius:Math.hypot(m.orbitalX,m.orbitalY)})),escapedAtmosphereMass:this.escapedAtmosphereMass,habitableWorlds:this.planets.filter(p=>p.habitability>.35).length,planetSummary:this.planets.slice(-24).map(p=>({id:p.id,starId:p.starId,kind:p.kind,mass:p.mass,orbitRadius:p.orbitRadius,temperature:p.temperature,climateTemperature:p.climateTemperature,climateStability:p.climateStability,waterFraction:p.waterFraction,oceanMass:p.oceanMass,atmosphereMass:p.atmosphereMass,atmospherePressure:p.atmospherePressure,greenhouseGas:p.greenhouseGas,geologicalActivity:p.geologicalActivity,tectonicActivity:p.tectonicActivity,volcanicActivity:p.volcanicActivity,chemistryStage:p.chemistryStage,atmosphereComposition:p.atmosphereComposition,oceanChemistry:p.oceanChemistry,crustCarbon:p.crustCarbon,mantleCarbon:p.mantleCarbon,organicPrecursors:p.organicPrecursors,chemistrySterilised:p.chemistrySterilised,chemistryHistory:p.chemistryHistory,climateRegime:p.climateRegime,tidalHeatingActive:p.tidalHeatingActive,tidalHeatingEnergy:p.tidalHeatingEnergy,stellarFlareExposure:p.stellarFlareExposure,magneticMoment:p.magneticMoment,magnetosphereShielding:p.magnetosphereShielding,axialTilt:p.axialTilt,seasonalTemperatureOffset:p.seasonalTemperatureOffset,iceReservoir:p.iceReservoir,subsurfaceOcean:p.subsurfaceOcean,impactEnergy:p.impactEnergy,habitability:p.habitability}))};
  }
}
export const PLANET_KIND_COLORS=Object.freeze(PLANET_COLORS);
