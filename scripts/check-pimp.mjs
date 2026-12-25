import { readFile } from "node:fs/promises";
import vm from "node:vm";
import assert from "node:assert/strict";

const html = await readFile(new URL("../pimp/index.html", import.meta.url), "utf8");
const expansionSource = await readFile(new URL("../src/emergence/stellar-expansion.js", import.meta.url), "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, "P.I.M.P. application script exists");
new vm.Script(match[1], { filename: "pimp/index.html" });
const seedMatch = match[1].match(/const SEED=(\{[\s\S]*?\}),\$=id/);
assert.ok(seedMatch, "Embedded parameter inventory exists");
const seed = JSON.parse(seedMatch[1]);

assert.equal(seed.simple.length, 6, "Simple level contains six macro controls");
assert.equal(seed.standardIds.length, 48, "Standard level maps 48 selected Advanced parameters");
assert.equal(seed.advanced.length, 200, "Advanced level contains 200 parameter records");
assert.equal(seed.levels.find(x => x.id === "expert")?.count, 200, "Expert level exposes 200 parameter inspectors");
assert.equal(new Set(seed.advanced.map(x => x.id)).size, 200, "Advanced parameter IDs are unique");
assert.ok(seed.standardIds.every(id => seed.advanced.some(p => p.id === id)), "Every Standard parameter exists in Advanced");
assert.deepEqual(seed.statuses, ["proposed","accepted","placeholder","minimal","partial","functional","complete","expert","final"]);
assert.ok(seed.advanced.every(p => p.label && p.description && p.category && p.subcategory && p.section && p.subsection && p.status && p.evidence), "Every Advanced record has hierarchy, description, status and evidence");
assert.ok(seed.simple.every(p => p.description && p.dependencies?.length), "Simple macro controls document their linked parameters");
assert.ok(seed.categoryDescriptions && Object.keys(seed.categoryDescriptions).length >= 12, "Category descriptions exist");
assert.equal(seed.advanced.filter(p => p.status === "proposed").length, 100, "100 unimplemented expansion candidates remain explicitly proposed");
assert.equal(seed.advanced.filter(p => p.evidence.includes("STELLAR_EXPANSION_PARAMETERS")).length, 28, "28 registered expansion coefficients are represented");
assert.ok(seed.advanced.filter(p => p.evidence.includes("STELLAR_EXPANSION_PARAMETERS")).every(p => ["functional","partial"].includes(p.status) && Number.isFinite(p.defaultValue) && Number.isFinite(p.min) && Number.isFinite(p.max) && p.min <= p.defaultValue && p.defaultValue <= p.max), "Expansion registry coefficients carry valid live bounds and defaults");
for (const p of seed.advanced.filter(p => p.evidence.includes("STELLAR_EXPANSION_PARAMETERS"))) {
  const key = p.evidence.split("this.tuning.")[1];
  assert.ok(key && expansionSource.includes("this.tuning." + key), "Registered coefficient is consumed by runtime: " + p.id);
}
assert.ok(seed.advanced.filter(p => p.id.startsWith("proposal_")).every(p => p.notes.includes("not a live slider")), "Proposals are not misrepresented as implemented controls");
for (const term of ["category","subcategory","sectionFilter","subsectionFilter","statusFilter"]) assert.ok(html.includes('id="' + term + '"'), "Missing filter: " + term);
for (const term of ["fundamental","complexity","cost","dateSort","pimp-progress.json","localStorage","tier-name","influenceTypes"]) assert.ok(match[1].includes(term), "Missing app capability: " + term);
assert.ok(match[1].includes("SEED.expert=SEED.advanced.map"), "Expert inspectors are generated one per Advanced parameter");
console.log("P.I.M.P. validation passed: 6 Simple, 48 Standard, 200 Advanced, 200 Expert inspectors; 100 live-source records plus 100 explicitly proposed candidates.");
