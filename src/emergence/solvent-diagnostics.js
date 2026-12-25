export function measureSolventClusters(entities,{radius=18,minTargetMass=18,impactSpeedThreshold=.2,previousAttachments=new Map()}={}) {
 const waters=entities.filter(e=>e.type==='water'&&!e.parent&&e.properties);
 const targets=entities.filter(e=>!e.parent&&e.type!=='water'&&e.properties&&Number(e.properties.mass)>=minTargetMass);
 const nextAttachments=new Map(),clusters=new Map();
 let highRelativeSpeedContacts=0,breakups=0,highSpeedBreakups=0;
 const r2=Math.max(0,Number(radius)||0)**2;
 const threshold=Math.max(0,Number(impactSpeedThreshold)||0);
 for(const water of waters){
  const p=water.properties;
  let nearest=null,nearestD2=r2;
  for(const target of targets){
   const q=target.properties,dx=Number(q.x)-Number(p.x),dy=Number(q.y)-Number(p.y),d2=dx*dx+dy*dy;
   if(d2<=nearestD2){nearest=target;nearestD2=d2}
  }
  const previous=previousAttachments.get(water.id);
  if(nearest){
   nextAttachments.set(water.id,nearest.id);
   clusters.set(nearest.id,(clusters.get(nearest.id)||0)+1);
   const q=nearest.properties,rvx=(Number(p.vx)||0)-(Number(q.vx)||0),rvy=(Number(p.vy)||0)-(Number(q.vy)||0);
   if(Math.hypot(rvx,rvy)>=threshold)highRelativeSpeedContacts++;
  }
  if(previous!==undefined&&previous!==null&&previous!==nextAttachments.get(water.id)){
   breakups++;
   const oldTarget=targets.find(e=>e.id===previous);
   if(oldTarget){
    const q=oldTarget.properties,rvx=(Number(p.vx)||0)-(Number(q.vx)||0),rvy=(Number(p.vy)||0)-(Number(q.vy)||0);
    if(Math.hypot(rvx,rvy)>=threshold)highSpeedBreakups++;
   }
  }
 }
 const sizes=[...clusters.values()];
 return Object.freeze({
  waterCount:waters.length,targetCount:targets.length,clusterCount:sizes.length,
  attachedWaterCount:sizes.reduce((sum,n)=>sum+n,0),
  largestCluster:sizes.length?Math.max(...sizes):0,
  meanClusterSize:sizes.length?sizes.reduce((sum,n)=>sum+n,0)/sizes.length:0,
  highRelativeSpeedContacts,breakups,highSpeedBreakups,attachments:nextAttachments
 });
}
