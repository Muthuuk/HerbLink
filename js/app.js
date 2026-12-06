/* app.js - HerbLink screens: find a herb or supplement, symptom advisor, supplements (what, when,
 * buying safely), check interactions, explore open datasets, liver safety, patient leaflet,
 * Yellow Card reporting and ROI. */
(function () {
  "use strict";
  const { h, $, esc } = Core;
  const M = window.HLModel;
  const S = window.HLSupplements;
  const state = { herbs: [], drugs: [], results: [], opts: { lowDose: false, shortUse: false }, supps: [], suppDrugs: [], suppTab: "check" };
  // Draft (not yet pharmacist-reviewed) supplement entries can be hidden from config.js.
  const showDraft = (window.APP_CONFIG || {}).showDraftContent !== false;
  const visible = () => M.HERBS.filter((x) => showDraft || x.status !== "draft");
  const isSupp = (x) => x.type === "supplement";
  const draftPill = (x) => (x.status === "draft" ? ' <span class="pill grey">DRAFT - not yet checked by a pharmacist</span>' : "");

  const herbById = (id) => M.HERBS.find((x) => x.id === id);
  const levelColour = (l) => (l === "High" ? "red" : l === "Moderate" ? "amber" : "green");

  function link(href, text) { return `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`; }

  function herbCard(hb, matched) {
    if (isSupp(hb)) return suppCard(hb, matched);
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

  /** Card for a supplement: no Latin name, so it links to PubChem by chemical name instead of LOTUS. */
  function suppCard(x, matched) {
    const chem = x.pubchem ? ` · ${link(M.urls.pubchemPage(x.pubchem), "PubChem")}` : "";
    return `<div class="result"><h3>${esc(x.common)} <span class="pill blue">Supplement</span>${draftPill(x)}</h3>
      ${matched ? `<p class="hint">Matched on the name "${esc(matched)}".</p>` : ""}
      <p><b>Why people take it:</b> ${esc(x.uses)}</p>
      <p><b>What to know:</b> ${esc(x.note)}</p>
      <p><b>Liver injury reports:</b> ${x.liver ? '<span class="pill amber">Yes - check LiverTox</span>' : '<span class="pill green">None notable</span>'}</p>
      <p><b>Find out more:</b> ${link("https://www.nhs.uk/conditions/vitamins-and-minerals/", "NHS vitamins and minerals")}${chem} ·
        ${link(M.urls.livertox(x.common), "LiverTox")} · ${link(M.urls.trials(x.common), "ClinicalTrials.gov")}</p></div>`;
  }

  /* ---------- 1. Find a herb or supplement ---------- */
  function renderFind(p) {
    p.append(h("div", { class: "card" },
      h("h2", {}, "Find a herb or supplement"),
      h("p", { class: "hint" }, "Type any name: English, Latin, Hindi, Tamil or Chinese (pinyin), or a supplement such as 'fish oil' or 'vit D'. Small spelling mistakes are fine, for example 'gingko' or 'haldi'."),
      h("input", { type: "text", id: "findQ", "aria-label": "Herb or supplement name", placeholder: "e.g. haldi, St Johns wort, omega 3" }),
      h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", onclick: runFind }, "Search"),
        h("button", { class: "btn3d light small", type: "button", onclick: () => { const r = M.resolveHerb($("#findQ").value); if (r && !state.herbs.includes(r.herb.id)) { state.herbs.push(r.herb.id); Core.trace("Act", `${r.herb.common} added to the check list.`); } } }, "Add to my check list")),
      h("div", { id: "findOut" }),
      h("h3", {}, "All herbs in the teaching set"),
      h("p", { class: "hint", html: visible().filter((x) => !isSupp(x)).map((x) => esc(x.common)).join(" · ") }),
      h("h3", {}, "All supplements in the teaching set"),
      h("p", { class: "hint", html: visible().filter(isSupp).map((x) => esc(x.common)).join(" · ") || "Hidden until reviewed." })));
  }
  function runFind() {
    const q = $("#findQ").value;
    Core.trace("Perceive", `Name typed: "${q}".`);
    const r = M.resolveHerb(q);
    if (r && !showDraft && r.herb.status === "draft") { $("#findOut").innerHTML = `<div class="result amber">This entry is waiting for pharmacist review and is hidden in this version.</div>`; return; }
    if (!r) { $("#findOut").innerHTML = `<div class="result amber">No match in the teaching set. The agent does not guess: check the name with the patient or the product label.</div>`; Core.trace("Check", "No confident match: agent says evidence is missing.", "alert"); return; }
    Core.trace("Plan", `Resolved to ${r.herb.latin} (match score ${r.score.toFixed(2)}).`);
    $("#findOut").innerHTML = herbCard(r.herb, r.matched);
    Core.trace("Act", "Profile and open-dataset links shown.", "check");
    Core.addReport((isSupp(r.herb) ? "Supplement profile: " : "Herb profile: ") + r.herb.common, herbCard(r.herb, r.matched));
  }


  /* ---------- 2. Symptom advisor ---------- */
  function renderSymptoms(p) {
    const box = (items, cls, key) => h("div", { class: "grid2" }, ...items.map((x) => h("label", { class: "check" },
      h("input", { type: "checkbox", value: x[key || "id"], class: cls }), x.label || x.text || x.name)));
    const card = h("div", { class: "card" },
      h("h2", {}, "Symptom advisor"),
      h("p", { class: "hint" }, "For common, minor complaints only. Tell the agent your symptoms and medicines: it checks for warning signs first, then suggests herbs with an honest evidence grade and crosses out any that are unsafe for you. It does not replace advice from a pharmacist or doctor."),
      h("h3", {}, "1. What symptoms do you have?"), box(M.SYMPTOMS, "symx"),
      h("div", { id: "symFlags" }),
      h("h3", {}, "2. Do any of these apply? (warning signs)"), box(M.GENERAL_RED_FLAGS, "rfx"),
      h("h3", {}, "3. About you"),
      h("label", { class: "check" }, h("input", { type: "checkbox", id: "symPreg" }), "Pregnant or breastfeeding"),
      h("label", { class: "check" }, h("input", { type: "checkbox", id: "symU18" }), "Under 18"),
      h("label", { class: "check" }, h("input", { type: "checkbox", id: "symLiver" }), "Liver disease"),
      h("label", { class: "check" }, h("input", { type: "checkbox", id: "symSurg" }), "Surgery or a procedure in the next 2 weeks"),
      h("h3", {}, "4. Prescribed medicines you take"), box(M.DRUGS, "smdx", "id"),
      h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", onclick: runSymptoms }, "Suggest herbs")),
      h("div", { id: "symOut" }));
    p.append(card);
    card.querySelectorAll(".symx").forEach((i) => i.addEventListener("change", drawSymFlags));
  }
  function drawSymFlags() {
    const sel = [...document.querySelectorAll(".symx:checked")].map((i) => i.value);
    const flags = [];
    sel.forEach((id) => M.SYMPTOMS.find((s) => s.id === id).flags.forEach((f) => flags.push(f)));
    const out = $("#symFlags"); out.innerHTML = "";
    if (!flags.length) return;
    out.append(h("p", { class: "hint" }, "Warning signs for the symptoms you chose:"),
      h("div", { class: "grid2" }, ...flags.map((f) => h("label", { class: "check" }, h("input", { type: "checkbox", class: "sfx", value: f }), f))));
  }
  function runSymptoms() {
    const val = (cls) => [...document.querySelectorAll("." + cls + ":checked")].map((i) => i.value);
    const inp = { symptoms: val("symx"), redFlags: val("rfx"), symptomFlags: val("sfx"), pregnant: $("#symPreg").checked, under18: $("#symU18").checked,
      liverDisease: $("#symLiver").checked, surgerySoon: $("#symSurg").checked, drugs: val("smdx") };
    Core.trace("Perceive", `${inp.symptoms.length} symptom(s), ${inp.drugs.length} medicine(s), ${inp.redFlags.length + inp.symptomFlags.length} warning sign(s).`);
    const out = $("#symOut");
    if (!inp.symptoms.length && !inp.redFlags.length) { out.innerHTML = `<div class="result amber">Choose at least one symptom.</div>`; return; }
    const r = M.suggest(inp);
    Core.trace("Check", r.stop ? "Safety gate: no herbal suggestions." : "Warning signs clear; checking herbs against medicines and health factors.", r.stop ? "alert" : "check");
    if (r.stop) {
      const help = r.crisis ? `<p><b>If you are thinking of harming yourself, get help now:</b> call 999, NHS 111 (mental health option) or Samaritans on 116 123.</p>` :
        `<p><b>Please see your GP or call NHS 111</b> (999 in an emergency) rather than using herbal products for this.</p>`;
      out.innerHTML = `<div class="result red" role="alert"><span class="pill red">No herbal suggestions</span><ul>${r.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${help}</div>`;
      Core.addReport("Symptom advisor", out.innerHTML);
      return;
    }
    const gp = { Moderate: "green", Limited: "amber", "Not supported": "red" };
    out.innerHTML = r.groups.map((g) => `<div class="result"><h3>${esc(g.symptom)}</h3>${g.items.map((it) => `
      <div style="border-top:1px dashed #ccd;padding:8px 0;${it.ok ? "" : "opacity:.75"}">
        <b>${it.ok ? "✅" : "⛔"} ${esc(it.herb)}</b> <i>(${esc(it.latin)})</i> &nbsp;<span class="pill ${gp[it.grade]}">Evidence: ${esc(it.grade)}</span>
        ${it.ok ? (it.caution ? ' <span class="pill amber">Check with pharmacist</span>' : ' <span class="pill green">Could try</span>') : ' <span class="pill red">Not suitable for you</span>'}
        <div>${esc(it.says)}</div><div class="hint">How it is usually taken: ${esc(it.form)}</div>
        ${it.why.length ? `<ul>${it.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
        <div class="hint"><a href="${esc(it.link)}" target="_blank" rel="noopener">What the research says (NCCIH)</a></div></div>`).join("")}</div>`).join("") +
      `<p class="hint">Buy from a registered product (look for the THR mark in the UK), start with the label dose, tell your pharmacist and stop if you feel unwell. See a doctor if symptoms last more than 4 weeks.</p>
       <div class="row"><button class="btn3d alt small" type="button" id="symToCheck">Check these herbs in the interaction checker</button></div>`;
    const okIds = [...new Set(r.groups.flatMap((g) => g.items.map((i) => i.id)))];
    $("#symToCheck").onclick = () => { state.herbs = okIds; state.drugs = inp.drugs; Core.open("check"); };
    const n = r.groups.flatMap((g) => g.items);
    Core.trace("Act", `${n.filter((i) => i.ok).length} herb(s) could be tried; ${n.filter((i) => !i.ok).length} crossed out.`);
    Core.trace("Explain", "Each suggestion shows its evidence grade and any reason it is unsuitable.", "check");
    Core.addReport("Symptom advisor", out.innerHTML);
  }

  /* ---------- 2a. Supplements: what clashes, when to take them, buying safely ---------- */
  function renderSupps(p) {
    const tabs = [["check", "Check my supplements"], ["when", "When to take them"], ["buy", "Buying safely"]];
    const card = h("div", { class: "card" },
      h("h2", {}, "Supplements"),
      h("p", { class: "hint" }, "Vitamins, minerals and other supplements can change how medicines work. Tick what you take: the agent checks for clashes, suggests a safe order for the day, and explains how to buy safely. It does not replace advice from a pharmacist or doctor."),
      h("div", { class: "tabs", role: "tablist" }, ...tabs.map(([id, label]) => h("button", {
        class: "btn3d small " + (state.suppTab === id ? "" : "light"), type: "button", role: "tab", "aria-selected": String(state.suppTab === id),
        onclick: () => { saveSuppTicks(); state.suppTab = id; Core.open("supps"); } }, label))),
      h("div", { id: "suppTab" }));
    p.append(card);
    if (state.suppTab === "buy") return renderBuying($("#suppTab"));
    renderSuppPickers($("#suppTab"));
  }
  // Keep ticks when switching tabs.
  function saveSuppTicks() {
    if (!document.querySelector(".spx")) return;
    state.supps = [...document.querySelectorAll(".spx:checked")].map((i) => i.value);
    state.suppDrugs = [...document.querySelectorAll(".sdx:checked")].map((i) => i.value);
  }
  function renderSuppPickers(t) {
    const tick = (cls, list, chosen, label) => h("div", { class: "grid2" }, ...list.map((x) => h("label", { class: "check" },
      (() => { const i = h("input", { type: "checkbox", value: x.id, class: cls }); i.checked = chosen.includes(x.id); return i; })(), label(x))));
    const supps = visible().filter(isSupp);
    const groups = [...new Set(supps.map((x) => x.group))];
    t.append(h("h3", {}, "1. Supplements you take"));
    if (!supps.length) t.append(h("p", { class: "hint" }, "Supplement entries are hidden until a pharmacist has reviewed them."));
    groups.forEach((g) => t.append(h("p", { class: "hint" }, h("b", {}, g)), tick("spx", supps.filter((x) => x.group === g), state.supps, (x) => x.common)));
    t.append(h("h3", {}, "2. Prescribed medicines you take"), tick("sdx", M.DRUGS, state.suppDrugs, (x) => x.name));
    const isWhen = state.suppTab === "when";
    t.append(h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", onclick: isWhen ? runTimetable : runSuppCheck }, isWhen ? "Build my timetable" : "Check")),
      h("div", { id: "suppOut" }));
  }
  function runSuppCheck() {
    saveSuppTicks();
    const out = $("#suppOut");
    Core.trace("Perceive", `${state.supps.length} supplement(s) and ${state.suppDrugs.length} medicine(s) selected.`);
    if (!state.supps.length) { out.innerHTML = `<div class="result amber">Tick at least one supplement.</div>`; return; }
    const r = S.checkSupplements({ items: state.supps, drugs: state.suppDrugs, showDraft });
    Core.trace("Plan", "Checking each supplement against each medicine, then looking for doubling up and blood-test effects.");
    // Only pairs that need attention go in the table; on a phone a long list of "no clash" rows hides them.
    const shown = r.rows.filter((x) => x.level !== "Low" || x.spaceApart);
    const quiet = r.rows.length - shown.length;
    state.results = shown;                        // lets "Why?" and the patient leaflet reuse these results
    const parts = [];
    if (r.high.length) parts.push(`<div class="result red" role="alert"><span class="pill red">Talk to your pharmacist or GP first</span><ul>${r.high.map((x) => `<li><b>${esc(x.herb)} with ${esc(x.drug)}:</b> ${esc(x.effect)}. <i>${esc(x.advice)}.</i></li>`).join("")}</ul></div>`);
    if (r.spaceApart.length) parts.push(`<div class="result blue"><span class="pill blue">Space them apart</span><ul>${r.spaceApart.map((x) => `<li><b>${esc(x.herb)} with ${esc(x.drug)}:</b> ${esc(x.effect)}. Taking them at different times usually solves this. Open <i>When to take them</i> for a suggested order, and confirm it with your pharmacist.</li>`).join("")}</ul></div>`);
    if (r.doubling.length) parts.push(`<div class="result amber"><b>Doubling up</b><ul>${r.doubling.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`);
    if (r.labWarnings.length) parts.push(`<div class="result amber"><b>Blood test warning</b><ul>${r.labWarnings.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`);
    if (shown.length) parts.push(resultsTable(shown) + `<div id="why"></div>`);
    if (quiet) parts.push(`<p class="hint">${quiet} other pair(s): no clash found in our data. This does not mean they are safe, so keep your pharmacist informed. Use the Interaction checker to see every pair.</p>`);
    if (!r.rows.length) parts.push(`<div class="result green">No medicines ticked, so there are no clashes to check. The notes below still apply.</div>`);
    // "Why people take it" first, then what to know: respectful, not dismissive.
    parts.push(`<h3>About your supplements</h3>` + state.supps.map((id) => M.HERBS.find((x) => x.id === id)).filter(Boolean).map((x) =>
      `<div class="result"><b>${esc(x.common)}</b>${draftPill(x)}<div><b>Why people take it:</b> ${esc(x.uses)}</div><div><b>What to know:</b> ${esc(x.note)}</div></div>`).join(""));
    parts.push(`<p class="hint">Never stop or change a prescribed medicine without talking to your doctor or pharmacist. Tell them about every supplement you take.</p>`);
    out.innerHTML = parts.join("");
    out.querySelectorAll("button[data-i]").forEach((b) => b.addEventListener("click", () => showWhy(+b.dataset.i)));
    Core.trace("Act", `${r.high.length} high-risk pair(s), ${r.spaceApart.length} to space apart, ${r.doubling.length} doubling-up warning(s).`, r.high.length ? "alert" : "check");
    Core.trace("Explain", "Each pair shows its evidence and a 'Why?' button; absorption clashes are shown as 'Space them apart'.", "check");
    Core.addReport("Supplements check", out.innerHTML.replace(/<button[^>]*>Why\?<\/button>/g, ""));
  }
  function runTimetable() {
    saveSuppTicks();
    const out = $("#suppOut");
    if (!state.supps.length) { out.innerHTML = `<div class="result amber">Tick at least one supplement.</div>`; return; }
    Core.trace("Plan", "Placing fixed-time medicines first, then each supplement in the first slot that keeps the spacing rules.");
    const t = S.buildTimetable({ items: state.supps, drugs: state.suppDrugs, showDraft });
    const rows = t.slots.map((s) => `<tr><td><b>${esc(s.label)}</b></td><td>${s.items.map((i) =>
      `<div>${i.kind === "medicine" ? "💊" : "🌿"} <b>${esc(i.name)}</b>${i.note ? `<br><span class="hint">${esc(i.note)}</span>` : ""}</div>`).join("")}</td></tr>`).join("");
    let html = rows ? `<table class="data timetable"><tr><th>When</th><th>What</th></tr>${rows}</table>` : "";
    if (t.checkFirst.length) html += `<div class="result red" role="alert"><b>Not in the timetable: check first</b><ul>${t.checkFirst.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
    if (t.askPharmacist.length) html += `<div class="result amber"><b>Ask your pharmacist</b><ul>${t.askPharmacist.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
    html += `<p class="hint">${esc(t.footer)}</p>`;
    out.innerHTML = html;
    Core.trace("Act", `Timetable built: ${t.slots.reduce((a, s) => a + s.items.length, 0)} item(s) placed, ${t.checkFirst.length} to check first, ${t.askPharmacist.length} for the pharmacist.`, t.checkFirst.length ? "alert" : "check");
    Core.addReport("When to take them", html);
  }
  function renderBuying(t) {
    t.append(...S.BUYING_GUIDE.map((g) => h("div", { class: "result" }, h("h3", {}, g.title), h("p", {}, g.text),
      ...(g.links.length ? [h("p", { class: "hint", html: g.links.map((l) => link(l.url, l.label)).join(" · ") })] : []))),
      h("p", { class: "hint" }, "HerbLink does not name or link to shops or brands, so its advice stays neutral."));
    Core.trace("Act", "Showed the buying-safely checklist (official sources only).", "check");
  }

  /* ---------- 2c. Herbal tea finder ---------- */
  const T = window.HLTeas;
  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  const scoreColour = (n) => (n >= 4 ? "green" : n === 3 ? "amber" : n === 2 ? "amber" : "red");
  function renderTeas(p) {
    const drugBoxes = h("div", { class: "grid2" }, ...M.DRUGS.map((x) => h("label", { class: "check" }, h("input", { type: "checkbox", value: x.id, class: "tdx" }), x.name)));
    p.append(h("div", { class: "card" },
      h("h2", {}, "Herbal tea finder"),
      h("p", { class: "hint" }, "Type a problem in your own words, for example 'constipation', 'bloated' or 'can't sleep', or the name of a tea. The agent shows warning signs first, then popular herbal teas with an evidence score, how to make them, who should avoid them and where to compare prices."),
      h("input", { type: "text", id: "teaQ", "aria-label": "Problem or tea name", placeholder: "e.g. constipation, bloating, sore throat, chamomile",
        onkeydown: (e) => { if (e.key === "Enter") runTeas(); } }),
      h("details", { class: "tea-me" },
        h("summary", {}, "Make it safer for me (optional): pregnancy, age and medicines"),
        h("label", { class: "check" }, h("input", { type: "checkbox", id: "teaPreg" }), "Pregnant or breastfeeding"),
        h("label", { class: "check" }, h("input", { type: "checkbox", id: "teaU18" }), "Under 18"),
        h("p", { class: "hint" }, "Prescribed medicines you take:"), drugBoxes),
      h("div", { class: "row" }, h("button", { class: "btn3d", type: "button", onclick: runTeas }, "Find teas")),
      h("div", { id: "teaOut" }),
      h("h3", {}, "How to read the evidence score"),
      h("p", { class: "hint", html: [5, 4, 3, 2, 1].map((n) => `<b>${stars(n)} ${T.SCORE_LABEL[n]}</b>`).join(" · ") }),
      h("p", { class: "hint" }, "Strong: accepted by regulators and backed by good trials. Good: several trials or a review show it helps. Some: a few small trials, or the good evidence is for capsules rather than tea. Traditional: long use recognised in EU herbal monographs, but few trials. Weak: little or no good evidence."),
      h("p", { class: "hint", html: "Problems covered: " + T.PROBLEMS.map((x) => esc(x.label)).join(" · ") })));
  }
  function teaCard(it) {
    const t = it.tea;
    const shops = it.shops.map((s) => link(s.url, s.label)).join(" · ");
    return `<div style="border-top:1px dashed #ccd;padding:10px 0;${it.ok ? "" : "opacity:.75"}">
      <b>${it.ok ? "🍵" : "⛔"} ${esc(t.name)}</b> <i>(${esc(t.latin)})</i>
      &nbsp;<span class="pill ${scoreColour(it.score)}" title="Evidence score ${it.score} out of 5">${stars(it.score)} ${esc(it.label)}</span>
      ${it.ok ? (it.cautions.length ? ' <span class="pill amber">Check with pharmacist</span>' : "") : ' <span class="pill red">Not suitable for you</span>'}
      <div>${esc(it.says)}</div>
      ${it.why.length ? `<ul>${it.why.map((w) => `<li><b>${esc(w)}</b></li>`).join("")}</ul>` : ""}
      ${it.cautions.length ? `<ul>${it.cautions.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
      <div class="hint"><b>How to make it:</b> ${esc(t.brew)}${t.maxDays ? ` Do not use for more than ${t.maxDays} days without advice.` : ""}</div>
      <div class="hint"><b>Avoid if:</b> ${t.avoid.map(esc).join("; ")}. <b>Side effects:</b> ${esc(t.side)}</div>
      <div class="hint"><b>Where to get it:</b> ${esc(t.find)}. ${shops}</div>
      <div class="hint">${link(t.nccih, "What the research says (NCCIH)")} · ${link(it.research, "Latest studies (PubMed)")}</div></div>`;
  }
  function runTeas() {
    const q = $("#teaQ").value;
    const person = { pregnant: $("#teaPreg").checked, under18: $("#teaU18").checked, drugs: [...document.querySelectorAll(".tdx:checked")].map((i) => i.value) };
    Core.trace("Perceive", `Typed: "${q}"; ${person.drugs.length} medicine(s)${person.pregnant ? ", pregnant or breastfeeding" : ""}${person.under18 ? ", under 18" : ""}.`);
    const r = T.findTeas(q, person);
    const out = $("#teaOut");
    if (!r.found) {
      out.innerHTML = `<div class="result amber">No match in the tea list. The agent does not guess: try other words (for example 'bloated' or 'sore throat') or ask a pharmacist.</div>`;
      Core.trace("Check", "No confident match: agent says it has no evidence to show.", "alert");
      return;
    }
    let html = "";
    if (r.kind === "problem") {
      const pr = r.problem;
      Core.trace("Plan", `Understood as "${pr.label}" (matched "${r.matched}"). Show warning signs, then rank teas by safety and evidence.`);
      html += `<div class="result"><h3>${esc(pr.label)}</h3>`;
      if (pr.flags.length) html += `<div class="result red" role="note"><b>See your GP, pharmacist or NHS 111 instead of using tea if:</b><ul>${pr.flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>`;
      html += `<p><b>First things to try:</b> ${esc(pr.tip)}</p>`;
      if (pr.noTeas || !r.items.length) html += `<p class="hint">No tea is suggested for this, because there is no good evidence that one helps.</p>`;
      html += r.items.map(teaCard).join("") + `</div>`;
    } else {
      Core.trace("Plan", `Understood as the tea "${r.tea.name}". Show what it is used for and how strong the evidence is.`);
      html += `<div class="result"><h3>${esc(r.tea.name)}: what it is used for</h3>${r.items.map((it) => `<p class="hint" style="margin:6px 0 0"><b>For: ${esc((T.PROBLEMS.find((x) => x.id === it.problem) || {}).label)}</b></p>` + teaCard(it)).join("")}</div>`;
    }
    html += `<p class="hint">Where to buy: herbal teas are sold in supermarkets, pharmacies and health shops. If a tea is sold to treat a problem (for example senna), look for a THR or PL number on the pack. Own-brand supermarket teas and loose-leaf packs are often the cheapest: compare the price per tea bag. HerbLink does not name shops or brands and earns nothing from the price search. Tell your pharmacist about any herbal tea you drink regularly.</p>`;
    out.innerHTML = html;
    const ok = r.items.filter((i) => i.ok).length;
    Core.trace("Check", `${ok} tea(s) suitable; ${r.items.length - ok} crossed out for this person.`, r.items.length - ok ? "alert" : "check");
    Core.trace("Explain", "Each tea shows its evidence score, who should avoid it, any clash with medicines and where to compare prices.", "check");
    Core.addReport("Herbal tea finder: " + q, out.innerHTML);
  }

  /* ---------- 2b. Interaction checker ---------- */
  function renderCheck(p) {
    const box = (list) => h("div", { class: "grid2" }, ...list.map((x) => h("label", { class: "check" },
      (() => { const i = h("input", { type: "checkbox", value: x.id, class: "hbx" }); i.checked = state.herbs.includes(x.id); return i; })(), x.common)));
    const herbBoxes = box(visible().filter((x) => !isSupp(x)));
    const suppBoxes = box(visible().filter(isSupp));
    const drugBoxes = h("div", { class: "grid2" }, ...M.DRUGS.map((x) => h("label", { class: "check" },
      (() => { const i = h("input", { type: "checkbox", value: x.id, class: "dbx" }); i.checked = state.drugs.includes(x.id); return i; })(), x.name)));
    p.append(h("div", { class: "card" },
      h("h2", {}, "Herb-medicine interaction checker"),
      h("p", { class: "hint" }, "Tick the herbs, supplements and prescribed medicines. The agent checks every pair, says whether the risk is documented or only predicted, and shows its reasons."),
      h("h3", {}, "Herbal products"), herbBoxes,
      h("h3", {}, "Supplements"), suppBoxes,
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
    if (!state.herbs.length || !state.drugs.length) { $("#checkOut").innerHTML = `<div class="result amber">Pick at least one herb or supplement and one medicine.</div>`; return; }
    Core.trace("Plan", `Checking ${state.herbs.length * state.drugs.length} pairs against curated reports and the mechanism model.`);
    state.results = M.checkAll(state.herbs, state.drugs, state.opts);
    const out = $("#checkOut");
    out.innerHTML = resultsTable(state.results) + `<div id="why"></div>`;
    out.querySelectorAll("button[data-i]").forEach((b) => b.addEventListener("click", () => showWhy(+b.dataset.i)));
    const high = state.results.filter((r) => r.level === "High").length;
    const flagged = state.results.filter((r) => r.pharmacistFlag).length;
    Core.trace("Act", `${state.results.length} pairs scored; ${high} high risk.`);
    Core.trace("Check", `${flagged} pair(s) involve narrow-margin medicines and are always sent to a pharmacist.`, flagged ? "alert" : "check");
    if (state.results[0]) showWhy(0);
    Core.addReport("Interaction check", out.querySelector("table").outerHTML);
  }
  /** Results table shared by the interaction checker and the supplements tab. */
  function resultsTable(results) {
    const rows = results.map((r, i) => `<tr><td>${esc(r.herb)}</td><td>${esc(r.drug)}</td>
      <td><span class="pill ${levelColour(r.level)}">${r.level}</span> ${Math.round(r.probability * 100)}%${r.spaceApart && r.level !== "High" ? '<br><span class="pill blue">Space them apart</span>' : ""}${r.pharmacistFlag ? '<br><span class="pill red">Pharmacist</span>' : ""}</td>
      <td>${esc(r.effect)}<br><span class="hint">${esc(r.source)}${r.ruleOverride ? " · curated rule raised this to High" : ""}</span></td><td>${esc(r.advice)}</td>
      <td><button class="btn3d small light" type="button" data-i="${i}">Why?</button></td></tr>`).join("");
    return `<table class="data"><tr><th>Herb or supplement</th><th>Medicine</th><th>Risk</th><th>Effect and evidence</th><th>Advice</th><th></th></tr>${rows}</table>`;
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
      (() => { const s = h("select", { id: "dataHerb" }, ...M.HERBS.filter((x) => x.latin).map((x) => h("option", { value: x.id }, `${x.common} (${x.latin})`))); return s; })(),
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
    const list = visible().filter((x) => x.liver);
    const rows = list.map((x) => `<tr><td>${esc(x.common)}</td><td>${esc(x.note)}</td><td>${link(M.urls.livertox(x.common), "LiverTox")}</td></tr>`).join("");
    const html = `<table class="data"><tr><th>Herb</th><th>What has been reported</th><th>Source</th></tr>${rows}</table>
      <div class="result amber"><p><b>Warning signs to ask about:</b> yellow skin or eyes, dark urine, pale stools, itching, tiredness or pain under the right ribs. Stop the product and check liver blood tests.</p>
      <p><b>Higher-risk situations:</b> using several products at once, alcohol, existing liver disease, and medicines such as methotrexate or regular paracetamol.</p></div>`;
    p.append(h("div", { class: "card" }, h("h2", {}, "Liver safety (herb-induced liver injury)"),
      h("p", { class: "hint" }, "Herbal and dietary supplements are a growing cause of drug-induced liver injury. These herbs and supplements in the teaching set have liver-injury reports."),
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
    { module: "symptoms", title: "Symptom advisor (Mr Ali)", text: "Mr Ali, 55, sleeps badly and has aching knees. He takes warfarin. The agent finds no warning signs, suggests valerian for sleep, and crosses out chamomile and turmeric because they may increase bleeding with warfarin. Each herb shows an honest evidence grade.",
      action: () => { tick(["sleep", "joints"], "symx"); tick(["warfarin"], "smdx"); runSymptoms(); } },
    { module: "supps", title: "Supplements (Mrs Evans)", text: "Mrs Evans, 66, takes levothyroxine, ramipril and warfarin, and buys calcium, vitamin D, a potassium supplement and a multivitamin. Potassium with ramipril and the multivitamin's vitamin K with warfarin are flagged first. Calcium with levothyroxine is not a 'never': it just needs spacing. The agent also spots that she doubles up on vitamin D and calcium.",
      action: () => { state.suppTab = "check"; state.supps = ["calcium", "vitd", "potassium", "multi"]; state.suppDrugs = ["levothyroxine", "ramipril", "warfarin"]; Core.open("supps"); runSuppCheck(); } },
    { module: "supps", title: "When to take them", text: "The timetable puts levothyroxine first thing and calcium at least 4 hours later. Supplements with a high-risk clash are left out and marked 'check first'. Everything is a suggestion to confirm with a pharmacist.",
      action: () => { state.suppTab = "when"; Core.open("supps"); runTimetable(); } },
    { module: "teas", title: "Herbal tea finder", text: "Type a problem in everyday words, such as 'constipation'. The agent shows the warning signs that mean 'see your GP', then ranks popular teas by evidence: senna has a strong score for short-term use, and each tea says how to make it, who should avoid it and where to compare prices.",
      action: () => { $("#teaQ").value = "constipation"; runTeas(); } },
    { module: "blood", title: "My blood test results", text: "Upload a PDF or photo of a blood test report, or type the numbers. Everything stays on this device. This made-up example: on warfarin, with a raised ALT and an INR of 3.6. Each result is explained in plain English with what to do next.",
      action: () => { if (bloodUI) bloodUI.example(); } },
    { module: "roi", title: "Return on investment", text: "Press 'Calculate ROI'. With the example numbers the ROI is about 86% over three years, paying back about 17 months after go-live.",
      action: () => $("#roiRun").click() },
  ];


  /* ---------- My blood test results (shared reader in js/bloodtests.js; everything stays in the browser) ---------- */
  let bloodUI = null;
  function renderBlood(p) {
    const card = h("div", { class: "card" });
    const root = document.createElement("div");
    root.style.setProperty("--bt-accent", "#B03A2E");
    card.append(root);
    p.append(card);
    bloodUI = window.BloodTests.mount(root, { app: "herblink", onTrace: (step, text, kind) => Core.trace(step, text, kind) });
  }

  Core.init({
    modules: [
      { id: "find", icon: "🔎", label: "Find a herb or supplement", desc: "Any name, any language", render: renderFind },
      { id: "symptoms", icon: "🩺", label: "Symptom advisor", desc: "Symptoms to herbs, safely", render: renderSymptoms, color: "#8E44AD" },
      { id: "supps", icon: "💊", label: "Supplements", desc: "What, when, buying safely", render: renderSupps, color: "#1F6FB2" },
      { id: "teas", icon: "🍵", label: "Herbal tea finder", desc: "Which tea for what", render: renderTeas, color: "#7A9E3B" },
      { id: "check", icon: "⚖️", label: "Interaction checker", desc: "Documented or predicted", render: renderCheck, color: "#2A9D8F" },
      { id: "data", icon: "🌐", label: "Open data explorer", desc: "LOTUS, Wikidata, PubChem", render: renderData, color: "#6C5B9E" },
      { id: "liver", icon: "🫀", label: "Liver safety", desc: "Injury reports", render: renderLiver, color: "#B9770E" },
      { id: "leaflet", icon: "📄", label: "Patient leaflet", desc: "Plain English", render: renderLeaflet, color: "#1E8449" },
      { id: "report", icon: "🟨", label: "Yellow Card", desc: "Report side effects", render: renderReport, color: "#34495E" },
      { id: "blood", icon: "🩸", label: "My blood test results", desc: "Upload or type, explained simply", render: renderBlood, color: "#B03A2E" },
      { id: "roi", icon: "💷", label: "ROI calculator", desc: "Costs and savings", render: renderROI, color: "#E76F51" },
    ],
    tour,
  });
  window.HerbLinkApp = { state, runCheck, runFind, runTeas };
})();
