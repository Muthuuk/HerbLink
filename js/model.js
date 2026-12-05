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

    /* ---------- supplements (v1.1.0) ----------
     * Vitamins, minerals and other supplements, added after feedback from a nutritional
     * therapist that "the tool doesn't consider supplements in full range".
     * They share the herb record shape so the name finder, interaction checker and leaflet
     * work on them unchanged. Extra fields:
     *   type     - "supplement" (herbs are "herb")
     *   group    - Vitamins / Minerals / Oils and fats / Other (used for grouping on screen)
     *   latin    - null: not a plant, so it is left out of the LOTUS / Wikidata query
     *   pubchem  - name used for the PubChem link instead
     *   contains - nutrients in the product, used to spot "doubling up" across products
     *   status   - "draft" until a pharmacist has reviewed the entry
     * New mechanism flags: binds (sticks to some medicines in the gut), vitaminK,
     * raisesPotassium, statinLike, raisesCalcium, labInterference (upsets blood tests).
     */
    { id: "vitd", type: "supplement", group: "Vitamins", common: "Vitamin D", latin: null, pubchem: "cholecalciferol",
      aliases: ["vit d", "vitamin d3", "colecalciferol", "cholecalciferol", "sunshine vitamin"], constituents: ["colecalciferol"],
      flags: { raisesCalcium: true }, liver: false, contains: ["vitaminD"], status: "draft",
      uses: "Bone and muscle health, especially in autumn and winter", note: "High doses over a long time can raise calcium levels, which matters with thiazide water tablets." },
    { id: "vitk", type: "supplement", group: "Vitamins", common: "Vitamin K", latin: null, pubchem: "phytonadione",
      aliases: ["vit k", "phytomenadione", "vitamin k1", "vitamin k2", "menaquinone"], constituents: ["phytomenadione"],
      flags: { vitaminK: true }, liver: false, contains: ["vitaminK"], status: "draft",
      uses: "Bone health, blood clotting", note: "Works against warfarin. People on warfarin should keep their vitamin K intake steady and tell their anticoagulant clinic about any change." },
    { id: "vite", type: "supplement", group: "Vitamins", common: "Vitamin E (high dose)", latin: null, pubchem: "alpha-tocopherol",
      aliases: ["vitamin e", "vit e", "tocopherol", "alpha tocopherol"], constituents: ["alpha-tocopherol"],
      flags: { bleeding: true }, liver: false, contains: ["vitaminE"], status: "draft",
      uses: "Antioxidant, skin", note: "High doses may add to bleeding risk with blood thinners." },
    { id: "vita", type: "supplement", group: "Vitamins", common: "Vitamin A (high dose)", latin: null, pubchem: "retinol",
      aliases: ["vitamin a", "vit a", "retinol", "retinyl palmitate"], constituents: ["retinol"],
      flags: {}, liver: true, contains: ["vitaminA"], status: "draft",
      uses: "Eyesight, skin", note: "Too much over a long time can harm the liver and bones. High doses must be avoided in pregnancy because they can harm the baby." },
    { id: "b12", type: "supplement", group: "Vitamins", common: "Vitamin B12", latin: null, pubchem: "cyanocobalamin",
      aliases: ["vit b12", "cobalamin", "cyanocobalamin", "methylcobalamin"], constituents: ["cyanocobalamin"],
      flags: {}, liver: false, contains: ["vitaminB12"], status: "draft",
      uses: "Energy and nerves; often low in vegans and older adults", note: "Few important interactions. Metformin and some stomach medicines can lower B12 over time, so a GP may check the level." },
    { id: "biotin", type: "supplement", group: "Vitamins", common: "Biotin (high dose)", latin: null, pubchem: "biotin",
      aliases: ["biotin", "vitamin b7", "vitamin h", "hair skin and nails"], constituents: ["biotin"],
      flags: { labInterference: true }, liver: false, contains: ["biotin"], status: "draft",
      uses: "Hair, skin and nails", note: "High doses can make some blood test results wrong, including thyroid tests and the troponin test used to check for a heart attack. Tell whoever takes your blood." },
    { id: "multi", type: "supplement", group: "Vitamins", common: "Multivitamin and minerals", latin: null, pubchem: null,
      aliases: ["multivitamin", "multi vitamin", "multivitamins", "a to z", "one a day"], constituents: [],
      flags: { vitaminK: true, binds: true }, liver: false, contains: ["vitaminA", "vitaminD", "vitaminK", "iron", "zinc", "calcium"], status: "draft",
      uses: "General top-up of vitamins and minerals", note: "Many contain vitamin K (matters with warfarin) and minerals that can stop some medicines being absorbed. Check the label." },
    { id: "calcium", type: "supplement", group: "Minerals", common: "Calcium", latin: null, pubchem: "calcium carbonate",
      aliases: ["calcium carbonate", "calcium citrate", "chalk tablets", "calcium and vitamin d"], constituents: ["calcium carbonate"],
      flags: { binds: true, raisesCalcium: true }, liver: false, contains: ["calcium"], status: "draft",
      uses: "Bone health, often with vitamin D", note: "Can stick to some medicines in the gut, so less of the medicine is absorbed. Taking them at different times usually solves this." },
    { id: "iron", type: "supplement", group: "Minerals", common: "Iron", latin: null, pubchem: "ferrous sulfate",
      aliases: ["ferrous sulphate", "ferrous sulfate", "ferrous fumarate", "ferrous gluconate", "iron tablets"], constituents: ["ferrous sulfate"],
      flags: { binds: true }, liver: false, contains: ["iron"], status: "draft",
      uses: "Low iron, tiredness, heavy periods", note: "Can stop some medicines being absorbed; take at a different time. Keep out of reach of children: an iron overdose is dangerous for them." },
    { id: "magnesium", type: "supplement", group: "Minerals", common: "Magnesium", latin: null, pubchem: "magnesium citrate",
      aliases: ["magnesium citrate", "magnesium glycinate", "magnesium oxide"], constituents: ["magnesium citrate"],
      flags: { binds: true }, liver: false, contains: ["magnesium"], status: "draft",
      uses: "Cramps, sleep, tiredness", note: "Can stop some medicines being absorbed; take at a different time." },
    { id: "zinc", type: "supplement", group: "Minerals", common: "Zinc", latin: null, pubchem: "zinc gluconate",
      aliases: ["zinc gluconate", "zinc picolinate"], constituents: ["zinc gluconate"],
      flags: { binds: true }, liver: false, contains: ["zinc"], status: "draft",
      uses: "Colds, skin, immune support", note: "Can stop some antibiotics being absorbed; take at a different time." },
    { id: "potassium", type: "supplement", group: "Minerals", common: "Potassium", latin: null, pubchem: "potassium chloride",
      aliases: ["potassium chloride", "potassium citrate", "lo salt", "low salt substitute"], constituents: ["potassium chloride"],
      flags: { raisesPotassium: true }, liver: false, contains: ["potassium"], status: "draft",
      uses: "Cramps, 'low salt' cooking", note: "Potassium supplements and potassium-based salt substitutes can push potassium dangerously high with some blood pressure and heart medicines." },
    { id: "fishoil", type: "supplement", group: "Oils and fats", common: "Fish oil (omega-3)", latin: null, pubchem: "eicosapentaenoic acid",
      aliases: ["fish oil", "omega 3", "omega-3", "omega three", "epa", "dha", "krill oil"], constituents: ["eicosapentaenoic acid", "docosahexaenoic acid"],
      flags: { bleeding: true }, liver: false, contains: ["omega3"], status: "draft",
      uses: "Heart health, joints", note: "High doses may add slightly to bleeding risk with blood thinners." },
    { id: "codliver", type: "supplement", group: "Oils and fats", common: "Cod liver oil", latin: null, pubchem: "eicosapentaenoic acid",
      aliases: ["cod liver", "cod-liver oil"], constituents: ["eicosapentaenoic acid", "retinol"],
      flags: { bleeding: true }, liver: false, contains: ["vitaminA", "vitaminD", "omega3"], status: "draft",
      uses: "Joints, heart health, vitamin D", note: "Contains vitamins A and D as well as omega-3, so it is easy to double up with a multivitamin. Not advised in pregnancy because of the vitamin A." },
    { id: "redyeast", type: "supplement", group: "Other", common: "Red yeast rice", latin: null, pubchem: "lovastatin",
      aliases: ["red yeast", "monascus", "hong qu"], constituents: ["monacolin K"],
      flags: { statinLike: true }, liver: true, contains: [], status: "draft",
      uses: "Lowering cholesterol 'naturally'", note: "Naturally contains monacolin K, the same chemical as the statin medicine lovastatin. Taking it with a statin doubles up and raises the risk of muscle damage. Liver injury has been reported." },
    { id: "coq10", type: "supplement", group: "Other", common: "Coenzyme Q10", latin: null, pubchem: "ubidecarenone",
      aliases: ["coq10", "co q10", "ubiquinone", "ubiquinol", "co-enzyme q10"], constituents: ["ubidecarenone"],
      flags: {}, liver: false, contains: [], status: "draft",
      uses: "Energy; sometimes taken for muscle aches on statins", note: "Reports suggest it may lower the effect of warfarin." },
    { id: "melatonin", type: "supplement", group: "Other", common: "Melatonin", latin: null, pubchem: "melatonin",
      aliases: ["melatonin", "sleep hormone"], constituents: ["melatonin"],
      flags: { sedative: true }, liver: false, contains: [], status: "draft",
      uses: "Sleep, jet lag", note: "Prescription-only in the UK, but often bought online from abroad. Adds to drowsiness with sleeping tablets and alcohol." },
    { id: "fivehtp", type: "supplement", group: "Other", common: "5-HTP", latin: null, pubchem: "5-hydroxytryptophan",
      aliases: ["5htp", "5 htp", "5-hydroxytryptophan", "griffonia"], constituents: ["5-hydroxytryptophan"],
      flags: { serotonergic: true }, liver: false, contains: [], status: "draft",
      uses: "Mood, sleep", note: "Raises serotonin. With antidepressants it can cause serotonin syndrome (agitation, fever, shaking)." },
    { id: "glucosamine", type: "supplement", group: "Other", common: "Glucosamine", latin: null, pubchem: "glucosamine",
      aliases: ["glucosamine sulphate", "glucosamine sulfate", "glucosamine and chondroitin"], constituents: ["glucosamine"],
      flags: {}, liver: false, contains: [], status: "draft",
      uses: "Joint pain", note: "Raised INR (thinner blood) has been reported in people taking warfarin." },
    { id: "probiotics", type: "supplement", group: "Other", common: "Probiotics", latin: null, pubchem: null,
      aliases: ["probiotic", "live bacteria", "lactobacillus", "bifidobacterium"], constituents: [],
      flags: {}, liver: false, contains: [], status: "draft",
      uses: "Digestion, after antibiotics", note: "Generally safe for most people. People with a very weak immune system (for example after a transplant or during chemotherapy) should ask their specialist first." },
  ];
  // Every record gets a type, so screens can tell herbs from supplements.
  HERBS.forEach((x) => { if (!x.type) x.type = "herb"; });

  const DRUGS = [
    { id: "warfarin", name: "Warfarin", f: { cyp: true, nti: true, bleeding: true, vitKSensitive: true } },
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
    { id: "simvastatin", name: "Simvastatin", f: { cyp: true, statin: true } },
    { id: "amlodipine", name: "Amlodipine", f: { cyp: true } },
    { id: "metformin", name: "Metformin", f: { glucose: true } },
    { id: "gliclazide", name: "Gliclazide", f: { glucose: true } },
    { id: "insulin", name: "Insulin", f: { glucose: true } },
    { id: "levothyroxine", name: "Levothyroxine", f: { thyroid: true, absorptionSensitive: true } },
    { id: "diazepam", name: "Diazepam", f: { cyp: true, sedative: true } },
    { id: "zopiclone", name: "Zopiclone", f: { cyp: true, sedative: true } },
    { id: "furosemide", name: "Furosemide", f: { potassiumSensitive: true } },
    { id: "methotrexate", name: "Methotrexate", f: { liver: true, immunosuppressant: true } },
    { id: "paracetamol", name: "Paracetamol (regular use)", f: { liver: true } },
    { id: "pi", name: "HIV protease inhibitor (e.g. darunavir)", f: { cyp: true, pgp: true, nti: true } },
    { id: "codeine", name: "Codeine", f: { cyp2d6: true, sedative: true } },
    { id: "tamoxifen", name: "Tamoxifen", f: { cyp2d6: true, cyp: true } },
    { id: "alcohol", name: "Alcohol", f: { sedative: true, liver: true } },
    // Added in v1.1.0 for the supplements module.
    { id: "ciprofloxacin", name: "Ciprofloxacin (antibiotic)", f: { absorptionSensitive: true } },
    { id: "doxycycline", name: "Doxycycline (antibiotic)", f: { absorptionSensitive: true } },
    { id: "alendronic", name: "Alendronic acid (bone medicine)", f: { absorptionSensitive: true } },
    { id: "ramipril", name: "Ramipril", f: { raisesPotassium: true } },
    { id: "losartan", name: "Losartan", f: { raisesPotassium: true } },
    { id: "spironolactone", name: "Spironolactone", f: { raisesPotassium: true } },
    { id: "bendroflumethiazide", name: "Bendroflumethiazide (water tablet)", f: { raisesCalcium: true, potassiumSensitive: true } },
    { id: "atorvastatin", name: "Atorvastatin", f: { cyp: true, statin: true } },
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
    // Supplements (v1.1.0, draft pending pharmacist review)
    "vitk|warfarin": ["documented", "Vitamin K works against warfarin (INR falls); clot risk", "Avoid changing how much you take; keep it steady and tell your anticoagulant clinic"],
    "multi|warfarin": ["documented", "Vitamin K in many multivitamins can lower warfarin's effect", "Avoid switching products; keep it steady and tell your anticoagulant clinic"],
    "potassium|ramipril": ["documented", "Potassium can build up to dangerous levels (affects heart rhythm)", "Avoid unless a doctor prescribed it; potassium blood tests are needed"],
    "potassium|losartan": ["documented", "Potassium can build up to dangerous levels (affects heart rhythm)", "Avoid unless a doctor prescribed it; potassium blood tests are needed"],
    "potassium|spironolactone": ["documented", "Potassium can build up to dangerous levels (affects heart rhythm)", "Avoid unless a doctor prescribed it; potassium blood tests are needed"],
    "redyeast|simvastatin": ["documented", "Doubles up on the statin effect; higher risk of muscle damage", "Avoid taking both"],
    "redyeast|atorvastatin": ["documented", "Doubles up on the statin effect; higher risk of muscle damage", "Avoid taking both"],
    "fivehtp|sertraline": ["documented", "Serotonin syndrome risk (product warnings)", "Avoid"],
    "fivehtp|fluoxetine": ["documented", "Serotonin syndrome risk (product warnings)", "Avoid"],
    "fishoil|warfarin": ["case reports", "Possible extra bleeding at high doses", "Monitor INR and tell your anticoagulant clinic"],
    "codliver|warfarin": ["case reports", "Possible extra bleeding at high doses", "Monitor INR and tell your anticoagulant clinic"],
    "vite|warfarin": ["case reports", "Extra bleeding risk at high doses", "Monitor INR; high doses are best avoided"],
    "coq10|warfarin": ["case reports", "Lower warfarin effect reported", "Monitor INR"],
    "glucosamine|warfarin": ["case reports", "Higher INR / bleeding reported", "Monitor INR"],
    "melatonin|zopiclone": ["theoretical", "More drowsiness", "Avoid combining"],
    "melatonin|diazepam": ["theoretical", "More drowsiness", "Avoid combining"],
    "melatonin|alcohol": ["theoretical", "More drowsiness", "Avoid combining"],
    "vitd|bendroflumethiazide": ["case reports", "Calcium level can rise too high", "Ask your pharmacist; a calcium blood test may be needed if taken long term"],
    "liquorice|bendroflumethiazide": ["documented", "Extra potassium loss", "Avoid regular use; check potassium"],
    "calcium|bendroflumethiazide": ["case reports", "Calcium level can rise too high", "Ask your pharmacist; a calcium blood test may be needed if taken long term"],
  };
  // Absorption ("space them apart") pairs: minerals that stick to these medicines in the gut.
  // Generated from one list so the wording stays the same everywhere.
  [["levothyroxine", "thyroid medicine"], ["ciprofloxacin", "antibiotic"], ["doxycycline", "antibiotic"], ["alendronic", "bone medicine"]]
    .forEach(([drug, what]) => ["calcium", "iron", "magnesium", "zinc", "multi"].forEach((sup) => {
      if (sup === "zinc" && (drug === "levothyroxine" || drug === "alendronic")) return; // not in the curated list
      DOCUMENTED[sup + "|" + drug] = ["documented", `Less ${what} is absorbed, so it may work less well`, "Space them apart (see 'When to take them')"];
    }));

  const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' -]/g, " ").replace(/\s+/g, " ").trim();

  /** Edit distance, used so small spelling mistakes still find the herb ("gingko" -> "ginkgo"). */
  function lev(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }

  /** Name resolver: common, Latin, Indian, Chinese and misspelt names -> herb or supplement record. */
  function resolveHerb(query) {
    const q = norm(query);
    if (!q) return null;
    let best = null, bestScore = Infinity;
    HERBS.forEach((hb) => {
      const names = [hb.common, hb.latin, ...hb.aliases].filter(Boolean).map(norm); // supplements have no Latin name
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
         glucose: 0.60, potassium: 0.85, liver: 0.65, immune: 0.50, thyroid: 0.50, documented: 0.70, lowDose: -0.45, shortUse: -0.30,
         // supplement mechanisms (v1.1.0); illustrative like the others
         absorb: 0.50, vitK: 1.00, potassiumUp: 1.00, statinDouble: 1.00, calciumUp: 0.60 },
    labels: {
      induce: "Herb speeds up clearance (CYP3A4 / P-gp)", substrate: "Drug is cleared by CYP3A4 / P-gp", inhibit: "Herb blocks the enzyme that clears the drug",
      nti: "Narrow therapeutic index drug", bleeding: "Both affect bleeding", serotonin: "Both raise serotonin", sedation: "Both cause drowsiness",
      glucose: "Both lower blood sugar", potassium: "Herb lowers potassium; drug is potassium-sensitive", liver: "Both can strain the liver",
      immune: "Herb may stimulate the immune system", thyroid: "Herb affects thyroid hormone", documented: "Documented clinical reports",
      lowDose: "Low daily dose", shortUse: "Short planned use (under 2 weeks)",
      absorb: "Mineral sticks to the medicine in the gut (less absorbed)", vitK: "Vitamin K works against warfarin",
      potassiumUp: "Both raise potassium", statinDouble: "Contains a statin-like chemical", calciumUp: "Both can raise calcium",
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
    // supplement mechanisms
    x.absorb = H.binds && D.absorptionSensitive ? 1 : 0;
    x.vitK = H.vitaminK && D.vitKSensitive ? 1 : 0;
    x.potassiumUp = H.raisesPotassium && D.raisesPotassium ? 1 : 0;
    x.statinDouble = H.statinLike && D.statin ? 1 : 0;
    x.calciumUp = H.raisesCalcium && D.raisesCalcium ? 1 : 0;
    const anyMech = x.induce || x.inhibit || x.bleeding || x.serotonin || x.sedation || x.glucose || x.potassium || x.liver || x.immune || x.thyroid ||
      x.absorb || x.vitK || x.potassiumUp || x.statinDouble || x.calciumUp;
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
      // Absorption clashes are usually solved by timing, so the screen shows "Space them apart".
      spaceApart: !!x.absorb,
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


  /* ---------- symptom advisor ----------
   * Suggests herbs for common, minor, self-limiting complaints, with an honest evidence grade:
   *   "Moderate"      - several trials or a systematic review show a modest benefit
   *   "Limited"       - small or mixed studies; benefit uncertain
   *   "Not supported" - good-quality trials found no benefit (shown so people know)
   * Red flags always come first, and suggestions are never made for pregnancy,
   * breastfeeding or under-18s. Every suggestion is checked against the person's medicines.
   */
  const NCCIH = (slug) => `https://www.nccih.nih.gov/health/${slug}`;
  const GENERAL_RED_FLAGS = [
    { id: "chest", text: "Chest pain, or new breathlessness" },
    { id: "blood", text: "Blood in vomit, stools or urine" },
    { id: "weight", text: "Weight loss you cannot explain" },
    { id: "fever", text: "Fever for more than 3 days, or feeling very unwell" },
    { id: "harm", text: "Thoughts of harming yourself or ending your life", crisis: true },
    { id: "long", text: "Symptoms lasting more than 4 weeks, or getting worse" },
    { id: "severe", text: "Severe pain" },
  ];
  const SYMPTOMS = [
    { id: "nausea", label: "Feeling sick (nausea)", flags: ["Cannot keep fluids down for 24 hours", "Vomiting blood"],
      options: [{ herb: "ginger", grade: "Moderate", says: "Trials show ginger can ease nausea, for example travel or after-surgery sickness.", form: "Ginger tea or capsules for a few days" }] },
    { id: "cold", label: "Common cold", flags: ["High fever or difficulty breathing"],
      options: [{ herb: "echinacea", grade: "Limited", says: "Reviews suggest at most a small benefit; results are mixed.", form: "Started at the first sign of a cold, for up to 10 days" }] },
    { id: "sleep", label: "Trouble sleeping", flags: ["Loud snoring with pauses in breathing"],
      options: [{ herb: "valerian", grade: "Limited", says: "Studies are small and inconsistent; some people report better sleep.", form: "Tablets or tea before bed for up to 4 weeks" },
                { herb: "chamomile", grade: "Limited", says: "Small studies only; mild calming effect.", form: "Tea in the evening" }] },
    { id: "stress", label: "Feeling stressed or mildly anxious", flags: ["Panic attacks or anxiety stopping daily life"],
      options: [{ herb: "ashwagandha", grade: "Limited", says: "Several small trials report less stress; long-term safety is unclear.", form: "Capsules for up to 8 weeks" },
                { herb: "kava", grade: "Not supported", says: "May ease anxiety, but serious liver injury has been reported and sale is restricted in the UK.", form: "Not recommended" }] },
    { id: "mood", label: "Mild low mood", flags: ["Low mood most days for over 2 weeks", "Thoughts of self-harm"],
      options: [{ herb: "sjw", grade: "Moderate", says: "Reviews show benefit in mild to moderate depression, but it interacts with many medicines, including the contraceptive pill. See your GP first.", form: "Only after talking to your GP or pharmacist" }] },
    { id: "joints", label: "Aching joints (wear and tear)", flags: ["A hot, red, swollen joint", "Joint pain with fever"],
      options: [{ herb: "turmeric", grade: "Limited", says: "Some trials report a modest reduction in knee pain; quality varies.", form: "Curcumin capsules for 8 to 12 weeks" }] },
    { id: "digestion", label: "Indigestion or bloating", flags: ["Difficulty swallowing", "Persistent vomiting"],
      options: [{ herb: "ginger", grade: "Limited", says: "Small studies suggest it may help stomach emptying and bloating.", form: "Ginger tea after meals" },
                { herb: "chamomile", grade: "Limited", says: "Traditionally used; little trial evidence.", form: "Tea after meals" }] },
    { id: "menopause", label: "Menopause hot flushes", flags: ["Bleeding after the menopause"],
      options: [{ herb: "blackcohosh", grade: "Limited", says: "Evidence is mixed and products vary; rare liver injury has been reported.", form: "Tablets for up to 6 months; stop if signs of liver problems" }] },
    { id: "memory", label: "Poor memory or concentration", flags: ["Sudden confusion", "Memory loss affecting daily life"],
      options: [{ herb: "bacopa", grade: "Limited", says: "Small trials suggest a slight benefit to memory in healthy adults.", form: "Capsules for at least 12 weeks" },
                { herb: "ginkgo", grade: "Not supported", says: "A large trial found ginkgo did not prevent memory decline.", form: "Not recommended for this" }] },
    { id: "migraine", label: "Migraine (prevention)", flags: ["Sudden, severe 'worst ever' headache", "Headache with weakness or confusion"],
      options: [{ herb: "feverfew", grade: "Limited", says: "Trials are small and mixed; some show fewer migraines.", form: "Daily for 3 to 4 months" }] },
    { id: "prostate", label: "Passing urine often (men)", flags: ["Blood in urine", "Pain or unable to pass urine"],
      options: [{ herb: "sawpalmetto", grade: "Not supported", says: "Large trials found it worked no better than a dummy tablet. A GP check is advised.", form: "Not recommended" }] },
  ];
  const NCCIH_SLUG = { ginger: "ginger", echinacea: "echinacea", valerian: "valerian", chamomile: "chamomile", ashwagandha: "ashwagandha",
    kava: "kava", sjw: "st-johns-wort", turmeric: "turmeric", blackcohosh: "black-cohosh", ginkgo: "ginkgo", feverfew: "feverfew", sawpalmetto: "saw-palmetto" };

  /**
   * suggest({ symptoms:[ids], redFlags:[ids], symptomFlags:[text], pregnant, under18, liverDisease, surgerySoon, drugs:[ids] })
   * Returns { stop, crisis, reasons, groups:[{symptom, items:[{herb, grade, says, form, ok, why[], link}]}] }
   */
  function suggest(inp) {
    const reasons = [];
    const gf = GENERAL_RED_FLAGS.filter((f) => (inp.redFlags || []).includes(f.id));
    gf.forEach((f) => reasons.push(f.text));
    (inp.symptomFlags || []).forEach((t) => reasons.push(t));
    if (reasons.length) return { stop: true, crisis: gf.some((f) => f.crisis) || (inp.symptomFlags || []).some((t) => /self-harm/i.test(t)), reasons, groups: [] };
    if (inp.pregnant || inp.under18) {
      return { stop: true, crisis: false, groups: [],
        reasons: [inp.pregnant ? "Pregnant or breastfeeding: many herbs have not been tested for safety. Please ask your midwife, GP or pharmacist first." : "Under 18: herbal products are not suggested for children and young people. Please ask a pharmacist or GP."] };
    }
    const groups = (inp.symptoms || []).map((sid) => {
      const sym = SYMPTOMS.find((s) => s.id === sid);
      if (!sym) return null;
      const items = sym.options.map((o) => {
        const hb = HERBS.find((h) => h.id === o.herb);
        const why = [];
        if (o.grade === "Not supported") why.push("Research does not support using it for this");
        if (inp.liverDisease && hb.liver) why.push("Liver injury has been reported and you have liver disease");
        if (inp.surgerySoon && hb.flags.bleeding) why.push("May increase bleeding: stop at least 2 weeks before surgery");
        const ix = checkAll([hb.id], inp.drugs || []).filter((r) => r.level !== "Low");
        ix.forEach((r) => why.push(`${r.level} interaction with ${r.drug}: ${r.effect}`));
        const blocking = why.some((w) => !w.startsWith("Moderate interaction"));
        return { herb: hb.common, latin: hb.latin, id: hb.id, grade: o.grade, says: o.says, form: o.form,
          ok: !blocking && o.grade !== "Not supported", caution: ix.some((r) => r.level === "Moderate"), why, link: NCCIH_SLUG[hb.id] ? NCCIH(NCCIH_SLUG[hb.id]) : "https://www.nccih.nih.gov/health/herbsataglance" };
      });
      const order = { Moderate: 0, Limited: 1, "Not supported": 2 };
      items.sort((a, b) => (b.ok - a.ok) || (order[a.grade] - order[b.grade]));
      return { symptom: sym.label, items };
    }).filter(Boolean);
    return { stop: false, crisis: false, reasons: [], groups };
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

  const api = { SYMPTOMS, GENERAL_RED_FLAGS, suggest, HERBS, DRUGS, DOCUMENTED, resolveHerb, checkPair, checkAll, features, IX_MODEL, wikidataLotusQuery, urls, lev };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.HLModel = api;
})(typeof window !== "undefined" ? window : globalThis);
