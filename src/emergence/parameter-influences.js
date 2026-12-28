// Source-backed parameter influence registry for the stellar expansion model.
// Each entry describes an existing live multiplier/limiter. No entry invents a new
// physical process: evaluateParameterInfluences preserves the prior model equations.
export const PARAMETER_INFLUENCES = Object.freeze([
  {id:"co2_ocean_availability",parameterId:"co2DissolutionRate",sourceId:"oceanMass",sourcePath:"planet.oceanMass / planet.mass",type:"local-response",coefficient:20,transform:"scaled-clamp",direction:"positive",min:0,max:1,activation:"oceanMass > 0",description:"Ocean inventory gates how much atmospheric CO₂ can dissolve."},
  {id:"mantle_geological_activity",parameterId:"mantleOutgassingRate",sourceId:"geologicalActivity",sourcePath:"planet.geologicalActivity",type:"local-response",coefficient:1,transform:"clamp",direction:"positive",min:0,max:1,activation:"always",description:"Geological activity gates mantle carbon release."},
  {id:"carbon_burial_nutrients",parameterId:"carbonBurialRate",sourceId:"nutrients",sourcePath:"planet.oceanChemistry.nutrients / (planet.mass × 0.0001)",type:"environmental-forcing",coefficient:1,transform:"scaled-clamp",direction:"positive",min:0,max:2,activation:"always",description:"Ocean nutrient availability scales carbon burial."},
  {id:"crust_geological_activity",parameterId:"crustSubductionRate",sourceId:"geologicalActivity",sourcePath:"planet.geologicalActivity",type:"local-response",coefficient:1,transform:"clamp",direction:"positive",min:0,max:1,activation:"always",description:"Geological activity gates crust-to-mantle carbon recycling."},
  {id:"methane_uv_photolysis",parameterId:"methanePhotolysisRate",sourceId:"stellarUV",sourcePath:"clamp(stellarFlux × 0.08, 0, 1)",type:"environmental-forcing",coefficient:1,transform:"scaled-clamp",direction:"positive",min:0,max:1,activation:"always",description:"Stellar ultraviolet flux drives methane photolysis."},
  {id:"methane_oxidant_availability",parameterId:"methaneOxidationRate",sourceId:"oxidantAvailability",sourcePath:"min(CH₄, oxidants) / max(CH₄, ε)",type:"local-response",coefficient:1,transform:"clamp",direction:"positive",min:0,max:1,activation:"CH₄ > 0",description:"Available oxidants limit the methane oxidation throughput."},
  {id:"hydrothermal_geology",parameterId:"hydrothermalFluxScale",sourceId:"geologicalActivity",sourcePath:"planet.geologicalActivity",type:"local-response",coefficient:1,transform:"clamp",direction:"positive",min:0,max:1,activation:"always",description:"Geological activity gates hydrothermal material and energy flux."},
  {id:"organic_energy_window",parameterId:"organicSynthesisRate",sourceId:"synthesisEnergy",sourcePath:"clamp(UV × 0.65 + geology × 0.35, 0, 1)",type:"threshold-sensitivity",coefficient:1,transform:"clamp",direction:"positive",min:0,max:1,activation:"always",description:"Photochemical and geological energy jointly gate organic synthesis."},
  {id:"organic_nutrient_supply",parameterId:"organicSynthesisRate",sourceId:"nutrientAvailability",sourcePath:"ocean nutrients / (planet mass × 0.00005)",type:"environmental-forcing",coefficient:1,transform:"scaled-clamp",direction:"positive",min:0,max:2,activation:"always",description:"Ocean nutrient supply scales organic precursor synthesis."},
  {id:"organic_thermal_decay_threshold",parameterId:"organicThermalDecayRate",sourceId:"thermalDecayActive",sourcePath:"temperature > 420 K",type:"threshold-sensitivity",coefficient:1,transform:"boolean-gate",direction:"positive",min:0,max:1,activation:"temperature > 420 K",description:"Thermal decay is active only above the existing 420 K threshold."},
  {id:"escape_stellar_flux",parameterId:"atmosphereEscapeRate",sourceId:"stellarFlux",sourcePath:"planetary incident stellar flux",type:"environmental-forcing",coefficient:2,transform:"one-plus-scaled",direction:"positive",min:1,max:9,activation:"always",description:"Higher incident stellar flux accelerates atmospheric escape."},
  {id:"escape_gravity_retention",parameterId:"atmosphereEscapeRate",sourceId:"retention",sourcePath:"clamp(sqrt(planet.mass / planet.radius) × 0.25, 0.03, 1)",type:"stability-damping",coefficient:1,transform:"inverse-fraction",direction:"negative",min:0,max:0.97,activation:"always",description:"Planetary gravity and size suppress atmospheric escape."},
  {id:"escape_stellar_flare",parameterId:"atmosphereEscapeRate",sourceId:"flareForcing",sourcePath:"flareActive ? 1 + flareStrength × 8 × (1 − shielding) : 1",type:"feedback",coefficient:8,transform:"flare-gain",direction:"positive",min:1,max:25,activation:"flareActive",description:"Stellar flares increase atmospheric erosion according to magnetic shielding."},
  {id:"formation_metallicity_cooling",parameterId:"formationDelay",sourceId:"localMetallicity",sourcePath:"metal mass / local gas mass in the collapsing core",type:"environmental-forcing",coefficient:0.02,transform:"one-plus-scaled",direction:"negative",min:1,max:1.02,activation:"collapsing core contains gas",description:"Metal enrichment increases the effective collapse delay in this simplified model, representing additional thermal/chemical complexity."},
  {id:"accretion_local_supply",parameterId:"accretionScale",sourceId:"localGasDensity",sourcePath:"nearby atom count / 32, clamped to [0,1]",type:"local-response",coefficient:0.025,transform:"one-plus-scaled",direction:"positive",min:1,max:1.025,activation:"nearby gas atoms > 0",description:"A denser local gas supply modestly enlarges the existing accretion capture radius."},
  {id:"disc_angular_momentum_coherence",parameterId:"discBlend",sourceId:"angularMomentumCoherence",sourcePath:"abs(net specific angular momentum) / sum(abs(specific angular momentum))",type:"stability-damping",coefficient:0.05,transform:"one-plus-scaled",direction:"positive",min:1,max:1.05,activation:"disc has measurable angular momentum",description:"Coherent angular momentum strengthens the existing orbital-shaping blend; counter-rotating cancellation leaves it near baseline."}
]);

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=v=>Number.isFinite(v)?v:0;
function transformInfluence(def,raw){
  const v=finite(raw),c=def.coefficient;
  switch(def.transform){
    case "scaled-clamp": return clamp(v*c,def.min,def.max);
    case "one-plus-scaled": return clamp(1+v*c,def.min,def.max);
    case "inverse-fraction": return clamp(1-v*c,def.min,def.max);
    case "boolean-gate": return v?1:0;
    case "flare-gain": return clamp(v,def.min,def.max);
    case "clamp": return clamp(v,def.min,def.max);
    default: return 1;
  }
}
export function getInfluencesForParameter(parameterId){
  return PARAMETER_INFLUENCES.filter(x=>x.parameterId===parameterId);
}
export function evaluateParameterInfluences(parameterId,baseValue,context={}){
  const entries=getInfluencesForParameter(parameterId).map(def=>{
    const sourcePresent=Object.prototype.hasOwnProperty.call(context,def.sourceId)&&context[def.sourceId]!==undefined&&context[def.sourceId]!==null;
    const raw=sourcePresent?context[def.sourceId]:null;
    const active=sourcePresent&&(def.transform==="boolean-gate"?Boolean(raw):true);
    // Missing context is not a physical zero. Keep the neutral multiplier and expose
    // the absent source in diagnostics rather than silently disabling the process.
    const transformed=active?transformInfluence(def,raw):1;
    return {id:def.id,parameterId,sourceId:def.sourceId,sourcePath:def.sourcePath,type:def.type,coefficient:def.coefficient,rawValue:sourcePresent?finite(raw):null,contribution:transformed,direction:def.direction,activation:def.activation,active,sourcePresent,description:def.description};
  });
  const effectiveValue=finite(baseValue)*entries.reduce((v,x)=>v*x.contribution,1);
  return {parameterId,baseValue:finite(baseValue),effectiveValue,influences:entries};
}
