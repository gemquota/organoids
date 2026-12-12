# WebGL2 GPU state residency

## Current implementation boundary

The WebGL2 work now contains three distinct pieces:

- `WebGL2StatePingPong`: persistent RGBA32F state textures and framebuffer targets.
- `WebGL2ParticleStatePass`: a fullscreen GLSL ES 3.00 fragment pass that reads one state texture and writes the other.
- `WebGL2StateReadback`: explicit, asynchronous inspection using a pixel-pack buffer and GPU fence.

The readback path is deliberately opt-in. `request()` submits one GPU-to-PBO transfer and returns a token. `poll()` uses a zero-timeout fence query and returns `pending` rather than blocking. When signalled, it returns a typed-array snapshot tagged with the state generation and pass count captured at submission. Only one request may be in flight per readback instance.

## What this does not claim

This is not yet a fully GPU-resident application simulation. The interactive runtime still owns entities, topology, chemistry, thermal exchange, broadphase construction and rendering data on the CPU. The current WebGL2 physics path still builds neighbour data on the CPU and uses transform feedback with synchronous buffer readback. The fragment state pass is a separate GPU-resident state path, not yet wired into the live runtime.

Do not enable the fragment state pass as the authoritative simulation until:
1. entity-slot identity and topology invalidation are integrated;
2. the neighbour/metadata uploads are connected to the live broadphase;
3. force and integration semantics are compared against the CPU path;
4. a bounded asynchronous synchronization policy is in place for CPU-owned systems;
5. real GLSL compilation and correctness are verified on the Adreno 710.

## Readback contract

- No per-frame readback is implied or performed by the state pass.
- A readback is an explicit checkpoint/inspection operation.
- The fence is polled without waiting; callers must schedule later polls.
- Context loss invalidates outstanding requests without issuing unsafe cleanup calls.
- Consumers should compare the returned generation/pass count with their expected snapshot before applying data to CPU entities.
- The class supports one outstanding request; callers should not build an unbounded queue of GPU snapshots.

This boundary keeps the CPU fallback intact while the GPU path is validated incrementally.
