/**
 * Deterministic CPU reference for the resident GLSL physics pass.
 * Used only for correctness checks; the production resident path remains GPU-driven.
 */
export function stepResidentReference(stateData,metaData,count,options={}){
 if(!(stateData instanceof Float32Array)||!(metaData instanceof Float32Array)||!Number.isInteger(count)||count<0||stateData.length<count*4||metaData.length<count*4)throw new TypeError('Invalid resident reference buffers');
 const out=new Float32Array(stateData.length);
 const electroRadius=Number(options.electrostaticRadius)||0,nuclearRadius=Number(options.nuclearRadius)||0,collisionRadius=Number(options.collisionRadius)||0,cohesionRadius=Number(options.cohesionRadius)||0,atomicRadius=Number(options.atomicCondensationRadius)||0,exclusionRadius=Number(options.exclusionRadius)||0;
 const strength=Number(options.strength)||0,softening=Number(options.softening)||0,maxAcceleration=Number(options.maxAcceleration)||0,nuclearStrength=Number(options.nuclearStrength)||0,cohesionStrength=Number(options.cohesionStrength)||0,atomicStrength=Number(options.atomicCondensationStrength)||0,exclusionStrength=Number(options.exclusionStrength)||0,nuclearRange=Math.max(.001,Number(options.nuclearRange)||.001),nuclearMaxForce=Number(options.nuclearMaxForce)||0,restitution=Number(options.restitution)||0,maxCorrection=Number(options.maxCorrection)||0,dt=Number(options.dt)||0,bounce=Number(options.boundaryBounce)||0,damping=Number.isFinite(Number(options.velocityDamping))?Number(options.velocityDamping):1,worldWidth=Math.max(1,Number(options.worldWidth)||1),worldHeight=Math.max(1,Number(options.worldHeight)||1);
 for(let i=0;i<count;i++){
  const k=i*4,mx=metaData[k],my=metaData[k+1],mz=metaData[k+2];let x=stateData[k],y=stateData[k+1],vx=stateData[k+2],vy=stateData[k+3],ax=0,ay=0,dpx=0,dpy=0,dvx=0,dvy=0;
  for(let j=0;j<count;j++){
   if(j===i)continue;
   const q=j*4,dx=stateData[q]-x,dy=stateData[q+1]-y,d2=dx*dx+dy*dy;
   const omx=metaData[q],omy=metaData[q+1],omz=metaData[q+2],target=collisionRadius*(Math.sqrt(Math.max(.01,my))+Math.sqrt(Math.max(.01,omy)));
   const electro=Math.abs(mx)>1e-8&&Math.abs(omx)>1e-8&&d2<=electroRadius*electroRadius;
   const nuclear=mz>.5&&mz<1.5&&omz>.5&&omz<1.5&&d2<=nuclearRadius*nuclearRadius;
   const atomic=mz>1.5&&omz>1.5&&d2<=atomicRadius*atomicRadius;
   const cohesion=d2<=cohesionRadius*cohesionRadius;
   const exclusion=d2<=exclusionRadius*exclusionRadius;
   const collision=collisionRadius>0&&d2<target*target;
   if(!electro&&!nuclear&&!atomic&&!cohesion&&!exclusion&&!collision)continue;
   if(d2<1e-8)continue;
   const d=Math.sqrt(d2),nx=dx/d,ny=dy/d;
   if(d<=electroRadius&&Math.abs(mx)>1e-8&&Math.abs(omx)>1e-8){
    let force=strength*mx*omx/(d2+softening*softening);
    force=Math.sign(force)*Math.min(maxAcceleration*Math.min(my,omy),Math.abs(force));
    ax-=nx*(force/Math.max(.001,my));ay-=ny*(force/Math.max(.001,my));
   }
   if(d<=nuclearRadius&&mz>.5&&mz<1.5&&omz>.5&&omz<1.5&&nuclearStrength>0){
    const force=Math.min(nuclearMaxForce*Math.min(my,omy),nuclearStrength*Math.exp(-d/nuclearRange));
    ax+=nx*(force/Math.max(.001,my));ay+=ny*(force/Math.max(.001,my));
   }
   if(d<=cohesionRadius&&cohesionStrength>0){const force=(1-d/Math.max(.001,cohesionRadius))*cohesionStrength;ax+=nx*force/Math.max(.001,my);ay+=ny*force/Math.max(.001,my)}
   if(d<=atomicRadius&&mz>1.5&&omz>1.5&&atomicStrength>0){const force=(1-d/Math.max(.001,atomicRadius))*atomicStrength;ax+=nx*force/Math.max(.001,my);ay+=ny*force/Math.max(.001,my)}
   if(d<=exclusionRadius&&exclusionStrength>0){const force=(1-d/Math.max(.001,exclusionRadius))*exclusionStrength;ax-=nx*force/Math.max(.001,my);ay-=ny*force/Math.max(.001,my)}
   if(collisionRadius>0&&d2<target*target){
    const invA=1/Math.max(.001,my),invB=1/Math.max(.001,omy),sum=invA+invB;
    const correction=Math.min(maxCorrection,(target-d)*invA/sum);
    dpx-=nx*correction;dpy-=ny*correction;
    const vn=(stateData[q+2]-vx)*nx+(stateData[q+3]-vy)*ny;
    if(vn<0){const impulse=(1+restitution)*vn/sum*invA;dvx+=nx*impulse;dvy+=ny*impulse}
   }
  }
  const correctionLength=Math.hypot(dpx,dpy);if(correctionLength>maxCorrection&&correctionLength>0){const scale=maxCorrection/correctionLength;dpx*=scale;dpy*=scale}
  let nextX=x+vx*dt+ax*dt*dt+dpx,nextY=y+vy*dt+ay*dt*dt+dpy;
  vx=(vx+ax*dt+dvx)*damping;vy=(vy+ay*dt+dvy)*damping;
  if(nextX<0||nextX>worldWidth)vx=-vx*bounce;
  if(nextY<0||nextY>worldHeight)vy=-vy*bounce;
  nextX=Math.max(0,Math.min(worldWidth,nextX));nextY=Math.max(0,Math.min(worldHeight,nextY));
  out[k]=nextX;out[k+1]=nextY;out[k+2]=vx;out[k+3]=vy;
 }
 return out;
}
