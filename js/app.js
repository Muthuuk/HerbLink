/* app.js - HerbLink screens: find a herb, check interactions, explore open datasets,
 * liver safety, patient leaflet, Yellow Card reporting and ROI. */
(function () {
  "use strict";
  const { h, $, esc } = Core;
  const M = window.HLModel;
  const state = { herbs: [], drugs: [], results: [], opts: { lowDose: false, shortUse: false } };

  const herbById = (id) => M.HERBS.find((x) => x.id === id);
  const levelColour = (l) => (l === "High" ? "red" : l === "Moderate" ? "amber" : "green");

  function link(href, text) { return `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`; }

  function herbCard(hb, matched) {
    return `<div class="result"><h3>${esc(hb.common)} <i>(${esc(hb.latin)})</i></h3>
      ${matched ? `<p class="hint">Matched on the name "${esc(matched)}".</p>` : ""}
      <p><b>Common use:</b> ${esc(hb.uses)}</p>
      <p><b>Key constituents:</b> ${hb.constituents.map(esc).join(", ")}</p>
      <p><b>What to know:</b> ${esc(hb.note)}</p>
      <p><b>Liver injury reports:</b> ${hb.liver ? '<span class="pill amber">Yes - check LiverTox</span>' : '<span class="pill green">None notable</span>'}</p>
      <p><b>Open datasets:</b> ${link(M.urls.lotus(hb.latin), "LOTUS")} · ${link(M.urls.wikidata(hb.latin), "Wikidata (raw query)")} ·
        ${link(M.urls.pubchemPage(hb.constituents[0]), "PubChem")} · ${link(M.urls.imppat(), "IMPPAT 2.0")} · ${link(M.urls.herb2(), "HERB 2.0")} ·
        ${link(M.urls.livertox(hb.common), "LiverTox")} · ${link(M.urls.trials(hb.common), "ClinicalTrials.gov")}</p></div>`;
  }

  /* ---------- 1. Find a herb ---------- */
  function renderFind(p) {
    p.append(h("div", { class: "card" },
      h("h2", {}, "Find a herb"),
      h("p", { class: "hint" }, "Type any name: English, Latin, Hindi, Tamil or Chinese (pinyin). Small spelling mistakes are fine, for example 'gingko' or 'haldi'."),
      h("input", { type: "text", id: "findQ", "aria-label": "Herb name", placeholder: "e.g. haldi, St Johns wort, ren shen" }),
      h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", onclick: runFind }, "Search"),
        h("button", { class: "btn3d light small", type: "button", onclick: () => { const r = M.resolveHerb($("#findQ").value); if (r && !state.herbs.includes(r.herb.id)) { state.herbs.push(r.herb.id); Core.trace("Act", `${r.herb.common} added to the check list.`); } } }, "Add to my check list")),
      h("div", { id: "findOut" }),
      h("h3", {}, "All herbs in the teaching set"),
      h("p", { class: "hint", html: M.HERBS.map((x) => esc(x.common)).join(" · ") })));
  }
  function runFind() {
    const q = $("#findQ").value;
    Core.trace("Perceive", `Name typed: "${q}".`);
    const r = M.resolveHerb(q);
    if (!r) { $("#findOut").innerHTML = `<div class="result amber">No match in the teaching set. The agent does not guess: check the name with the patient or the product label.</div>`; Core.trace("Check", "No confident match: agent says evidence is missing.", "alert"); return; }
    Core.trace("Plan", `Resolved to ${r.herb.latin} (match score ${r.score.toFixed(2)}).`);
    $("#findOut").innerHTML = herbCard(r.herb, r.matched);
    Core.trace("Act", "Profile and open-dataset links shown.", "check");
    Core.addReport("Herb profile: " + r.herb.common, herbCard(r.herb, r.matched));
  }

  /* ---------- 2. Interaction checker ---------- */
  function renderCheck(p) {
    const herbBoxes = h("div", { class: "grid2" }, ...M.HERBS.map((x) => h("label", { class: "check" },
      (() => { const i = h("input", { type: "checkbox", value: x.id, class: "hbx" }); i.checked = state.herbs.includes(x.id); return i; })(), x.common)));
    const drugBoxes = h("div", { class: "grid2" }, ...M.DRUGS.map((x) => h("label", { class: "check" },
      (() => { const i = h("input", { type: "checkbox", value: x.id, class: "dbx" }); i.checked = state.drugs.includes(x.id); return i; })(), x.name)));
    p.append(h("div", { class: "card" },
      h("h2", {}, "Herb-medicine interaction checker"),
      h("p", { class: "hint" }, "Tick the herbs and the prescribed medicines. The agent checks every pair, says whether the risk is documented or only predicted, and shows its reasons."),
      h("h3", {}, "Herbal products"), herbBoxes,
      h("h3", {}, "Prescribed medicines"), drugBoxes,
      h("h3", {}, "How the herb is taken"),
      h("label", { class: "check" }, (() => { const i = h("input", { type: "checkbox", id: "optLow" }); i.checked = state.opts.lowDose; return i; })(), "Low daily dose (for example food amounts or a small tea)"),
      h("label", { class: "check" }, (() => { const i = h("input", { type: "checkbox", id: "optShort" }); i.checked = state.opts.shortUse; return i; })(), "Short planned use (under 2 weeks)"),
      h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", onclick: runCheck }, "Check interactions")),
      h("div", { id: "checkOut" })));
  }
  function runCheck() {
    state.herbs = [...document.querySelectorAll(".hbx:checked")].map((i) => i.value);
    state.drugs = [...document.querySelectorAll(".dbx:checked")].map((i) => i.value);
    state.opts = { lowDose: $("#optLow").checked, shortUse: $("#optShort").checked };
    Core.trace("Perceive", `${state.herbs.length} herb(s) and ${state.drugs.length} medicine(s) selected.`);
    if (!state.herbs.length || !state.drugs.length) { $("#checkOut").innerHTML = `<div class="result amber">Pick at least one herb and one medicine.</div>`; return; }
    Core.trace("Plan", `Checking ${state.herbs.length * state.drugs.length} pairs against curated reports and the mechanism model.`);
    state.results = M.checkAll(state.herbs, state.drugs, state.opts);
    const rows = state.results.map((r, i) => `<tr><td>${esc(r.herb)}</td><td>${esc(r.drug)}</td>
      <td><span class="pill ${levelColour(r.level)}">${r.level}</span> ${Math.round(r.probability * 100)}%${r.pharmacistFlag ? '<br><span class="pill red">Pharmacist</span>' : ""}</td>
      <td>${esc(r.effect)}<br><span class="hint">${esc(r.source)}${r.ruleOverride ? " · curated rule raised this to High" : ""}</span></td><td>${esc(r.advice)}</td>
      <td><button class="btn3d small light" type="button" data-i="${i}">Why?</button></td></tr>`).join("");
    const out = $("#checkOut");
    out.innerHTML = `<table class="data"><tr><th>Herb</th><th>Medicine</th><th>Risk</th><th>Effect and evidence</th><th>Advice</th><th></th></tr>${rows}</table><div id="why"></div>`;
    out.querySelectorAll("button[data-i]").forEach((b) => b.addEventListener("click", () => showWhy(+b.dataset.i)));
    const high = state.results.filter((r) => r.level === "High").length;
    const flagged = state.results.filter((r) => r.pharmacistFlag).length;
    Core.trace("Act", `${state.results.length} pairs scored; ${high} high risk.`);
    Core.trace("Check", `${flagged} pair(s) involve narrow-margin medicines and are always sent to a pharmacist.`, flagged ? "alert" : "check");
    if (state.results[0]) showWhy(0);
    Core.addReport("Interaction check", out.querySelector("table").outerHTML);
  }
  function showWhy(i) {
    const r = state.results[i];
    const box = $("#why");
    box.innerHTML = `<div class="result ${levelColour(r.level)}"><h3>Why: ${esc(r.herb)} + ${esc(r.drug)}</h3>
      <p>${esc(r.effect)}. ${esc(r.source)}${r.ruleOverride ? "; a curated rule raised this to High" : ""}.</p>
      <p class="hint">How to read the bars: the model starts from a low background risk; red bars add risk and green bars take it away.</p></div>`;
    if (r.contributions.length) box.append(Core.bars(r.contributions));
    else box.append(h("p", { class: "hint" }, "No mechanism or report found for this pair."));
    Core.trace("Explain", `${r.herb} + ${r.drug}: ${r.contributions.map((c) => c.label).join("; ") || "no reasons"}.`, "check");
  }

  /* ---------- 3. Open data explorer (live) ---------- */
  function renderData(p) {
    p.append(h("div", { class: "card" },
      h("h2", {}, "Open data explorer"),
      h("p", { class: "hint" }, "Ask open datasets live: LOTUS (natural products, on Wikidata) lists compounds found in the plant, and PubChem gives each compound's chemistry. Needs an internet connection; if it fails, the agent uses its built-in list."),
      h("label", { for: "dataHerb" }, "Herb"),
      (() => { const s = h("select", { id: "dataHerb" }, ...M.HERBS.map((x) => h("option", { value: x.id }, `${x.common} (${x.latin})`))); return s; })(),
      h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", onclick: runData }, "Query LOTUS / Wikidata"),
        h("button", { class: "btn3d alt", type: "button", onclick: runPubChem }, "Look up first compound in PubChem")),
      h("div", { id: "dataOut" }),
      h("h3", {}, "The query the agent sends"),
      h("pre", { id: "sparql", style: "white-space:pre-wrap;background:#F7F9FC;padding:10px;border-radius:8px;font-size:.8rem" })));
    $("#sparql").textContent = M.wikidataLotusQuery(herbById($("#dataHerb").value).latin);
    $("#dataHerb").onchange = () => ($("#sparql").textContent = M.wikidataLotusQuery(herbById($("#dataHerb").value).latin));
  }
  async function runData() {
    const hb = herbById($("#dataHerb").value);
    Core.trace("Plan", `Query LOTUS on Wikidata for compounds found in ${hb.latin}.`);
    const out = $("#dataOut");
    out.innerHTML = `<p class="hint">Asking Wikidata...</p>`;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(M.urls.wikidata(hb.latin), { headers: { Accept: "application/sparql-results+json" }, signal: ctl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const js = await res.json();
      const rows = js.results.bindings.map((b) => `<tr><td>${esc(b.compoundLabel ? b.compoundLabel.value : "")}</td><td>${b.pubchem ? link("https://pubchem.ncbi.nlm.nih.gov/compound/" + b.pubchem.value, b.pubchem.value) : "-"}</td></tr>`).join("");
      out.innerHTML = `<div class="result green"><p><b>${js.results.bindings.length}</b> compounds returned (first 30 shown). Source: LOTUS via Wikidata, ${new Date().toLocaleDateString("en-GB")}.</p>
        <table class="data"><tr><th>Compound</th><th>PubChem CID</th></tr>${rows}</table></div>`;
      Core.trace("Act", `Wikidata returned ${js.results.bindings.length} compounds.`, "check");
      Core.addReport("Open data: " + hb.common, out.innerHTML);
    } catch (e) {
      out.innerHTML = `<div class="result amber"><p>Live query not available (${esc(e.message)}). Built-in constituents: <b>${hb.constituents.map(esc).join(", ")}</b>.</p><p>${link(M.urls.wikidata(hb.latin), "Open the query in a new tab")}</p></div>`;
      Core.trace("Check", "Live dataset unreachable: fell back to built-in list.", "alert");
    }
  }
  async function runPubChem() {
    const hb = herbById($("#dataHerb").value);
    const name = hb.constituents[0];
    Core.trace("Plan", `Look up ${name} in PubChem.`);
    const out = $("#dataOut");
    try {
      const res = await fetch(M.urls.pubchem(name));
      if (!res.ok) throw new Error("HTTP " + res.status);
      const p = (await res.json()).PropertyTable.Properties[0];
      out.innerHTML = `<div class="result green"><h3>${esc(name)}</h3><table class="data">
        <tr><td>PubChem CID</td><td>${link("https://pubchem.ncbi.nlm.nih.gov/compound/" + p.CID, p.CID)}</td></tr>
        <tr><td>Formula</td><td>${esc(p.MolecularFormula)}</td></tr><tr><td>Molecular weight</td><td>${esc(p.MolecularWeight)}</td></tr>
        <tr><td>XLogP (how fat-soluble)</td><td>${p.XLogP != null ? esc(p.XLogP) : "-"}</td></tr><tr><td>IUPAC name</td><td>${esc(p.IUPACName || "-")}</td></tr></table></div>`;
      Core.trace("Act", `PubChem CID ${p.CID} found for ${name}.`, "check");
    } catch (e) {
      out.innerHTML = `<div class="result amber">PubChem not reachable (${esc(e.message)}). ${link(M.urls.pubchemPage(name), "Search PubChem in a new tab")}</div>`;
      Core.trace("Check", "PubChem unreachable.", "alert");
    }
  }

  /* ---------- 4. Liver safety ---------- */
  function renderLiver(p) {
    const list = M.HERBS.filter((x) => x.liver);
    const rows = list.map((x) => `<tr><td>${esc(x.common)}</td><td>${esc(x.note)}</td><td>${link(M.urls.livertox(x.common), "LiverTox")}</td></tr>`).join("");
    const html = `<table class="data"><tr><th>Herb</th><th>What has been reported</th><th>Source</th></tr>${rows}</table>
      <div class="result amber"><p><b>Warning signs to ask about:</b> yellow skin or eyes, dark urine, pale stools, itching, tiredness or pain under the right ribs. Stop the product and check liver blood tests.</p>
      <p><b>Higher-risk situations:</b> using several products at once, alcohol, existing liver disease, and medicines such as methotrexate or regular paracetamol.</p></div>`;
    p.append(h("div", { class: "card" }, h("h2", {}, "Liver safety (herb-induced liver injury)"),
      h("p", { class: "hint" }, "Herbal and dietary supplements are a growing cause of drug-induced liver injury. These herbs in the teaching set have liver-injury reports."),
      h("div", { html })));
    Core.trace("Act", `${list.length} herbs with liver-injury reports listed.`, "check");
    Core.addReport("Liver safety", html);
  }

  /* ---------- 5. Patient leaflet ---------- */
  function renderLeaflet(p) {
    const card = h("div", { class: "card" }, h("h2", {}, "Patient-friendly summary"));
    if (!state.results.length) { card.append(h("p", {}, "Run the interaction checker first."), h("button", { class: "btn3d", type: "button", onclick: () => Core.open("check") }, "Go to checker")); p.append(card); return; }
    const items = state.results.filter((r) => r.level !== "Low").map((r) => `<li><b>${esc(r.herb)} with ${esc(r.drug)}:</b> ${esc(r.effect)}. <i>${esc(r.advice)}.</i></li>`).join("") || "<li>No important interactions found in our data. Keep telling your doctor and pharmacist about any herbal products.</li>";
    const html = `<p>You told us you take herbal products. Some can change how your medicines work.</p><ul>${items}</ul>
      <p><b>Please do not stop a prescribed medicine</b> without talking to your doctor or pharmacist. Bring all your products, including teas and powders, to your next appointment.</p>`;
    card.append(h("div", { class: "result", html }));
    p.append(card);
    Core.trace("Act", "Plain-English leaflet written from the check results.", "check");
    Core.addReport("Patient leaflet", html);
  }

  /* ---------- 6. Report a side effect ---------- */
  function renderReport(p) {
    p.append(h("div", { class: "card" }, h("h2", {}, "Report a suspected side effect (Yellow Card)"),
      h("p", {}, "In the UK, suspected side effects of herbal medicines can be reported to the MHRA Yellow Card scheme by patients and health professionals. Reports help regulators spot patterns that single cases cannot show."),
      h("ol", {}, h("li", {}, "Write down the product name, brand and batch number (take a photo of the label)."), h("li", {}, "Note the dose, start date and the problem you noticed."),
        h("li", {}, "List all prescribed medicines."), h("li", { html: `Report at ${link(M.urls.yellowcard(), "yellowcard.mhra.gov.uk")} or through the Yellow Card app.` })),
      h("p", { class: "hint" }, "HerbLink does not send reports itself; it helps you collect the right details.")));
    Core.trace("Plan", "Showed Yellow Card reporting steps.");
  }

  /* ---------- 7. ROI ---------- */
  function renderROI(p) {
    Core.roi(p, {
      intro: "Example: a hospital pharmacy team doing medicines reconciliation for 40,000 admissions a year, where about 1 in 5 patients uses herbal products.",
      fields: [
        { id: "setup", label: "Set-up cost (build, safety case, integration) £", value: 90000 },
        { id: "running", label: "Running cost per year £", value: 40000 },
        { id: "patients", label: "Patients using herbal products per year", value: 8000 },
        { id: "mins", label: "Pharmacist minutes saved per patient", value: 10 },
        { id: "rate", label: "Pharmacist cost per minute £", value: 0.8 },
        { id: "harms", label: "Interaction harms avoided per year", value: 20 },
        { id: "harmCost", label: "Cost per harm (extra bed days, tests) £", value: 3000 },
        { id: "liver", label: "Liver investigations avoided per year", value: 10 },
        { id: "liverCost", label: "Cost per liver investigation £", value: 2600 },
      ],
      compute: (v) => Core.roiModel(v.setup, v.running, v.patients * v.mins * v.rate + v.harms * v.harmCost + v.liver * v.liverCost),
      note: "Year 1 assumes 60% adoption. Harm numbers should be taken from local incident data during the pilot.",
    });
  }

  /* ---------- guided tour ---------- */
  function tick(ids, cls) { document.querySelectorAll("." + cls).forEach((i) => (i.checked = ids.includes(i.value))); }
  const tour = [
    { module: "find", title: "Meet Mrs Patel (example patient)", text: "Mrs Patel, 62, had a kidney transplant. She says she takes 'haldi' and 'St Johns wort'. The agent resolves local and misspelt names first.",
      action: () => { $("#findQ").value = "haldi"; runFind(); } },
    { module: "check", title: "Check her herbs against her medicines", text: "She takes tacrolimus, warfarin and amlodipine. The agent checks all six pairs and puts the riskiest first.",
      action: () => { tick(["sjw", "turmeric"], "hbx"); tick(["tacrolimus", "warfarin", "amlodipine"], "dbx"); runCheck(); } },
    { module: null, title: "Documented versus predicted", text: "St John's wort with tacrolimus is a documented, high-risk interaction and is always sent to a pharmacist. Turmeric with warfarin is based on case reports. Press 'Why?' on any row to see the reasons as bars." },
    { module: "check", title: "Dose and duration matter", text: "Now we say the herbs are taken at a low dose for a short time. Green bars lower the score, but narrow-margin medicines are still flagged.",
      action: () => { tick(["sjw"], "hbx"); tick(["ciclosporin"], "dbx"); $("#optLow").checked = true; $("#optShort").checked = true; runCheck(); } },
    { module: "data", title: "Live open data", text: "Press 'Query LOTUS / Wikidata' to fetch compounds found in the plant straight from the open dataset. If you are offline the agent falls back to its built-in list." },
    { module: "liver", title: "Liver safety", text: "Herbs with liver-injury reports and the warning signs to ask about." },
    { module: "leaflet", title: "Patient leaflet", text: "A plain-English summary the pharmacist can print and talk through.",
      action: () => { state.results = M.checkAll(["sjw", "turmeric"], ["tacrolimus", "warfarin", "amlodipine"], { lowDose: false, shortUse: false }); Core.open("leaflet"); } },
    { module: "roi", title: "Return on investment", text: "Press 'Calculate ROI'. With the example numbers the ROI is about 86% over three years, paying back about 17 months after go-live.",
      action: () => $("#roiRun").click() },
  ];

  Core.init({
    modules: [
      { id: "find", icon: "🔎", label: "Find a herb", desc: "Any name, any language", render: renderFind },
      { id: "check", icon: "⚖️", label: "Interaction checker", desc: "Documented or predicted", render: renderCheck, color: "#2A9D8F" },
      { id: "data", icon: "🌐", label: "Open data explorer", desc: "LOTUS, Wikidata, PubChem", render: renderData, color: "#6C5B9E" },
      { id: "liver", icon: "🫀", label: "Liver safety", desc: "Injury reports", render: renderLiver, color: "#B9770E" },
      { id: "leaflet", icon: "📄", label: "Patient leaflet", desc: "Plain English", render: renderLeaflet, color: "#1E8449" },
      { id: "report", icon: "🟨", label: "Yellow Card", desc: "Report side effects", render: renderReport, color: "#34495E" },
      { id: "roi", icon: "💷", label: "ROI calculator", desc: "Costs and savings", render: renderROI, color: "#E76F51" },
    ],
    tour,
  });
  window.HerbLinkApp = { state, runCheck, runFind };
})();
