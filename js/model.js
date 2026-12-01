/* model.js - HerbLink knowledge base, name resolver and explainable interaction model.
 *
 * Pure functions (no screen code) so they can be tested in Node: node tests/test_model.js
 *
 * The knowledge base is a small, hand-curated teaching set built from widely reported
 * herb-drug interactions. Each entry says how strong the evidence is:
 *   "documented"   - clinical studies or regulator warnings
 *   "case reports" - individual patient reports
 *   "theoretical"  - expected from how the herb and medicine work, not yet seen in people
 * It is NOT a complete or authoritative interaction source. A pharmacist must check every result.
 */
(function (global) {
  "use strict";

  const HERBS = [
    { id: "sjw", common: "St John's wort", latin: "Hypericum perforatum", aliases: ["hypericum", "st johns wort", "saint john's wort"],
      constituents: ["hyperforin", "hypericin"], flags: { inducer: true, serotonergic: true }, liver: false,
      uses: "Low mood", note: "Strong inducer of the liver enzyme CYP3A4 and the P-glycoprotein pump, so many medicines are cleared faster and work less well." },
    { id: "ginkgo", common: "Ginkgo", latin: "Ginkgo biloba", aliases: ["maidenhair tree", "yin xing", "bai guo"],
      constituents: ["ginkgolide B", "bilobalide"], flags: { bleeding: true }, liver: false,
      uses: "Memory, circulation", note: "Ginkgolides can reduce platelet stickiness; bleeding has been reported with blood thinners." },
    { id: "garlic", common: "Garlic (supplement)", latin: "Allium sativum", aliases: ["garlic", "lahsun", "poondu", "da suan"],
      constituents: ["allicin", "ajoene"], flags: { bleeding: true, inducer: true }, liver: false,
      uses: "Heart health", note: "High-dose supplements may add to bleeding risk and lowered saquinavir levels in a clinical study." },
    { id: "ginseng", common: "Ginseng", latin: "Panax ginseng", aliases: ["korean ginseng", "ren shen", "american ginseng", "panax quinquefolius"],
      constituents: ["ginsenoside Rb1", "ginsenoside Rg1"], flags: { glucose: true }, liver: false,
      uses: "Energy, stress", note: "American ginseng lowered the effect of warfarin in a controlled trial; may add to blood-sugar lowering." },
    { id: "turmeric", common: "Turmeric / curcumin", latin: "Curcuma longa", aliases: ["turmeric", "curcumin", "haldi", "manjal", "jiang huang"],
      constituents: ["curcumin", "demethoxycurcumin"], flags: { bleeding: true }, liver: true,
      uses: "Joint pain, inflammation", note: "Normal food use is low risk. High-dose supplements (often with piperine) have liver-injury reports and may add to bleeding risk." },
    { id: "liquorice", common: "Liquorice root", latin: "Glycyrrhiza glabra", aliases: ["licorice", "mulethi", "athimadhuram", "gan cao"],
      constituents: ["glycyrrhizin", "glabridin"], flags: { lowPotassium: true }, liver: false,
      uses: "Indigestion, cough", note: "Glycyrrhizin can raise blood pressure and lower potassium, which matters with digoxin and water tablets." },
    { id: "kava", common: "Kava", latin: "Piper methysticum", aliases: ["kava kava", "awa"],
      constituents: ["kavain", "methysticin"], flags: { sedative: true }, liver: true,
      uses: "Anxiety", note: "Linked to serious liver injury; sale is restricted in the UK. Adds to the effect of sedatives and alcohol." },
    { id: "valerian", common: "Valerian", latin: "Valeriana officinalis", aliases: ["valerian root", "tagar"],
      constituents: ["valerenic acid", "valtrate"], flags: { sedative: true }, liver: false,
      uses: "Sleep", note: "May add to drowsiness with sleeping tablets, benzodiazepines and alcohol." },
    { id: "greentea", common: "Green tea extract", latin: "Camellia sinensis", aliases: ["green tea", "egcg", "lu cha"],
      constituents: ["epigallocatechin gallate", "caffeine"], flags: {}, liver: true,
      uses: "Weight loss", note: "Concentrated extracts (not normal tea) have liver-injury reports, especially taken fasting." },
    { id: "goldenseal", common: "Goldenseal", latin: "Hydrastis canadensis", aliases: ["orange root"],
      constituents: ["berberine", "hydrastine"], flags: { inhibitor: true, inhibits2D6: true }, liver: false,
      uses: "Colds, digestion", note: "Blocks the enzymes CYP3A4 and CYP2D6 in human studies, so some medicines build up and some 'pro-drugs' work less." },
    { id: "echinacea", common: "Echinacea", latin: "Echinacea purpurea", aliases: ["purple coneflower"],
      constituents: ["cichoric acid", "dodeca-2E,4E,8Z,10E/Z-tetraenoic acid isobutylamide"], flags: { immuneStim: true }, liver: false,
      uses: "Colds", note: "Only modest enzyme effects in studies. In theory may work against medicines that damp down the immune system." },
    { id: "ashwagandha", common: "Ashwagandha", latin: "Withania somnifera", aliases: ["indian ginseng", "winter cherry", "amukkara"],
      constituents: ["withaferin A", "withanolide A"], flags: { sedative: true, thyroid: true, immuneStim: true }, liver: true,
      uses: "Stress, sleep", note: "Liver-injury cases have been reported; may raise thyroid hormone levels and add to sedatives." },
    { id: "ginger", common: "Ginger", latin: "Zingiber officinale", aliases: ["adrak", "inji", "sheng jiang"],
      constituents: ["6-gingerol", "6-shogaol"], flags: { bleeding: true }, liver: false,
      uses: "Nausea", note: "Food amounts are low risk; weak evidence that high doses add to bleeding risk." },
    { id: "milkthistle", common: "Milk thistle", latin: "Silybum marianum", aliases: ["silymarin", "silybin"],
      constituents: ["silybin A", "silychristin"], flags: {}, liver: false,
      uses: "Liver support", note: "Few important interactions found in human studies." },
    { id: "blackcohosh", common: "Black cohosh", latin: "Actaea racemosa", aliases: ["cimicifuga racemosa", "black snakeroot"],
      constituents: ["actein", "23-epi-26-deoxyactein"], flags: {}, liver: true,
      uses: "Menopause symptoms", note: "Rare liver injury reported; UK products carry a liver warning." },
    { id: "dongquai", common: "Dong quai", latin: "Angelica sinensis", aliases: ["dang gui", "female ginseng"],
      constituents: ["ligustilide", "ferulic acid"], flags: { bleeding: true }, liver: false,
      uses: "Period problems", note: "Contains coumarin-like compounds; raised INR has been reported with warfarin." },
    { id: "feverfew", common: "Feverfew", latin: "Tanacetum parthenium", aliases: ["featherfew"],
      constituents: ["parthenolide"], flags: { bleeding: true }, liver: false,
      uses: "Migraine", note: "May reduce platelet stickiness (mostly laboratory evidence)." },
    { id: "chamomile", common: "Chamomile", latin: "Matricaria chamomilla", aliases: ["german chamomile", "babunah"],
      constituents: ["apigenin", "bisabolol"], flags: { bleeding: true, sedative: true }, liver: false,
      uses: "Sleep, digestion", note: "A case of bleeding with warfarin has been reported; mild sedative effect." },
    { id: "fenugreek", common: "Fenugreek", latin: "Trigonella foenum-graecum", aliases: ["methi", "vendhayam", "hu lu ba"],
      constituents: ["trigonelline", "4-hydroxyisoleucine"], flags: { glucose: true, bleeding: true }, liver: false,
      uses: "Blood sugar, breastfeeding", note: "May add to blood-sugar lowering; raised INR reported with warfarin." },
    { id: "bacopa", common: "Bacopa", latin: "Bacopa monnieri", aliases: ["brahmi", "neer brahmi", "water hyssop"],
      constituents: ["bacoside A", "bacopaside I"], flags: { sedative: true }, liver: false,
      uses: "Memory", note: "Human interaction data are limited; may add to sedatives." },
    { id: "tulsi", common: "Holy basil", latin: "Ocimum tenuiflorum", aliases: ["tulsi", "thulasi", "ocimum sanctum"],
      constituents: ["eugenol", "ursolic acid"], flags: { glucose: true }, liver: false,
      uses: "Stress, colds", note: "Small studies suggest blood-sugar lowering; human interaction data are limited." },
    { id: "sawpalmetto", common: "Saw palmetto", latin: "Serenoa repens", aliases: ["sabal"],
      constituents: ["beta-sitosterol", "lauric acid"], flags: {}, liver: false,
      uses: "Prostate symptoms", note: "Few important interactions found in human studies." },
  ];

  const DRUGS = [
    { id: "warfarin", name: "Warfarin", f: { cyp: true, nti: true, bleeding: true } },
    { id: "apixaban", name: "Apixaban", f: { cyp: true, pgp: true, bleeding: true } },
    { id: "rivaroxaban", name: "Rivaroxaban", f: { cyp: true, pgp: true, bleeding: true } },
    { id: "aspirin", name: "Aspirin (low dose)", f: { bleeding: true } },
    { id: "clopidogrel", name: "Clopidogrel", f: { bleeding: true } },
    { id: "ciclosporin", name: "Ciclosporin", f: { cyp: true, pgp: true, nti: true, immunosuppressant: true } },
    { id: "tacrolimus", name: "Tacrolimus", f: { cyp: true, pgp: true, nti: true, immunosuppressant: true } },
    { id: "digoxin", name: "Digoxin", f: { pgp: true, nti: true, potassiumSensitive: true } },
    { id: "sertraline", name: "Sertraline", f: { serotonergic: true } },
    { id: "fluoxetine", name: "Fluoxetine", f: { serotonergic: true, cyp2d6: true } },
    { id: "coc", name: "Combined oral contraceptive", f: { cyp: true } },
    { id: "simvastatin", name: "Simvastatin", f: { cyp: true } },
    { id: "amlodipine", name: "Amlodipine", f: { cyp: true } },
    { id: "metformin", name: "Metformin", f: { glucose: true } },
    { id: "gliclazide", name: "Gliclazide", f: { glucose: true } },
    { id: "insulin", name: "Insulin", f: { glucose: true } },
    { id: "levothyroxine", name: "Levothyroxine", f: { thyroid: true } },
    { id: "diazepam", name: "Diazepam", f: { cyp: true, sedative: true } },
    { id: "zopiclone", name: "Zopiclone", f: { cyp: true, sedative: true } },
    { id: "furosemide", name: "Furosemide", f: { potassiumSensitive: true } },
    { id: "methotrexate", name: "Methotrexate", f: { liver: true, immunosuppressant: true } },
    { id: "paracetamol", name: "Paracetamol (regular use)", f: { liver: true } },
    { id: "pi", name: "HIV protease inhibitor (e.g. darunavir)", f: { cyp: true, pgp: true, nti: true } },
    { id: "codeine", name: "Codeine", f: { cyp2d6: true, sedative: true } },
    { id: "tamoxifen", name: "Tamoxifen", f: { cyp2d6: true, cyp: true } },
    { id: "alcohol", name: "Alcohol", f: { sedative: true, liver: true } },
  ];

  // Herb-drug pairs reported in the literature (level + plain-English effect + advice).
  const DOCUMENTED = {
    "sjw|warfarin": ["documented", "Lower warfarin effect (INR falls); clot risk", "Avoid; if stopped, INR may rise - check INR closely"],
    "sjw|ciclosporin": ["documented", "Lower ciclosporin levels; transplant rejection reported", "Avoid"],
    "sjw|tacrolimus": ["documented", "Lower tacrolimus levels", "Avoid"],
    "sjw|digoxin": ["documented", "Lower digoxin levels", "Avoid or monitor levels"],
    "sjw|coc": ["documented", "Breakthrough bleeding and unplanned pregnancy reported", "Avoid; use another contraceptive method"],
    "sjw|sertraline": ["documented", "Serotonin syndrome risk", "Avoid"],
    "sjw|fluoxetine": ["documented", "Serotonin syndrome risk", "Avoid"],
    "sjw|pi": ["documented", "Much lower antiviral levels; treatment failure", "Avoid"],
    "sjw|simvastatin": ["documented", "Lower statin levels", "Avoid or monitor cholesterol"],
    "sjw|apixaban": ["documented", "Lower anticoagulant levels", "Avoid"],
    "sjw|rivaroxaban": ["documented", "Lower anticoagulant levels", "Avoid"],
    "sjw|amlodipine": ["theoretical", "Possible lower amlodipine effect", "Monitor blood pressure"],
    "ginkgo|warfarin": ["case reports", "Bleeding reported", "Avoid or monitor closely"],
    "ginkgo|aspirin": ["case reports", "Bleeding reported", "Avoid or monitor closely"],
    "ginkgo|clopidogrel": ["theoretical", "Possible extra bleeding", "Use with caution"],
    "garlic|warfarin": ["case reports", "Higher INR / bleeding reported with supplements", "Monitor INR"],
    "garlic|pi": ["documented", "Lower saquinavir levels in a clinical study", "Avoid high-dose supplements"],
    "ginseng|warfarin": ["documented", "American ginseng lowered warfarin effect in a trial", "Monitor INR"],
    "ginseng|gliclazide": ["theoretical", "May add to blood-sugar lowering", "Monitor blood sugar"],
    "ginseng|insulin": ["theoretical", "May add to blood-sugar lowering", "Monitor blood sugar"],
    "turmeric|warfarin": ["case reports", "Higher INR reported with supplements", "Monitor INR"],
    "liquorice|digoxin": ["case reports", "Low potassium can cause digoxin toxicity", "Avoid regular use"],
    "liquorice|furosemide": ["documented", "Extra potassium loss", "Avoid regular use; check potassium"],
    "kava|alcohol": ["documented", "More drowsiness; higher liver risk", "Avoid"],
    "kava|diazepam": ["case reports", "Severe drowsiness reported", "Avoid"],
    "kava|paracetamol": ["theoretical", "Added liver strain", "Avoid"],
    "valerian|zopiclone": ["theoretical", "More drowsiness", "Avoid combining"],
    "valerian|diazepam": ["theoretical", "More drowsiness", "Avoid combining"],
    "valerian|alcohol": ["theoretical", "More drowsiness", "Avoid combining"],
    "goldenseal|codeine": ["theoretical", "May reduce pain relief (CYP2D6 blocked)", "Avoid"],
    "goldenseal|tamoxifen": ["theoretical", "May reduce tamoxifen activation (CYP2D6 blocked)", "Avoid"],
    "goldenseal|simvastatin": ["theoretical", "Possible higher statin levels (CYP3A4 blocked)", "Avoid or monitor muscle pain"],
    "echinacea|ciclosporin": ["theoretical", "May work against immune suppression", "Avoid in transplant patients"],
    "echinacea|tacrolimus": ["theoretical", "May work against immune suppression", "Avoid in transplant patients"],
    "ashwagandha|levothyroxine": ["case reports", "May raise thyroid hormone levels", "Check thyroid tests"],
    "ashwagandha|diazepam": ["theoretical", "More drowsiness", "Use with caution"],
    "dongquai|warfarin": ["case reports", "Higher INR reported", "Avoid or monitor INR"],
    "chamomile|warfarin": ["case reports", "Bleeding reported in a case", "Monitor INR"],
    "fenugreek|warfarin": ["case reports", "Higher INR reported", "Monitor INR"],
    "fenugreek|gliclazide": ["theoretical", "May add to blood-sugar lowering", "Monitor blood sugar"],
    "fenugreek|insulin": ["theoretical", "May add to blood-sugar lowering", "Monitor blood sugar"],
    "ginger|warfarin": ["theoretical", "Weak evidence of extra bleeding at high doses", "Monitor INR if high dose"],
  };

  const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' -]/g, " ").replace(/\s+/g, " ").trim();

  /** Edit distance, used so small spelling mistakes still find the herb ("gingko" -> "ginkgo"). */
  function lev(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }

  /** Name resolver: common, Latin, Indian, Chinese and misspelt names -> herb record. */
  function resolveHerb(query) {
    const q = norm(query);
    if (!q) return null;
    let best = null, bestScore = Infinity;
    HERBS.forEach((hb) => {
      const names = [hb.common, hb.latin, ...hb.aliases].map(norm);
      names.forEach((n) => {
        let s;
        if (n === q) s = 0;
        else if (n.startsWith(q) || q.startsWith(n)) s = 0.5;
        else if (n.includes(q)) s = 1;
        else s = lev(q, n) / Math.max(q.length, n.length) * 4;
        if (s < bestScore) { bestScore = s; best = { herb: hb, matched: n, score: s }; }
      });
    });
    return best && best.score <= 1.4 ? best : null;
  }

  /* Explainable interaction model (logistic). Each feature is a plain-English mechanism. */
  const IX_MODEL = {
    b0: -2.0,
    w: { induce: 1.10, substrate: 0.85, inhibit: 0.90, nti: 0.95, bleeding: 0.90, serotonin: 1.0, sedation: 0.70,
         glucose: 0.60, potassium: 0.85, liver: 0.65, immune: 0.50, thyroid: 0.50, documented: 0.70, lowDose: -0.45, shortUse: -0.30 },
    labels: {
      induce: "Herb speeds up clearance (CYP3A4 / P-gp)", substrate: "Drug is cleared by CYP3A4 / P-gp", inhibit: "Herb blocks the enzyme that clears the drug",
      nti: "Narrow therapeutic index drug", bleeding: "Both affect bleeding", serotonin: "Both raise serotonin", sedation: "Both cause drowsiness",
      glucose: "Both lower blood sugar", potassium: "Herb lowers potassium; drug is potassium-sensitive", liver: "Both can strain the liver",
      immune: "Herb may stimulate the immune system", thyroid: "Herb affects thyroid hormone", documented: "Documented clinical reports",
      lowDose: "Low daily dose", shortUse: "Short planned use (under 2 weeks)",
    },
  };

  function features(herb, drug, opts) {
    const H = herb.flags, D = drug.f;
    const x = {};
    const enzymeDrug = !!(D.cyp || D.pgp);
    x.induce = H.inducer && enzymeDrug ? 1 : 0;
    x.inhibit = (H.inhibitor && D.cyp) || (H.inhibits2D6 && D.cyp2d6) ? 1 : 0;
    x.substrate = (x.induce || x.inhibit) && enzymeDrug ? 1 : 0;
    x.bleeding = H.bleeding && D.bleeding ? 1 : 0;
    x.serotonin = H.serotonergic && D.serotonergic ? 1 : 0;
    x.sedation = H.sedative && D.sedative ? 1 : 0;
    x.glucose = H.glucose && D.glucose ? 1 : 0;
    x.potassium = H.lowPotassium && D.potassiumSensitive ? 1 : 0;
    x.liver = herb.liver && D.liver ? 1 : 0;
    x.immune = H.immuneStim && D.immunosuppressant ? 1 : 0;
    x.thyroid = H.thyroid && D.thyroid ? 1 : 0;
    const anyMech = x.induce || x.inhibit || x.bleeding || x.serotonin || x.sedation || x.glucose || x.potassium || x.liver || x.immune || x.thyroid;
    x.nti = D.nti && anyMech ? 1 : 0;           // narrow margin only matters if there is a mechanism
    x.documented = DOCUMENTED[herb.id + "|" + drug.id] && DOCUMENTED[herb.id + "|" + drug.id][0] !== "theoretical" ? 1 : 0;
    x.lowDose = opts && opts.lowDose && anyMech ? 1 : 0;
    x.shortUse = opts && opts.shortUse && anyMech ? 1 : 0;
    return { x, anyMech: !!anyMech };
  }

  function checkPair(herb, drug, opts) {
    const { x, anyMech } = features(herb, drug, opts);
    const contributions = Object.keys(IX_MODEL.w).filter((k) => x[k]).map((k) => ({ id: k, label: IX_MODEL.labels[k], value: +(IX_MODEL.w[k] * x[k]).toFixed(2) }));
    const logit = IX_MODEL.b0 + contributions.reduce((a, c) => a + c.value, 0);
    let p = 1 / (1 + Math.exp(-logit));
    if (!anyMech && !DOCUMENTED[herb.id + "|" + drug.id]) p = Math.min(p, 0.1);
    const doc = DOCUMENTED[herb.id + "|" + drug.id];
    // Hybrid rule: a curated, documented "Avoid" interaction is never scored below High,
    // whatever the statistical model says (the rule wins over the model).
    const ruleOverride = !!(doc && doc[0] === "documented" && /^Avoid/.test(doc[2]) && p < 0.6);
    if (ruleOverride) p = 0.6;
    const level = p >= 0.6 ? "High" : p >= 0.3 ? "Moderate" : "Low";
    const pharmacistFlag = !!drug.f.nti && anyMech;       // safety gate: narrow-margin drugs always go to a pharmacist
    return {
      herb: herb.common, drug: drug.name, probability: p, level,
      source: doc ? `Evidence: ${doc[0]}` : anyMech ? "Predicted from mechanisms (not yet reported)" : "No known mechanism found",
      effect: doc ? doc[1] : anyMech ? contributions.filter((c) => c.value > 0).map((c) => c.label).join("; ") : "No interaction expected from current data",
      advice: doc ? doc[2] : level === "High" ? "Pharmacist review before use" : level === "Moderate" ? "Use with caution and monitor" : "Record the herb in the medicines list",
      pharmacistFlag, ruleOverride, contributions,
    };
  }

  /** Check every herb against every medicine and sort by risk. */
  function checkAll(herbIds, drugIds, opts) {
    const out = [];
    herbIds.forEach((h) => drugIds.forEach((d) => {
      const herb = HERBS.find((x) => x.id === h), drug = DRUGS.find((x) => x.id === d);
      if (herb && drug) out.push(checkPair(herb, drug, opts));
    }));
    return out.sort((a, b) => b.probability - a.probability);
  }

  /* ---------- open-dataset query builders (used live in the browser) ---------- */
  function wikidataLotusQuery(latin) {
    const safe = String(latin).replace(/[^A-Za-z .-]/g, "");
    return `SELECT ?compound ?compoundLabel ?pubchem WHERE {
  ?taxon wdt:P225 "${safe}" .
  ?compound wdt:P703 ?taxon .
  OPTIONAL { ?compound wdt:P662 ?pubchem . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} LIMIT 30`;
  }
  const urls = {
    wikidata: (latin) => "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(wikidataLotusQuery(latin)),
    pubchem: (name) => `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/property/MolecularFormula,MolecularWeight,XLogP,IUPACName/JSON`,
    pubchemPage: (name) => `https://pubchem.ncbi.nlm.nih.gov/#query=${encodeURIComponent(name)}`,
    lotus: (latin) => `https://lotus.naturalproducts.net/search/simple/${encodeURIComponent(latin)}`,
    imppat: () => "https://cb.imsc.res.in/imppat/",
    herb2: () => "http://herb.ac.cn/",
    livertox: (name) => `https://www.ncbi.nlm.nih.gov/books/NBK547852/?term=${encodeURIComponent(name)}`,
    trials: (name) => `https://clinicaltrials.gov/search?intr=${encodeURIComponent(name)}`,
    pubmed: (herb, drug) => `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(herb + " AND " + (drug || "interaction"))}`,
    yellowcard: () => "https://yellowcard.mhra.gov.uk/",
  };

  const api = { HERBS, DRUGS, DOCUMENTED, resolveHerb, checkPair, checkAll, features, IX_MODEL, wikidataLotusQuery, urls, lev };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.HLModel = api;
})(typeof window !== "undefined" ? window : globalThis);
