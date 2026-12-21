// Dialoge: Quellen, Hilfe, Berater, Ertragsbericht, Toast
import { fmt, fmtInt, fmtShort, fmtPct, esc, slug, safeUrl, credit } from "./format.js";
import { KREIS_COLORS } from "./terrain.js";
import { icon } from "./icons.js";

const root = () => document.getElementById("modal");
let lastFocus = null;

function open(html, onMount) {
  const m = root();
  lastFocus = document.activeElement;
  m.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false;
  m.onclick = e => { if (e.target === m) modals.close(); };
  m.querySelectorAll(".close").forEach(b => b.onclick = () => modals.close());
  m.querySelector(".close")?.focus();
  onMount?.(m);
}
const head = (eb, t, sub = "") => `<div class="panel-head"><div class="eyebrow">${eb}</div><h2>${t}</h2>${sub ? `<div class="sub">${sub}</div>` : ""}<button class="close" aria-label="Schließen">✕</button></div>`;
const bar = (label, v, max, txt, color) => `<div class="bar"><span class="lbl">${esc(label)}</span><span class="t"><i style="width:${Math.max(1, 100 * v / max)}%;--c:${color}"></i></span><span class="n">${txt}</span></div>`;

export const modals = {
  close() { root().hidden = true; root().innerHTML = ""; lastFocus?.focus?.(); },

  toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 2200);
  },

  shareFallback(url) {
    open(head("Teilen", "Link zu dieser Ansicht") + `<div class="panel-body"><p>Kopiere den Link:</p><input id="share-url" readonly value="${esc(url)}" style="width:100%;padding:8px;background:var(--ink);color:var(--parch);border:1px solid var(--line);border-radius:6px;font:inherit"></div>`,
      m => { const i = m.querySelector("#share-url"); i.focus(); i.select(); });
  },

  help(app) {
    const sf = document.body.dataset.look === "scifi";
    open(head("Anleitung", sf ? "So liest du den Leitstand" : "So liest du die Karte") + `<div class="panel-body">
      <p><button type="button" class="chip" id="help-welcome">Kurzeinführung noch einmal zeigen</button></p>
      ${sf ? `<h3>Sci-Fi-Look</h3>
      <table class="data"><tbody>
        <tr><td>Kolonie</td><td>Gemeinde. Leuchtpfeiler mit Name und Einwohnern, Stuttgart als roter „Nexus“.</td></tr>
        <tr><td>Sektor</td><td>Landkreis bzw. Stadtkreis. Goldene Linien sind Kreisgrenzen, die cyanfarbene Linie die Regionsgrenze.</td></tr>
        <tr><td>Scan-Modus</td><td>Kennzahl, nach der Säulenhöhe und Farbe gesetzt werden. Tasten 1–8, „Alle Scans“ für alle Linsen.</td></tr>
        <tr><td>Transitströme</td><td>Pendlerströme ab 1.000 Personen am Tag, als wandernde Lichtpunkte.</td></tr>
        <tr><td>Signaturen</td><td>Wunder, Ressourcen, Verkehr, Gründerorte und Militär als Rauten.</td></tr>
        <tr><td>Credits</td><td>Gewerbesteuer. Klick auf einen Wert in der Kopfleiste öffnet den Ertragsbericht.</td></tr>
      </tbody></table>` : ""}
      <p>Stuttciv zeigt die Region Stuttgart wie ein Rundenstrategiespiel. Jedes Sechseck ist etwa 0,53 km² groß. Gelände, Wälder, Weinberge, Streuobst und Siedlungen stammen aus Satelliten- und OSM-Daten. Jede Zahl stammt aus einer amtlichen oder offenen Quelle.</p>
      <h3>Bedienung</h3>
      <table class="data"><tbody>
        <tr><td>Ziehen, Mausrad, Pinch</td><td>Karte verschieben und zoomen</td></tr>
        <tr><td>Klick auf ein Banner oder Hex</td><td>Gemeinde-Panel öffnen</td></tr>
        <tr><td>Klick auf ein Medaillon</td><td>Wunder, Ressource, Flughafen, Hafen</td></tr>
        <tr><td><kbd>/</kbd></td><td>Suche nach Gemeinden, Kreisen, Wundern, Bahnhöfen</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Panel schließen</td></tr>
        <tr><td>Doppelklick</td><td>hineinzoomen</td></tr>
        <tr><td><kbd>T</kbd> oder Schalter oben links</td><td>zwischen Civ- und Sci-Fi-Look wechseln</td></tr>
      </tbody></table>
      <h3>Erträge in der Kopfleiste</h3>
      <p>Nahrung sind Erwerbstätige in Land- und Forstwirtschaft, Produktion die im Produzierenden Gewerbe, Gold ist das Bruttoinlandsprodukt. Ein Klick öffnet den Ertragsbericht.</p>
      <h3>Linsen und Ebenen</h3>
      <p>Linsen färben die Karte nach einer Kennzahl ein: Dichte, Pendler, Einkommen, Wahl, Höhe und mehr. Ebenen blenden Verkehr, Wunder, Ressourcen, Pendlerströme und Militär ein und aus.</p>
      <h3>Banner</h3>
      <p>Die Farbe zeigt den Kreis, die Zahl die Einwohner. Beim Herauszoomen bleiben nur die größeren Orte sichtbar. Der Stern markiert die Landeshauptstadt.</p>
    </div>`, m => m.querySelector("#help-welcome")?.addEventListener("click", () => { modals.close(); app.showWelcome?.(); }));
  },

  sources(app) {
    const s = app.sources ?? [];
    open(head("Quellen und Methodik", "Woher die Zahlen kommen", `${s.length} Quellen, alle offen zugänglich`) + `<div class="panel-body">
      <p>Ein Build-Skript lädt jede Quelle, speichert sie mit Prüfsumme und rechnet sie auf Gemeinden und Hexes um. Die Auswahl der Wunder ist kuratiert, ihre Kennzahlen stammen aus Wikidata.</p>
      ${s.map(x => `<section id="src-${x.id}"><h3>${esc(x.title)}</h3>
        <p>${esc(x.publisher)}${x.vintage ? " · " + esc(x.vintage) : ""} · ${esc(x.license)}</p>
        ${x.attribution ? `<p class="src">Pflichtvermerk: ${credit(x)}</p>` : ""}
        ${x.used_for ? `<p class="src">Verwendet für: ${x.used_for.map(esc).join(", ")}</p>` : ""}
        <p class="src">${x.homepage ? `<a href="${safeUrl(x.homepage)}" target="_blank" rel="noopener">Website</a> · ` : ""}${x.files.map(f => `${esc(f.file)} (${esc(f.retrieved)}, ${fmtShort(f.bytes)} B, sha256 ${f.sha256.slice(0, 10)}…)`).join("; ")}</p></section>`).join("")}
      <section><h3>Hex-Gitter</h3><p>Spitz-oben-Sechsecke mit 450 m Radius in UTM 32N (EPSG:25832). Ein Hex gehört zu der Gemeinde, in der sein Mittelpunkt liegt; kleine Gemeinden ohne eigenen Mittelpunkt bekommen das nächstgelegene Hex.</p></section>
    </div>`);
  },

  yieldReport(app, k) {
    const r = app.region, kr = app.kreise;
    const defs = {
      pop: { t: "Einwohner", v: x => x.population, f: fmtInt, d: "Einwohner am 31.12.2024 auf Basis des Zensus 2022.", c: "var(--y-pop)", cities: c => c.population },
      food: { t: "Nahrung", v: x => x.workers_by_sector?.A, f: fmtInt, d: "Erwerbstätige in Land- und Forstwirtschaft, Fischerei (Arbeitsort, VGR der Länder). Die Region ernährt sich längst nicht mehr selbst: nur gut ein halbes Prozent arbeitet hier.", c: "var(--y-food)" },
      prod: { t: "Produktion", v: x => (x.workers_by_sector?.BE ?? 0) + (x.workers_by_sector?.F ?? 0), f: fmtInt, d: "Erwerbstätige im Produzierenden Gewerbe: Industrie, Energie, Wasser und Bau (VGR der Länder). Rund jede vierte Arbeitskraft der Region arbeitet hier.", c: "var(--y-prod)" },
      sci: { t: "Wissenschaft", v: x => x.students, f: fmtInt, d: "Studierende im Wintersemester 2024/25 an Hochschulen im Kreisgebiet (Regionaldatenbank). Gezählt wird der Hochschulstandort, nicht der Wohnort.", c: "var(--y-sci)" },
      cul: { t: "Kultur", v: x => x.overnights, f: fmtShort, d: "Gästeübernachtungen 2024 in Beherbergungsbetrieben ab 10 Schlafgelegenheiten (Monatserhebung im Tourismus). Messe, Wasen und Geschäftsreisen treiben die Zahl.", c: "var(--y-cul)", cities: c => c.overnights ?? 0 },
      jobs: { t: "Arbeitslose", v: x => x.unemployed, f: fmtInt, d: "Arbeitslose im Jahresdurchschnitt 2025 (Bundesagentur für Arbeit). Eine amtliche Quote gibt es auf Gemeindeebene nicht; die Linse zeigt Arbeitslose je 1.000 Einwohner.", c: "var(--parch)", cities: c => c.unemployed ?? 0 },
      gold: { t: "Gold", v: x => x.gdp, f: v => fmtShort(v) + " €", d: `Bruttoinlandsprodukt ${r.gdp_year} in jeweiligen Preisen (VGR der Länder).`, c: "var(--y-gold)" },
    };
    const d = defs[k] ?? defs.pop;
    const vals = kr.map(x => d.v(x) ?? 0), max = Math.max(...vals);
    const top = d.cities ? [...app.cities].sort((a, b) => d.cities(b) - d.cities(a)).slice(0, 10) : null;
    open(head("Ertragsbericht", esc(d.t), `Region Stuttgart: ${d.f(d.v(r))}`) + `<div class="panel-body">
      <p>${esc(d.d)}</p>
      <section><h3>Nach Kreisen</h3><div class="bars">${kr.map((x, i) => bar(x.name, vals[i], max, d.f(vals[i]), KREIS_COLORS[i])).join("")}</div></section>
      ${top ? `<section><h3>Größte Gemeinden</h3><div class="bars">${top.map(c => bar(c.name, d.cities(c), d.cities(top[0]), d.f(d.cities(c)), KREIS_COLORS[c.kreis])).join("")}</div></section>` : ""}
      ${k === "gold" ? `<section><h3>Wertschöpfung nach Branchen</h3><div class="bars">${[["A", "Landwirtschaft"], ["BE", "Industrie"], ["F", "Bau"], ["GJ", "Handel, Verkehr, IT"], ["KN", "Finanzen, Immobilien, Dienste"], ["OT", "Öffentliche Dienste"]].map(([s, n]) => bar(n, r.gva_by_sector[s], r.gva_by_sector.BE, fmtShort(r.gva_by_sector[s]) + " €", "var(--y-gold)")).join("")}</div></section>` : ""}
    </div>`);
  },

  advisors(app) {
    const adv = advise(app);
    open(head("Berater", "Der Rat der Region", "Fünf Stimmen, jede stützt sich auf die Daten dieser Karte") + `<div class="panel-body"><div class="advisor-grid">${adv.map(a => `
      <article class="advisor" style="--c:${a.c}"><header><div class="portrait">${a.ic}</div><div><h4>${esc(a.n)}</h4><div class="role">${esc(a.role)}</div></div></header>
      <blockquote>${esc(a.quote)}</blockquote><ul>${a.facts.map(f => `<li>${f}</li>`).join("")}</ul></article>`).join("")}</div></div>`,
      m => m.querySelectorAll("[data-city]").forEach(b => b.onclick = () => { modals.close(); app.openCity(app.byId.get(b.dataset.city)); }));
  },
};

const cityBtn = c => `<button class="linkish" data-city="${c.id}">${esc(c.name)}</button>`;

function advise(app) {
  const r = app.region, cs = app.cities, kr = app.kreise;
  const byJobs = [...cs].sort((a, b) => b.emp_work - a.emp_work);
  const byBal = [...cs].filter(c => c.day_pop).sort((a, b) => b.day_pop / b.population - a.day_pop / a.population);
  const routes = app.commuters?.routes ?? [];
  const top = routes[0];
  const sect = r.workers_by_sector, ind = sect.C / r.workers;
  const wine = (app.resources?.items ?? []).filter(i => i.type === "wine").sort((a, b) => b.value - a.value);
  const orch = (app.resources?.items ?? []).filter(i => i.type === "orchard").sort((a, b) => b.value - a.value);
  const sci = (app.wonders?.wonders ?? []).filter(w => w.kind === "science" && w.metrics?.students).sort((a, b) => b.metrics.students.value - a.metrics.students.value);
  const comp = (app.wonders?.wonders ?? []).filter(w => w.kind === "company" && w.metrics?.employees).sort((a, b) => b.metrics.employees.value - a.metrics.employees.value);
  const greens = [...cs].sort((a, b) => b.vote.gruene - a.vote.gruene)[0], afd = [...cs].sort((a, b) => b.vote.afd - a.vote.afd)[0];
  const richest = [...kr].sort((a, b) => b.income_per_capita - a.income_per_capita)[0];
  const stations = app.infrastructure?.stations?.length ?? 0;
  return [
    { n: "Kämmerin", role: "Wirtschaft und Finanzen", ic: icon("gold"), c: "var(--y-gold)",
      quote: `Unsere Schatzkammer ist die Werkbank: ${fmtPct(ind, 0)} aller Erwerbstätigen arbeiten im Verarbeitenden Gewerbe.`,
      facts: [`BIP ${r.gdp_year}: ${fmtShort(r.gdp)} €, das sind ${fmtInt(r.gdp / r.population)} € je Einwohner.`,
        `Größter Arbeitsort nach ${cityBtn(byJobs[0])}: ${cityBtn(byJobs[1])} mit ${fmtInt(byJobs[1].emp_work)} Arbeitsplätzen.`,
        comp.length ? `Größter Konzern mit Sitz hier: ${esc(comp[0].name)}, ${fmtShort(comp[0].metrics.employees.value)} Beschäftigte weltweit.` : "",
        `Höchstes verfügbares Einkommen: ${esc(richest.name)} mit ${fmtInt(richest.income_per_capita)} € je Einwohner.`].filter(Boolean) },
    { n: "Verkehrsminister", role: "Straßen, Schienen, Pendler", ic: icon("train"), c: "#5aa9e6",
      quote: top ? `Jeden Morgen fahren ${fmtInt(top.n)} Menschen von ${app.byId.get(top.from).name} nach ${app.byId.get(top.to).name}. Das ist unsere wichtigste Handelsroute.` : "Die Region lebt vom Pendeln.",
      facts: [`${routes.length} Pendlerströme zwischen Gemeinden übersteigen 1.000 Erwerbstätige.`,
        `Stärkster Magnet: ${cityBtn(byBal[0])}, tagsüber ${fmtPct(byBal[0].day_pop / byBal[0].population - 1, 0)} mehr Menschen als nachts.`,
        `Größte Schlafstadt: ${cityBtn(byBal.at(-1))} mit ${fmtPct(1 - byBal.at(-1).day_pop / byBal.at(-1).population, 0)} weniger Menschen am Tag.`,
        `${stations} Bahnhöfe und Haltepunkte auf der Karte.`] },
    { n: "Landwirtin", role: "Felder, Wald, Wein", ic: icon("food"), c: "var(--y-food)",
      quote: `Nur ${fmtInt(sect.A)} Menschen arbeiten noch in der Landwirtschaft, aber unser Wein und unsere Streuobstwiesen prägen das Land.`,
      facts: [wine.length ? `Größte Weinbaugemeinde: ${cityBtn(app.byId.get(wine[0].city))} mit ${fmtInt(wine[0].value)} ha Reben.` : "",
        orch.length ? `Meiste Obstwiesen: ${cityBtn(app.byId.get(orch[0].city))} mit ${fmtInt(orch[0].value)} ha.` : "",
        `${fmtInt(app.resources?.summary?.wine?.value)} ha Rebfläche und ${fmtInt(app.resources?.summary?.orchard?.value)} ha Streuobst in OSM erfasst.`].filter(Boolean) },
    { n: "Wirtschaftsförderin", role: "Gründungen und Standorte", ic: icon("jobs"), c: "var(--good)",
      quote: r.registrations ? `${fmtInt(r.registrations)} Gewerbeanmeldungen im letzten Jahr, aber auch ${fmtInt(r.insolvencies)} Unternehmensinsolvenzen. Wir müssen Gründer halten.` : "Gründungen sind unser Nachschub.",
      facts: [r.business_foundings ? `${fmtInt(r.business_foundings)} echte Betriebsgründungen in der Region.` : "",
        r.trade_tax_series ? `Gewerbesteuer der Region: ${fmtShort(r.trade_tax_series.values[0])} € (${r.trade_tax_series.years[0]}) auf ${fmtShort(r.trade_tax_series.values.at(-1))} € (${r.trade_tax_series.years.at(-1)}).` : "",
        (() => { const w = [...cs].filter(c => c.profile === "Werkbank").length; return `${w} Gemeinden sind Werkbank-Standorte mit Industrieschwerpunkt.`; })(),
        app.startups ? `${app.startups.items.length} Coworking-Spaces, Gründer- und Technologiezentren auf der Karte (Ebene „Gründer“).` : ""].filter(Boolean) },
    { n: "Rektor", role: "Wissenschaft", ic: icon("sci"), c: "var(--y-sci)",
      quote: sci.length ? `Mit ${fmtShort(sci[0].metrics.students.value)} Studierenden ist die ${sci[0].name} unser größter Campus.` : "Forschung ist unser Rohstoff.",
      facts: [`${(app.wonders?.wonders ?? []).filter(w => w.kind === "science").length} Hochschulen und Forschungsinstitute als Wunder verzeichnet.`,
        ...sci.slice(1, 4).map(w => `${esc(w.name)}: ${fmtShort(w.metrics.students.value)} Studierende (${w.metrics.students.year}).`)] },
    { n: "Wahlleiter", role: "Bürger und Politik", ic: icon("hall"), c: "var(--red)",
      quote: `${fmtPct(r.turnout, 0)} der Wahlberechtigten gingen 2025 zur Bundestagswahl. Die CDU holte ${fmtPct(r.vote.cdu, 0)} der Zweitstimmen.`,
      facts: [`Grünste Gemeinde: ${cityBtn(greens)} mit ${fmtPct(greens.vote.gruene, 0)}.`,
        `Höchster AfD-Anteil: ${cityBtn(afd)} mit ${fmtPct(afd.vote.afd, 0)}.`,
        `Beteiligung von ${fmtPct(Math.min(...cs.map(c => c.turnout)), 0)} bis ${fmtPct(Math.max(...cs.map(c => c.turnout)), 0)} je Gemeinde.`] },
  ];
}
