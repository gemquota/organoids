import { readFile } from "node:fs/promises";
import vm from "node:vm";
import assert from "node:assert/strict";
import { PARAMETER_INFLUENCES, evaluateParameterInfluences } from "../src/emergence/parameter-influences.js";

const html = await readFile(new URL("../pimp/index.html", import.meta.url), "utf8");
const expansionSource = await readFile(new URL("../src/emergence/stellar-expansion.js", import.meta.url), "utf8");
const stellarSource = await readFile(new URL("../src/emergence/stellar.js", import.meta.url), "utf8");
const stellarHtml = await readFile(new URL("../stellar.html", import.meta.url), "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, "P.I.M.P. application script exists");
assert.match(match[1], /let mode\s*=\s*"advanced"\s*,\s*overrides\s*=\s*load\(\)/, "P.I.M.P. initializes its default inventory mode and persisted overrides before the first render");
new vm.Script(match[1], { filename: "pimp/index.html" });
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, {
    value: "",
    innerHTML: "",
    textContent: "",
    classList: { add() {}, remove() {} },
    addEventListener() {},
    querySelectorAll() { return []; }
  });
  return elements.get(id);
};
const browserStub = {
  document: { getElementById: element },
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  setTimeout() { return 0; }
};
vm.runInNewContext(match[1], browserStub, { filename: "pimp/index.html", timeout: 1500 });
assert.match(element("tree").innerHTML, /gravity/i, "P.I.M.P. completes initial render and populates the Advanced inventory");
assert.match(element("modes").innerHTML, /data-mode="expert"/, "P.I.M.P. renders all four inventory mode controls");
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
assert.equal(seed.advanced.filter(p => p.status === "partial").length, 0, "No Advanced parameter remains partially wired after completion pass");
assert.equal(seed.advanced.filter(p => p.status === "functional").length, 90, "90 existing Advanced parameters remain functional");
assert.equal(seed.advanced.filter(p => p.status === "complete").length, 10, "10 formerly partial Advanced parameters pass complete-level verification");
assert.equal(seed.advanced.filter(p => p.evidence.includes("STELLAR_EXPANSION_PARAMETERS")).length, 28, "28 registered expansion coefficients are represented");
assert.ok(seed.advanced.filter(p => p.evidence.includes("STELLAR_EXPANSION_PARAMETERS")).every(p => ["functional","complete"].includes(p.status) && Number.isFinite(p.defaultValue) && Number.isFinite(p.min) && Number.isFinite(p.max) && p.min <= p.defaultValue && p.defaultValue <= p.max), "Expansion registry coefficients carry valid live bounds and defaults");
for (const p of seed.advanced.filter(p => p.evidence.includes("STELLAR_EXPANSION_PARAMETERS"))) {
  const key = p.evidence.split("this.tuning.")[1];
  assert.ok(key && (expansionSource.includes("this.tuning." + key) || expansionSource.includes('_influencedValue("' + key + '"')), "Registered coefficient is consumed by runtime: " + p.id);
}
assert.ok(seed.advanced.filter(p => p.id.startsWith("proposal_")).every(p => p.notes.includes("not a live slider")), "Proposals are not misrepresented as implemented controls");
for (const term of ["category","subcategory","sectionFilter","subsectionFilter","statusFilter"]) assert.ok(html.includes('id="' + term + '"'), "Missing filter: " + term);
for (const term of ["fundamental","complexity","cost","dateSort","pimp-progress.json","localStorage","tier-name","influenceTypes"]) assert.ok(match[1].includes(term), "Missing app capability: " + term);
assert.ok(match[1].includes("SEED.expert=SEED.advanced.map"), "Expert inspectors are generated one per Advanced parameter");
assert.equal(new Set(PARAMETER_INFLUENCES.map(x => x.id)).size, PARAMETER_INFLUENCES.length, "Influence registration IDs are unique");
assert.ok(PARAMETER_INFLUENCES.every(x => x.id && x.parameterId && x.sourceId && x.sourcePath && x.type && Number.isFinite(x.coefficient) && x.transform && x.direction && Number.isFinite(x.min) && Number.isFinite(x.max) && x.min <= x.max && x.activation && x.description), "Every influence has a complete source, transform, direction and bounds contract");
const expertInfluenceBlock = match[1].match(/const EXPERT_INFLUENCES=(\{[\s\S]*?\});SEED\.influenceTypes/);
assert.ok(expertInfluenceBlock, "Expert influence registrations are embedded in the P.I.M.P. inspector");
const expertInfluences = JSON.parse(expertInfluenceBlock[1]);
for (const p of seed.advanced) {
  const actual = PARAMETER_INFLUENCES.filter(x => x.parameterId === p.id);
  const displayed = expertInfluences[p.id] || [];
  assert.equal(displayed.length, actual.length, "Expert inspector registration count matches runtime: " + p.id);
  assert.deepEqual(displayed.map(x => x.id).sort(), actual.map(x => x.id).sort(), "Expert inspector IDs match runtime registrations: " + p.id);
}
assert.equal(PARAMETER_INFLUENCES.length, 16, "Only 16 evidenced influence pathways are registered");
assert.equal(new Set(PARAMETER_INFLUENCES.map(x => x.parameterId)).size, 13, "13 Advanced parameters have live influence pathways");
const escapeCheck = evaluateParameterInfluences("atmosphereEscapeRate", 0.000012, { stellarFlux: 2, retention: 0.5, flareForcing: 1 });
assert.ok(Math.abs(escapeCheck.effectiveValue - 0.00003) < 1e-12, "Atmospheric escape composes stellar forcing, retention and flare contributions");
const synthesisCheck = evaluateParameterInfluences("organicSynthesisRate", 0.000025, { synthesisEnergy: 0.5, nutrientAvailability: 2 });
assert.ok(Math.abs(synthesisCheck.effectiveValue - 0.000025) < 1e-12, "Organic synthesis composes energy and nutrient influences");
const missingContextCheck = evaluateParameterInfluences("atmosphereEscapeRate", 0.000012, {});
assert.ok(Math.abs(missingContextCheck.effectiveValue - 0.000012) < 1e-12, "Missing influence sources preserve the base coefficient");
assert.ok(missingContextCheck.influences.every(x => !x.active && !x.sourcePresent && x.rawValue === null && x.contribution === 1), "Missing sources are explicitly inactive and neutral in diagnostics");
const zeroSourceCheck = evaluateParameterInfluences("co2DissolutionRate", 0.00002, { oceanMass: 0 });
assert.ok(zeroSourceCheck.influences[0].active && zeroSourceCheck.influences[0].sourcePresent && zeroSourceCheck.influences[0].contribution === 0, "A real zero source remains active and correctly gates its pathway");
const falseGateCheck = evaluateParameterInfluences("organicThermalDecayRate", 0.00003, { thermalDecayActive: false });
assert.ok(!falseGateCheck.influences[0].active && falseGateCheck.influences[0].contribution === 1, "An explicitly false gate is inactive and neutral");
const formationInfluenceCheck = evaluateParameterInfluences("formationDelay", 12, { localMetallicity: 0.5 });
assert.ok(Math.abs(formationInfluenceCheck.effectiveValue - 12.12) < 1e-12, "Metallicity source scales the existing formation delay");
const accretionInfluenceCheck = evaluateParameterInfluences("accretionScale", 1, { localGasDensity: 0.8 });
assert.ok(Math.abs(accretionInfluenceCheck.effectiveValue - 1.02) < 1e-12, "Local gas density scales the existing accretion capture radius");
const discInfluenceCheck = evaluateParameterInfluences("discBlend", 0.025, { angularMomentumCoherence: 0.8 });
assert.ok(Math.abs(discInfluenceCheck.effectiveValue - 0.026) < 1e-12, "Angular-momentum coherence scales the existing disc blend");

assert.ok(expansionSource.includes('import { evaluateParameterInfluences } from "./parameter-influences.js"'), "Stellar expansion consumes the shared influence evaluator");
const completedIds = ["co2DissolutionRate","mantleOutgassingRate","carbonBurialRate","crustSubductionRate","methanePhotolysisRate","methaneOxidationRate","hydrothermalFluxScale","organicSynthesisRate","organicThermalDecayRate","atmosphereEscapeRate"];
assert.ok(completedIds.every(id => seed.advanced.find(p => p.id === id)?.status === "complete"), "All ten formerly partial parameters are complete");
assert.ok(stellarHtml.includes("for(const p of STELLAR_EXPANSION_PARAMETERS)") && stellarHtml.includes("window.__stellarSetExpansionParameter?.(p.id,Number(input.value))"), "Every expansion registry parameter receives a generated live slider and setter binding");
for (const id of completedIds) {
  assert.ok(expansionSource.includes('"id":"' + id + '"'), "Completed parameter exists in the model registry: " + id);
  assert.ok(expansionSource.includes('_influencedValue("' + id + '"'), "Completed parameter is consumed by a runtime equation: " + id);
}
for (const id of ["co2DissolutionRate","mantleOutgassingRate","carbonBurialRate","crustSubductionRate","methanePhotolysisRate","methaneOxidationRate","hydrothermalFluxScale","organicSynthesisRate","organicThermalDecayRate","atmosphereEscapeRate"]) {
  assert.ok(expansionSource.includes('_influencedValue("' + id + '"'), "Influence pathway is applied by runtime: " + id);
}
assert.ok(expansionSource.includes("influenceDiagnostics:this.influenceDiagnostics.slice(-48)"), "Runtime snapshots expose bounded influence diagnostics");
assert.ok(html.includes('id="runtimeImport"') && match[1].includes("navigator.clipboard.readText"), "P.I.M.P. can import a copied simulation debug snapshot");
assert.ok(match[1].includes("runtimeSamples.map") && match[1].includes("Configured/base:") && match[1].includes("Effective/applied:"), "Expert inspectors display live configured and effective values with per-source contributions");
assert.ok(stellarSource.includes("influenceDiagnostics:this.influenceDiagnostics.slice(-64)"), "Stellar runtime snapshot exposes formation, accretion and disc influence diagnostics");
assert.ok(stellarSource.includes('evaluateParameterInfluences("formationDelay"') && stellarSource.includes('evaluateParameterInfluences("accretionScale"') && stellarSource.includes('evaluateParameterInfluences("discBlend"'), "Stellar runtime applies formation, accretion and disc influences");
const standardMatch = stellarHtml.match(/const standardIds=new Set\((\[[^;]*?\])\);/);
assert.ok(standardMatch, "Runtime Standard tier mapping exists");
assert.deepEqual(JSON.parse(standardMatch[1]), seed.standardIds, "All 48 P.I.M.P. Standard parameters are exposed in the runtime Standard tier");
const staticIds = new Set([...stellarHtml.matchAll(/id=["']([^"']+)["']/g)].map(m => m[1]));
const registryIds = new Set([...expansionSource.matchAll(/"id":"([^"]+)"/g)].map(m => m[1]));
assert.ok(seed.standardIds.every(id => staticIds.has(id) || registryIds.has(id)), "Every Standard parameter has a runtime slider or registered generated control");

assert.ok(stellarHtml.includes("galacticAndPlanetaryExpansion:snap.expansion"), "Stellar debug report carries the expansion diagnostics payload");
assert.ok(stellarHtml.includes('id="copyDebug"'), "Stellar debug report exposes its copy action for P.I.M.P. import");
assert.equal(Object.keys(expertInfluences).filter(id => expertInfluences[id].length).length, 13, "Exactly 13 Expert inspectors expose live influence pathways");

assert.equal(seed.advanced.filter(p => p.status === "proposed").length, 100, "Proposed inventory remains unchanged by Expert influence work");

console.log("P.I.M.P. validation passed: 6 Simple, 48 Standard, 200 Advanced, 200 Expert inspectors; 90 functional + 10 complete Advanced records plus 100 explicitly proposed candidates.");
