# M1 runtime-and-evidence inventory (2026-12-30, local clone)

HEAD at inventory: `0fe6517`. Emergence is **unproven**; nothing below
changes that. Catalogue `emerges-from` relationships are conceptual /
declared unless a row says a mechanism test demonstrates the transition.

| Claim / surface | Source | Mechanism | Test evidence | Status |
|---|---|---|---|---|
| 49-entity catalogue shared by guide + simulation | `src/emergence/catalogue.js`, README | Shared source data | `tests/catalogue.test.js`, `simulation-catalogue`, `hitchhikers-guide` | Demonstrated in tests (data consistency) |
| Catalogue precursor pathways | catalogue `emerges-from` | Declared relationships | catalogue tests | Conceptual/declared, not demonstrated emergence |
| Molecular / chemical formation transitions | `src/emergence/molecular.js`, `chemical.js` area | Transactional operations | `molecular-synthesis`, `chemical-emergence` tests | Mechanism tested in isolation |
| Protocell / cellular / multicellular / organismal progression | `src/emergence/` modules | Lifecycle + progression primitives (docs/EMERGENCE.md) | matching `*-emergence` / progression tests | Primitives tested; end-to-end emergence unproven |
| Energy/material conservation | EnergyEngine (docs/EMERGENCE.md §6) | Ledger accounting, flux authority | physics / boundary tests | Audit covers routed operations only; balanced audit proves nothing about pathway |
| GPU/WebGPU physics + TypeGPU layouts | `src/emergence/gpu-physics.js` | TypeGPU schemas | `gpu-physics.test.js` | **Not run clean here**: 2 tests failed 2026-12-30 with `ERR_MODULE_NOT_FOUND: typegpu` (dependencies not installed in this clone) |
| WebGL2 state renderer, no CPU readback | `src/emergence/webgl2-state-renderer.js` | texelFetch from state texture | `webgl2-state-renderer.test.js` | 1 brittle regex fixed 2026-12-30 (expected `gl.drawArrays`, code uses local `g`); see batch report |
| Seeded determinism | `src/emergence/random.js`, experiments | Seeded runs | experiment/scaling tests | Partially tested; no long-run claim |
| 390px / moto g57 rendering + FPS | `accretion.html` | Browser runtime | none here | Not measured; device proof owed |

Observed 2026-12-30 (Node v24.22.1, deps not installed): `node --test`
= 266 tests, 263 pass, 3 fail (2x missing `typegpu`, 1x brittle regex
above, since fixed). Re-run after `npm ci` before treating GPU rows as
either passing or failing on merit.
