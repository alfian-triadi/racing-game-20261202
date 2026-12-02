// Track geometry: a closed Catmull-Rom spline through the control points,
// sampled into a dense centreline. Provides distance-to-centreline queries,
// the racing line, checkpoints and the start/finish line.
import { CONFIG } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const pts = CONFIG.trackPoints;
    const n = pts.length;
    this.samples = [];
    const stepsPerSegment = 24;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < stepsPerSegment; s++) {
        this.samples.push(catmullRom(p0, p1, p2, p3, s / stepsPerSegment));
      }
    }
    this.count = this.samples.length;
    // Cumulative distance along the centreline and per-sample heading.
    this.cum = new Float64Array(this.count + 1);
    this.heading = new Float64Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const a = this.samples[i];
      const b = this.samples[(i + 1) % this.count];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const d = Math.hypot(dx, dy);
      this.cum[i + 1] = this.cum[i] + d;
      this.heading[i] = Math.atan2(dy, dx);
    }
    this.length = this.cum[this.count];
    // Checkpoints: 8 gates evenly spaced by distance, gate 0 is the start line.
    this.gates = [];
    for (let g = 0; g < 8; g++) {
      const dist = (g / 8) * this.length;
      this.gates.push(this.sampleAt(dist));
    }
    // World bounds for the grass backdrop.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of this.samples) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    this.bounds = {
      minX: minX - 1200,
      maxX: maxX + 1200,
      minY: minY - 1200,
      maxY: maxY + 1200,
    };
  }

  sampleAt(distance) {
    let d = ((distance % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.count;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= d) lo = mid;
      else hi = mid;
    }
    const segLen = this.cum[lo + 1] - this.cum[lo];
    const t = segLen > 0 ? (d - this.cum[lo]) / segLen : 0;
    const a = this.samples[lo];
    const b = this.samples[(lo + 1) % this.count];
    return {
      index: lo,
      distance: d,
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      heading: this.heading[lo],
    };
  }

  // Nearest centreline sample to a point; returns distance along track,
  // lateral offset (positive = left of travel direction) and radial gap.
  nearest(x, y) {
    let best = -1;
    let bestD2 = Infinity;
    // Coarse pass over every 4th sample, then refine around the winner.
    for (let i = 0; i < this.count; i += 4) {
      const dx = this.samples[i][0] - x;
      const dy = this.samples[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    for (let k = -4; k <= 4; k++) {
      const i = (best + k + this.count) % this.count;
      const dx = this.samples[i][0] - x;
      const dy = this.samples[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const [sx, sy] = this.samples[best];
    const h = this.heading[best];
    const dx = x - sx;
    const dy = y - sy;
    const along = dx * Math.cos(h) + dy * Math.sin(h);
    const lateral = -dx * Math.sin(h) + dy * Math.cos(h);
    return {
      index: best,
      distance: this.cum[best] + along,
      lateral,
      gap: Math.hypot(dx, dy),
      onTrack: Math.abs(lateral) <= CONFIG.trackHalfWidth,
    };
  }

  // Which checkpoint gate a car at `distance` has just passed.
  gateIndex(distance) {
    const d = ((distance % this.length) + this.length) % this.length;
    return Math.floor((d / this.length) * 8) % 8;
  }
}
