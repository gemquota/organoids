# Stellar expansion: 18-pass implementation

This expansion extends the stellar-evolution experiment in `stellar.html`. The implementation is intentionally a toy model with explicit diagnostics, not a calibrated astrophysics solver.

## Architecture

- `src/emergence/stellar-expansion.js` owns galactic regional reservoirs, star clusters, feedback, compact-object state, accretion disks, planetary bodies and prebiotic-stage proxies.
- `StellarEvolution` advances this subsystem once per simulation substep and includes its snapshot in the existing debug report.
- The browser renderer displays disk outlines, planetary orbits and planets. The debug report includes regional inventories, population histories, compact-object accretion, planetary state and audit counters.
- Gas swallowed by black holes is removed from the gas inventory and transferred into the black-hole composition, preserving the simulation's matter ledger.
- Planetary material is a sub-grid mass budget derived from the parent star's metallicity. It is not a new elemental inventory and does not claim atom-resolved planet chemistry.

## Pass ledger

### Phase I — Galactic ecology

1. **Regional architecture:** 8×6 spatial regions, gas mass, metal mass, metallicity, temperature and generation estimates.
2. **Clustered stellar births:** new stars are assigned to regional young clusters; cluster ancestry is retained on each star.
3. **Gas and stellar feedback:** regional star-formation activity and decaying feedback proxies respond to births and explosions.
4. **Enrichment transport:** regional metal redistribution is tracked as a coarse transport proxy; particle-level element inventories remain authoritative.
5. **Migration and galactic interactions:** region-level movement is represented through evolving particle positions and changing regional membership; this remains a deliberately coarse approximation rather than a resolved galaxy merger solver.
6. **Population history:** cluster birth/dispersal, regional stellar births, supernova counts and metallicity histories are exposed in snapshots.

### Phase II — Exotic stellar physics

7. **Neutron-star evolution:** compact remnants track spin period and magnetic field.
8. **Pulsars and magnetars:** rotation and magnetic-field decay drive simplified pulsar-state transitions.
9. **Black-hole properties:** black holes track spin and accrete actual nearby gas particles.
10. **Accretion:** swallowed atoms are transferred into the black-hole composition and mass ledger.
11. **Compact mergers:** existing binary merger events feed a gravitational-wave energy proxy and transient history.
12. **White-dwarf cooling:** the existing white-dwarf-to-black-dwarf lifecycle remains integrated with the expanded remnant inventory. Crystallisation is represented as a future refinement, not yet a resolved phase transition.

### Phase III — Planetary systems and chemical emergence

13. **Protoplanetary disks:** young enriched stars can form dust/gas disks.
14. **Planetesimal accretion:** disks convert their finite dust budget into sub-grid planetary bodies.
15. **Planetary composition and orbits:** planets track mass, composition fractions, orbit radius, phase and broad type.
16. **Atmospheres and thermal state:** simplified atmosphere mass, water fraction and equilibrium-temperature proxies evolve.
17. **Impacts and orbital evolution:** orbital phase advances; explicit stochastic impact physics and tidal locking remain future refinements.
18. **Prebiotic windows and integrated diagnostics:** water-rich worlds in a bounded temperature range enter a prebiotic-chemistry window; enriched worlds can advance to an organic-precursor proxy. These are environmental opportunity states, not life claims.

### Pass 24 — Planetary interiors and magnetospheres

- Planetary interiors are partitioned into core, mantle and crust metadata fractions derived from existing composition; these are not additional mass reservoirs.
- A deterministic dynamo proxy combines core temperature, core fraction, rotation and geological activity to estimate magnetic moment.
- Stellar activity and orbital flux determine an external radiation/wind pressure proxy. Magnetosphere shielding reduces effective exposure and atmospheric escape.
- Escaping atmosphere is transferred to the existing escaped-atmosphere reservoir, and atmospheric species sub-reservoirs are scaled proportionally so they cannot exceed the remaining atmosphere.
- Planet summaries expose core state, rotation, magnetic moment, shielding, stellar activity and residual radiation exposure.

This is a coarse dynamo/space-weather model, not magnetohydrodynamics. It does not resolve field geometry, particle spectra, atmospheric chemistry or polar escape.

## Known simplifications

- The simulation uses arbitrary internal units and accelerated stellar timescales.
- Regional metallicity transport is a coarse bookkeeping proxy, not hydrodynamic advection of each atom.
- Planet masses and compositions are sub-grid budgets, not resolved accretion of individual gas atoms.
- Planetary temperature, water, atmosphere and prebiotic transitions are heuristics.
- Gravitational-wave output is an energy proxy from merger events, not a waveform or relativistic inspiral calculation.
- Compact-object spin and magnetic evolution are simplified state variables.
- The current galactic model is a bounded 2D field, not a self-consistent 3D galaxy.

## Validation

`tests/stellar-expansion.test.js` covers regional state, cluster ancestry, black-hole mass conservation, disk/planet formation, prebiotic windows, merger diagnostics and snapshot validity. The complete repository test suite and standalone build remain required gates.


## Pass 19 — Conserved planetary-system mass

The disk and planet subsystem now participates in the simulation's total mass inventory.

- Disk formation transfers a bounded mass budget out of the parent star instead of creating disk material for free.
- Disk gas and dust returned during dispersal are credited back to the parent star.
- Planet formation transfers mass from the disk dust reservoir into the planet inventory.
- The global mass total includes gas atoms, stars, disk reservoirs and planets. Planetary atmosphere is treated as part of each planet's mass, not counted twice.
- A regression test checks total-mass conservation across disk formation, planet accretion and disk evolution.

This remains a simplified bookkeeping model. It does not yet resolve angular-momentum transport or atom-by-atom condensation.


## Pass 20 — Interacting planetary dynamics

- Planets now carry planar position and velocity vectors relative to their parent star.
- A substepped velocity-Verlet integrator applies central stellar gravity and pairwise planet-planet gravity.
- Close encounters are counted, and the renderer uses the integrated positions rather than reconstructing circular paths from a fixed orbital radius.
- Physical overlap triggers a merger: mass, bulk composition, water and atmosphere are combined; the remnant position and velocity use mass-weighted centre-of-mass values; radius is combined by volume.
- Planetary mass remains in the same inventory through mergers. The model does not yet resolve debris disks, escaping ejecta, moons, resonant capture or a high-order adaptive integrator.

## Pass 21 — Satellites and orbital architecture

- High-speed planetary mergers transfer a bounded 1.5% of remnant mass into circumplanetary debris.
- Debris accretes into a simplified moon, transferring mass out of the ring reservoir.
- Moons advance under parent-planet gravity using a substepped 2D integrator.
- A Roche-limit proxy returns disrupted moon mass to a ring reservoir.
- Near 2:1 and 3:2 orbital period ratios are recorded as resonance candidates. This detects commensurability; it does not simulate resonant capture.
- Rings and moons are rendered, and both reservoirs are included in the global mass inventory.

The model remains a coarse 2D sub-grid approximation. Tidal migration is only a weak outward proxy, not a resolved spin-orbit torque calculation.

## Pass 22 — Planetary environments

- Added evolving surface climate from stellar flux, albedo and greenhouse loading.
- Atmospheres have a pressure proxy, greenhouse contribution and escape rate scaled by gravity and irradiation.
- Escaped atmosphere is transferred into an explicit reservoir included in the global mass inventory.
- Internal heat decays and drives simplified tectonic and volcanic activity; geology can replenish greenhouse loading.
- Surface water condenses into oceans in a bounded temperate window and evaporates under high temperatures.
- Climate stability and habitability are continuous scores, not binary life claims.
- Debug snapshots expose climate temperature, pressure, greenhouse loading, oceans, geological activity and habitability; the UI reports world and environmental summaries.

This is a toy climate model with arbitrary internal units. It omits atmospheric chemistry, photochemistry, detailed circulation, magnetic-field evolution and 3D ocean/tectonic dynamics.


## Pass 23 — Atmospheric and planetary chemistry

- Added bounded atmospheric sub-reservoirs for CO₂, H₂O vapour, N₂, CH₄, O₂, H₂ and a generic oxidant pool. Their combined mass is capped by the planet's existing atmosphere mass.
- UV-driven methane photolysis transfers material into hydrogen and oxygen-bearing species; this is abiotic chemistry, not a biosignature.
- Added ocean dissolved carbon, mineral/nutrient proxies, a pH proxy and hydrothermal energy flux.
- Carbon moves between atmosphere, ocean, crust and mantle through dissolution, burial, subduction and volcanic return.
- Organic precursor synthesis consumes atmospheric reactants and is driven by UV/geological energy and ocean nutrient availability. It does not create cells or life.
- Extreme thermal/radiation conditions trigger a sterilisation event that sharply reduces the precursor reservoir; cooler, less irradiated conditions permit a recorded recovery.
- Planet snapshots expose composition, ocean chemistry, carbon reservoirs and chemistry histories.

This remains a small deterministic proxy network, not detailed chemical kinetics, thermochemical equilibrium, atmospheric circulation or a claim of abiogenesis. Chemistry species are internal sub-reservoirs of existing planetary mass and are not double-counted in the global mass ledger.
