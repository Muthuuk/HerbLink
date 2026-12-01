/* Unit tests for the HerbLink rules and models. Run: node tests/test_model.js */
const assert = require("assert");
const M = require("../js/model.js");
// Name resolver: local, Latin and misspelt names
assert.strictEqual(M.resolveHerb("haldi").herb.id, "turmeric");
assert.strictEqual(M.resolveHerb("manjal").herb.id, "turmeric");
assert.strictEqual(M.resolveHerb("gingko").herb.id, "ginkgo");
assert.strictEqual(M.resolveHerb("Hypericum perforatum").herb.id, "sjw");
assert.strictEqual(M.resolveHerb("ren shen").herb.id, "ginseng");
assert.strictEqual(M.resolveHerb("xyzzyplant"), null);
const H = (id) => M.HERBS.find((x) => x.id === id), D = (id) => M.DRUGS.find((x) => x.id === id);
// Worked example in the paper: SJW + ciclosporin, low dose, short use -> about 70%, high, pharmacist flag
const r = M.checkPair(H("sjw"), D("ciclosporin"), { lowDose: true, shortUse: true });
assert.ok(Math.abs(r.probability - 0.70) < 0.01, r.probability);
assert.strictEqual(r.level, "High");
assert.strictEqual(r.pharmacistFlag, true);
assert.ok(r.source.includes("documented"));
// Documented serotonergic interaction
assert.strictEqual(M.checkPair(H("sjw"), D("sertraline")).level, "High");
// No mechanism -> low and capped
const low = M.checkPair(H("milkthistle"), D("metformin"));
assert.strictEqual(low.level, "Low");
assert.ok(low.probability <= 0.1);
// Predicted (not documented) mechanism-based result is labelled as predicted
const pred = M.checkPair(H("bacopa"), D("zopiclone"));
assert.ok(pred.source.startsWith("Predicted"));
// checkAll sorts by risk
const all = M.checkAll(["sjw", "turmeric"], ["tacrolimus", "warfarin", "amlodipine"]);
assert.strictEqual(all.length, 6);
assert.ok(all[0].probability >= all[5].probability);
// Query builder strips unsafe characters
assert.ok(!M.wikidataLotusQuery('Bad" } DROP').includes('"Bad" }'));
assert.ok(M.urls.wikidata("Hypericum perforatum").startsWith("https://query.wikidata.org/sparql"));

console.log("HerbLink: all model tests passed");
