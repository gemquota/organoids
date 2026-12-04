# Resident WebGL2 runtime

## Activation

The live Accretion page has an experimental, opt-in backend:

`?gpu=resident`

Without this query parameter, the existing runtime and CPU/transform-feedback paths are unchanged. The resident backend is enabled only when WebGL2, RGBA32F render targets, texture dimensions and resource allocation succeed. It currently supports up to 6,144 active root particles. If the active set exceeds capacity or a dispatch fails, the page returns to CPU integration and rendering fallback.

## GPU execution path

1. The runtime builds a stable, ID-sorted slot map at bootstrap and uploads position/velocity plus charge/mass/nucleon metadata.
2. A fragment pass writes a compact R8 pair mask. Each pixel represents one ordered particle pair and tests the pair against electrostatic, nuclear and collision candidate radii. This broadphase is GPU-generated; it does not upload CPU-built neighbour lists.
3. A second fragment pass consumes the mask and evaluates electrostatic, nuclear and collision response. It writes position and velocity to the other RGBA32F state texture and swaps the ping-pong targets.
4. The physics pass also performs velocity integration, damping and world-boundary reflection/clamping. CPU position integration is disabled only after the resident backend has initialized successfully.
5. The vertex shader fetches position and mass directly from the current GPU state texture using `gl_VertexID` and `texelFetch`. Particle positions are not uploaded to a vertex buffer for rendering.
6. A bounded PBO/fence checkpoint copies state to the CPU mirror every eight simulation frames. This is asynchronous and non-blocking; it exists because chemistry, topology and lifecycle are still CPU-owned.

## Important limits

- The all-pairs mask is exact but O(N²): at 5,600 particles it allocates a 31.4 MB mask and currently evaluates one triangle of the pair matrix (about 15.7 million unique candidate pairs). Physics still scans the full particle index range and performs O(N²) mask lookups. The R8 mask is approximately 31.4 MB at that active count. This is a correctness-first GPU broadphase, not yet a spatially sublinear grid/hash implementation. Benchmark it on the target Adreno before treating it as a performance win.
- Chemistry, fields, topology, entity ownership, lifecycle, assembly and most non-electrostatic interaction rules remain CPU-side.
- CPU systems see the latest completed checkpoint, not same-frame GPU state. Topology changes rebuild the dense slot map from the CPU mirror; this is safe but can discard GPU-only motion since the last checkpoint.
- The resident backend currently covers electrostatics, nuclear attraction, collisions, integration, damping and boundaries. It does not yet migrate all interaction rules or biology to GPU.
- The fallback path is intentionally retained. A successful desktop mock/CI run is not proof that the Adreno 710 compiles these shaders or sustains the target particle count.

## On-device profiler

A standalone browser benchmark is included at [`gpu-profiler.html`](../../gpu-profiler.html). Open it in Chrome on the Android target, start with 256 or 512 particles, then increase the count gradually. It runs the same resident runtime class, records renderer details, CPU frame time, WebGL errors and asynchronous GPU timer-query timings for broadphase, physics and rendering, and exports a JSON report. It also compares a 32-particle GPU step against a deterministic CPU reference using asynchronous readback, reporting maximum and mean absolute error against a 0.02 tolerance. Keep the tab foregrounded during the run. A 5,600-particle benchmark allocates a large quadratic mask and may cause severe stalls or context loss on mobile hardware.

## Validation required on device

Open the page with `?gpu=resident`, confirm the debug log reports `Resident GPU backend enabled`, and inspect the periodic `Resident GPU runtime metrics`. Capture renderer/version, active count, broadphase/physics frame time, FPS, memory pressure and any WebGL errors. Compare the same deterministic seed and parameters against the existing backend. The GPU mode should remain opt-in until this real-device comparison is complete.
