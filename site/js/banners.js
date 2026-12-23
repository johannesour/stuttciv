// Gemeinde-Banner als DOM-Elemente mit Kollisions-LOD
import { KREIS_COLORS } from "./core/domain/kreis.js";
import { fmtShort, esc } from "./format.js";

export class Banners {
  constructor(root, cities, cam, onClick) {
    this.root = root; this.cam = cam; this.cities = cities;
    this.els = cities.map(c => {
      const el = document.createElement("button");
      el.className = "banner" + (c.capital ? " capital" : "");
      el.style.setProperty("--kc", KREIS_COLORS[c.kreis]);
      el.innerHTML = `<span class="pop">${fmtShort(c.population)}</span><span class="name">${esc(c.name.replace(/ am Neckar| an der Fils| an der Rems| im Remstal/, ""))}</span>`;
      el.title = `${c.name} · ${c.population.toLocaleString("de-DE")} Einwohner`;
      el.addEventListener("click", e => { e.stopPropagation(); onClick(c); });
      root.appendChild(el);
      return el;
    });
    this.order = cities.map((c, i) => i).sort((a, b) => cities[b].population - cities[a].population);
    this.active = -1;
    this.hidden = false;
  }

  setActive(id) {
    this.els.forEach((el, i) => el.classList.toggle("active", this.cities[i].id === id));
  }

  update() {
    const cam = this.cam, placed = [];
    const z = cam.z;
    // Mindestgröße: Banner nur zeigen, wenn genug Platz
    const small = z < 0.5;
    for (const i of this.order) {
      const c = this.cities[i], el = this.els[i];
      if (this.hidden) { el.style.display = "none"; continue; }
      const [sx, sy] = cam.toScreen(c.x, c.y);
      const w = (c.name.length * (small ? 6.2 : 7.4) + 44), h = small ? 18 : 22;
      const box = [sx - w / 2, sy - h - 6, sx + w / 2, sy - 6];
      const off = box[2] < -50 || box[0] > cam.vw + 50 || box[3] < -30 || box[1] > cam.vh + 30;
      const minPop = z < 0.18 ? 50000 : z < 0.28 ? 20000 : z < 0.45 ? 8000 : 0;
      let show = !off && (c.population >= minPop || c.capital);
      if (show) for (const p of placed) if (box[0] < p[2] + 4 && box[2] > p[0] - 4 && box[1] < p[3] + 3 && box[3] > p[1] - 3) { show = false; break; }
      if (!show) { el.style.display = "none"; continue; }
      placed.push(box);
      el.style.display = "";
      el.classList.toggle("small", small);
      el.style.transform = `translate(${(box[0]).toFixed(1)}px, ${(box[1]).toFixed(1)}px)`;
    }
  }
}
