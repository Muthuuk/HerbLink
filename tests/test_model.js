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
// Symptom advisor: warning signs stop suggestions; crisis words show crisis help
assert.strictEqual(M.suggest({ symptoms: ["sleep"], redFlags: ["chest"] }).stop, true);
assert.strictEqual(M.suggest({ symptoms: ["mood"], redFlags: ["harm"] }).crisis, true);
assert.strictEqual(M.suggest({ symptoms: ["mood"], symptomFlags: ["Thoughts of self-harm"] }).crisis, true);
// No suggestions in pregnancy or for under-18s
assert.strictEqual(M.suggest({ symptoms: ["nausea"], pregnant: true }).stop, true);
assert.strictEqual(M.suggest({ symptoms: ["cold"], under18: true }).stop, true);
// Worked example (paper and tour): sleep + joints with warfarin
const sa = M.suggest({ symptoms: ["sleep", "joints"], drugs: ["warfarin"] });
const it = (g, id) => sa.groups[g].items.find((x) => x.id === id);
assert.strictEqual(it(0, "valerian").ok, true);
assert.strictEqual(it(0, "chamomile").ok, false);
assert.strictEqual(it(1, "turmeric").ok, false);
// Not-supported herbs are never offered as "could try"; liver disease and surgery rules
assert.strictEqual(M.suggest({ symptoms: ["prostate"] }).groups[0].items[0].ok, false);
assert.strictEqual(M.suggest({ symptoms: ["stress"], liverDisease: true }).groups[0].items.every((x) => !x.ok), true);
assert.strictEqual(M.suggest({ symptoms: ["joints"], surgerySoon: true }).groups[0].items[0].ok, false);
assert.strictEqual(M.suggest({ symptoms: ["joints"] }).groups[0].items[0].ok, true);
// Query builder strips unsafe characters
assert.ok(!M.wikidataLotusQuery('Bad" } DROP').includes('"Bad" }'));
assert.ok(M.urls.wikidata("Hypericum perforatum").startsWith("https://query.wikidata.org/sparql"));

// v1.1.0: new curated pair, and supplements are typed so screens can tell them apart
assert.strictEqual(M.checkPair(H("liquorice"), D("bendroflumethiazide")).level, "High");
assert.ok(M.HERBS.every((x) => x.type === "herb" || x.type === "supplement"));
console.log("HerbLink: all model tests passed");

// Herbal tea finder: everyday words, spelling mistakes and tea names
const T = require("../js/teas.js");
assert.strictEqual(T.resolve("constipation").item.id, "constipation");
assert.strictEqual(T.resolve("I'm bunged up").item.id, "constipation");
assert.strictEqual(T.resolve("constipaton").item.id, "constipation");
assert.strictEqual(T.resolve("chamomile").item.id, "chamomile");
assert.strictEqual(T.resolve("xyzzy"), null);
// Constipation: senna is first with the strongest score, and warning signs are present
const tc = T.findTeas("constipation", {});
assert.strictEqual(tc.items[0].tea.id, "senna");
assert.strictEqual(tc.items[0].score, 5);
assert.ok(tc.problem.flags.length >= 3);
// Senna is crossed out with digoxin and in pregnancy; liquorice crossed out with furosemide
assert.strictEqual(T.findTeas("constipation", { drugs: ["digoxin"] }).items.find((i) => i.tea.id === "senna").ok, false);
assert.strictEqual(T.findTeas("constipation", { pregnant: true }).items.find((i) => i.tea.id === "senna").ok, false);
assert.strictEqual(T.findTeas("cough", { drugs: ["furosemide"] }).items.find((i) => i.tea.id === "liquorice").ok, false);
// Chamomile with warfarin is crossed out (matches the interaction checker); ginger with warfarin is only a caution
const ts = T.findTeas("stress", { drugs: ["warfarin"] });
assert.strictEqual(ts.items.find((i) => i.tea.id === "chamomile").ok, false);
const tn = T.findTeas("nausea", { drugs: ["warfarin"] }).items.find((i) => i.tea.id === "ginger");
assert.strictEqual(tn.ok, true); assert.ok(tn.cautions.length === 1);
// Detox: no tea is suggested; every score is 1 to 5; every tea has shop links with no tracking codes
assert.strictEqual(T.findTeas("detox").items.length, 0);
T.TEAS.forEach((t) => t.uses.forEach((u) => assert.ok(u.score >= 1 && u.score <= 5 && T.PROBLEMS.some((p) => p.id === u.p), t.id)));
T.TEAS.forEach((t) => T.shopLinks(t).forEach((l) => assert.ok(l.url.startsWith("https://") && !/tag=|affiliate/i.test(l.url))));
console.log("HerbLink: tea finder tests passed");
