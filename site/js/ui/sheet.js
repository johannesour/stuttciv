// Info-Fläche für beide Looks (Steckbrief in Civ, Dossier in Sci-Fi): Inhalt zeigen, schließen, Reiter umschalten
// und Klicks verteilen. Der Inhalt ist fertiges HTML, Knöpfe nennen ihr Ziel als data-Attribut:
//   new Sheet(el, { onClose, onTab, actions: { city: id => …, lens: id => … } })      <button data-city="08111000">
export class Sheet {
  constructor(el, { onClose, onTab, actions = {} }) {
    this.el = el;
    const names = Object.keys(actions), any = names.map(n => `[data-${n}]`).join(",");
    el.addEventListener("click", e => {
      if (e.target.closest(".close")) return onClose();
      const tab = e.target.closest('[role="tab"]');
      if (tab) { this.tab(tab.dataset.t); return onTab?.(tab.dataset.t); }
      const b = any && e.target.closest(any), name = b && names.find(n => n in b.dataset);
      if (name) actions[name](b.dataset[name], b);
    });
  }
  get open() { return !this.el.hidden; }
  show(html) { this.el.innerHTML = html; this.el.hidden = false; this.el.scrollTop = 0; }
  hide() { this.el.hidden = true; this.el.innerHTML = ""; }
  tab(id) {
    this.el.querySelectorAll('[role="tab"]').forEach(t => t.setAttribute("aria-selected", t.dataset.t === id));
    this.el.querySelectorAll("[data-tab]").forEach(s => { s.hidden = s.dataset.tab !== id; });
  }
}
