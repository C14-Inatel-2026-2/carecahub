import { FLUID_BACKGROUND_CONFIG as C } from "./fluid-background.config";

type RGB = readonly [number, number, number];
type Field = Float32Array;
type Splat = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: RGB;
  amount: number;
};
const clamp = (x: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, x));
const rgb = (hex: string): RGB =>
  [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  ) as unknown as RGB;
const palette = C.colors.map(rgb);

export function getFluidGridDimensions(
  width: number,
  height: number,
  devicePixelRatio = 1,
) {
  const density = Math.min(
    Math.max(devicePixelRatio, 1),
    C.maxResolution / C.resolution,
  );
  const longestSide = Math.min(C.resolution * density, C.maxResolution);
  const scale = longestSide / Math.max(width, height);
  return {
    width: Math.max(24, Math.round(width * scale)),
    height: Math.max(24, Math.round(height * scale)),
  };
}

/** Semi-Lagrangian advection + vorticity confinement + Jacobi pressure projection.
 * Coordinates and velocities are in grid cells, with positive y pointing down. */
export class FluidSimulation {
  readonly width: number;
  readonly height: number;
  private u: Field;
  private v: Field;
  private u2: Field;
  private v2: Field;
  private p: Field;
  private p2: Field;
  private div: Field;
  private curl: Field;
  private dye: Field[];
  private dye2: Field[];
  private image: ImageData;
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = width;
    this.height = height;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D unavailable");
    this.ctx = ctx;
    const field = () => new Float32Array(width * height);
    this.u = field();
    this.v = field();
    this.u2 = field();
    this.v2 = field();
    this.p = field();
    this.p2 = field();
    this.div = field();
    this.curl = field();
    this.dye = [field(), field(), field()];
    this.dye2 = [field(), field(), field()];
    this.image = ctx.createImageData(width, height);
  }

  splat(s: Splat) {
    const w = this.width,
      h = this.height;
    const x = s.x * (w - 1),
      y = s.y * (h - 1);
    const radius = Math.max(1.5, Math.min(w, h) * C.pointerRadius);
    const extent = Math.ceil(radius * 3),
      rr = 2 * radius * radius;
    for (
      let j = Math.max(1, Math.floor(y - extent));
      j <= Math.min(h - 2, Math.ceil(y + extent));
      j++
    ) {
      for (
        let i = Math.max(1, Math.floor(x - extent));
        i <= Math.min(w - 2, Math.ceil(x + extent));
        i++
      ) {
        const k = j * w + i,
          d = Math.exp(-((i - x) ** 2 + (j - y) ** 2) / rr);
        this.u[k] = clamp(this.u[k] + s.vx * w * d, -w * 3, w * 3);
        this.v[k] = clamp(this.v[k] + s.vy * h * d, -h * 3, h * 3);
        for (let c = 0; c < 3; c++)
          this.dye[c][k] = Math.min(
            8,
            this.dye[c][k] + s.color[c] * s.amount * d,
          );
      }
    }
  }

  private sample(f: Field, x: number, y: number) {
    const w = this.width,
      h = this.height;
    x = clamp(x, 0, w - 1.001);
    y = clamp(y, 0, h - 1.001);
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      k = j * w + i;
    return (
      (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) +
      (f[k + w] * (1 - a) + f[k + w + 1] * a) * b
    );
  }

  private velocityBoundary() {
    const w = this.width,
      h = this.height;
    for (let x = 0; x < w; x++) {
      this.v[x] = this.v[(h - 1) * w + x] = 0;
      this.u[x] = this.u[w + x];
      this.u[(h - 1) * w + x] = this.u[(h - 2) * w + x];
    }
    for (let y = 0; y < h; y++) {
      const k = y * w;
      this.u[k] = this.u[k + w - 1] = 0;
      this.v[k] = this.v[k + 1];
      this.v[k + w - 1] = this.v[k + w - 2];
    }
  }

  step(dt: number) {
    const w = this.width,
      h = this.height;
    const vd = Math.exp(-C.velocityDissipation * dt),
      dd = Math.exp(-C.dyeDissipation * dt);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = y * w + x,
          bx = x - this.u[k] * dt,
          by = y - this.v[k] * dt;
        this.u2[k] = this.sample(this.u, bx, by) * vd;
        this.v2[k] = this.sample(this.v, bx, by) * vd;
      }
    [this.u, this.u2] = [this.u2, this.u];
    [this.v, this.v2] = [this.v2, this.v];
    this.velocityBoundary();
    // Curl and confinement restore small eddies lost by numerical diffusion.
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const k = y * w + x;
        this.curl[k] =
          0.5 * (this.v[k + 1] - this.v[k - 1] - this.u[k + w] + this.u[k - w]);
      }
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const k = y * w + x;
        const gx =
          0.5 * (Math.abs(this.curl[k + 1]) - Math.abs(this.curl[k - 1]));
        const gy =
          0.5 * (Math.abs(this.curl[k + w]) - Math.abs(this.curl[k - w]));
        const m = Math.hypot(gx, gy) + 1e-5;
        const f = clamp(this.curl[k] * C.curl * dt, -12, 12) / m;
        this.u[k] += gy * f;
        this.v[k] -= gx * f;
      }
    this.velocityBoundary();
    // Divergence -> Jacobi pressure solve -> subtract pressure gradient.
    this.p.fill(0);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const k = y * w + x;
        this.div[k] =
          0.5 * (this.u[k + 1] - this.u[k - 1] + this.v[k + w] - this.v[k - w]);
      }
    for (let n = 0; n < C.pressureIterations; n++) {
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
          const k = y * w + x;
          this.p2[k] =
            (this.p[x === 1 ? k : k - 1] +
              this.p[x === w - 2 ? k : k + 1] +
              this.p[y === 1 ? k : k - w] +
              this.p[y === h - 2 ? k : k + w] -
              this.div[k]) *
            0.25;
        }
      [this.p, this.p2] = [this.p2, this.p];
    }
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const k = y * w + x;
        this.u[k] -=
          0.5 * (this.p[x === w - 2 ? k : k + 1] - this.p[x === 1 ? k : k - 1]);
        this.v[k] -=
          0.5 * (this.p[y === h - 2 ? k : k + w] - this.p[y === 1 ? k : k - w]);
      }
    this.velocityBoundary();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = y * w + x,
          bx = x - this.u[k] * dt,
          by = y - this.v[k] * dt;
        for (let c = 0; c < 3; c++)
          this.dye2[c][k] = this.sample(this.dye[c], bx, by) * dd;
      }
    [this.dye, this.dye2] = [this.dye2, this.dye];
  }

  render() {
    const light = document.documentElement.classList.contains("light");
    const bg = rgb(light ? C.lightBackground : C.background);
    const data = this.image.data;
    for (let i = 0; i < this.width * this.height; i++) {
      const k = i * 4;
      const peak = Math.max(this.dye[0][i], this.dye[1][i], this.dye[2][i]);
      const tone = peak > 1e-6 ? (1 - Math.exp(-peak * 1.35)) / peak : 0;
      for (let c = 0; c < 3; c++) {
        const ink = this.dye[c][i] * tone;
        data[k + c] =
          255 *
          (light ? bg[c] * (1 - peak * tone) + ink : bg[c] + (1 - bg[c]) * ink);
      }
      data[k + 3] = 255;
    }
    this.ctx.putImageData(this.image, 0, 0);
  }
}

/** Owns the frame loop, viewport resize and all input listeners. */
export function mountFluid(
  canvas: HTMLCanvasElement,
  interactive = true,
): () => void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let sim: FluidSimulation | undefined;
  let raf = 0,
    previous = 0,
    elapsed = 0,
    visible = true,
    stopped = false;
  let lastPointer = -Infinity;
  const pointers = new Map<
    number,
    { x: number; y: number; time: number; phase: number }
  >();
  const colorsAt = (phase: number): RGB => {
    const p = ((phase % palette.length) + palette.length) % palette.length;
    const a = palette[Math.floor(p)],
      b = palette[(Math.floor(p) + 1) % palette.length],
      t = p % 1;
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  };
  function resize() {
    if (stopped) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 2 || height < 2) return;
    const { width: w, height: h } = getFluidGridDimensions(
      width,
      height,
      window.devicePixelRatio,
    );
    if (sim?.width === w && sim.height === h) return;
    try {
      sim = new FluidSimulation(canvas, w, h);
      // Initial color, so the background is not empty on mount.
      if (C.ambient) {
        for (let i = 0; i < palette.length; i++) {
          const a = (i * Math.PI * 2) / palette.length;
          sim.splat({
            x: 0.5 + 0.23 * Math.cos(a),
            y: 0.5 + 0.27 * Math.sin(a),
            vx: -0.17 * Math.sin(a),
            vy: 0.17 * Math.cos(a),
            color: palette[i],
            amount: C.ambientStrength * 2,
          });
        }
      }
      sim.render();
    } catch {
      sim = undefined;
    }
  }
  function pointer(e: PointerEvent) {
    if (
      !interactive ||
      !sim ||
      !visible ||
      (C.respectReducedMotion && reduced.matches) ||
      document.hidden
    )
      return;
    const r = canvas.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) {
      pointers.delete(e.pointerId);
      return;
    }
    const t = performance.now(),
      old = pointers.get(e.pointerId);
    const fresh = !old || t - old.time > 140 || e.type === "pointerdown";
    const phase = fresh
      ? elapsed * 0.55
      : old.phase + Math.hypot(x - old.x, y - old.y) * 5;
    pointers.set(e.pointerId, { x, y, time: t, phase });
    lastPointer = t;
    if (fresh) {
      sim.splat({
        x,
        y,
        vx: 0,
        vy: 0,
        color: colorsAt(phase),
        amount: C.dyeAmount * 0.35,
      });
      return;
    }
    const dx = x - old.x,
      dy = y - old.y,
      distance = Math.hypot(dx, dy);
    if (distance < 0.0005) return;
    const dt = Math.max(0.012, (t - old.time) / 1000);
    const count = Math.min(12, Math.max(1, Math.ceil(distance / 0.022)));
    for (let i = 1; i <= count; i++)
      sim.splat({
        x: old.x + (dx * i) / count,
        y: old.y + (dy * i) / count,
        vx: clamp((dx / dt) * C.pointerForce, -2, 2) / Math.sqrt(count),
        vy: clamp((dy / dt) * C.pointerForce, -2, 2) / Math.sqrt(count),
        color: colorsAt(phase),
        amount: (C.dyeAmount * Math.min(1, distance * 45)) / Math.sqrt(count),
      });
  }
  const forget = (e: PointerEvent) => pointers.delete(e.pointerId);
  const clear = () => {
    pointers.clear();
  };
  const active = () =>
    !stopped &&
    visible &&
    !document.hidden &&
    !(C.respectReducedMotion && reduced.matches);
  function frame(now: number) {
    raf = 0;
    if (!active()) return;
    if (!previous) previous = now;
    const delta = (now - previous) / 1000;
    if (delta >= 1 / C.maxFps - 0.001) {
      previous = now;
      const dt = Math.min(delta, 0.05);
      elapsed += dt;
      if (sim) {
        if (C.ambient && now - lastPointer > 650) {
          const t = elapsed * 0.44;
          for (let i = 0; i < 2; i++) {
            const a = t + i * Math.PI;
            sim.splat({
              x: 0.5 + 0.26 * Math.cos(a),
              y: 0.5 + 0.31 * Math.sin(a * 1.13),
              vx: -0.1 * Math.sin(a) * C.ambientStrength,
              vy: 0.12 * Math.cos(a * 1.13) * C.ambientStrength,
              color: colorsAt(t + i * 1.7),
              amount: dt * C.ambientStrength * 2.0,
            });
          }
        }
        sim.step(dt);
        sim.render();
      }
    }
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    if (!active()) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      previous = 0;
      clear();
    } else if (!raf) {
      previous = 0;
      raf = requestAnimationFrame(frame);
    }
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? false;
    sync();
  });
  io.observe(canvas);
  // Listen on window so the canvas never intercepts links, inputs or scrolling.
  if (interactive) {
    window.addEventListener("pointermove", pointer, {
      passive: true,
      capture: true,
    });
    window.addEventListener("pointerdown", pointer, {
      passive: true,
      capture: true,
    });
    window.addEventListener("pointerup", forget, true);
    window.addEventListener("pointercancel", forget, true);
    window.addEventListener("blur", clear);
  }
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  sync();
  return () => {
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    clear();
    window.removeEventListener("pointermove", pointer, true);
    window.removeEventListener("pointerdown", pointer, true);
    window.removeEventListener("pointerup", forget, true);
    window.removeEventListener("pointercancel", forget, true);
    window.removeEventListener("blur", clear);
    document.removeEventListener("visibilitychange", sync);
    reduced.removeEventListener("change", sync);
  };
}
