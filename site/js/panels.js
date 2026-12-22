// Inhalte der Seitenpanels
import { fmt, fmtInt, fmtShort, fmtPct, esc, safeUrl, credit } from "./format.js";
import { icon } from "./icons.js";
import { KREIS_COLORS } from "./terrain.js";
import { rankOf as rankIn } from "./core/domain/lens.js";

const PARTY = [["cdu", "CDU", "#a3a8ae"], ["afd", "AfD", "#1f8bd4"], ["spd", "SPD", "#d9252a"], ["gruene", "Grüne", "#4c9a2a"], ["linke", "Linke", "#b5137a"], ["fdp", "FDP", "#f2c500"], ["bsw", "BSW", "#7b2450"], ["fw", "Freie Wähler", "#f08a1a"], ["other", "Andere", "#7d838b"]];
const SECT = [["A", "Land- und Forstwirtschaft", "var(--y-food)"], ["BE", "Industrie (ohne Bau)", "var(--y-prod)"], ["F", "Baugewerbe", "#c9a074"], ["GJ", "Handel, Verkehr, Gastgewerbe, IT", "#5aa9e6"], ["KN", "Finanzen, Immobilien, Unternehmensdienste", "var(--y-gold)"], ["OT", "Öffentliche und sonstige Dienste", "var(--y-cul)"]];

const head = (eb, title, sub, extra = "") => `<div class="panel-head"><div class="eyebrow">${eb}</div><h2>${esc(title)}</h2><div class="sub">${sub}</div>${extra}<button class="close" aria-label="Schließen">✕</button></div>`;
const tabs = (list, cur) => {
  cur = list.some(t => t[0] === cur) ? cur : list[0][0];
  return { cur, html: `<nav class="tabs" role="tablist">${list.map(([id, l]) => `<button role="tab" data-t="${id}" aria-selected="${id === cur}">${l}</button>`).join("")}</nav>` };
};
const kpi = (l, v, d = "") => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
const bar = (label, v, max, txt, color, mark) => `<div class="bar"><span class="lbl" title="${esc(label)}">${esc(label)}</span><span class="t"><i style="width:${Math.max(1, 100 * v / max)}%;--c:${color}"></i>${mark != null ? `<u style="left:${Math.min(100, 100 * mark / max)}%"></u>` : ""}</span><span class="n">${txt}</span></div>`;
const seal = (rank, n, label) => `<div class="rank"><div class="seal ${rank === 1 ? "" : rank === 2 ? "silver" : rank === 3 ? "bronze" : "plain"}">#${rank}</div><div class="l">${label}</div><div class="src">von ${n}</div></div>`;
const section = (tab, cur, html) => `<div data-tab="${tab}" ${tab === cur ? "" : "hidden"} style="display:contents">${html}</div>`;
// Kleine Zeitreihe als SVG (Fläche + Linie + Endpunkt), Werte auf eine Skala
export function spark(series, color = "var(--gold)", fmtV = fmtShort, unit = "") {
  if (!series?.values?.length) return "";
  const v = series.values, y = series.years, W = 360, H = 70, P = 6;
  const max = Math.max(...v), min = Math.min(0, ...v), sx = i => P + i * (W - 2 * P) / (v.length - 1), sy = x => H - P - (x - min) / (max - min || 1) * (H - 2 * P);
  const pts = v.map((x, i) => `${sx(i).toFixed(1)},${sy(x).toFixed(1)}`).join(" ");
  const last = v.length - 1;
  return `<div class="spark"><svg viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="Verlauf ${y[0]} bis ${y[last]}">
    <line x1="${P}" x2="${W - P}" y1="${sy(min)}" y2="${sy(min)}" stroke="var(--line)"/>
    <polygon points="${sx(0)},${sy(min)} ${pts} ${sx(last)},${sy(min)}" fill="${color}" opacity=".15"/>
    <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2"/>
    <circle cx="${sx(last)}" cy="${sy(v[last])}" r="3.5" fill="${color}"/>
    <text x="${P}" y="${H + 17}" fill="var(--parch-dim)" font-size="13">${y[0]}</text>
    <text x="${W - P}" y="${H + 17}" fill="var(--parch-dim)" font-size="13" text-anchor="end">${y[last]}: ${fmtV(v[last])}${unit}</text>
    <text x="${P}" y="13" fill="var(--parch-dim)" font-size="13">max. ${fmtV(max)}${unit} (${y[v.indexOf(max)]})</text>
  </svg></div>`;
}
const person = (role, p, extra = "") => p?.vacant ? `<div class="callout"><div class="ic">${icon("hall")}</div><div><span>${esc(role)}</span><b>Amt derzeit unbesetzt</b><span>laut Wikipedia${p.wikipedia ? ` · <a href="${safeUrl(p.wikipedia)}" target="_blank" rel="noopener">Quelle</a>` : ""}</span></div></div>` : p ? `<div class="callout"><div class="ic">${icon("hall")}</div><div><span>${esc(role)}</span><b>${esc(p.name)}</b><span>${p.party ? esc(p.party) : "Partei nicht angegeben"}${extra}${p.wikipedia ? ` · <a href="${safeUrl(p.wikipedia)}" target="_blank" rel="noopener">Quelle</a>` : ""}</span></div></div>` : "";

const srcLine = (app, ids) => {
  const s = (app.sources ?? []).filter(x => ids.includes(x.id));
  return s.length ? `<p class="src">Quellen: ${s.map(credit).filter((v, i, a) => a.indexOf(v) === i).join(" · ")}</p>` : "";
};

// Rang einer Gemeinde bzw. eines Kreises bei einer Kennzahl (1 = höchster Wert)
const rankOf = (app, c, key) => rankIn(app.cities.map(x => x[key]), c[key]) ?? { r: "–", n: app.cities.length };
const kreisRank = (app, k, key) => rankIn(app.kreise.map(x => x[key]), k[key])?.r ?? "–";
const per = (a, b) => (a != null && b) ? a / b : null;

function voteBlock(v, ref, title) {
  if (!v) return "";
  const max = Math.max(...PARTY.map(p => v[p[0]] ?? 0));
  return `<section><h3>${title}</h3><div class="bars">${PARTY.map(([k, n, c]) => v[k] == null ? "" : bar(n, v[k], max * 1.05, fmtPct(v[k]), c, ref?.[k])).join("")}</div>
    ${ref ? `<p class="src" style="margin-top:6px">Strich: Region Stuttgart</p>` : ""}</section>`;
}

function sectorBlock(app, k) {
  const ws = k.workers_by_sector, gva = k.gva_by_sector;
  if (!ws) return "";
  const tot = Object.values(ws).reduce((a, b) => a + b, 0) - (ws.C ?? 0);
  const reg = app.region.workers_by_sector, regTot = Object.values(reg).reduce((a, b) => a + b, 0) - (reg.C ?? 0);
  return `<section><h3>Erwerbstätige nach Branchen <small>${fmtShort(k.workers)} am Arbeitsort</small></h3><div class="bars">${SECT.map(([s, n, c]) => bar(n, ws[s] / tot, 0.45, fmtPct(ws[s] / tot, 0), c, reg[s] / regTot)).join("")}</div>
    <p class="src" style="margin-top:6px">Strich: Anteil in der ganzen Region. Davon Verarbeitendes Gewerbe: ${fmtShort(ws.C)} (${fmtPct(ws.C / tot, 0)}).</p></section>`;
}

// ── Gemeinde ─────────────────────────────────────────────────────────────────
export function cityPanel(app, c, cur) {
  const k = app.kreise[c.kreis], reg = app.region;
  const t = tabs([["overview", "Überblick"], ["people", "Bürger"], ["work", "Arbeit"], ["politics", "Politik"], ["land", "Land"]], cur);
  const pop = rankOf(app, c, "population"), jobs = rankOf(app, c, "emp_work"), dens = rankOf(app, c, "density");
  const balance = c.commute_balance;
  const daypop = per(c.day_pop, c.population);
  // Gelände aus Hexes
  const w = app.world, cells = c.cells, n = cells.length;
  const avg = key => cells.reduce((s, i) => s + w.pct[key][i], 0) / n / 100;
  const elevs = cells.map(i => w.elev[i]);
  const wonders = (app.wonders?.wonders ?? []).filter(x => x.city === c.id);
  const res = (app.resources?.items ?? []).filter(x => x.city === c.id);
  const routesIn = (app.commuters?.routes ?? []).filter(r => r.to === c.id).slice(0, 6);
  const routesOut = (app.commuters?.routes ?? []).filter(r => r.from === c.id).slice(0, 6);
  const stations = (app.infrastructure?.stations ?? []).filter(s => s.city === c.id);
  const pill = [`<span class="pill" style="border-color:${KREIS_COLORS[c.kreis]};color:${KREIS_COLORS[c.kreis]}">${esc(k.name)}</span>`];
  if (c.capital) pill.push(`<span class="pill gold">Landeshauptstadt</span>`);
  else if (k.seat === c.id) pill.push(`<span class="pill gold">Kreisstadt</span>`);
  if (c.type === "Stadt") pill.push(`<span class="pill">Stadt</span>`);
  if (c.central) pill.push(`<span class="pill" title="${esc(c.central_partner ? `Doppelzentrum ${c.central_partner}` : "Zentraler Ort laut Regional- bzw. Landesentwicklungsplan")}">${esc(c.central)}</span>`);
  if (c.profile) pill.push(`<span class="pill" title="Branchenschwerpunkt der Arbeitsplätze">${esc(c.profile)}</span>`);
  if (daypop > 1.15) pill.push(`<span class="pill red">Arbeitsort</span>`); else if (daypop && daypop < 0.8) pill.push(`<span class="pill">Wohnort</span>`);

  const overview = `
    <div class="kpis">
      ${kpi("Einwohner", fmtInt(c.population), c.growth != null ? `<span class="${c.growth >= 0 ? "up" : "down"}">${c.growth > 0 ? "+" : ""}${fmtPct(c.growth, 1)}</span> 2022–2025 · ${fmtInt(c.density)} je km²` : `${fmtInt(c.density)} je km² · ${fmt(c.area_km2, 1)} km²`)}
      ${kpi("Arbeitsplätze", fmtInt(c.emp_work), `${fmt(per(c.emp_work, c.population), 2)} je Einwohner`)}
      ${kpi("Tagesbevölkerung", fmtInt(c.day_pop), daypop ? `${daypop > 1 ? "+" : ""}${fmtPct(daypop - 1, 0)} gegenüber nachts` : "")}
      ${kpi("Pendlersaldo", (balance > 0 ? "+" : "") + fmtInt(balance), `${fmtInt(c.commute_in)} ein · ${fmtInt(c.commute_out)} aus`)}
    </div>
    ${person(c.mayor?.title ?? "Bürgermeister", c.mayor)}
    <div class="ranks">${seal(pop.r, pop.n, "Einwohner")}${seal(jobs.r, jobs.n, "Arbeitsplätze")}${seal(dens.r, dens.n, "Dichte")}${seal(rankOf(app, c, "establishments").r, 179, "Betriebe")}</div>
    ${wonders.length ? `<section><h3>Wunder &amp; Sitze <small>${wonders.length}</small></h3><div class="bars">${wonders.map(x => `<button class="linkish" data-wonder="${x.id}" style="text-align:left">${esc(x.name)} <span class="src">· ${esc(x.kind_label)}</span></button>`).join("")}</div></section>` : ""}
    ${res.length ? `<section><h3>Ressourcen</h3><div class="chips-row">${res.map(r => `<span class="pill">${esc(app.layers.resTypes.get(r.type)?.name ?? r.type)}${r.value ? " · " + fmt(r.value, r.value < 10 ? 1 : 0) + " " + r.unit : ""}</span>`).join("")}</div></section>` : ""}
    <section><button class="chip" data-cityview>${icon("map")} Stadtansicht öffnen</button></section>
    ${srcLine(app, ["gv_isys", "ba_gemband", "pendleratlas", ...(c.central ? [c.central_level <= 2 ? "lep_bw" : "regionalplan"] : [])])}`;

  const empRes = c.emp_res;
  const people = `
    <section><h3>Beschäftigte am Wohnort <small>${fmtInt(empRes)} sozialversicherungspflichtig</small></h3>
      <div class="people">${figures(empRes, c.emp_res_foreign, c.emp_res_55)}</div>
      <div class="legend-row" style="margin-top:6px"><span><i style="background:var(--parch)"></i>Deutsche</span><span><i style="background:#b07ce8"></i>Ausländer</span><span><i style="background:var(--gold)"></i>ab 55 Jahre (Rand)</span></div>
      <p style="margin-top:6px">Jede Figur steht für ${fmtInt(Math.max(1, Math.round(empRes / 60)))} Beschäftigte.</p>
    </section>
    <div class="kpis">
      ${kpi("Ausl. Beschäftigte", fmtPct(per(c.emp_res_foreign, empRes), 0), `Region ${fmtPct(regionShare(app, "emp_res_foreign", "emp_res"), 0)}`)}
      ${kpi("Ab 55 Jahren", fmtPct(per(c.emp_res_55, empRes), 0), `Region ${fmtPct(regionShare(app, "emp_res_55", "emp_res"), 0)}`)}
      ${kpi("Frauenanteil", fmtPct(c.female_share, 1), "an allen Einwohnern")}
      ${kpi("Postleitzahl", esc(c.plz ?? "–"), "Hauptpostleitzahl")}
    </div>
    ${c.age_mean ? `<section><h3>Einwohner <small>Zensus 2022</small></h3><div class="kpis">${kpi("Durchschnittsalter", fmt(c.age_mean, 1) + " J.", "")}${kpi("Ausländeranteil", fmtPct(c.foreign_share, 0), "an allen Einwohnern")}${kpi("Unter 18", fmtPct(c.u18_share, 0), "")}${kpi("Ab 65", fmtPct(c.o65_share, 0), "")}</div></section>` : ""}
    ${c.rent_m2 ? `<section><h3>Wohnen <small>Zensus 2022</small></h3><div class="kpis">${kpi("Nettokaltmiete", fmt(c.rent_m2, 2) + " €/m²", "Durchschnitt vermieteter Wohnungen")}${kpi("Wohneigentum", fmtPct(c.owner_share, 0), "der bewohnten Wohnungen")}${kpi("Leerstand", fmtPct(c.vacancy, 1), "ohne Ferienwohnungen")}${kpi("Wohnfläche", fmt(c.space_pp, 0) + " m²", "je Bewohner")}</div></section>` : ""}
    ${c.heat_gas != null ? `<section><h3>Heizung <small>Anteil der Wohngebäude</small></h3><div class="bars">${bar("Erdgas", c.heat_gas, 1, fmtPct(c.heat_gas, 0), "#5aa9e6")}${bar("Heizöl", c.heat_oil, 1, fmtPct(c.heat_oil, 0), "#a07a4a")}${bar("Fernwärme", c.heat_district, 1, fmtPct(c.heat_district, 0), "#e08a3c")}${bar("Wärmepumpe & Solar", c.heat_pump, 1, fmtPct(c.heat_pump, 0), "#8cc152")}${bar("Holz", c.heat_wood, 1, fmtPct(c.heat_wood, 0), "#c9a074")}</div></section>` : ""}
    ${c.ev_share != null ? `<section><h3>Glaube <small>Zensus 2022</small></h3><div class="bars">${bar("Evangelisch", c.ev_share, 1, fmtPct(c.ev_share, 0), "#b07ce8")}${bar("Katholisch", c.rk_share, 1, fmtPct(c.rk_share, 0), "var(--gold)")}${bar("Ohne Kirche/andere", c.none_share, 1, fmtPct(c.none_share, 0), "#7d838b")}</div></section>` : ""}
    ${srcLine(app, ["ba_gemband", "gv_isys", "zensus"])}`;

  const work = `
    <div class="kpis">
      ${kpi("Arbeitsplätze", fmtInt(c.emp_work), "sozialversicherungspflichtig")}
      ${kpi("Betriebe", fmtInt(c.establishments), `${fmt(per(c.establishments, c.population) * 1000, 1)} je 1.000 EW`)}
      ${kpi("Einpendlerquote", fmtPct(c.commute_in_quota / 100, 0), "der Erwerbstätigen am Ort")}
      ${kpi("Auspendlerquote", fmtPct(c.commute_out_quota / 100, 0), "der erwerbstätigen Einwohner")}
    </div>
    ${c.svb_work_2024 ? `<section><h3>Arbeitsplätze nach Bereichen <small>30.06.2024</small></h3><div class="bars">
      ${[["sec_prod", "Produzierendes Gewerbe", "var(--y-prod)", "prod"], ["sec_trade", "Handel, Verkehr, Gastgewerbe", "#5aa9e6", "trade"], ["sec_serv", "Sonstige Dienstleistungen", "var(--y-cul)", "serv"]]
        .map(([k, n, col, rk]) => c[k] != null ? bar(n, c[k] / c.svb_work_2024, 1, fmtPct(c[k] / c.svb_work_2024, 0), col, app.region.sector_shares?.[rk]) : `<div class="bar"><span class="lbl">${n}</span><span class="t"></span><span class="n">geheim</span></div>`).join("")}</div>
      <p class="src" style="margin-top:6px">Strich: Region. ${c.parttime_share != null ? `Teilzeit ${fmtPct(c.parttime_share, 0)}, ` : ""}${c.apprentice_share != null ? `Auszubildende ${fmtPct(c.apprentice_share, 1)}, ` : ""}Frauen ${fmtPct(c.women_share_jobs, 0)} der Jobs.</p></section>` : ""}
    ${c.trade_tax_series ? `<section><h3>Gewerbesteuer <small>Ist-Aufkommen ${c.trade_tax_series.years[0]}–${c.trade_tax_series.years.at(-1)}</small></h3>${spark(c.trade_tax_series, "var(--y-gold)", fmtShort, " €")}
      <p class="src">Schwankung (Variationskoeffizient) ${fmt(c.trade_tax_cv, 2)}${c.trade_tax_change != null ? ` · 2024 gegenüber 2019: ${c.trade_tax_change > 0 ? "+" : ""}${fmtPct(c.trade_tax_change, 0)}` : ""}</p></section>` : ""}
    ${c.trade_tax != null ? `<section><h3>Gemeindefinanzen <small>2024</small></h3><div class="kpis">
      ${kpi("Gewerbesteuer", fmtShort(c.trade_tax) + " €", `${fmtInt(c.trade_tax_pc)} € je EW · Rang ${rankOf(app, c, "trade_tax_pc").r} von 179`)}
      ${kpi("Einkommensteuer", fmtShort(c.income_tax) + " €", `${fmtInt(c.income_tax_pc)} € je EW · Gemeindeanteil`)}
      ${kpi("Hebesatz", fmtInt(c.trade_tax_rate) + " %", "Gewerbesteuer")}
      ${kpi("Steuerkraft", fmtInt(c.tax_power_pc) + " €", "je Einwohner")}</div></section>` : ""}
    ${c.unemployed != null ? `<div class="kpis">${kpi("Arbeitslose 2025", fmtInt(c.unemployed), `${fmt(c.unemployed_pk, 1)} je 1.000 EW · Region ${fmt(app.region.unemployed_pk, 1)}`)}${c.overnights != null ? kpi("Übernachtungen 2024", fmtShort(c.overnights), `${fmtInt(c.beds)} Schlafplätze`) : kpi("Langzeitarbeitslose", fmtInt(c.unemployed_long), "")}</div>` : ""}
    ${routesIn.length ? `<section><h3>Größte Pendlerströme hierher</h3><div class="bars">${routesIn.map(r => bar(app.byId.get(r.from).name, r.n, routesIn[0].n, fmtInt(r.n), KREIS_COLORS[app.byId.get(r.from).kreis])).join("")}</div></section>` : ""}
    ${routesOut.length ? `<section><h3>Größte Pendlerströme von hier</h3><div class="bars">${routesOut.map(r => bar(app.byId.get(r.to).name, r.n, routesOut[0].n, fmtInt(r.n), KREIS_COLORS[app.byId.get(r.to).kreis])).join("")}</div></section>` : ""}
    ${!routesIn.length && !routesOut.length ? `<p>Kein Pendlerstrom von oder nach ${esc(c.name)} erreicht 1.000 Erwerbstätige.</p>` : ""}
    ${sectorBlock(app, k).replace("<h3>", `<h3>${esc(k.name)}: `)}
    <div class="kpis">${kpi("BIP " + esc(k.short), fmtShort(k.gdp) + " €", `${fmtInt(k.gdp / k.workers)} € je Erwerbstätigen`)}${kpi("Verfügb. Einkommen", fmtInt(k.income_per_capita) + " €", "je Einwohner im Kreis")}</div>
    ${stations.length ? `<section><h3>Bahnhöfe <small>${stations.length}</small></h3><p>${stations.map(s => esc(s.name)).join(" · ")}</p></section>` : ""}
    ${srcLine(app, ["ba_gemband", "svb_bw", "pendleratlas", "genesis", "vgrdl", "osm"])}`;

  const politics = `
    <div class="kpis">${kpi("Wahlbeteiligung", fmtPct(c.turnout), `Region ${fmtPct(reg.turnout)}`)}${kpi("Wahlberechtigte", fmtInt(c.voters), "Bundestagswahl 2025")}</div>
    ${voteBlock(c.vote, reg.vote, "Zweitstimmen 23.02.2025")}
    ${mdbBlock(app, c.wahlkreise)}
    ${srcLine(app, ["btw25", "abgeordnetenwatch", "wikipedia_people"])}`;

  const land = `
    <div class="kpis">
      ${kpi("Höhe", `${fmtInt(Math.min(...elevs))}–${fmtInt(Math.max(...elevs))} m`, `Mittel ${fmtInt(elevs.reduce((a, b) => a + b, 0) / n)} m ü. NHN`)}
      ${kpi("Hexes", fmtInt(n), `je ~0,53 km²`)}
    </div>
    <section><h3>Landbedeckung</h3><div class="bars">
      ${bar("Wald", avg("forest"), 1, fmtPct(avg("forest"), 0), "#3e6e36")}
      ${bar("Acker", avg("crop"), 1, fmtPct(avg("crop"), 0), "#c4b060")}
      ${bar("Grünland", avg("grass"), 1, fmtPct(avg("grass"), 0), "#76984a")}
      ${bar("Bebaut", avg("built"), 1, fmtPct(avg("built"), 0), "#a69684")}
      ${bar("Weinberge", avg("vineyard"), 1, fmtPct(avg("vineyard"), 1), "#9b4f8f")}
      ${bar("Streuobst", avg("orchard"), 1, fmtPct(avg("orchard"), 1), "#8cc152")}
    </div></section>
    ${c.solar != null ? `<section><h3>Strom aus der Gemeinde <small>Anlagen in Betrieb</small></h3><div class="kpis">
      ${kpi("Solaranlagen", fmtInt(c.solar), `${fmtInt(c.solar_pk)} je 1.000 EW`)}${kpi("Speicher", fmtInt(c.storage), `${fmtInt(c.storage_pk)} je 1.000 EW`)}
      ${kpi("Solarleistung", fmt(c.solar_kw / 1000, 1) + " MW", `${fmtInt(c.solar_w_pc)} W je Einwohner`)}${kpi("Großanlagen ab 1 MW", fmtInt(c.large_n ?? 0), `${fmt((c.large_kw ?? 0) / 1000, 1)} MW${c.wind ? ` · ${fmtInt(c.wind)} Windräder` : ""}`)}</div></section>` : ""}
    ${c.land_settlement != null ? `<section><h3>Amtliche Flächennutzung <small>31.12.2024</small></h3><div class="bars">
      ${bar("Siedlung", c.land_settlement, 1, fmtPct(c.land_settlement, 0), "#a69684")}${bar("Verkehr", c.land_traffic, 1, fmtPct(c.land_traffic, 0), "#d8ccb0")}${bar("Vegetation", c.land_vegetation, 1, fmtPct(c.land_vegetation, 0), "#76984a")}${bar("Gewässer", c.land_water ?? 0, 1, fmtPct(c.land_water ?? 0, 1), "#3b7a9c")}</div></section>` : ""}
    ${c.wine_ha ? `<p>${fmtInt(c.wine_ha)} ha Rebfläche${c.orchard_ha ? ` und ${fmtInt(c.orchard_ha)} ha Streuobst` : ""} laut OSM.</p>` : ""}
    ${c.rp_settlement ? `<section><h3>Regionalplan <small>${esc(c.rp_settlement === "Siedlungsbereich" ? "Siedlungsbereich: verstärktes Wachstum" : "Eigenentwicklung: nur eigener Bedarf")}</small></h3>
      <div class="bars">${bar("Grünzug", c.rp_green_share, 1, fmtPct(c.rp_green_share, 0), "#5e9a3e")}</div>
      ${c.rp_pv_ha ? `<p>${fmtInt(c.rp_pv_ha)} ha Vorbehaltsgebiet für Solarparks.</p>` : ""}
      ${c.rp_housing_focus ? `<p>Schwerpunkt Wohnungsbau: ${c.rp_housing_focus.map(esc).join(", ")}</p>` : ""}
      ${c.rp_industry_focus ? `<p>Schwerpunkt Gewerbe: ${c.rp_industry_focus.map(esc).join(", ")}</p>` : ""}</section>` : ""}
    ${srcLine(app, ["copdem", "worldcover", "genesis", "mastr", "osm", ...(c.rp_settlement ? ["regionalplan"] : [])])}`;

  return head(`Gemeinde · ${esc(c.type)}`, c.name, `${fmtInt(c.population)} Einwohner · AGS ${c.id}`, `<div class="chips-row" style="margin-top:8px">${pill.join("")}</div>`) + t.html +
    `<div class="panel-body">${section("overview", t.cur, overview)}${section("people", t.cur, people)}${section("work", t.cur, work)}${section("politics", t.cur, politics)}${section("land", t.cur, land)}</div>`;
}

function mdbBlock(app, wks) {
  const r = app.region;
  if (!wks?.length || !r.mdb) return "";
  return wks.map(w => {
    const ms = r.mdb.filter(m => m.wk === w).sort((a, b) => b.direct - a.direct);
    return `<section><h3>Wahlkreis ${w} <small>${esc(r.wahlkreise[w] ?? "")}</small></h3>${ms.length ? `<div class="mdbs">${ms.map(m => `<div><a href="${safeUrl(m.url)}" target="_blank" rel="noopener">${esc(m.name)}</a><span class="tag"><span class="pill ${m.direct ? "gold" : ""}">${m.direct ? "Direktmandat" : "über Liste"}</span></span><span class="party">${esc((m.fraction ?? "").replace("BÜNDNIS 90/\u00ad", "").replace("BÜNDNIS 90/", "").replace(/^DIE GRÜNEN$/, "Grüne"))}</span></div>`).join("")}</div>` : "<p>Kein Abgeordneter mit Wahlkreisbezug.</p>"}</section>`;
  }).join("");
}

function econBlock(app, k) {
  const wz = k.establishments_wz ? Object.entries(k.establishments_wz).slice(0, 8) : [];
  const sz = k.establishments_size ?? {};
  const order = ["0 bis unter 10 abhängig Beschäftigte", "10 bis unter 50 abhängig Beschäftigte", "50 bis unter 250 abhängig Beschäftigte", "250 und mehr abhängig Beschäftigte"];
  return `
    ${k.industry_staff ? `<section><h3>Industrie <small>Betriebe ab 20 Beschäftigten, ${"2024"}</small></h3><div class="kpis">
      ${kpi("Industriebetriebe", fmtInt(k.industry_plants), "")}${kpi("Tätige Personen", fmtShort(k.industry_staff), "")}
      ${kpi("Umsatz", fmtShort(k.industry_revenue_k * 1000) + " €", "")}${kpi("Exportquote", k.export_quota != null ? fmtPct(k.export_quota, 0) : "geheim", "Auslandsumsatz")}</div></section>` : ""}
    ${k.registrations_series ? `<section><h3>Gewerbeanmeldungen <small>je Jahr</small></h3>${spark(k.registrations_series, "var(--good)", fmtInt)}<p class="src">${k.gew_year}: ${fmtInt(k.registrations)} Anmeldungen, ${fmtInt(k.deregistrations)} Abmeldungen${k.business_foundings != null ? `, davon ${fmtInt(k.business_foundings)} Betriebsgründungen` : ""}.</p></section>` : ""}
    ${k.insolvency_series ? `<section><h3>Unternehmensinsolvenzen <small>beantragt je Jahr</small></h3>${spark(k.insolvency_series, "var(--bad)", fmtInt)}${k.insolvency_jobs != null ? `<p class="src">${k.insolvency_year}: ${fmtInt(k.insolvencies)} Verfahren, ${fmtInt(k.insolvency_jobs)} betroffene Beschäftigte.</p>` : ""}</section>` : ""}
    ${k.trade_tax_series ? `<section><h3>Gewerbesteuer <small>alle Gemeinden</small></h3>${spark(k.trade_tax_series, "var(--y-gold)", fmtShort, " €")}</section>` : ""}
    ${wz.length ? `<section><h3>Niederlassungen nach Branchen <small>${fmtInt(k.establishments_total)} insgesamt</small></h3><div class="bars">${wz.map(([n, v]) => bar(n.replace(/\s*\([A-Z-]+\)$/, ""), v, wz[0][1], fmtInt(v), "var(--y-prod)")).join("")}</div></section>` : ""}
    ${sz[order[0]] ? `<section><h3>Betriebsgrößen</h3><div class="bars">${order.map(o => bar(o.replace(" abhängig Beschäftigte", " Beschäftigte"), sz[o] ?? 0, sz[order[0]], fmtInt(sz[o]), "var(--gold)")).join("")}</div></section>` : ""}`;
}

function regionShare(app, a, b) {
  let x = 0, y = 0; for (const c of app.cities) { if (c[a] != null && c[b]) { x += c[a]; y += c[b]; } } return y ? x / y : null;
}

function figures(total, foreign, older) {
  const per = Math.max(1, Math.round(total / 60)), n = Math.round(total / per);
  const nf = Math.round((foreign ?? 0) / per), no = Math.round((older ?? 0) / per);
  let out = "";
  for (let i = 0; i < n; i++) {
    const col = i < nf ? "#b07ce8" : "var(--parch)", ring = (i * 7919) % n < no;
    out += `<svg viewBox="0 0 16 22" aria-hidden="true"><circle cx="8" cy="5" r="3.6" fill="${col}" ${ring ? 'stroke="var(--gold)" stroke-width="1.4"' : ""}/><path d="M2 21c0-6 2.6-9 6-9s6 3 6 9z" fill="${col}" opacity=".85"/></svg>`;
  }
  return out;
}

// ── Kreis ────────────────────────────────────────────────────────────────────
export function kreisPanel(app, ki) {
  const k = app.kreise[ki], reg = app.region;
  const cs = app.cities.filter(c => c.kreis === ki).sort((a, b) => b.population - a.population);
  const t = tabs([["overview", "Überblick"], ["economy", "Wirtschaft"], ["politics", "Politik"], ["places", "Gemeinden"]], app.lastTab);
  const gdpR = kreisRank(app, k, "gdp");
  const lr = k.landrat ?? (k.ags === "08111" ? app.byId.get("08111000")?.mayor : null);
  const overview = `
    ${person(k.ags === "08111" ? "Oberbürgermeister" : (lr?.title ?? "Landrat"), lr)}
    <div class="kpis">
      ${kpi("Einwohner", fmtInt(k.population), `${fmtPct(k.population / reg.population, 0)} der Region`)}
      ${kpi("Fläche", fmt(k.area_km2, 0) + " km²", `${fmtInt(k.density)} EW je km²`)}
      ${kpi("BIP " + k.gdp_year, fmtShort(k.gdp) + " €", `${fmtInt(k.gdp / k.population)} € je Einwohner`)}
      ${kpi("Gemeinden", k.gemeinden, `Sitz: ${esc(app.byId.get(k.seat)?.name ?? "")}`)}
      ${k.students != null ? kpi("Studierende", fmtInt(k.students), "WS 2024/25") : ""}
      ${k.overnights != null ? kpi("Übernachtungen", fmtShort(k.overnights), "2024") : ""}
    </div>
    <div class="ranks">${seal(kreisRank(app, k, "population"), 6, "Einwohner")}${seal(gdpR, 6, "BIP")}${seal(kreisRank(app, k, "income_per_capita"), 6, "Einkommen")}${seal(kreisRank(app, k, "density"), 6, "Dichte")}</div>
    <section><h3>Größte Gemeinden</h3><div class="bars">${cs.slice(0, 8).map(c => `<div class="bar"><button class="linkish lbl" data-city="${c.id}" style="text-align:left">${esc(c.name)}</button><span class="t"><i style="width:${100 * c.population / cs[0].population}%;--c:${KREIS_COLORS[ki]}"></i></span><span class="n">${fmtShort(c.population)}</span></div>`).join("")}</div></section>
    ${srcLine(app, ["gv_isys", "vgrdl"])}`;
  const economy = `
    <div class="kpis">${kpi("Erwerbstätige", fmtShort(k.workers), "am Arbeitsort")}${kpi("BIP-Wachstum", (k.gdp_growth_5y > 0 ? "+" : "") + fmtPct(k.gdp_growth_5y, 0), "2019 bis " + k.gdp_year + ", nominal")}${kpi("Verfügb. Einkommen", fmtInt(k.income_per_capita) + " €", "je Einwohner " + (k.income_year ?? ""))}${kpi("Produktivität", fmtInt(k.gdp / k.workers) + " €", "BIP je Erwerbstätigen")}</div>
    ${sectorBlock(app, k)}${econBlock(app, k)}${srcLine(app, ["vgrdl", "genesis"])}`;
  const places = `<table class="data"><thead><tr><th>Gemeinde</th><th class="n">Einw.</th><th class="n">Jobs</th><th class="n">CDU</th><th class="n">AfD</th></tr></thead><tbody>${cs.map(c => `<tr><td><button class="linkish" data-city="${c.id}">${esc(c.name)}</button></td><td class="n">${fmtShort(c.population)}</td><td class="n">${fmtShort(c.emp_work)}</td><td class="n">${fmtPct(c.vote?.cdu, 0)}</td><td class="n">${fmtPct(c.vote?.afd, 0)}</td></tr>`).join("")}</tbody></table>`;
  return head(k.ags === "08111" ? "Stadtkreis" : "Landkreis", k.name, `${k.gemeinden} Gemeinden · Kennzeichen ${k.short}`) + t.html +
    `<div class="panel-body">${section("overview", t.cur, overview)}${section("economy", t.cur, economy)}${section("politics", t.cur, `<div class="kpis">${kpi("Wahlbeteiligung", fmtPct(k.turnout), "BTW 2025")}</div>` + voteBlock(k.vote, reg.vote, "Zweitstimmen 2025") + srcLine(app, ["btw25"]))}${section("places", t.cur, places)}</div>`;
}

// ── Region ───────────────────────────────────────────────────────────────────
export function regionPanel(app) {
  const r = app.region;
  const t = tabs([["overview", "Überblick"], ["economy", "Wirtschaft"], ["politics", "Politik"]], app.lastTab);
  const top = [...app.cities].sort((a, b) => b.emp_work - a.emp_work).slice(0, 8);
  const overview = `
    <div class="kpis">
      ${kpi("Einwohner", fmtInt(r.population), `${fmtInt(r.density)} je km²`)}
      ${kpi("Fläche", fmtInt(r.area_km2) + " km²", `${r.gemeinden} Gemeinden in 6 Kreisen`)}
      ${kpi("BIP " + r.gdp_year, fmtShort(r.gdp) + " €", `${fmtInt(r.gdp / r.population)} € je Einwohner`)}
      ${kpi("Erwerbstätige", fmtShort(r.workers), "am Arbeitsort")}
    </div>
    <section><h3>Kreise</h3><div class="bars">${app.kreise.map((k, i) => `<div class="bar"><button class="linkish lbl" data-kreis="${i}" style="text-align:left">${esc(k.name)}</button><span class="t"><i style="width:${100 * k.population / 620000}%;--c:${KREIS_COLORS[i]}"></i></span><span class="n">${fmtShort(k.population)}</span></div>`).join("")}</div></section>
    <section><h3>Größte Arbeitsorte</h3><div class="bars">${top.map(c => `<div class="bar"><button class="linkish lbl" data-city="${c.id}" style="text-align:left">${esc(c.name)}</button><span class="t"><i style="width:${100 * c.emp_work / top[0].emp_work}%;--c:${KREIS_COLORS[c.kreis]}"></i></span><span class="n">${fmtShort(c.emp_work)}</span></div>`).join("")}</div></section>
    ${srcLine(app, ["gv_isys", "vgrdl", "ba_gemband"])}`;
  return head("Region", "Region Stuttgart", "Stadt Stuttgart und die Landkreise Böblingen, Esslingen, Göppingen, Ludwigsburg und Rems-Murr") + t.html +
    `<div class="panel-body">${section("overview", t.cur, overview)}${section("economy", t.cur, sectorBlock(app, r) + econBlock(app, r) + srcLine(app, ["vgrdl", "genesis"]))}${section("politics", t.cur, `<div class="kpis">${kpi("Wahlbeteiligung", fmtPct(r.turnout), "BTW 2025")}</div>` + voteBlock(r.vote, null, "Zweitstimmen 2025") + mdbBlock(app, Object.keys(r.wahlkreise ?? {}).map(Number)) + srcLine(app, ["btw25", "abgeordnetenwatch"]))}</div>`;
}

// ── Wunder ───────────────────────────────────────────────────────────────────
export function wonderPanel(app, w) {
  const c = app.byId.get(w.city), m = w.metrics ?? {};
  const rule = app.wonders.rules.find(r => r.kind === w.kind);
  const k = [];
  if (m.employees) k.push(kpi("Beschäftigte", fmtShort(m.employees.value), m.employees.year ? "Stand " + m.employees.year : "weltweit"));
  if (m.students) k.push(kpi("Studierende", fmtShort(m.students.value), m.students.year ? "Stand " + m.students.year : ""));
  if (m.visitors) k.push(kpi("Besucher", fmtShort(m.visitors.value), "im Jahr " + m.visitors.year));
  if (m.revenue) k.push(kpi("Umsatz", fmtShort(m.revenue.value) + " €", m.revenue.year ? "Stand " + m.revenue.year : ""));
  if (m.inception) k.push(kpi(w.kind === "company" ? "Gegründet" : "Seit", esc(m.inception), ""));
  if (m.height_m) k.push(kpi("Höhe", fmtInt(m.height_m) + " m", ""));
  return head(esc(w.kind_label), w.name, esc(w.desc)) + `<div class="panel-body">
    ${k.length ? `<div class="kpis">${k.join("")}</div>` : ""}
    ${c ? `<p>Liegt in <button class="linkish" data-city="${c.id}">${esc(c.name)}</button> (${esc(app.kreise[c.kreis].name)}).</p>` : ""}
    ${rule ? `<section><h3>Warum ein Wunder?</h3><p>${esc(rule.text)}</p></section>` : ""}
    <section><h3>Mehr</h3><p>${w.wikipedia ? `<a href="${safeUrl(w.wikipedia)}" target="_blank" rel="noopener">Wikipedia</a> · ` : ""}<a href="${safeUrl(w.wikidata)}" target="_blank" rel="noopener">Wikidata ${esc(w.id)}</a></p></section>
    <p class="src">${esc(app.wonders.note)}</p></div>`;
}
