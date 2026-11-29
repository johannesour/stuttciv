// Willkommenskarte für Erstbesucher, passend zum aktiven Look. Erscheint einmal; über „Hilfe“ erneut aufrufbar.
const KEY = "stuttciv-welcomed";

const TEXT = {
  civ: {
    eyebrow: "Willkommen",
    title: "Die Region Stuttgart als Strategiespiel",
    lead: "179 Gemeinden, 2,78 Millionen Menschen, sechs Kreise. Gelände, Städte und jede Zahl stammen aus offenen Daten.",
    steps: [
      ["Gemeinde anklicken", "Ein Klick auf ein Banner oder eine Fläche öffnet den Steckbrief: Einwohner, Arbeit, Wahl, Bürgermeister."],
      ["Linse wählen", "Die Leiste unten färbt die Karte nach Miete, Dichte, Wahl, Solar und 50 weiteren Kennzahlen."],
      ["Look wechseln", "Oben links schaltest du zwischen Civ und Sci-Fi um, auch mit der Taste T."],
    ],
    start: "Mit Stuttgart starten", explore: "Selbst erkunden",
    fine: "Ziehen verschiebt die Karte, Mausrad oder zwei Finger zoomen. Mit / suchst du nach Orten.",
  },
  scifi: {
    eyebrow: "Briefing · Sektor 0711",
    title: "Region Stuttgart als Holo-Leitstand",
    lead: "179 Kolonien (Gemeinden) in sechs Sektoren (Kreisen). Höhe und Farbe der Säulen zeigen echte Daten aus offenen Quellen.",
    steps: [
      ["Kolonie anvisieren", "Klick auf einen Leuchtpfeiler oder eine Fläche öffnet das Dossier mit Telemetrie, Wahl und Steuerverlauf."],
      ["Scan-Modus wählen", "Links (am Handy unten) oder mit den Tasten 1–8. „Alle Scans“ zeigt alle 55 Kennzahlen."],
      ["Look wechseln", "Oben links geht es zurück zur Civ-Karte, auch mit der Taste T."],
    ],
    start: "Nexus Stuttgart anvisieren", explore: "Frei scannen",
    fine: "Ziehen verschiebt, Mausrad oder zwei Finger zoomen. Die Goldpunkte sind Pendlerströme.",
  },
};

export function seenWelcome() { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } }

export function showWelcome(look, { onStart, onExplore } = {}) {
  const el = document.getElementById("welcome"), t = TEXT[look] || TEXT.civ;
  const prev = document.activeElement;
  el.innerHTML = `<div class="welcome-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
    <button class="close" aria-label="Schließen">✕</button>
    <div class="eyebrow">${t.eyebrow}</div>
    <h2 id="welcome-title">${t.title}</h2>
    <p class="lead">${t.lead}</p>
    <ol>${t.steps.map(([b, s], i) => `<li><span class="num">${i + 1}</span><div><b>${b}</b><span>${s}</span></div></li>`).join("")}</ol>
    <div class="actions"><button class="btn primary" data-a="start">${t.start}</button><button class="btn" data-a="explore">${t.explore}</button></div>
    <p class="fine">${t.fine}</p>
  </div>`;
  el.hidden = false;
  const close = how => {
    el.hidden = true; el.innerHTML = ""; removeEventListener("keydown", onKey, true);
    try { localStorage.setItem(KEY, "1"); } catch { /* Speicher gesperrt */ }
    if (how === "start") onStart?.(); else onExplore?.();
    if (how !== "start") prev?.focus?.();
  };
  const onKey = e => { if (e.key === "Escape") { e.stopImmediatePropagation(); close("explore"); } };
  addEventListener("keydown", onKey, true);
  el.onclick = e => {
    if (e.target === el) return close("explore");
    const b = e.target.closest("[data-a], .close"); if (!b) return;
    close(b.dataset.a === "start" ? "start" : "explore");
  };
  el.querySelector(".btn.primary").focus();
}
