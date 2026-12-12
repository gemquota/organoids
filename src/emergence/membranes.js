import {clamp,finite,copy} from './shared.js';
export const methods = {
  _membranePlan(options={},prefix="membrane") {
    const count=Math.max(6,Math.floor(options.count||12)),outerCount=Math.ceil(count/2),innerCount=Math.floor(count/2);
    const cx=finite(options.x),cy=finite(options.y),radius=Math.max(2,finite(options.radius,12)),thickness=Math.max(1,finite(options.thickness,4)),permeability=clamp(finite(options.permeability,.2));
    const properties={x:cx,y:cy,radius,thickness,permeability,lipidCount:count,leafletCount:2,outerLeafletCount:outerCount,innerLeafletCount:innerCount,bilayer:true,closed:true,catalogueId:"membranes",name:"Lipid bilayer",categoryId:"selforg",catalogueColor:"#e58b9d"};
    const actions=[{op:"create",type:"membrane",properties,energy:0,as:prefix}],leafletRefs=[[],[]],bonds=[];
    this.contracts.assert("membrane",properties);
    for(let i=0;i<count;i++) {
      const side=i%2,isOuter=side===0,slot=leafletRefs[side].length,leafletCount=isOuter?outerCount:innerCount;
      const angle=2*Math.PI*slot/leafletCount,leafletRadius=radius+(isOuter?thickness/2:-thickness/2),headAngle=isOuter?angle:angle+Math.PI,tailAngle=headAngle+Math.PI;
      const ref=prefix+"Lipid"+i,lipid={x:cx+Math.cos(angle)*leafletRadius,y:cy+Math.sin(angle)*leafletRadius,angle,leaflet:isOuter?"outer":"inner",headPolarity:1,tailHydrophobicity:1,headDirection:{x:Math.cos(headAngle),y:Math.sin(headAngle)},tailDirection:{x:Math.cos(tailAngle),y:Math.sin(tailAngle)}};
      this.contracts.assert("lipid",lipid);leafletRefs[side].push(ref);
      actions.push({op:"create",type:"lipid",properties:lipid,energy:0,as:ref},{op:"compose",parent:{ref:prefix},child:{ref}});
    }
    for(let side=0;side<leafletRefs.length;side++) {
      const refs=leafletRefs[side];
      for(let i=0;i<refs.length;i++){const a=refs[i],b=refs[(i+1)%refs.length];actions.push({op:"link",from:{ref:a},to:{ref:b},type:"bond",properties:{membrane:true,leaflet:side===0?"outer":"inner"}});bonds.push([a,b,side===0?"outer":"inner"])}
    }
    return{prefix,count,radius,thickness,properties,actions,lipidRefs:leafletRefs.flat(),bonds};
  },
  _recordMembrane(plan,refs){const membraneId=refs[plan.prefix],lipids=plan.lipidRefs.map(ref=>refs[ref]);for(const [a,b,leaflet]of plan.bonds)this._record("bonding",{parents:[refs[a],refs[b]],relation:"bond",properties:{membrane:membraneId,leaflet}});this._record("membrane-assembly",{parents:lipids,children:[membraneId],count:plan.count,radius:plan.radius,thickness:plan.thickness,bilayer:true,leaflets:2});return this.store.get(membraneId)},
  assembleMembrane(options={}){const plan=this._membranePlan(options),result=this.store.transact(plan.actions,{energy:this.energy,fields:this.energy.fields});if(!result.ok)throw result.error;return this._recordMembrane(plan,result.refs)},
  assembleMembraneFromLipids(ids,options={}) {
    const members=[...new Set(ids)].map(id=>this.store.get(id));
    if(members.length<6||members.some(e=>!e||e.type!=="lipid"||e.state!=="active"||e.parent))throw Error("Bilayer assembly requires at least six free amphiphilic lipids");
    if(members.some(e=>finite(e.properties.headPolarity)<.25||finite(e.properties.tailHydrophobicity)<.25))throw Error("Bilayer assembly requires both hydrophilic heads and hydrophobic tails");
    const x=members.reduce((sum,e)=>sum+finite(e.properties.x),0)/members.length;
    const y=members.reduce((sum,e)=>sum+finite(e.properties.y),0)/members.length;
    const ordered=members.slice().sort((a,b)=>Math.atan2(finite(a.properties.y)-y,finite(a.properties.x)-x)-Math.atan2(finite(b.properties.y)-y,finite(b.properties.x)-x));
    const radius=Math.max(2,finite(options.radius,Math.sqrt(members.length)*2.5));
    const thickness=Math.max(1,finite(options.thickness,4));
    const permeability=clamp(finite(options.permeability,.2));
    const outer=ordered.filter((entity,index)=>index%2===0),inner=ordered.filter((entity,index)=>index%2===1);
    if(outer.length<3||inner.length<3)throw Error("A stable coarse-grained bilayer requires at least three lipids in each leaflet");
    const properties={x,y,radius,thickness,permeability,lipidCount:members.length,leafletCount:2,outerLeafletCount:outer.length,innerLeafletCount:inner.length,bilayer:true,closed:true,catalogueId:"membranes",name:"Lipid bilayer",categoryId:"selforg",catalogueColor:"#e58b9d"};
    const actions=[{op:"create",type:"membrane",properties,energy:0,as:"membrane"}],leaflets=[outer,inner];
    for(let side=0;side<leaflets.length;side++) {
      const leaflet=leaflets[side],isOuter=side===0,leafletRadius=radius+(isOuter?thickness/2:-thickness/2);
      for(const lipid of leaflet) {
        const angle=Math.atan2(finite(lipid.properties.y)-y,finite(lipid.properties.x)-x);
        const headAngle=isOuter?angle:angle+Math.PI,tailAngle=headAngle+Math.PI;
        actions.push(
          {op:"compose",parent:{ref:"membrane"},child:lipid.id},
          {op:"set",id:lipid.id,key:"x",value:x+Math.cos(angle)*leafletRadius},
          {op:"set",id:lipid.id,key:"y",value:y+Math.sin(angle)*leafletRadius},
          {op:"set",id:lipid.id,key:"angle",value:angle},
          {op:"set",id:lipid.id,key:"leaflet",value:isOuter?"outer":"inner"},
          {op:"set",id:lipid.id,key:"headDirection",value:{x:Math.cos(headAngle),y:Math.sin(headAngle)}},
          {op:"set",id:lipid.id,key:"tailDirection",value:{x:Math.cos(tailAngle),y:Math.sin(tailAngle)}}
        );
      }
      for(let i=0;i<leaflet.length;i++)actions.push({op:"link",from:leaflet[i].id,to:leaflet[(i+1)%leaflet.length].id,type:"bond",properties:{membrane:true,leaflet:isOuter?"outer":"inner"}});
    }
    const result=this.store.transact(actions,{energy:this.energy,fields:this.energy.fields});
    if(!result.ok)throw result.error;
    const membrane=this.store.get(result.refs.membrane);
    for(const leaflet of leaflets)for(let i=0;i<leaflet.length;i++)this.runtime.constraints.add({a:leaflet[i].id,b:leaflet[(i+1)%leaflet.length].id,rest:2*radius*Math.sin(Math.PI/leaflet.length),stiffness:.8});
    for(const leaflet of leaflets)for(let i=0;i<leaflet.length;i++)this._record("bonding",{parents:[leaflet[i].id,leaflet[(i+1)%leaflet.length].id],relation:"bond",properties:{membrane:membrane.id,leaflet:leaflet===outer?"outer":"inner"}});
    this._record("membrane-assembly",{parents:members.map(e=>e.id),children:[membrane.id],count:members.length,radius,thickness,bilayer:true,leaflets:2});
    return membrane;
  },
  selfAssembleMembranes(options={}) {
    const radius=Math.max(.001,finite(options.radius,12)),minimum=Math.max(6,Math.floor(options.minLipids||8));
    const lipids=[...this.store.entities.values()].filter(e=>e.type==='lipid'&&e.state==='active'&&!e.parent&&finite(e.properties.headPolarity)>=.25&&finite(e.properties.tailHydrophobicity)>=.25);
    const index=this.runtime.spatial.rebuild(lipids),adjacency=new Map(lipids.map(e=>[e.id,[]]));
    for(const a of lipids)for(const b of index.query(a.properties.x,a.properties.y,radius,[]))if(b.id>a.id&&Math.hypot(b.properties.x-a.properties.x,b.properties.y-a.properties.y)<=radius){adjacency.get(a.id).push(b.id);adjacency.get(b.id).push(a.id)}
    const seen=new Set();let formed=0;
    for(const lipid of lipids){if(seen.has(lipid.id))continue;const group=[],stack=[lipid.id];seen.add(lipid.id);while(stack.length){const id=stack.pop();group.push(id);for(const next of adjacency.get(id)||[])if(!seen.has(next)){seen.add(next);stack.push(next)}}
      if(group.length>=minimum){this.assembleMembraneFromLipids(group,options);formed++}
    }
    return formed;
  },
  assembleMicelleFromLipids(ids,options={}) {
    const members=[...new Set(ids)].map(id=>this.store.get(id));
    if(members.length<3||members.some(e=>!e||e.type!=='lipid'||e.state!=='active'||e.parent))throw Error('Micelle assembly requires at least three free lipids');
    const x=members.reduce((s,e)=>s+finite(e.properties.x),0)/members.length,y=members.reduce((s,e)=>s+finite(e.properties.y),0)/members.length,radius=Math.max(2,finite(options.radius,Math.sqrt(members.length)*1.8));
    const actions=[{op:'create',type:'micelle',properties:{x,y,radius,amphiphileCount:members.length,hydrophobicCore:true,catalogueId:'micelles',name:'Micelle',categoryId:'selforg',catalogueColor:'#e58b9d'},energy:0,as:'micelle'}];
    members.forEach((e,i)=>{const angle=2*Math.PI*i/members.length;actions.push({op:'compose',parent:{ref:'micelle'},child:e.id},{op:'set',id:e.id,key:'x',value:x+Math.cos(angle)*radius},{op:'set',id:e.id,key:'y',value:y+Math.sin(angle)*radius},{op:'link',from:e.id,to:members[(i+1)%members.length].id,type:'bond',properties:{micelle:true}})});
    const result=this.store.transact(actions,{energy:this.energy,fields:this.energy.fields});if(!result.ok)throw result.error;
    const micelle=this.store.get(result.refs.micelle);this._record('micelle-assembly',{parents:members.map(e=>e.id),children:[micelle.id],count:members.length,radius});return micelle;
  },
  selfAssembleMicelles(options={}) {
    const radius=Math.max(.001,finite(options.radius,12)),minimum=Math.max(3,Math.floor(options.minLipids||3)),maximum=Math.max(minimum,Math.floor(options.maxLipids||7));
    const lipids=[...this.store.entities.values()].filter(e=>e.type==='lipid'&&e.state==='active'&&!e.parent),index=this.runtime.spatial.rebuild(lipids),adjacency=new Map(lipids.map(e=>[e.id,[]]));
    for(const a of lipids)for(const b of index.query(a.properties.x,a.properties.y,radius,[]))if(b.id>a.id&&Math.hypot(b.properties.x-a.properties.x,b.properties.y-a.properties.y)<=radius){adjacency.get(a.id).push(b.id);adjacency.get(b.id).push(a.id)}
    const seen=new Set();let formed=0;
    for(const lipid of lipids){if(seen.has(lipid.id))continue;const group=[],stack=[lipid.id];seen.add(lipid.id);while(stack.length){const id=stack.pop();group.push(id);for(const next of adjacency.get(id)||[])if(!seen.has(next)){seen.add(next);stack.push(next)}}
      if(group.length>=minimum&&group.length<=maximum){this.assembleMicelleFromLipids(group,options);formed++}
    }
    return formed;
  },
  wrapVesicle(membraneId,options={}) {
    const membrane=this.store.get(membraneId);
    if(!membrane||membrane.type!=='membrane'||membrane.state!=='active'||membrane.parent||!membrane.properties.closed)throw Error('A free closed membrane is required for vesicle formation');
    const properties={x:finite(membrane.properties.x),y:finite(membrane.properties.y),radius:finite(membrane.properties.radius,10),permeability:finite(membrane.properties.permeability,.2),closed:true,catalogueId:'vesicles',name:'Lipid vesicle',categoryId:'selforg',catalogueColor:'#e58b9d'};
    const result=this.store.transact([{op:'create',type:'vesicle',properties,energy:0,as:'vesicle'},{op:'compose',parent:{ref:'vesicle'},child:membrane.id}]);
    if(!result.ok)throw result.error;
    const vesicle=this.store.get(result.refs.vesicle);this._record('vesicle-formation',{parents:[membrane.id],children:[vesicle.id]});return vesicle;
  },
  formVesiclesFromMembranes() {
    const membranes=[...this.store.entities.values()].filter(e=>e.type==='membrane'&&e.state==='active'&&!e.parent&&e.properties.closed);let formed=0;
    for(const membrane of membranes){this.wrapVesicle(membrane.id);formed++}
    return formed;
  },
  encapsulateProtocell(membraneId,contents=[],options={}) {
    const compartment=this.store.get(membraneId),membrane=compartment?.type==='membrane'?compartment:this.store.descendants(membraneId).map(id=>this.store.get(id)).find(e=>e?.type==='membrane');
    if(!compartment||!['membrane','vesicle'].includes(compartment.type)||compartment.state!=='active'||compartment.parent||!membrane||!membrane.properties.closed)throw Error('A free closed membrane or vesicle is required');
    const members=[...new Set(contents)].map(id=>this.store.get(id));
    if(members.some(e=>!e||e.state!=='active'||e.parent||e.id===membrane.id))throw Error('Protocell contents must be active, uncontained entities');
    const polymer=members.find(e=>e.type==='polymer');
    const sequence=options.genome?.sequence||(polymer?.properties.sequence||[]).join('');
    if(typeof sequence!=='string'||sequence.length<3)throw Error('Protocell formation requires a replicable polymer sequence');
    const genome=copy(options.genome||{sequence,traits:{replicationRate:.02,mutationRate:.002,adhesion:.5}});
    const x=finite(membrane.properties.x),y=finite(membrane.properties.y);
    const properties=this.contracts.defaults('protocell',{x,y,genome,age:0,biomass:Math.max(1,finite(options.biomass,members.length)),permeability:finite(membrane.properties.permeability,.2),lifeStage:'nascent',lineageId:options.lineageId||'emergent'});
    properties.catalogueId='protocells';properties.name='Protocell';properties.categoryId='life';properties.catalogueColor='#8ec6a6';
    this.contracts.assert('protocell',properties);
    const energySources=[compartment,...members,...this.store.descendants(compartment.id).map(id=>this.store.get(id)).filter(Boolean)];
    const actions=[{op:'create',type:'protocell',properties,energy:0,as:'cell'},{op:'compose',parent:{ref:'cell'},child:compartment.id},...members.map(e=>({op:'compose',parent:{ref:'cell'},child:e.id}))];
    for(const source of energySources)if(source.energy>0)actions.push({op:'transfer',from:source.id,to:{ref:'cell'},amount:source.energy});
    const result=this.store.transact(actions,{energy:this.energy,fields:this.energy.fields});
    if(!result.ok)throw result.error;
    const cell=this.store.get(result.refs.cell);
    this._record('protocell-formation',{parents:[compartment.id,...members.map(e=>e.id)],children:[cell.id],genome:genome.sequence});
    return cell;
  },
  formProtocellsFromAssemblies(options={}) {
    const compartments=[...this.store.entities.values()].filter(e=>(e.type==='membrane'||e.type==='vesicle')&&e.state==='active'&&!e.parent&&e.properties.closed);
    const polymers=[...this.store.entities.values()].filter(e=>e.type==='polymer'&&e.state==='active'&&!e.parent&&e.properties.translationEligible!==false&&Array.isArray(e.properties.sequence)&&e.properties.sequence.length>=3);
    const networks=[...this.store.entities.values()].filter(e=>e.type==='autocatalytic-network'&&e.state==='active'&&!e.parent);
    const formed=[];
    const distance=(a,b)=>Math.hypot(finite(a.properties.x)-finite(b.properties.x),finite(a.properties.y)-finite(b.properties.y));
    for(const compartment of compartments) {
      const membrane=compartment.type==='membrane'?compartment:this.store.descendants(compartment.id).map(id=>this.store.get(id)).find(e=>e?.type==='membrane');
      if(!membrane)continue;
      const radius=Math.max(2,finite(options.radius,finite(membrane.properties.radius,10)));
      const captureRadius=Math.max(radius,finite(options.captureRadius,radius*3));
      const cargoRadius=Math.max(2,finite(options.cargoRadius,radius*1.5));
      let best=null,bestScore=Infinity;
      for(const polymer of polymers) {
        if(polymer.parent)continue;
        for(const network of networks) {
          if(network.parent||network.id===polymer.id)continue;
          const cargoDistance=distance(polymer,network);
          if(cargoDistance>cargoRadius)continue;
          const cx=(finite(polymer.properties.x)+finite(network.properties.x))*.5;
          const cy=(finite(polymer.properties.y)+finite(network.properties.y))*.5;
          const centerDistance=Math.hypot(cx-finite(compartment.properties.x),cy-finite(compartment.properties.y));
          if(centerDistance>captureRadius)continue;
          const score=centerDistance+cargoDistance*.5;
          if(score<bestScore){bestScore=score;best={polymer,network,x:cx,y:cy};}
        }
      }
      if(!best)continue;
      // A closed vesicle can capture a nearby compatible cargo pair. Translate
      // the intact compartment and its lipid descendants as one rigid assembly.
      const dx=best.x-finite(compartment.properties.x),dy=best.y-finite(compartment.properties.y);
      if(Math.hypot(dx,dy)>1e-9) {
        const assembly=[compartment,...this.store.descendants(compartment.id).map(id=>this.store.get(id)).filter(Boolean)];
        const actions=[];
        for(const entity of assembly) {
          if(Number.isFinite(entity.properties?.x))actions.push({op:'set',id:entity.id,key:'x',value:finite(entity.properties.x)+dx});
          if(Number.isFinite(entity.properties?.y))actions.push({op:'set',id:entity.id,key:'y',value:finite(entity.properties.y)+dy});
        }
        if(actions.length){const moved=this.store.transact(actions);if(!moved.ok)throw moved.error;}
      }
      const cell=this.encapsulateProtocell(compartment.id,[best.polymer.id,best.network.id],options);
      if(cell){formed.push(cell);polymers.splice(polymers.indexOf(best.polymer),1);networks.splice(networks.indexOf(best.network),1);}
    }
    return formed.length;
  },
  formProtocell(options={}){const genome=copy(options.genome||{sequence:"ACGT",traits:{replicationRate:.05,mutationRate:.001,adhesion:.5}});if(typeof genome.sequence!=="string"||!genome.sequence.length)throw Error("Protocell genome requires a sequence");const properties=this.contracts.defaults("protocell",{x:finite(options.x),y:finite(options.y),genome,age:0,biomass:finite(options.biomass,1),permeability:clamp(finite(options.permeability,.2)),lifeStage:"nascent",lineageId:options.lineageId||"root",catalogueId:'protocells',name:'Protocell',categoryId:'life',catalogueColor:'#8ec6a6'});this.contracts.assert("protocell",properties);const plan=this._membranePlan({x:properties.x,y:properties.y,radius:finite(options.radius,12),count:options.lipidCount||12,permeability:properties.permeability}),actions=[{op:"create",type:"protocell",properties,energy:Math.max(0,finite(options.energy,5)),as:"cell"},...plan.actions,{op:"compose",parent:{ref:"cell"},child:{ref:plan.prefix}},...(options.contents||[]).map(id=>({op:"compose",parent:{ref:"cell"},child:id}))],result=this.store.transact(actions,{energy:this.energy,fields:this.energy.fields});if(!result.ok)throw result.error;const cell=this.store.get(result.refs.cell);this._recordMembrane(plan,result.refs);this._record("protocell-formation",{parents:options.contents||[],children:[cell.id],genome:genome.sequence});return cell}
};
