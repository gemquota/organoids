# Simulation Slider Primitive

The Organoids simulation settings drawer is backed by the reusable module at `src/ui/simulation-slider-drawer.js`.

## Interaction contract

- The settings button opens and closes the parameter drawer.
- Parameter groups expand and collapse independently.
- Every numeric control displays its current value and the active minimum and maximum.
- Holding a slider opens min/max range customization; custom bounds and values persist locally.
- Group reset restores that group's values.
- Reset Ranges restores original slider bounds without resetting values.
- Reset All restores original values and original bounds.
- WORLD RESET reloads the simulation and applies persisted initial-condition settings.

## Live parameter groups

| Group | Parameters | Application |
|---|---|---|
| Particle interactions | Cohesion/condensation/exclusion radii and strengths, electrostatic radius/strength/softening, acceleration cap, nuclear attraction strength/range/cap, collision radius/restitution/correction cap, thermal radius/conductance | Live interaction fields, electrostatics, nuclear attraction, collision handling and thermal exchange |
| Molecular chemistry | Bond radius, bond rate, bond energy cost, molecule radius | Live molecular assembly |
| Atomic and nuclear assembly | Hadron radius, nuclear radius, atom radius, fusion radius, fusion probability, maximum fusion speed, maximum/minimum fusion atomic number, small-nucleus fraction, atomization delay | Live atomic assembly |
| Compartments and protocells | Polymer energy cost, micelle radius and lipid bounds, membrane radius and minimum lipid count, membrane permeability, protocell radius | Live self-assembly |
| Cellular physiology | Uptake radius and amount, metabolism, efficiency, growth amount/cost, maturity threshold, reproduction interval/cost/share | Live cellular processing |
| Evolution and symbiosis | Metabolic event and energy thresholds, symbiosis radius and rate | Live evolutionary transitions |
| Multicellular development | Adhesion radius, minimum colony size, morphogenesis radius | Live developmental processing |
| Neural networks | Connection radius, connections per neuron, learning rate, neural energy cost | Live neural processing |
| World and initial conditions | Initial particle counts, matter spread, initial velocity, particle energy, random seed | Applied when the world is reset |
| Energy, fields and environment | Velocity damping, boundary bounce, ambient energy source/drain, heat/morphogen/stimulus diffusion and decay, initial stimulus, constraint iterations, spatial cell size, fusion throughput | Construction/field settings apply on world reset; damping and energy maintenance apply live |
| Simulation performance | Spatial grid dimensions, physics/cellular/evolution/development/neural/assembly intervals, statistics interval, maximum frame delta | Grid dimensions apply on world reset; update cadence and frame cap apply live |

## Persistence and scope

The module stores slider values, customized bounds and collapsed-group state in browser local storage under `organoids.simulationSliders.v1`. This is browser-local configuration, not a cloud-synced profile.

Initial-condition and spatial-grid parameters are read during simulation construction. Changing them does not rewrite the current world; use WORLD RESET to create a new world from the saved configuration.

## Verification boundary

The repository's Node suite and inline-runtime syntax validation cover the current implementation. Browser rendering, touch long-press behaviour and sustained-load performance still require a real-device pass.
