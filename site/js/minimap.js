// Übersichtskarte: einmal vorgezeichnet, Sichtrahmen live
export class Minimap {
  constructor(canvas, world, grid, terrain, cam) {
    this.cv = canvas; this.cam = cam; this.w = world; this.g = grid;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    canvas.width = r.width * dpr; canvas.height = r.height * dpr;
    this.s = Math.min(canvas.width / world.width, canvas.height / world.height);
    this.ox = (canvas.width - world.width * this.s) / 2; this.oy = (canvas.height - world.height * this.s) / 2;
    this.base = document.createElement("canvas");
    this.base.width = canvas.width; this.base.height = canvas.height;
    const b = this.base.getContext("2d");
    b.fillStyle = "#1f3a4a"; b.fillRect(0, 0, canvas.width, canvas.height);
    b.setTransform(this.s, 0, 0, this.s, this.ox, this.oy);
    for (let i = 0; i < grid.N; i++) {
      const c = terrain.fill(i);
      b.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
      b.beginPath(); grid.path(b, i, 1.08); b.fill();
    }
    this.ctx = canvas.getContext("2d");
    let down = false;
    const go = e => {
      const rr = canvas.getBoundingClientRect();
      const x = ((e.clientX - rr.left) * canvas.width / rr.width - this.ox) / this.s;
      const y = ((e.clientY - rr.top) * canvas.height / rr.height - this.oy) / this.s;
      cam.x = x; cam.y = y; cam.clamp(); this.onMove?.();
    };
    canvas.addEventListener("pointerdown", e => { down = true; canvas.setPointerCapture(e.pointerId); go(e); });
    canvas.addEventListener("pointermove", e => down && go(e));
    canvas.addEventListener("pointerup", () => down = false);
  }
  setBorders(paths) { // Regionsgrenze drüber
    const b = this.base.getContext("2d");
    b.setTransform(this.s, 0, 0, this.s, this.ox, this.oy);
    b.strokeStyle = "#e8b923"; b.lineWidth = 1.5 / this.s; b.stroke(paths.region);
    b.strokeStyle = "rgba(239,230,207,.6)"; b.lineWidth = .8 / this.s; b.stroke(paths.kreis);
  }
  draw() {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.base, 0, 0);
    const [x0, y0, x1, y1] = this.cam.view();
    c.strokeStyle = "#efe6cf"; c.lineWidth = 1.5 * (devicePixelRatio > 1 ? 2 : 1);
    c.strokeRect(this.ox + x0 * this.s, this.oy + y0 * this.s, (x1 - x0) * this.s, (y1 - y0) * this.s);
  }
}
