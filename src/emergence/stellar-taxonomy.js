// Canonical stellar visual taxonomy. Presentation metadata only: never use these colours as physics inputs.
export const INTENSITY = Object.freeze([
  { tier: 0, name: "none", color: "transparent", glow: null },
  { tier: 1, name: "white", color: "#f8fafc", glow: "rgba(248,250,252,.55)" },
  { tier: 2, name: "yellow", color: "#facc15", glow: "rgba(250,204,21,.55)" },
  { tier: 3, name: "orange", color: "#fb923c", glow: "rgba(251,146,60,.58)" },
  { tier: 4, name: "red", color: "#ef4444", glow: "rgba(239,68,68,.62)" },
  { tier: 5, name: "blue", color: "#38bdf8", glow: "rgba(56,189,248,.62)" },
  { tier: 6, name: "purple", color: "#c084fc", glow: "rgba(192,132,252,.65)" },
  { tier: 7, name: "black", color: "#02040a", rim: "#94a3b8", glow: "rgba(148,163,184,.45)" }
]);
const C = Object.freeze({
  FORM: { id: "formation", code: "1·FORM", color: "#cbd5e1", silhouette: "nebula-dotted", timer: "fill" },
  MAIN: { id: "main-sequence", code: "2·MAIN", color: "#fbbf24", silhouette: "steady-halo", timer: "fill" },
  EVO: { id: "stellar-evolution", code: "3·EVO", color: "#fb7185", silhouette: "expanding-shell-6", timer: "fill" },
  REM: { id: "stellar-remnant", code: "4·REM", color: "#22d3ee", silhouette: "compact-reticle-4", timer: "drain" },
  EXP: { id: "explosive-event", code: "5·EXP", color: "#f97316", silhouette: "starburst-8", timer: "countdown" },
  MRG: { id: "compact-merger", code: "6·MRG", color: "#a78bfa", silhouette: "orbital-arcs-dual-node", timer: "countdown" }
});
const rows = [
["hydrogen-cloud","Hydrogen cloud","FORM","white","none","white","10^4–10^6 M☉","Molecular cloud","Primordial hydrogen; near-zero metallicity."],
["helium-cloud","Helium cloud","FORM","white","yellow","white","10^2–10^4 M☉","Protostar","Helium-enriched wind-swept gas."],
["molecular-cloud","Molecular cloud","FORM","white","blue","yellow","10^3–10^6 M☉","Protostar","Dense H2, CO and dust cores."],
["protostar","Protostar","FORM","yellow","orange","yellow","0.1–2 M☉","Yellow dwarf","Accretion and Kelvin–Helmholtz contraction."],
["massive-protostar","Massive protostar","FORM","orange","red","orange","8–40 M☉","Blue star","Rapid accretion with radiative feedback."],
["supermassive-protostar","Supermassive protostar","FORM","red","blue","purple",">100 M☉","Population III star","Primordial halo collapse; Eddington-limited."],
["brown-dwarf","Brown dwarf","FORM","red","white","white","0.013–0.08 M☉","Cooled brown dwarf","Substellar; limited deuterium and possible lithium burning."],
["population-iii-star","Population III star","FORM","white","purple","purple","30–300 M☉","Pair-instability progenitor","First-generation, near-zero-metallicity star."],

["red-dwarf","Red dwarf","MAIN","red","yellow","white","0.08–0.45 M☉","Helium white dwarf","Fully convective; extremely long-lived."],
["orange-dwarf","Orange dwarf","MAIN","orange","yellow","yellow","0.45–0.8 M☉","Subgiant","K-type main-sequence star."],
["yellow-dwarf","Yellow dwarf","MAIN","yellow","orange","yellow","0.8–1.05 M☉","Subgiant","G-type solar analogue."],
["yellow-white-star","Yellow-white star","MAIN","yellow","orange","orange","1.05–1.4 M☉","Subgiant","F-type main-sequence star."],
["white-star","White star","MAIN","white","orange","orange","1.4–2.1 M☉","Red giant","A-type main-sequence star."],
["blue-white-star","Blue-white star","MAIN","blue","red","blue","2.1–16 M☉","Red supergiant","B-type; broad remnant outcomes."],
["blue-star","Blue star","MAIN","blue","red","purple","16–40 M☉","Blue supergiant","O-type; core-collapse progenitor."],
["massive-blue-star","Massive blue star","MAIN","blue","purple","purple","40–120 M☉","Wolf–Rayet star","Strong radiation-driven winds."],

["subgiant","Subgiant","EVO","yellow","orange","yellow","0.8–2 M☉","Red giant","Core hydrogen exhaustion; shell burning."],
["red-giant","Red giant","EVO","orange","red","orange","0.5–8 M☉","AGB star","Expanded envelope; helium ignition."],
["red-supergiant","Red supergiant","EVO","red","red","red","8–30 M☉","Type II supernova","Advanced shell burning."],
["blue-supergiant","Blue supergiant","EVO","blue","red","purple","15–50 M☉","Type Ib supernova","Hot, compact-envelope evolved massive star."],
["hypergiant","Hypergiant","EVO","red","purple","purple","50–150 M☉","Hypernova","Extreme mass loss near Eddington limit."],
["wolf-rayet-star","Wolf–Rayet star","EVO","blue","purple","blue","10–50 M☉","Type Ic supernova","Stripped envelope; He/C/N/O-rich winds."],
["luminous-blue-variable","Luminous blue variable","EVO","blue","purple","purple","40–120 M☉","Wolf–Rayet star","Giant eruptions and dense circumstellar shells."],
["pair-instability-progenitor","Pair-instability progenitor","EVO","red","purple","blue","140–260 M☉","Pair-instability supernova","Pair production destabilises the core."],
["agb-star","AGB star","EVO","orange","orange","red","0.8–8 M☉","Planetary nebula","Thermal pulses; C/N and s-process enrichment."],
["planetary-nebula","Planetary nebula","EVO","white","blue","orange","0.1–1 M☉ shell","Carbon–oxygen white dwarf","Ionised ejecta surrounding the exposed core."],

["helium-white-dwarf","Helium white dwarf","REM","white","yellow","white","0.15–0.45 M☉","Black dwarf","Helium-degenerate remnant, often binary-stripped."],
["carbon-oxygen-white-dwarf","Carbon–oxygen white dwarf","REM","white","orange","yellow","0.5–1.05 M☉","Black dwarf","Common low/intermediate-mass remnant."],
["oxygen-neon-white-dwarf","Oxygen–neon white dwarf","REM","white","red","orange","1.05–1.35 M☉","Electron-capture supernova","Massive degenerate core."],
["massive-white-dwarf","Massive white dwarf","REM","white","red","red","1.3–1.44 M☉","Type Ia supernova","Near Chandrasekhar mass."],
["black-dwarf","Black dwarf","REM","white","none","black","0.5–1.2 M☉","Terminal state","Far-future cooled white dwarf; none expected yet in real cosmic history."],
["neutron-star","Neutron star","REM","yellow","red","blue","1.2–2.1 M☉","Ordinary pulsar","Thermal compact remnant."],
["ordinary-pulsar","Ordinary pulsar","REM","blue","orange","blue","1.3–1.8 M☉","Millisecond pulsar","Rotation-powered emission."],
["millisecond-pulsar","Millisecond pulsar","REM","blue","red","blue","1.4–2.1 M☉","Neutron-star merger","Recycled, rapidly rotating neutron star."],
["magnetar","Magnetar","REM","purple","red","purple","1.4–2.0 M☉","Compact-object merger","Magnetically powered activity."],
["stellar-black-hole","Stellar black hole","REM","black","blue","black","5–50 M☉","Black-hole merger","Stellar-mass event horizon."],
["intermediate-mass-black-hole","Intermediate-mass black hole","REM","black","purple","black","10^2–10^5 M☉","Supermassive black hole","Possible hierarchical merger product."],
["supermassive-black-hole","Supermassive black hole","REM","black","blue","purple","10^6–10^10 M☉","Quasar / AGN","Massive galactic-nucleus black hole."],
["quasar-agn","Quasar / AGN","REM","black","purple","purple","10^7–10^10 M☉","SMBH merger","Accreting SMBH; active nucleus, not a distinct remnant."],

["classical-nova","Classical nova","EXP","yellow","orange","yellow","~10^45 erg","Surviving white dwarf","Thermonuclear runaway on accreting white dwarf."],
["recurrent-nova","Recurrent nova","EXP","orange","red","orange","~10^-6 M☉ per burst","Potential Type Ia supernova","Repeated surface thermonuclear eruptions."],
["type-ia-supernova","Type Ia supernova","EXP","red","red","blue","~10^51 erg","No compact remnant","Thermonuclear disruption of white dwarf."],
["type-ib-supernova","Type Ib supernova","EXP","red","red","red","2–5 M☉ ejecta","Neutron star / black hole","Core collapse of stripped-envelope star."],
["type-ic-supernova","Type Ic supernova","EXP","red","blue","red","2–8 M☉ ejecta","Neutron star / black hole","Stripped hydrogen and helium envelope."],
["type-ii-supernova","Type II supernova","EXP","red","orange","red","~10^53 erg neutrinos","Neutron star / black hole","Hydrogen-rich core-collapse event."],
["pair-instability-supernova","Pair-instability supernova","EXP","red","purple","blue","10^52–10^53 erg","No compact remnant","Complete disruption of progenitor."],
["hypernova","Hypernova","EXP","red","blue","purple",">10^52 erg","Stellar black hole","Energetic core collapse, often jet-associated."],
["gamma-ray-burst","Gamma-ray burst","EXP","blue","purple","purple","10^51–10^54 erg","Often black hole or magnetar","Beamed relativistic transient."],
["direct-gravitational-collapse","Direct gravitational collapse","EXP","black","black","black","Faint transient / low ejecta","Black hole","Failed or weakly luminous supernova channel."],
["electron-capture-supernova","Electron-capture supernova","EXP","red","yellow","orange","~10^50 erg","Neutron star","Collapse of O–Ne–Mg core."],
["superluminous-supernova","Superluminous supernova","EXP","blue","red","purple","10^10–10^11 L☉ peak","Magnetar / black hole","Exceptional luminosity; multiple power channels."],
["luminous-red-nova","Luminous red nova","EXP","orange","orange","red","10^6–10^7 L☉","Merged star / expanded remnant","Stellar merger transient."],

["white-dwarf-merger","White dwarf merger","MRG","white","red","orange","1.0–2.0 M☉","Massive white dwarf or Type Ia","Binary inspiral; possible thermonuclear disruption."],
["neutron-star-merger","Neutron star merger","MRG","yellow","purple","purple","2.6–3.2 M☉","Hypermassive NS then black hole","GW chirp and r-process ejecta."],
["black-hole-merger","Black hole merger","MRG","black","purple","black","10–150+ M☉","Larger black hole","Gravitational-wave mass and spin remnant."],
["neutron-star-black-hole-merger","Neutron star + black hole merger","MRG","black","purple","purple","7–20 M☉","Heavier black hole","Tidal disruption or direct plunge."],
["kilonova","Kilonova","MRG","red","purple","blue","0.01–0.08 M☉ ejecta","Radioactive ejecta cloud","r-process-powered transient associated with merger."],
["tidal-disruption-event","Tidal disruption event","MRG","black","red","purple","0.5–1 M☉ disrupted/accreted","Fed SMBH","Star disrupted by tidal field of massive black hole."],
["white-dwarf-neutron-star-merger","White dwarf + neutron star merger","MRG","yellow","red","purple","2.0–2.5 M☉","Spun-up NS / unusual remnant","Compact binary merger and possible Ca-rich transient."],
["smbh-merger","SMBH merger","MRG","black","blue","purple","10^6–10^10 M☉","Larger recoiling SMBH","Low-frequency gravitational-wave source."]
];
const tier = Object.freeze(Object.fromEntries(INTENSITY.map(x => [x.name, x.tier])));
export const STELLAR_CATEGORIES = Object.freeze(C);
export const STELLAR_TAXONOMY = Object.freeze(rows.map(([id,name,cat,core,inner,outer,mass,next,notes]) => Object.freeze({
  id, name, category: C[cat].id, categoryCode: C[cat].code, categoryColor: C[cat].color,
  silhouette: C[cat].silhouette, timer: C[cat].timer, core, inner, outer,
  coreTier: tier[core], innerTier: tier[inner], outerTier: tier[outer],
  intensityScore: tier[core] + tier[inner] + tier[outer], typicalMass: mass, nextStage: next, notes
})));
export const STELLAR_TAXONOMY_BY_ID = Object.freeze(Object.fromEntries(STELLAR_TAXONOMY.map(x => [x.id, x])));
export function validateStellarTaxonomy() {
  const errors = [];
  if (STELLAR_TAXONOMY.length !== 60) errors.push(`Expected 60 taxonomy entries, received ${STELLAR_TAXONOMY.length}`);
  const ids = new Set();
  const triplets = new Set();
  for (const item of STELLAR_TAXONOMY) {
    if (ids.has(item.id)) errors.push(`Duplicate taxonomy id: ${item.id}`);
    ids.add(item.id);
    const key = [item.category, item.core, item.inner, item.outer].join("|");
    if (triplets.has(key)) errors.push(`Duplicate colour triplet in ${item.category}: ${item.name}`);
    triplets.add(key);
    if (item.core === "black" && item.coreTier !== 7) errors.push(`Black core tier invalid: ${item.id}`);
  }
  for (const [key, category] of Object.entries(C)) {
    const count = STELLAR_TAXONOMY.filter(x => x.category === category.id).length;
    if (!count) errors.push(`Empty category: ${key}`);
  }
  return { valid: errors.length === 0, count: STELLAR_TAXONOMY.length, errors };
}
