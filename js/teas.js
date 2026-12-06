/* teas.js - HerbLink herbal tea finder.
 * The user types a problem in their own words (for example "constipation" or "bunged up") or a tea name.
 * The agent finds the matching problem, shows the warning signs that mean "see a doctor instead",
 * then lists popular herbal teas with an honest evidence score, how to make them, who should avoid them,
 * any clash with the person's medicines, and links to compare prices at UK shops.
 *
 * Evidence score (1 to 5), written so a member of the public can follow it:
 *   5 Strong      - regulators accept it as a well-established use, backed by good trials
 *   4 Good        - several trials or a review show it helps
 *   3 Some        - a few small trials show benefit, or the good evidence is for capsules or extracts rather than tea
 *   2 Traditional - long traditional use recognised in EU herbal monographs (EMA), but few trials
 *   1 Weak        - little or no good evidence that it helps
 * Scores are a teaching summary for the ABH 2027 prototype and must be reviewed by a pharmacist before real use.
 * HerbLink names no shops or brands (as in the Supplements module): each tea gets one neutral price-comparison search.
 */
(function (global) {
  "use strict";
  const M = global.HLModel || (typeof require !== "undefined" ? require("./model.js") : null);

  const SCORE_LABEL = { 5: "Strong", 4: "Good", 3: "Some", 2: "Traditional", 1: "Weak" };
  const NCCIH = (slug) => `https://www.nccih.nih.gov/health/${slug}`;
  const AT_A_GLANCE = "https://www.nccih.nih.gov/health/herbsataglance";

  // Problems people type, with the everyday words they use and the signs that mean "see a doctor, not a tea".
  const PROBLEMS = [
    { id: "constipation", label: "Constipation",
      words: ["constipation", "constipated", "bunged up", "cant poo", "can't poo", "hard stools", "not going to the toilet", "blocked up", "bowels not moving", "laxative"],
      flags: ["Blood in your poo, or black poo", "A change in bowel habit lasting more than 3 weeks (especially if over 50)", "Weight loss you cannot explain",
        "Severe tummy pain or swelling, being sick, or not passing wind", "Constipation that started with a new medicine (ask your pharmacist)"],
      tip: "Drink plenty of water, eat more fibre (fruit, vegetables, oats, wholegrains) and keep active. These help most people more than any tea." },
    { id: "bloating", label: "Bloating, wind or indigestion",
      words: ["bloating", "bloated", "wind", "gas", "flatulence", "indigestion", "dyspepsia", "full after eating", "upset stomach", "tummy upset", "burping"],
      flags: ["Difficulty swallowing", "Being sick again and again", "Weight loss you cannot explain", "Indigestion lasting more than 3 weeks (especially if over 55)", "Black or bloody poo"],
      tip: "Eat smaller meals slowly. Peppermint can make heartburn worse, so choose another tea if you have reflux." },
    { id: "ibs", label: "IBS or tummy cramps",
      words: ["ibs", "irritable bowel", "tummy cramps", "stomach cramps", "spasms", "colic", "gut spasm", "abdominal cramps"],
      flags: ["Blood in your poo", "Weight loss you cannot explain", "Symptoms waking you at night", "New symptoms after age 50", "Fever with tummy pain"],
      tip: "Peppermint oil capsules have better evidence for IBS than peppermint tea. Ask a pharmacist." },
    { id: "nausea", label: "Feeling sick (nausea)",
      words: ["nausea", "feeling sick", "sick", "queasy", "travel sickness", "motion sickness", "morning sickness", "vomiting"],
      flags: ["Cannot keep fluids down for 24 hours", "Vomiting blood or something like coffee grounds", "Severe headache or stiff neck", "Signs of dehydration (very little urine, dizziness)"],
      tip: "Sip slowly and take small amounts often. In pregnancy, ask your midwife before using herbal products." },
    { id: "sleep", label: "Trouble sleeping",
      words: ["sleep", "insomnia", "cant sleep", "can't sleep", "sleeplessness", "waking at night", "restless nights", "poor sleep"],
      flags: ["Loud snoring with pauses in breathing", "Feeling very sleepy in the day, or falling asleep while driving", "Poor sleep for more than 3 months", "Low mood most days"],
      tip: "Keep regular bed times, avoid caffeine after midday and screens before bed. Calming teas can cause drowsiness the next day: do not drive if affected." },
    { id: "stress", label: "Stress or feeling anxious",
      words: ["stress", "stressed", "anxiety", "anxious", "nervous", "tense", "worry", "worried", "calm", "relax"],
      flags: ["Panic attacks, or anxiety stopping daily life", "Thoughts of harming yourself or ending your life (call 999, NHS 111 or Samaritans 116 123 now)", "Feeling this way for more than 2 weeks"],
      tip: "Talking to someone, exercise and breathing exercises help. NHS talking therapies can be booked without seeing a GP." },
    { id: "cold", label: "Common cold",
      words: ["cold", "common cold", "runny nose", "blocked nose", "sniffles", "flu", "chill", "congestion"],
      flags: ["Difficulty breathing or chest pain", "High temperature for more than 3 days", "Feeling very unwell, confused or drowsy", "A rash that does not fade when pressed"],
      tip: "Rest and drink plenty of fluids. A warm drink with honey and lemon is soothing (no honey for babies under 1)." },
    { id: "cough", label: "Cough or sore throat",
      words: ["cough", "coughing", "sore throat", "tickly throat", "throat", "chesty cough", "dry cough", "hoarse"],
      flags: ["Coughing up blood", "Cough lasting more than 3 weeks", "Difficulty breathing or swallowing", "Severe sore throat with a high temperature"],
      tip: "Honey in warm water soothes coughs (no honey for babies under 1)." },
    { id: "period", label: "Period pain",
      words: ["period pain", "period cramps", "menstrual cramps", "menstrual pain", "dysmenorrhoea", "dysmenorrhea", "painful periods", "time of the month"],
      flags: ["Pain that stops you doing daily things", "Very heavy bleeding, or bleeding between periods or after sex", "Pain that is new or getting worse", "Pain with fever or unusual discharge"],
      tip: "A hot water bottle and gentle exercise help. Ordinary painkillers (ask your pharmacist) usually work better than tea." },
    { id: "hotflush", label: "Menopause hot flushes or night sweats",
      words: ["hot flush", "hot flushes", "hot flashes", "night sweats", "menopause", "sweating", "perimenopause"],
      flags: ["Any bleeding after the menopause", "Flushes with weight loss or fever", "Symptoms affecting your daily life (HRT may help: see your GP)"],
      tip: "Layered clothing, a cool bedroom and less alcohol and caffeine can help." },
    { id: "bp", label: "Blood pressure (on the high side)",
      words: ["blood pressure", "high blood pressure", "hypertension", "bp"],
      flags: ["Very high reading (180/120 or more), especially with headache, chest pain or blurred vision: call 999", "Never stop or change blood pressure medicines without your GP"],
      tip: "Tea does not replace blood pressure medicines. Less salt, more activity and a healthy weight help most." },
    { id: "weight", label: "Weight loss",
      words: ["weight loss", "lose weight", "slimming", "diet", "fat burning", "metabolism", "weight"],
      flags: ["Weight loss you did not try for", "Very fast weight loss"],
      tip: "No tea causes worthwhile weight loss. Some slimming teas contain laxatives such as senna, which can be harmful if used often." },
    { id: "detox", label: "Detox",
      words: ["detox", "cleanse", "flush out toxins", "liver cleanse", "toxins"], flags: [],
      tip: "Your liver and kidneys clear waste on their own. There is no good evidence that detox teas help, and many contain senna, a strong laxative.",
      noTeas: true },
  ];

  // Teas. "uses" links a tea to problems with its evidence score and a plain-English summary.
  // "avoid" lists groups who should not use it; "meds" maps HerbLink medicine ids to a clash note
  // (block: true means "do not use with this medicine" rather than "check with your pharmacist").
  const TEAS = [
    { id: "senna", name: "Senna tea", latin: "Senna alexandrina", find: "Health shops and online", nccih: AT_A_GLANCE,
      uses: [{ p: "constipation", score: 5, says: "Regulators in the UK and EU accept senna for short-term relief of occasional constipation. It works by stimulating the bowel and usually acts in 8 to 12 hours." }],
      brew: "One bag in a cup of hot water at bedtime. Follow the pack dose.", maxDays: 7,
      avoid: ["Pregnancy or breastfeeding", "Children under 12", "Bowel blockage, Crohn's disease or ulcerative colitis", "Tummy pain you cannot explain"],
      side: "Tummy cramps and loose stools. Long use can lower potassium and make the bowel lazy.",
      meds: { digoxin: { block: true, note: "Senna can lower potassium, which makes digoxin more dangerous" }, furosemide: { note: "Together they can lower potassium further" } } },
    { id: "dandelion", name: "Dandelion root tea", latin: "Taraxacum officinale", find: "Health shops, some supermarkets", nccih: AT_A_GLANCE,
      uses: [{ p: "bloating", score: 2, says: "Recognised in EU herbal monographs for mild indigestion and feeling full, based on traditional use." },
             { p: "constipation", score: 1, says: "Popular in 'digestive' blends and traditionally thought to be mildly laxative, but there is little good evidence." }],
      brew: "One bag, or one to two teaspoons of dried root, in hot water for 10 minutes. Up to 3 cups a day.", maxDays: 14,
      avoid: ["Gallstones or a blocked bile duct", "Allergy to daisy-family plants", "Under 12"],
      side: "Heartburn; it can make you pass more urine.",
      meds: { furosemide: { note: "Also makes you pass more urine; check with your pharmacist" }, digoxin: { note: "Changes in body salts can affect digoxin; check with your pharmacist" } } },
    { id: "ginger", name: "Ginger tea", latin: "Zingiber officinale", find: "Very common in supermarkets", nccih: NCCIH("ginger"),
      uses: [{ p: "nausea", score: 4, says: "Several trials and reviews show ginger can ease nausea, such as travel sickness and sickness after an operation." },
             { p: "period", score: 3, says: "Small trials suggest ginger eases period pain a little, started at the beginning of a period." },
             { p: "bloating", score: 2, says: "Traditionally used for indigestion and wind; few trials." }],
      brew: "One bag, or a few slices of fresh ginger, in hot water for 5 to 10 minutes. Up to 3 to 4 cups a day.", maxDays: 0,
      avoid: ["Gallstones (ask your GP first)"],
      side: "Heartburn or a mild upset stomach in some people.",
      meds: { warfarin: { note: "Large amounts may add to bleeding risk; normal tea amounts are usually fine" }, apixaban: { note: "Large amounts may add to bleeding risk" },
        rivaroxaban: { note: "Large amounts may add to bleeding risk" }, clopidogrel: { note: "Large amounts may add to bleeding risk" } } },
    { id: "peppermint", name: "Peppermint tea", latin: "Mentha x piperita", find: "Very common in supermarkets", nccih: NCCIH("peppermint-oil"),
      uses: [{ p: "ibs", score: 3, says: "Peppermint relaxes the gut muscle. Trials show peppermint oil capsules ease IBS pain; the tea is milder and less studied." },
             { p: "bloating", score: 3, says: "Recognised in EU herbal monographs for indigestion and wind, with some trial support for peppermint products." },
             { p: "nausea", score: 2, says: "Traditionally used to settle the stomach; little trial evidence for the tea." }],
      brew: "One bag in hot water for 5 to 10 minutes, after meals. Up to 3 to 4 cups a day.", maxDays: 0,
      avoid: ["Heartburn or acid reflux (it can make it worse)", "Babies and young children"],
      side: "Can bring on heartburn.", meds: {} },
    { id: "fennel", name: "Fennel tea", latin: "Foeniculum vulgare", find: "Common in supermarkets", nccih: AT_A_GLANCE,
      uses: [{ p: "bloating", score: 2, says: "Recognised in EU herbal monographs for bloating, wind and mild cramps, based on long traditional use." },
             { p: "period", score: 2, says: "Traditionally used for mild period cramps; a few small trials." },
             { p: "ibs", score: 2, says: "Traditionally used for mild gut spasms; few trials." }],
      brew: "Crush a teaspoon of seeds, or use one bag, in hot water for 10 minutes. Up to 3 cups a day.", maxDays: 14,
      avoid: ["Pregnancy or breastfeeding", "Breast or womb cancer, or other hormone-sensitive conditions", "Children under 4"],
      side: "Rare allergy, especially in people allergic to celery or carrot.",
      meds: { tamoxifen: { block: true, note: "Fennel has weak hormone-like effects; avoid with tamoxifen" }, coc: { note: "Weak hormone-like effects; check with your pharmacist" } } },
    { id: "chamomile", name: "Chamomile tea", latin: "Matricaria chamomilla", find: "Very common in supermarkets", nccih: NCCIH("chamomile"),
      uses: [{ p: "stress", score: 3, says: "Trials of chamomile extract capsules showed a modest drop in anxiety; the tea is weaker but gently calming." },
             { p: "sleep", score: 2, says: "Small studies only; many people find it relaxing at bedtime." },
             { p: "bloating", score: 2, says: "Recognised in EU herbal monographs for mild stomach upsets, based on traditional use." },
             { p: "period", score: 1, says: "Very little evidence for period pain." }],
      brew: "One bag in hot water, covered, for 5 to 10 minutes. Up to 3 to 4 cups a day.", maxDays: 0,
      avoid: ["Allergy to daisy-family plants (ragweed, chrysanthemum, marigold)"],
      side: "Allergic reactions are rare.",
      meds: { warfarin: { block: true, note: "Case reports of serious bleeding with warfarin" }, diazepam: { note: "May add to drowsiness" }, zopiclone: { note: "May add to drowsiness" } } },
    { id: "valerian", name: "Valerian tea", latin: "Valeriana officinalis", find: "Health shops and online", nccih: NCCIH("valerian"),
      uses: [{ p: "sleep", score: 3, says: "Recognised in EU herbal monographs for mild sleep problems. Trials are mixed: some people fall asleep faster, others notice no change." }],
      brew: "One bag in hot water for 10 to 15 minutes, 30 to 60 minutes before bed. It may take 2 to 4 weeks to notice an effect.", maxDays: 28,
      avoid: ["Pregnancy or breastfeeding", "Under 12", "Before driving or using machines"],
      side: "Morning drowsiness, headache or stomach upset. Rare liver reports.",
      meds: { diazepam: { block: true, note: "Adds to drowsiness" }, zopiclone: { block: true, note: "Adds to drowsiness" }, codeine: { note: "Adds to drowsiness" }, alcohol: { note: "Adds to drowsiness; avoid alcohol" } } },
    { id: "lemonbalm", name: "Lemon balm tea", latin: "Melissa officinalis", find: "Health shops, some supermarkets", nccih: AT_A_GLANCE,
      uses: [{ p: "sleep", score: 2, says: "Recognised in EU herbal monographs for mild stress and to help sleep, based on traditional use." },
             { p: "stress", score: 2, says: "Small studies suggest a calming effect; often mixed with other herbs." },
             { p: "bloating", score: 2, says: "Traditionally used for mild indigestion and wind." }],
      brew: "One to two teaspoons of dried leaf, or one bag, in hot water for 10 minutes. Up to 3 cups a day.", maxDays: 28,
      avoid: ["Pregnancy or breastfeeding", "Under 12", "Underactive thyroid (ask your GP)"],
      side: "Mild drowsiness.",
      meds: { levothyroxine: { note: "May affect thyroid hormone; check with your pharmacist" }, diazepam: { note: "May add to drowsiness" }, zopiclone: { note: "May add to drowsiness" } } },
    { id: "passionflower", name: "Passionflower tea", latin: "Passiflora incarnata", find: "Health shops and online", nccih: NCCIH("passionflower"),
      uses: [{ p: "stress", score: 2, says: "Recognised in EU herbal monographs for mild stress; a few small trials suggest it may ease anxiety." },
             { p: "sleep", score: 2, says: "Traditionally used to help sleep; one small trial showed slightly better sleep quality." }],
      brew: "One bag, or one teaspoon of dried herb, in hot water for 10 minutes, in the evening.", maxDays: 28,
      avoid: ["Pregnancy or breastfeeding", "Under 12", "Before driving or using machines"],
      side: "Drowsiness or dizziness.",
      meds: { diazepam: { block: true, note: "Adds to drowsiness" }, zopiclone: { block: true, note: "Adds to drowsiness" }, codeine: { note: "Adds to drowsiness" }, alcohol: { note: "Adds to drowsiness" } } },
    { id: "lavender", name: "Lavender tea", latin: "Lavandula angustifolia", find: "Health shops and online", nccih: NCCIH("lavender"),
      uses: [{ p: "stress", score: 2, says: "Lavender oil capsules have trial evidence for anxiety; the tea is traditional and much less studied." },
             { p: "sleep", score: 2, says: "Recognised in EU herbal monographs for mild stress and sleep, based on traditional use." }],
      brew: "One to two teaspoons of dried flowers in hot water for 10 minutes.", maxDays: 28,
      avoid: ["Pregnancy or breastfeeding", "Under 12"],
      side: "Mild stomach upset or headache.",
      meds: { diazepam: { note: "May add to drowsiness" }, zopiclone: { note: "May add to drowsiness" } } },
    { id: "thyme", name: "Thyme tea", latin: "Thymus vulgaris", find: "Health shops; or make it from kitchen thyme", nccih: AT_A_GLANCE,
      uses: [{ p: "cough", score: 2, says: "Recognised in EU herbal monographs for coughs with colds, based on traditional use; thyme mixtures have some trial support." }],
      brew: "One teaspoon of dried thyme in hot water for 10 minutes. Add honey if you like. Up to 3 cups a day.", maxDays: 7,
      avoid: ["Pregnancy or breastfeeding (medicinal amounts)", "Allergy to mint-family plants"],
      side: "Rare stomach upset or allergy.", meds: {} },
    { id: "liquorice", name: "Liquorice root tea", latin: "Glycyrrhiza glabra", find: "Common in supermarkets (often in blends)", nccih: NCCIH("licorice-root"),
      uses: [{ p: "cough", score: 2, says: "Recognised in EU herbal monographs for coughs and as a soothing drink, based on traditional use." },
             { p: "bloating", score: 2, says: "Traditionally used for indigestion; few good trials." }],
      brew: "One bag in hot water for 5 minutes. No more than 1 cup a day, for no more than a week, unless a pharmacist agrees.", maxDays: 7,
      avoid: ["High blood pressure, heart, kidney or liver disease", "Low potassium", "Pregnancy or breastfeeding", "Under 12"],
      side: "Daily or heavy use can raise blood pressure, lower potassium and cause swelling.",
      meds: { digoxin: { block: true, note: "Liquorice lowers potassium, which makes digoxin more dangerous" }, furosemide: { block: true, note: "Together they can lower potassium dangerously" },
        amlodipine: { note: "Can raise blood pressure and work against blood pressure medicines" }, ramipril: { note: "Can raise blood pressure and work against blood pressure medicines" }, warfarin: { note: "May change warfarin's effect; check your INR" } } },
    { id: "marshmallow", name: "Marshmallow root tea", latin: "Althaea officinalis", find: "Health shops and online", nccih: AT_A_GLANCE,
      uses: [{ p: "cough", score: 2, says: "Recognised in EU herbal monographs for dry coughs and sore throats: it coats and soothes the throat." }],
      brew: "Soak one to two teaspoons of root in cold water for 1 to 2 hours, then strain and warm gently.", maxDays: 7,
      avoid: ["Pregnancy or breastfeeding", "Under 12"],
      side: "None common.",
      meds: { metformin: { note: "Take other medicines 1 hour apart: the coating can slow how they are absorbed" }, gliclazide: { note: "Take medicines 1 hour apart; it may slow absorption" },
        levothyroxine: { note: "Take levothyroxine at least 1 hour apart" }, digoxin: { note: "Take digoxin at least 1 hour apart" } } },
    { id: "elderflower", name: "Elderflower tea", latin: "Sambucus nigra", find: "Health shops and online", nccih: AT_A_GLANCE,
      uses: [{ p: "cold", score: 2, says: "Recognised in EU herbal monographs for the early stages of a cold, based on traditional use; few trials." }],
      brew: "One to two teaspoons of dried flowers in hot water for 10 minutes. Up to 3 cups a day for a few days.", maxDays: 7,
      avoid: ["Pregnancy or breastfeeding", "Under 12"],
      side: "None common. Use only the flowers or a proper product: raw elder leaves, bark and unripe berries are toxic.",
      meds: { furosemide: { note: "May make you pass more urine; check with your pharmacist" } } },
    { id: "echinacea", name: "Echinacea tea", latin: "Echinacea purpurea", find: "Health shops and online", nccih: NCCIH("echinacea"),
      uses: [{ p: "cold", score: 2, says: "Reviews suggest at most a small benefit if started early; results are mixed and products vary a lot." }],
      brew: "One bag in hot water for 10 minutes, from the first sign of a cold, for up to 10 days.", maxDays: 10,
      avoid: ["Autoimmune conditions (such as lupus or rheumatoid arthritis)", "After an organ transplant", "Allergy to daisy-family plants", "Under 12"],
      side: "Stomach upset; rare allergic reactions.",
      meds: { ciclosporin: { block: true, note: "May work against medicines that calm the immune system" }, tacrolimus: { block: true, note: "May work against medicines that calm the immune system" },
        methotrexate: { block: true, note: "May work against methotrexate and add to liver strain" } } },
    { id: "sage", name: "Sage tea", latin: "Salvia officinalis", find: "Health shops; or make it from kitchen sage", nccih: AT_A_GLANCE,
      uses: [{ p: "hotflush", score: 2, says: "Recognised in EU herbal monographs for menopausal sweating and hot flushes; one small trial showed fewer flushes." },
             { p: "cough", score: 2, says: "Traditionally used as a gargle for sore throats." }],
      brew: "One teaspoon of dried leaf in hot water for 10 minutes. Up to 2 to 3 cups a day.", maxDays: 14,
      avoid: ["Pregnancy or breastfeeding", "Epilepsy (large amounts can trigger fits)", "Under 18"],
      side: "Large amounts over a long time can be harmful.",
      meds: { gliclazide: { note: "May lower blood sugar a little; check your levels" }, insulin: { note: "May lower blood sugar a little; check your levels" }, diazepam: { note: "May add to drowsiness" } } },
    { id: "hibiscus", name: "Hibiscus tea", latin: "Hibiscus sabdariffa", find: "Common in supermarkets (often in fruit teas)", nccih: AT_A_GLANCE,
      uses: [{ p: "bp", score: 3, says: "Small trials show a modest drop in blood pressure in people with slightly raised readings. It does not replace blood pressure medicines." }],
      brew: "One bag in hot water for 5 to 10 minutes. Up to 2 to 3 cups a day. Tell your GP and keep checking your blood pressure.", maxDays: 0,
      avoid: ["Pregnancy or breastfeeding", "Low blood pressure"],
      side: "Dizziness if blood pressure drops too much.",
      meds: { amlodipine: { note: "May add to the blood-pressure-lowering effect; check your readings" }, ramipril: { note: "May add to the blood-pressure-lowering effect; check your readings" }, furosemide: { note: "May add to the blood-pressure-lowering effect" } } },
    { id: "greentea", name: "Green tea", latin: "Camellia sinensis", find: "Very common in supermarkets", nccih: NCCIH("green-tea"),
      uses: [{ p: "weight", score: 1, says: "Studies show only a tiny effect on weight that is unlikely to matter. Concentrated green tea extract pills have caused liver injury." }],
      brew: "One bag in water just off the boil for 2 to 3 minutes. It contains caffeine.", maxDays: 0,
      avoid: ["Avoid green tea extract pills (liver injury reports)", "Caffeine-sensitive people, or late in the day"],
      side: "Caffeine can cause poor sleep, a fast heartbeat or jitters.",
      meds: { warfarin: { note: "Large amounts may change warfarin's effect; keep the amount steady" } } },
  ];

  const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const lev = M ? M.lev : (a, b) => (a === b ? 0 : Math.max(a.length, b.length));

  /** Match what was typed to a problem or a tea. Returns { kind: "problem"|"tea", item, score, matched } or null. */
  function resolve(query) {
    const q = norm(query);
    if (q.length < 2) return null;
    let best = null;
    const consider = (kind, item, word) => {
      const w = norm(word);
      if (!w) return;
      let score;
      if (q === w) score = 1;
      else if (q.length >= 3 && w.length >= 3 && ((" " + q + " ").includes(" " + w + " ") || (" " + w + " ").includes(" " + q + " "))) score = 0.9;
      else if (w.length >= 5 && q.length >= 4) score = 1 - lev(q, w) / Math.max(q.length, w.length);   // small spelling mistakes
      else score = 0;
      if (!best || score > best.score) best = { kind, item, score, matched: word };
    };
    PROBLEMS.forEach((p) => { consider("problem", p, p.label); p.words.forEach((w) => consider("problem", p, w)); });
    TEAS.forEach((t) => { consider("tea", t, t.name); consider("tea", t, t.name.replace(/ (root )?tea$/i, "")); consider("tea", t, t.latin); });
    return best && best.score >= 0.75 ? best : null;
  }

  /** Check one tea for one person: who should avoid it and any clash with their medicines. */
  function checkTea(tea, person) {
    const p = person || {};
    const why = [], cautions = [];
    const has = (re) => tea.avoid.some((a) => re.test(a));
    if (p.pregnant && has(/pregnan/i)) why.push("Not advised in pregnancy or breastfeeding");
    if (p.under18 && has(/under (12|18)|children|babies/i)) why.push("Not advised for children and young people");
    (p.drugs || []).forEach((id) => {
      const m = tea.meds[id];
      if (!m) return;
      const d = M ? M.DRUGS.find((x) => x.id === id) : null;
      (m.block ? why : cautions).push(`${d ? d.name : id}: ${m.note}`);
    });
    return { ok: why.length === 0, why, cautions };
  }

  /** Neutral price-comparison search (UK). No shop names and no affiliate codes. */
  function shopLinks(tea) {
    const q = encodeURIComponent(tea.name.toLowerCase());
    // Like the Supplements module, HerbLink names no shops or brands: one neutral price-comparison search only.
    return [{ label: "Compare prices", url: `https://www.google.com/search?tbm=shop&q=${q}` }];
  }

  /**
   * findTeas(query, { drugs:[ids], pregnant, under18 })
   * Returns { found:false } when nothing matches (the agent does not guess), or
   * { found:true, kind, problem, tea, items:[{tea, score, label, says, ok, why, cautions, shops, research}] }
   */
  function findTeas(query, person) {
    const r = resolve(query);
    if (!r) return { found: false };
    const build = (tea, use) => {
      const c = checkTea(tea, person);
      return { tea, problem: use.p, score: use.score, label: SCORE_LABEL[use.score], says: use.says, ok: c.ok, why: c.why, cautions: c.cautions,
        shops: shopLinks(tea), research: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(tea.latin + " " + (PROBLEMS.find((p) => p.id === use.p) || {}).label)}` };
    };
    if (r.kind === "tea") {
      const tea = r.item;
      return { found: true, kind: "tea", matched: r.matched, tea, items: tea.uses.map((u) => build(tea, u)).sort((a, b) => b.score - a.score) };
    }
    const prob = r.item;
    const items = [];
    TEAS.forEach((t) => t.uses.filter((u) => u.p === prob.id).forEach((u) => items.push(build(t, u))));
    items.sort((a, b) => (b.ok - a.ok) || (b.score - a.score));
    return { found: true, kind: "problem", matched: r.matched, problem: prob, items };
  }

  const api = { PROBLEMS, TEAS, SCORE_LABEL, resolve, checkTea, shopLinks, findTeas };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.HLTeas = api;
})(typeof window !== "undefined" ? window : globalThis);
