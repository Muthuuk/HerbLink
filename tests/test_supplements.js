/* Unit tests for the HerbLink supplements module. Run: node tests/test_supplements.js */
const assert = require("assert");
const M = require("../js/model.js");
const S = require("../js/supplements.js");
const H = (id) => M.HERBS.find((x) => x.id === id), D = (id) => M.DRUGS.find((x) => x.id === id);

// Every supplement record is complete: type, group, no Latin name (kept out of LOTUS), a note, and a review status.
const supps = M.HERBS.filter((x) => x.type === "supplement");
assert.strictEqual(supps.length, 20);
supps.forEach((x) => {
  assert.strictEqual(x.latin, null, x.id);
  assert.ok(x.group && x.uses && x.note, x.id);
  assert.ok(["draft", "reviewed"].includes(x.status), x.id);
});
assert.ok(M.HERBS.filter((x) => x.type === "herb").every((x) => x.latin), "every herb still has a Latin name");

// Name finder: everyday supplement names, and old herb names still work.
assert.strictEqual(M.resolveHerb("omega 3").herb.id, "fishoil");
assert.strictEqual(M.resolveHerb("vit d").herb.id, "vitd");
assert.strictEqual(M.resolveHerb("lo salt").herb.id, "potassium");
assert.strictEqual(M.resolveHerb("5htp").herb.id, "fivehtp");
assert.strictEqual(M.resolveHerb("haldi").herb.id, "turmeric");
assert.strictEqual(M.resolveHerb("xyzzyplant"), null);   // a missing Latin name must not match everything

// Rule 5: the serious supplement clashes rate High.
assert.strictEqual(M.checkPair(H("potassium"), D("ramipril")).level, "High");
assert.strictEqual(M.checkPair(H("potassium"), D("losartan")).level, "High");
assert.strictEqual(M.checkPair(H("redyeast"), D("simvastatin")).level, "High");
assert.strictEqual(M.checkPair(H("redyeast"), D("atorvastatin")).level, "High");
assert.strictEqual(M.checkPair(H("fivehtp"), D("sertraline")).level, "High");
assert.strictEqual(M.checkPair(H("vitk"), D("warfarin")).level, "High");
assert.strictEqual(M.checkPair(H("multi"), D("warfarin")).level, "High");

// Absorption clashes are "space them apart", not "avoid".
const ca = M.checkPair(H("calcium"), D("levothyroxine"));
assert.strictEqual(ca.spaceApart, true);
assert.notStrictEqual(ca.level, "High");
assert.ok(/^Space them apart/.test(ca.advice));
assert.strictEqual(M.checkPair(H("iron"), D("ciprofloxacin")).spaceApart, true);
assert.strictEqual(M.checkPair(H("fishoil"), D("levothyroxine")).spaceApart, false);

// Rule 6: existing results are unchanged (the paper's worked example).
const paper = M.checkPair(H("sjw"), D("ciclosporin"), { lowDose: true, shortUse: true });
assert.ok(Math.abs(paper.probability - 0.70) < 0.01, paper.probability);

// checkSupplements: worked example (Mrs Evans in the tour and paper).
const ev = S.checkSupplements({ items: ["calcium", "vitd", "potassium", "multi", "codliver", "biotin"], drugs: ["levothyroxine", "ramipril", "warfarin"] });
const pair = (r) => r.herb + "|" + r.drug;
assert.ok(ev.high.map(pair).includes("Potassium|Ramipril"));
assert.ok(ev.high.map(pair).includes("Multivitamin and minerals|Warfarin"));
assert.ok(ev.spaceApart.map(pair).includes("Calcium|Levothyroxine"));
assert.ok(ev.spaceApart.every((r) => r.level !== "High"));
assert.ok(ev.doubling.some((t) => /vitamin A/.test(t)));
assert.ok(ev.doubling.some((t) => /vitamin D/.test(t)));
assert.strictEqual(ev.labWarnings.length, 1);
assert.ok(/blood test/i.test(ev.labWarnings[0]));

// Rule 7: draft entries are hidden when showDraft is false.
const hid = S.checkSupplements({ items: ["calcium"], drugs: ["levothyroxine"], showDraft: false });
assert.strictEqual(hid.rows.length, 0);
assert.deepStrictEqual(hid.hidden, ["Calcium"]);
assert.strictEqual(S.buildTimetable({ items: ["calcium"], drugs: [], showDraft: false }).slots.length, 0);

// Timetable: levothyroxine first thing; calcium and iron placed with the right gaps.
const t = S.buildTimetable({ items: ["calcium", "iron", "vitd", "magnesium", "melatonin"], drugs: ["levothyroxine"] });
const slotOf = (name) => (t.slots.find((s) => s.items.some((i) => i.name === name)) || {}).id;
const hour = (id) => S.SLOTS.find((s) => s.id === id).hour;
assert.strictEqual(slotOf("Levothyroxine"), "first");
assert.ok(hour(slotOf("Calcium")) - hour("first") >= 4);
assert.ok(hour(slotOf("Iron")) - hour("first") >= 4);
assert.ok(Math.abs(hour(slotOf("Iron")) - hour(slotOf("Calcium"))) >= 2);
assert.strictEqual(slotOf("Melatonin"), "bedtime");
assert.ok(t.slots.flatMap((s) => s.items).filter((i) => i.kind === "supplement" && /hours/.test(i.note)).every((i) => /confirm with your pharmacist/.test(i.note)));

// Rule 3: timing that cannot be planned is never guessed (antibiotics have no fixed time).
const ab = S.buildTimetable({ items: ["calcium", "zinc"], drugs: ["ciprofloxacin"] });
assert.strictEqual(ab.slots.length, 0);
assert.strictEqual(ab.askPharmacist.length, 2);

// High-clash supplements are left out of the timetable and sent to "check first".
const hc = S.buildTimetable({ items: ["potassium", "vitd"], drugs: ["ramipril"] });
assert.strictEqual(hc.checkFirst.length, 1);
assert.ok(!hc.slots.some((s) => s.items.some((i) => i.name === "Potassium")));

// Rule 4: the buying guide names no shops: official domains only.
S.BUYING_GUIDE.forEach((g) => g.links.forEach((l) => {
  const host = new URL(l.url).hostname.replace(/^www\./, "");
  assert.ok(S.ALLOWED_DOMAINS.some((d) => host === d || host.endsWith("." + d)), l.url);
}));

// Rule 1: no text anywhere in the module tells people to stop, reduce or swap a prescribed medicine,
// and no doses are given (spacing in hours is allowed; it comes from the medicine's own leaflet).
const texts = [
  ...supps.flatMap((x) => [x.uses, x.note]),
  ...Object.entries(M.DOCUMENTED).filter(([k]) => supps.some((x) => k.startsWith(x.id + "|"))).flatMap(([, v]) => [v[1], v[2]]),
  ...S.BUYING_GUIDE.flatMap((g) => [g.title, g.text]),
  ...[ev, hid].flatMap((r) => r.doubling.concat(r.labWarnings)),
  ...[t, ab, hc].flatMap((x) => [x.footer, ...x.checkFirst, ...x.askPharmacist, ...x.slots.flatMap((s) => s.items.map((i) => i.note))]),
];
const stopMed = /\b(stop|reduce|cut down|come off|swap)\b[^.]{0,30}\b(your )?(prescribed )?(medicine|medication|tablets?|prescription|warfarin|statin|levothyroxine|ramipril|losartan)\b/i;
const dose = /\b\d+(\.\d+)?\s?(mg|mcg|µg|g|ml|iu|units?|capsules?)\b/i;
texts.forEach((x) => {
  const plain = x.replace(/(do not|don't|never) stop or change a prescribed medicine/gi, "");
  assert.ok(!stopMed.test(plain), "stop/reduce wording: " + x);
  assert.ok(!dose.test(x), "dose wording: " + x);
});

console.log("HerbLink: all supplements tests passed");
