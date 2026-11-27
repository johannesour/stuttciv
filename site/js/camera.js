// Kamera: Mittelpunkt (x, y) in Weltpixeln und Zoom z (Bildschirmpixel pro Weltpixel)
export class Camera {
  constructor(worldW, worldH) {
    this.ww = worldW; this.wh = worldH;
    this.x = worldW / 2; this.y = worldH / 2; this.z = 0.3;
    this.minZ = 0.08; this.maxZ = 6;
    this.vw = 1; this.vh = 1;
    this.anim = null;
  }
  resize(w, h) { this.vw = w; this.vh = h; this.minZ = Math.min(w / this.ww, h / this.wh) * 0.85; this.clamp(); }
  fit(pad = 0.92) { this.z = Math.min(this.vw / this.ww, this.vh / this.wh) * pad; this.x = this.ww / 2; this.y = this.wh / 2; this.clamp(); }
  toScreen(x, y) { return [(x - this.x) * this.z + this.vw / 2, (y - this.y) * this.z + this.vh / 2]; }
  toWorld(sx, sy) { return [(sx - this.vw / 2) / this.z + this.x, (sy - this.vh / 2) / this.z + this.y]; }
  view() {
    const hw = this.vw / 2 / this.z, hh = this.vh / 2 / this.z;
    return [this.x - hw, this.y - hh, this.x + hw, this.y + hh];
  }
  clamp() {
    this.z = Math.max(this.minZ, Math.min(this.maxZ, this.z));
    this.x = Math.max(0, Math.min(this.ww, this.x));
    this.y = Math.max(0, Math.min(this.wh, this.y));
  }
  zoomAt(sx, sy, factor) {
    const [wx, wy] = this.toWorld(sx, sy);
    this.z *= factor; this.clamp();
    const [nx, ny] = this.toWorld(sx, sy);
    this.x += wx - nx; this.y += wy - ny; this.clamp();
  }
  pan(dx, dy) { this.x -= dx / this.z; this.y -= dy / this.z; this.clamp(); }
  flyTo(x, y, z, ms = 700) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { this.x = x; this.y = y; this.z = z; this.clamp(); return; }
    this.anim = { from: [this.x, this.y, Math.log(this.z)], to: [x, y, Math.log(z)], t0: performance.now(), ms };
  }
  step(now) {
    if (!this.anim) return false;
    const a = this.anim, t = Math.min(1, (now - a.t0) / a.ms), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    this.x = a.from[0] + (a.to[0] - a.from[0]) * e;
    this.y = a.from[1] + (a.to[1] - a.from[1]) * e;
    this.z = Math.exp(a.from[2] + (a.to[2] - a.from[2]) * e);
    this.clamp();
    if (t >= 1) this.anim = null;
    return true;
  }
}
