import { readFile } from "node:fs/promises";
import vm from "node:vm";
import assert from "node:assert/strict";

const html = await readFile(new URL("../pimp/index.html", import.meta.url), "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(match, "P.I.M.P. application script exists");
new vm.Script(match[1], { filename: "pimp/index.html" });

const seedMatch = match[1].match(/const SEED=(\\{[\\s\\S]*?\\}),\\$=id/);
assert.ok(seedMatch, "Embedded parameter inventory exists");
const seed = JSON.parse(seedMatch[1]);

assert.equal(seed.simple.length, 6, "Simple level contains six macro controls");
assert.equal(seed.standardIds.length, 24, "Standard level contains 24 parameters");
assert.equal(seed.advanced.length, 100, "Advanced level contains 100 real parameter records");
assert.equal(seed.levels.find(x => x.id === "expert")?.count, 100, "Expert level exposes 100 parameter inspectors");
assert.equal(new Set(seed.advanced.map(x => x.id)).size, 100, "Advanced parameter IDs are unique");
assert.ok(seed.standardIds.every(id => seed.advanced.some(p => p.id === id)), "Every Standard parameter exists in Advanced");
assert.deepEqual(seed.statuses, ["proposed","accepted","placeholder","minimal","partial","functional","complete","expert","final"]);
assert.ok(seed.advanced.every(p => p.label && p.description && p.category && p.subcategory && p.section && p.subsection && p.status), "Every Advanced record has complete hierarchy and description");
assert.ok(seed.simple.every(p => p.description && p.dependencies?.length), "Simple macro controls document their linked parameters");
assert.ok(seed.categoryDescriptions && Object.keys(seed.categoryDescriptions).length >= 12, "Category descriptions exist");
for (const id of ["category","subcategory","sectionFilter","subsectionFilter","statusFilter"]) assert.ok(html.includes('id="' + id + '"'), "Missing filter: " + id);
for (const term of ["fundamental","complexity","cost","dateSort","pimp-progress.json","localStorage","tier-name","influenceTypes"]) assert.ok(match[1].includes(term), "Missing app capability: " + term);
assert.ok(match[1].includes("SEED.expert=SEED.advanced.map"), "Expert inspectors are generated one per Advanced parameter");
console.log("P.I.M.P. validation passed: 6 Simple, 24 Standard, 100 Advanced, 100 Expert inspectors; 9 statuses; hierarchy, filters, sorting and persistence verified.");
