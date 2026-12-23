// Suchfeld mit Trefferliste für beide Looks: Tippen, Pfeiltasten, Eingabe, Escape, Klick
//   pool: () => Einträge (core/domain/places.js), sub: Unterzeile eines Treffers, onPick(Treffer), onClose() nach Auswahl, Escape oder Verlassen
import { esc } from "../format.js";
import { search } from "../core/domain/search.js";

export class SearchBox {
  constructor(input, list, { pool, limit = 9, sub = it => it.sub, none = "", onPick, onClose }) {
    Object.assign(this, { input, list, sub, none });
    this.items = []; this.idx = 0;
    const pick = i => { const it = this.items[i]; if (it) { this.clear(); input.blur(); onClose?.(); onPick(it); } };
    input.addEventListener("input", () => { this.idx = 0; this.items = search(pool(), input.value, limit); this.render(); });
    input.addEventListener("keydown", e => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) { this.idx = Math.max(0, Math.min(this.items.length - 1, this.idx + step)); this.render(); e.preventDefault(); }
      if (e.key === "Enter") pick(this.idx);
      // Escape schließt nur die Suche, nicht auch noch das Panel dahinter
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.clear(); input.blur(); onClose?.(); }
    });
    // pointerdown statt click, damit das Feld vorher nicht den Fokus verliert
    list.addEventListener("pointerdown", e => { const li = e.target.closest("li[data-i]"); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
    // Verzögert, damit Klicks in der Liste ankommen. Wurde das Feld inzwischen wieder betreten, bleibt die Liste offen.
    input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) { list.hidden = true; onClose?.(); } }, 150));
    input.addEventListener("focus", () => this.render());
  }
  clear() { this.input.value = ""; this.items = []; this.idx = 0; this.render(); }
  render() {
    const empty = this.none && this.input.value.trim() ? `<li class="none">${esc(this.none)}</li>` : "";
    this.list.innerHTML = this.items.map((it, i) => `<li role="option" aria-selected="${i === this.idx}" data-i="${i}"><span>${esc(it.label)}</span><small>${esc(this.sub(it))}</small></li>`).join("") || empty;
    this.list.hidden = !this.list.innerHTML;
  }
}
