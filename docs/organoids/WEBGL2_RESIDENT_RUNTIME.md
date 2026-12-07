# Resident WebGL2 runtime

## Activation

The live Accretion page has an experimental, opt-in backend:

`?gpu=resident`

Without this query parameter, the existing runtime and CPU/transform-feedback paths are unchanged. The resident backend is enabled only when WebGL2, RGBA32F render targets, texture dimensions and resource allocation succeed. It currently supports up to 6,144 active root particles. If the active set exceeds capacity or a dispatch fails, the page returns to CPU integration and rendering fallback.

## GPU execution path

1. The runtime builds a stable, ID-sorted slot map at bootstrap and uploads position/velocity plus charge/mass/nucleon metadata.
2. The preferred broadphase generates integer cell keys from GPU state and merge-sorts particle indices entirely in GPU textures. A 6,144-particle capacity pads to 8,192 entries and requires 13 merge passes per rebuild. The sort buffers consume about 256 KiB at that extent.
3. The physics fragment shader performs lower-bound searches for the surrounding 3×3 cells and scans only matching cell ranges. It evaluates electrostatic, nuclear and collision response without CPU-built neighbour lists.
4. The physics pass also performs velocity integration, damping and world-boundary reflection/clamping. It writes position and velocity to the other RGBA32F state texture and swaps the ping-pong targets.
5. The cellular metabolism pass uploads a compact substrate/amount/efficiency lane per resident entity, performs bounded substrate consumption in a GPU fragment pass, and returns the consumed amount through a fenced PBO. Completed consumption is committed through `biology.metabolize`, retaining the energy ledger, waste production, heat accounting and metabolic event counters. CPU substrate uptake remains authoritative and refreshes the GPU input each cellular interval; the CPU metabolism path is skipped only for explicitly GPU-managed root-cell IDs while the GPU pass is healthy, with immediate CPU fallback on dispatch failure. This is a compute offload, not yet persistent GPU-owned substrate inventory.
6. The thermal pass reuses the GPU-sorted 3×3 neighbourhood. A first pass totals each hot particle's outgoing heat demand; a second pass scales each pair transfer against that total, preventing multiple neighbours from collectively overdrawing the donor. Energy lives in RGBA32F ping-pong textures.
9. Thermal energy is inspected through a bounded PBO/fence readback. Completed GPU deltas are reconciled through the simulation energy-transfer ledger, preserving CPU metabolism changes that happen while the readback is pending. Thermal exchange runs on the cellular interval; a failed thermal pass/readback falls back to the CPU implementation.
10. The vertex shader fetches position and mass directly from the current GPU state texture using `gl_VertexID` and `texelFetch`. Particle positions are not uploaded to a vertex buffer for rendering.
11. A separate bounded PBO/fence checkpoint copies physics state to the CPU mirror every eight simulation frames. This remains necessary because chemistry, topology and lifecycle are still CPU-owned.
12. If the sort index or grid shader cannot be created, the runtime retains a GPU-generated R8 all-pairs mask as a compatibility fallback. At 5,600 particles that fallback mask consumes about 31.4 MB and remains O(N²).

## Important limits

- The preferred grid performs 13 full-texture merge passes per rebuild and local cell-range scans. Dense cells still require scanning their full occupancy. The merge sort is O(N log²N); measure the 13-pass sort cost on Adreno before assuming it is faster than the fallback.
- Nutrient transport, substrate uptake, growth, reproduction, chemistry, fields, topology, entity ownership, lifecycle, assembly and most non-thermal interaction rules remain CPU-side. GPU metabolism currently computes substrate consumption, but its result is reconciled through the CPU energy ledger; the substrate input is refreshed from CPU inventory each cellular interval.
- CPU systems see the latest completed checkpoint, not same-frame GPU state. Topology changes rebuild the dense slot map from the CPU mirror; this can discard GPU-only motion since the last checkpoint.
- Mass, charge and nucleon-category metadata are checked at each physics dispatch and refreshed through a metadata-only texture upload when changed; GPU positions and velocities are not reset by this refresh.
- The resident backend is not yet a fully GPU-resident biological simulation. The default backend remains unchanged.
- CI and desktop syntax checks do not prove Adreno shader compilation, numerical parity or performance.

## On-device profiler

A standalone browser benchmark is included at [`gpu-profiler.html`](../../gpu-profiler.html). Open it in Chrome on the Android target, start with 256 or 512 particles, then increase gradually. It runs the same resident runtime class, records renderer details, CPU frame time, WebGL errors and asynchronous GPU timer-query timings for broadphase, physics, thermal exchange and rendering; GPU metabolism dispatch/readback counters, and exports a JSON report. It also compares a 32-particle GPU step against a deterministic CPU reference using asynchronous readback, reporting maximum and mean absolute error against a 0.02 tolerance. Keep the tab foregrounded during the run. Large fallback-mask allocations can cause severe stalls or context loss on mobile hardware.

## Validation required on device

Open the page with `?gpu=resident`, confirm the debug log reports `Resident GPU backend enabled`, and inspect the periodic `Resident GPU runtime metrics`. Capture renderer/version, active count, broadphase/physics frame time, FPS, memory pressure and any WebGL errors. Compare the same deterministic seed and parameters against the existing backend. The GPU mode should remain opt-in until this real-device comparison is complete.


## Transaction provenance hardening (milestones 91–100)

- GPU transport and metabolism dispatches capture the resident generation and exact ordered root-slot membership present when each proposal is calculated.
- Completed asynchronous proposals are discarded if the resident generation or ordered membership changes before reconciliation. Metabolism also verifies its owner list against the captured resident slot order.
- Metabolism dispatch refuses entity arrays that do not match the active GPU slot order.
- Metabolism accounting reports the amount actually accepted by the authoritative biology callback, rather than counting the GPU proposal as committed.
- Nutrient transport accounting clamps the reported committed amount to the GPU proposal.
- Dispatch and reconciliation reject missing or malformed membership snapshots rather than trusting positional arrays.
- GPU proposals containing NaN or infinity are treated as zero and never reach the authoritative transaction callback.
- Failed dispatch/teardown paths clear captured owner and membership snapshots so stale references cannot leak into a later pass.
- Regression tests cover stale-generation rejection, membership replacement, slot-order mismatch, partial transaction acceptance and non-finite proposals. The CPU material/energy ledger remains authoritative; this tranche hardens proposal provenance and does not yet make substrate inventory GPU-owned.


## Persistent substrate inventory (milestones 101–110)

- Added a dedicated RGBA32F ping-pong inventory texture for one persistent substrate quantity per resident root slot.
- Inventory initialization is a one-time topology/bootstrap upload sourced from the authoritative material ledger.
- Added a GPU delta-application pass. It applies only committed transaction deltas, clamps inventory at zero, and swaps persistent textures without readback.
- The metabolism shader can now read available substrate directly from the persistent inventory texture instead of uploading the substrate quantity every cellular interval.
- Metabolism reconciliation applies the amount actually accepted by the CPU biology/energy ledger as a negative GPU inventory delta.
- Nutrient transport reconciliation applies paired donor-negative and receiver-positive deltas only after the authoritative membrane transfer commits.
- Transport candidates whose endpoints are not both represented in the resident slot map are not dispatched through the mirrored inventory path; CPU transport remains the fallback.
- A failed or partially thrown reconciliation invalidates the GPU inventory mirror rather than allowing it to drift silently from the authoritative ledger.
- Added a deterministic CPU reference for inventory delta semantics and regression checks for non-finite deltas, negative clamping, persistent shader storage and commit-only reconciliation.
- This is persistent GPU inventory state with CPU-authoritative commits. It is not yet an autonomous GPU material ledger: candidate discovery, validation and transaction authorization remain CPU-side.


## Inventory drift guard (milestones 111–120)

- The runtime keeps a CPU validation mirror of authoritative substrate quantities uploaded at topology/bootstrap.
- Each completed inventory transaction updates the mirror only after the GPU delta pass succeeds, using the actual accepted CPU ledger amount.
- Before pending transport/metabolism readbacks are reconciled, current authoritative substrate quantities are compared against the mirror.
- Any mismatch, non-finite quantity, missing mirror or failed GPU delta application invalidates persistent inventory; metabolism then falls back to its CPU-supplied substrate lane.
- Diagnostics expose inventory drift-check and invalidation counts.
- This catches CPU-side substrate mutations outside the GPU-managed uptake/metabolism path without GPU readback. The CPU ledger remains authoritative; validation is O(resident entities) at the existing per-frame reconciliation point.


### GPU chemistry proposal pass (items 121–130, proposal stage)

A bounded WebGL2 reaction-proposal pass evaluates candidate records on the GPU. Each record contains distance, optimal distance, affinity, thermal activation context, endpoint energies, activation cost and an enable flag. The shader emits a bounded propensity, affordable activation amount, geometry score and validity bit. Results cross an asynchronous PBO/fence boundary and are returned only when the resident generation and exact ordered membership still match. The runtime exposes `dispatchReactions` and `syncReactions`, plus allocation and dispatch diagnostics.

This is proposal computation only. CPU molecular rules remain authoritative for valence, complementary chemistry, candidate eligibility, stochastic acceptance, topology and transactional commits. The live chemistry loop does not yet consume these proposals; batch 5 must connect real chemistry candidates and reconcile only accepted commits. No GPU chemistry authority or full GPU residency is claimed.


### GPU chemistry integration and reconciliation (milestones 131–140)

- The live molecular assembly loop now dispatches atom-bond reaction candidates to the resident GPU reaction pass. Candidate eligibility, element profiles, valence, existing-bond exclusion, geometry, available bond energy, transaction construction and commit remain CPU-authoritative.
- Candidate propensity is encoded using the existing CPU reaction law: rate × timestep × affinity × Boltzmann activation factor. The GPU evaluates the distance-dependent geometry term and returns the bounded reaction probability.
- Completed asynchronous proposals are consumed on a later chemistry merge. Before use, the CPU verifies entity identity, position, energy and atomic-number snapshots; the runtime separately verifies resident generation and ordered slot membership. Invalid or missing proposals fall back to the original CPU probability calculation.
- Accepted bond formation still passes through the existing atomic transaction and energy ledger. Rejected, stale or failed proposals do not mutate material or energy state. The next proposal batch is dispatched without waiting for the GPU.
- Monomer/polymer chemistry and all bond topology, valence, lifecycle and assembly mutations remain CPU-side. This is a hybrid chemistry offload, not GPU-authoritative chemistry.
