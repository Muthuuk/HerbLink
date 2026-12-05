/* supplements.js - HerbLink supplements module: what clashes, when to take things, and how to buy safely.
 *
 * Pure functions (no screen code) so they can be tested in Node: node tests/test_supplements.js
 *
 * The supplement records themselves live in model.js (HERBS, type "supplement"), so the name finder,
 * interaction checker and patient leaflet all work on them. This file adds three things:
 *   1. checkSupplements()  - runs the checker and adds "space them apart", blood-test and doubling-up warnings
 *   2. buildTimetable()    - a suggested daily order ("when to take them") built from curated timing rules
 *   3. BUYING_GUIDE        - plain-English advice on buying safely, with official links only (no shops or brands)
 *
 * All content is DRAFT until a pharmacist has reviewed it. It never suggests stopping or changing a
 * prescribed medicine, and it gives no doses: spacing comes from the medicine's own patient leaflet.
 */
(function (global) {
  "use strict";

  const M = global.HLModel || (typeof require !== "undefined" ? require("./model.js") : null);
  const byId = (id) => M.HERBS.find((x) => x.id === id);
  const drugById = (id) => M.DRUGS.find((x) => x.id === id);

  /* ---------- timetable data ---------- */

  // Daily slots, with a rough clock hour used only to work out spacing.
  const SLOTS = [
    { id: "first", label: "First thing (empty stomach)", hour: 7 },
    { id: "morning", label: "With breakfast", hour: 8 },
    { id: "midday", label: "Midday (with lunch)", hour: 12.5 },
    { id: "evening", label: "Evening (with your meal)", hour: 18 },
    { id: "bedtime", label: "Bedtime", hour: 22 },
  ];
  const slotById = (id) => SLOTS.find((s) => s.id === id);

  // Medicines that must be taken at a fixed time of day. Other medicines in the list do not have a
  // fixed slot (antibiotics are spread through the day), so timing questions about them go to a pharmacist.
  const DRUG_TIMES = {
    levothyroxine: { slot: "first", note: "First thing, on an empty stomach, 30 to 60 minutes before breakfast" },
    alendronic: { slot: "first", note: "First thing, with a full glass of plain water, staying upright (usually once a week); follow its leaflet" },
  };

  // Usual slot for each supplement when nothing else gets in the way.
  const DEFAULT_SLOT = {
    vitd: "morning", vitk: "morning", vite: "morning", vita: "morning", b12: "morning", biotin: "morning", multi: "morning",
    calcium: "midday", iron: "midday", potassium: "midday", coq10: "midday", glucosamine: "midday", probiotics: "morning",
    magnesium: "evening", zinc: "evening", fishoil: "evening", codliver: "evening", redyeast: "evening", fivehtp: "evening",
    melatonin: "bedtime",
  };

  // Spacing rules: keep a and b at least `hours` apart. "Typical" figures from patient leaflets; always
  // shown with "confirm with your pharmacist". Draft until reviewed.
  const SPACING = [];
  ["calcium", "iron", "magnesium", "multi"].forEach((s) => SPACING.push({ a: s, b: "levothyroxine", hours: 4 }));
  ["calcium", "iron", "magnesium", "multi"].forEach((s) => SPACING.push({ a: s, b: "alendronic", hours: 2 }));
  ["calcium", "iron", "magnesium", "zinc", "multi"].forEach((s) => {
    SPACING.push({ a: s, b: "ciprofloxacin", hours: 2 });
    SPACING.push({ a: s, b: "doxycycline", hours: 2 });
  });
  SPACING.push({ a: "calcium", b: "iron", hours: 2 }); // calcium reduces how much iron is absorbed

  const rulesFor = (id, chosen) => SPACING.filter((r) => (r.a === id && chosen.includes(r.b)) || (r.b === id && chosen.includes(r.a)));

  /* ---------- 1. checking ---------- */

  // Nutrients worth flagging when they come from more than one product.
  const DOUBLE_UP = { vitaminA: "vitamin A", vitaminD: "vitamin D", vitaminK: "vitamin K", iron: "iron", zinc: "zinc", calcium: "calcium" };

  /**
   * checkSupplements({ items:[ids], drugs:[ids], showDraft })
   * Returns { rows, high, spaceApart, labWarnings[], doubling[], hidden[] }
   *   rows       - every item x medicine pair from the existing explainable checker, riskiest first
   *   spaceApart - pairs best solved by timing (shown as "Space them apart" unless rated High)
   */
  function checkSupplements(inp) {
    const showDraft = inp.showDraft !== false;
    const all = (inp.items || []).map(byId).filter(Boolean);
    const hidden = all.filter((x) => !showDraft && x.status === "draft").map((x) => x.common);
    const items = all.filter((x) => showDraft || x.status !== "draft");
    const drugs = (inp.drugs || []).filter((d) => drugById(d));
    const rows = M.checkAll(items.map((x) => x.id), drugs);

    const labWarnings = items.filter((x) => x.flags.labInterference)
      .map((x) => `${x.common}: ${x.note}`);

    const doubling = [];
    Object.keys(DOUBLE_UP).forEach((n) => {
      const from = items.filter((x) => (x.contains || []).includes(n));
      if (from.length > 1) doubling.push(`You may be doubling up on ${DOUBLE_UP[n]} from: ${from.map((x) => x.common).join(" and ")}. Check the labels and ask your pharmacist.`);
    });

    return {
      rows,
      high: rows.filter((r) => r.level === "High"),
      spaceApart: rows.filter((r) => r.spaceApart && r.level !== "High"),
      labWarnings, doubling, hidden,
    };
  }

  /* ---------- 2. timetable ("when to take them") ---------- */

  /**
   * buildTimetable({ items:[ids], drugs:[ids], showDraft })
   * Places fixed-time medicines first, then each supplement in the first slot (starting with its usual one)
   * that keeps every spacing rule. Anything that cannot be placed safely is NOT guessed: it goes to
   * askPharmacist. Items with a High clash go to checkFirst and are left out of the timetable.
   * Returns { slots:[{id,label,items:[{name,kind,note}]}], checkFirst[], askPharmacist[], footer }
   */
  function buildTimetable(inp) {
    const showDraft = inp.showDraft !== false;
    const items = (inp.items || []).map(byId).filter((x) => x && (showDraft || x.status !== "draft"));
    const drugs = (inp.drugs || []).filter((d) => drugById(d));
    const chosen = [...items.map((x) => x.id), ...drugs];
    const placed = {};                      // id -> slot id
    const slots = SLOTS.map((s) => ({ id: s.id, label: s.label, items: [] }));
    const put = (slotId, entry) => slots.find((s) => s.id === slotId).items.push(entry);
    const checkFirst = [], askPharmacist = [];

    // 1. Medicines with a fixed time.
    drugs.forEach((d) => {
      if (DRUG_TIMES[d]) { placed[d] = DRUG_TIMES[d].slot; put(DRUG_TIMES[d].slot, { name: drugById(d).name, kind: "medicine", note: DRUG_TIMES[d].note }); }
    });

    // 2. Supplements with a High clash are not timetabled: they need a conversation first.
    const high = new Set(M.checkAll(items.map((x) => x.id), drugs).filter((r) => r.level === "High").map((r) => r.herb));
    const toPlace = items.filter((x) => {
      if (high.has(x.common)) { checkFirst.push(`${x.common}: talk to your pharmacist or GP before taking this with your medicines.`); return false; }
      return true;
    });

    // 3. Place the most constrained supplements first, so the easy ones fill the gaps.
    toPlace.sort((a, b) => rulesFor(b.id, chosen).length - rulesFor(a.id, chosen).length || a.id.localeCompare(b.id));
    toPlace.forEach((x) => {
      const rules = rulesFor(x.id, chosen);
      // A rule against a medicine with no fixed time (e.g. an antibiotic) cannot be planned here.
      const unplannable = rules.filter((r) => { const other = r.a === x.id ? r.b : r.a; return drugById(other) && !DRUG_TIMES[other]; });
      if (unplannable.length) {
        unplannable.forEach((r) => { const other = r.a === x.id ? r.b : r.a;
          askPharmacist.push(`${x.common} with ${drugById(other).name}: take them well apart. Ask your pharmacist how to fit this around your doses, and check the medicine's leaflet.`); });
        return;
      }
      const usual = DEFAULT_SLOT[x.id] || "morning";
      const order = [usual, ...SLOTS.map((s) => s.id).filter((s) => s !== usual && s !== "first")];
      const ok = order.find((slot) => rules.every((r) => {
        const other = r.a === x.id ? r.b : r.a;
        if (!placed[other]) return true;   // the other item is placed later and will check against this one
        return Math.abs(slotById(slot).hour - slotById(placed[other]).hour) >= r.hours;
      }));
      if (!ok) { askPharmacist.push(`${x.common}: these rules clash, so the app has not guessed a time. Ask your pharmacist to plan this with you.`); return; }
      placed[x.id] = ok;
      const spaced = rules.filter((r) => placed[r.a === x.id ? r.b : r.a]).map((r) => {
        const other = r.a === x.id ? r.b : r.a;
        const name = byId(other) ? byId(other).common : drugById(other).name;
        return `at least ${r.hours} hours from ${name}`;
      });
      put(ok, { name: x.common, kind: "supplement", note: spaced.length ? `Keep ${spaced.join(" and ")} (confirm with your pharmacist)` : "" });
    });

    return {
      slots: slots.filter((s) => s.items.length),
      checkFirst, askPharmacist,
      footer: "This is a suggested order to discuss with your pharmacist, not a prescription. Do not stop or change a prescribed medicine without talking to your doctor or pharmacist.",
    };
  }

  /* ---------- 3. buying safely ---------- */
  // Official sources only. No shop names, brands or affiliate links (keeps the app neutral).
  const BUYING_GUIDE = [
    { title: "Supplements are sold as foods",
      text: "In the UK, vitamins and supplements are sold as foods, so they are not safety-checked before sale the way medicines are. Be wary of big claims such as 'cures', 'miracle' or 'detox'.",
      links: [{ label: "NHS: vitamins and minerals", url: "https://www.nhs.uk/conditions/vitamins-and-minerals/" }] },
    { title: "Herbal medicines: look for the THR mark",
      text: "A Traditional Herbal Registration (THR) mark and THR number on the pack mean the product has been checked by the MHRA for quality and safety for its traditional use.",
      links: [{ label: "MHRA list of registered herbal medicines", url: "https://www.gov.uk/government/publications/herbal-medicines-granted-a-traditional-herbal-registration-thr" }] },
    { title: "Buying online",
      text: "Use a UK pharmacy and check it is on the General Pharmaceutical Council (GPhC) register. Take extra care with overseas sellers and marketplace listings.",
      links: [{ label: "GPhC register of pharmacies", url: "https://www.pharmacyregulation.org/registers" }] },
    { title: "Highest-risk products",
      text: "Weight-loss, muscle-building and 'sexual performance' products have repeatedly been found to contain hidden prescription drugs. Some imported traditional remedies have been found to contain heavy metals.",
      links: [{ label: "MHRA drug and device alerts", url: "https://www.gov.uk/drug-device-alerts" }] },
    { title: "Report side effects",
      text: "If you think a supplement or herbal product has caused a problem, report it to the MHRA Yellow Card scheme.",
      links: [{ label: "Yellow Card", url: "https://yellowcard.mhra.gov.uk/" }] },
    { title: "Keep the pack",
      text: "Keep the box or label, so your pharmacist can see the exact ingredients and amounts. Tell your GP and pharmacist about everything you take, including teas and powders.",
      links: [] },
  ];
  // Only these domains may appear in the buying guide (checked by the tests).
  const ALLOWED_DOMAINS = ["nhs.uk", "gov.uk", "mhra.gov.uk", "pharmacyregulation.org"];

  const api = { SLOTS, DRUG_TIMES, DEFAULT_SLOT, SPACING, checkSupplements, buildTimetable, BUYING_GUIDE, ALLOWED_DOMAINS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.HLSupplements = api;
})(typeof window !== "undefined" ? window : globalThis);
