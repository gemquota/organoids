# Organoids capability audit (card 22 UX, M1.1 — local-source, 2026-12-30)

Scope: M1 evidence inventory only. No application change in this card;
the `docs/M1-INVENTORY.md` + one test-regex fix already in the tree are
card 09 (batch D), preserved. HEAD `0fe6517`. **Emergence is unproven;
nothing here claims it.** Live deployment, 390px render and Moto g57
were not run (no live browser in this subagent): those rows are
UNKNOWN, not PASS. VERIFIED = read/executed locally; INFERRED = static
consequence; UNKNOWN = needs browser/device.

## Surfaces (VERIFIED)

- Simulation: `accretion.html` (276 lines, module runtime in
  `src/emergence/`, 34 modules). Guide: `hitchhikers-guide.html`.
  Shared catalogue source `src/emergence/catalogue.js` (README).
- Catalogue executed locally: **49 entities**, 12 categories
  (physics 2, particles 6, atoms 3, chemistry 6, selforg 4, life 5,
  multicell 5, organisms 4, collective 3, ecology 3, planet 4,
  cosmos 4). Evidence labels present: only `Established` / `Possible`.
  `precursors` (`emerges-from`) are declared data — a pathway existing
  in the catalogue is **not** evidence the transition occurs in the
  running simulation.

## Controls inventory (VERIFIED in source)

| Control | Behaviour in source | Outcome evidence shown |
|---|---|---|
| `ENTITIES · 49` toggle | Opens catalogue panel (`aria-expanded` maintained), search input filters name/description/mechanism/tags, category-grouped list with live `×n` counts | Panel + counts |
| Entity select | Detail: artwork, category, scale, evidence label, description, mechanism, precursor chips | Inspection only |
| `BUILD PATHWAY` | `buildCataloguePathway(sim, id, centre…)`; logs `Catalogue pathway built {target, created: result.count}`; refreshes counts/status | Count of created entities — **command result, not verified emergence** |
| `SEED ALL 49` | Seeds only missing types; if none missing, status says all 49 already represented; logs added count | Status text + counts |
| `⚙ SETTINGS` | Drawer with **95 range sliders** in groups (slider-drawer module, group resets); changes mutate `params` live and log `Simulation parameter updated` | Output value per slider |
| `↻ RESET` | `confirm()` then `location.reload()` — full world restart; parameters return to defaults (only debug-console preference persists in `localStorage`) | Reload; no in-place reset state |
| Debug console | Default visible, 400-line ring, tap/Enter/Space copies log (`COPIED ✓` / `COPY FAILED` / `CLIPBOARD UNAVAILABLE`), toggle persisted | Log incl. window errors + unhandled rejections |
| Camera | Wheel + pinch zoom anchored at pointer/midpoint, page zoom suppressed | Visual only |
| HUD | `TICK`, `FPS`, `ENTITIES`, `MOLECULES`, `BONDS`, `ENERGY`; on module error HUD shows `EMERGENCE MODULE ERROR` + message | Diagnostics present |

## Gaps against the Stage-3 contract (VERIFIED absences)

- **No action lifecycle**: build/seed/reset have no action IDs, no
  requested/accepted/executing/verified states, no stale-observation
  rejection, no timeout=UNKNOWN. Status text is entity counts; a log
  line (`pathway built`) can be misread as a verified transition.
- **No experiment capture**: no presets, no seed/parameter export or
  import UI in `accretion.html` (runtime seed is fixed in code;
  initial-population sliders only take effect after reload — INFERRED
  from spawn-at-startup code, and reload also resets them, so they
  are effectively unreachable without code edit: flag for M5/M6).
- **Reset semantics conflated**: one destructive reload reset;
  parameter reset exists only per settings group; no explanation of
  consequences beyond the confirm prompt.
- **Prerequisites not explained in-panel**: precursor chips are shown,
  but missing-prerequisite / unavailable-transition reasons are not
  surfaced before BUILD PATHWAY is pressed.
- **Accessibility/mobile (static)**: viewport
  `maximum-scale=1,user-scalable=no` blocks pinch-zoom of UI text;
  toolbar buttons pad 7px×10px at 11px font (INFERRED <44px targets);
  entity panel has a ≤560px full-width rule; settings/debug widths
  clamp to `100vw-24px`. Actual 390px overflow/usability: UNKNOWN.
- **Fallback honesty (good)**: GPU capability probe labels renderer/
  compute paths (`WebGL2 particle shaders` / `Canvas 2D fallback`,
  `TypeGPU/WebGPU compute` / `CPU electrostatics fallback`) in the
  startup log — fallback is named, not silent (VERIFIED in source;
  which path the moto takes is UNKNOWN).

## Tests (local, this card)

Existing suite re-run for this audit; exact result in batch-I report.
Known pre-existing: 2 `gpu-physics` tests fail
`ERR_MODULE_NOT_FOUND: typegpu` (deps not installed in clone) —
neither pass nor fail on merit. No browser/device evidence exists.

## Next (not started)

M4 action reliability (IDs + fresh-observation verification) before
UX restructure, per Stage-2 order M1→M4→M6. Device/390px pass owed
before any mobile claim.
