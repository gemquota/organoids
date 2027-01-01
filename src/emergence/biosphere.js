import {finite,active} from './shared.js';

const BASE_GENOME='AUGGCUACGUUCGAAACCGUAG';

/**
 * Add a small, explicit starter biosphere for experiments.
 * This is an experimental initial condition, not a claim that abiogenesis
 * occurred. Cells still use the normal lifecycle, energy, membrane and
 * reproduction systems after seeding.
 */
export const methods={
  seedBiosphere(options={}) {
    const count=Math.max(1,Math.min(64,Math.floor(finite(options.count,8))));
    const width=Math.max(1,finite(options.width, this.runtime.world?.width||1200));
    const height=Math.max(1,finite(options.height,this.runtime.world?.height||680));
    const radius=Math.max(3,finite(options.membraneRadius,10));
    const energy=Math.max(.05,finite(options.energy,.5));
    const biomass=Math.max(1.5,finite(options.biomass,1.5));
    const created=[];
    for(let i=0;i<count;i++) {
      const angle=i*2.399963229728653;
      const ring=Math.sqrt((i+.5)/count)*Math.min(width,height)*.16;
      const x=Math.max(radius,Math.min(width-radius,width*.5+Math.cos(angle)*ring));
      const y=Math.max(radius,Math.min(height-radius,height*.5+Math.sin(angle)*ring));
      const genome={sequence:BASE_GENOME,generation:0,lineageId:'seeded-biosphere',traits:{mutationRate:finite(options.mutationRate,.002),metabolismEfficiency:.72},genes:{},};
      const cell=this.create('prokaryotic-cell',{
        x,y,radius:radius*.72,biomass,age:0,maxAge:finite(options.maxAge,12000),
        lifeStage:'mature',genome,metabolicEvents:3,metabolicSpecialization:.7,
        symbioticCompatibility:.65,phenotype:'undifferentiated',
        catalogueId:'prokaryotic-cells',name:'Seeded prokaryote',
        categoryId:'life',catalogueColor:'#8ec6a6',seeded:true
      },energy);
      const membrane=this.assembleMembrane({x,y,radius,permeability:finite(options.permeability,.25),count:12});
      this.store.compose(cell.id,membrane.id);
      created.push(cell.id);
      this._record('biosphere-seeding',{parents:[],children:[cell.id],membrane:membrane.id,seeded:true});
    }
    return created.map(id=>this.store.get(id)).filter(active);
  }
};
