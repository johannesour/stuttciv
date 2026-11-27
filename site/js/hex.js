// Spitz-oben-Hexgitter (odd-r), identisch zu pipeline/hexgrid.py
export const SQ3 = Math.sqrt(3);

export class Grid {
  constructor(g) {
    this.R = g.radius; this.cols = g.cols; this.rows = g.rows; this.N = g.cols * g.rows;
    this.W = SQ3 * this.R;
    this.cx = new Float32Array(this.N); this.cy = new Float32Array(this.N);
    for (let i = 0; i < this.N; i++) {
      const r = (i / this.cols) | 0, c = i % this.cols;
      this.cx[i] = this.W * (c + 0.5 * (r & 1)) + this.W / 2;
      this.cy[i] = 1.5 * this.R * r + this.R;
    }
    // Ecken relativ zur Mitte (spitz oben, im Uhrzeigersinn ab oben)
    this.corners = [];
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 180 * (60 * k - 90);
      this.corners.push([Math.cos(a) * this.R, Math.sin(a) * this.R]);
    }
  }
  // Nachbarn in Reihenfolge der Kanten: Kante k liegt zwischen Ecke k und k+1
  // Ecken: 0 oben, 1 oben-rechts, 2 unten-rechts, 3 unten, 4 unten-links, 5 oben-links
  // Kanten: 0 NO, 1 O, 2 SO, 3 SW, 4 W, 5 NW
  neighbor(i, k) {
    const r = (i / this.cols) | 0, c = i % this.cols, odd = r & 1;
    const d = odd
      ? [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 0], [0, -1]][k]
      : [[0, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1]][k];
    const cc = c + d[0], rr = r + d[1];
    if (cc < 0 || rr < 0 || cc >= this.cols || rr >= this.rows) return -1;
    return rr * this.cols + cc;
  }
  cellAt(x, y) {
    x -= this.W / 2; y -= this.R;
    const q = (SQ3 / 3 * x - y / 3) / this.R, r = (2 / 3 * y) / this.R;
    let rx = Math.round(q), rz = Math.round(r), ry = Math.round(-q - r);
    const dx = Math.abs(rx - q), dy = Math.abs(ry - (-q - r)), dz = Math.abs(rz - r);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy <= dz) rz = -rx - ry;
    const row = rz, col = rx + (rz - (rz & 1)) / 2;
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return -1;
    return row * this.cols + col;
  }
  path(ctx, i, scale = 1) {
    const x = this.cx[i], y = this.cy[i], C = this.corners;
    ctx.moveTo(x + C[0][0] * scale, y + C[0][1] * scale);
    for (let k = 1; k < 6; k++) ctx.lineTo(x + C[k][0] * scale, y + C[k][1] * scale);
    ctx.closePath();
  }
  // Zellen in einem Welt-Rechteck
  cellsIn(x0, y0, x1, y1) {
    const out = [];
    const r0 = Math.max(0, Math.floor((y0 - 2 * this.R) / (1.5 * this.R)));
    const r1 = Math.min(this.rows - 1, Math.ceil(y1 / (1.5 * this.R)));
    const c0 = Math.max(0, Math.floor(x0 / this.W) - 1);
    const c1 = Math.min(this.cols - 1, Math.ceil(x1 / this.W));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(r * this.cols + c);
    return out;
  }
}

// Deterministischer Zufall je Zelle
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
