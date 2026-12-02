// Canvas rendering: the ridge circuit, the cars, speed lines and skid marks,
// the HUD (lap counter, speed readout, position, timer), the minimap and
// the title, countdown, pause and finish screens.
import { CONFIG, VIEW } from './config.js';
import { Race } from './race.js';
import { mulberry32 } from './rng.js';

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.camera = { x: 0, y: 0 };
    this.skids = [];
    this.particles = [];
    this.decor = this.makeDecor();
    this.buttons = [];
  }

  makeDecor() {
    const random = mulberry32(4242);
    const trees = [];
    const { minX, maxX, minY, maxY } = this.track.bounds;
    for (let i = 0; i < 260; i++) {
      const x = minX + random() * (maxX - minX);
      const y = minY + random() * (maxY - minY);
      const near = this.track.nearest(x, y);
      if (near.gap < CONFIG.trackHalfWidth + 60) continue;
      trees.push({ x, y, r: 12 + random() * 14, shade: random() });
    }
    const stands = [];
    for (const dist of [0.02, 0.3, 0.55, 0.8]) {
      const s = this.track.sampleAt(dist * this.track.length);
      const nx = -Math.sin(s.heading);
      const ny = Math.cos(s.heading);
      stands.push({ x: s.x + nx * 170, y: s.y + ny * 170, angle: s.heading });
    }
    return { trees, stands };
  }

  updateCamera(dt, focusCar, screen) {
    if (screen === 'title') {
      // Slow sweep over the start straight on the title screen.
      const s = this.track.sampleAt(this.track.length * 0.06);
      this.camera.x = s.x;
      this.camera.y = s.y;
      return;
    }
    const lookX = focusCar.x + Math.cos(focusCar.angle) * VIEW.lookahead;
    const lookY = focusCar.y + Math.sin(focusCar.angle) * VIEW.lookahead;
    const k = 1 - Math.exp(-4.5 * dt);
    this.camera.x += (lookX - this.camera.x) * k;
    this.camera.y += (lookY - this.camera.y) * k;
  }

  draw(race, dt) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    this.buttons = [];
    this.updateCamera(dt, race.player, race.screen);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(VIEW.zoom, VIEW.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);
    this.drawGround(ctx);
    this.drawTrack(ctx);
    this.drawSkids(ctx);
    for (const car of race.cars) this.drawCar(ctx, car, dt, race.screen);
    this.drawParticles(ctx, dt);
    ctx.restore();
    if (race.screen === 'racing' || race.screen === 'countdown' || race.screen === 'finished') {
      this.drawHud(ctx, race);
      this.drawMinimap(ctx, race);
    }
    if (race.screen === 'title') this.drawTitle(ctx, race);
    if (race.screen === 'countdown') this.drawCountdown(ctx, race);
    if (race.screen === 'finished') this.drawFinish(ctx, race);
    if (race.paused) this.drawPaused(ctx);
    if (race.message && race.screen === 'racing') this.drawMessage(ctx, race.message);
  }

  drawGround(ctx) {
    const b = this.track.bounds;
    // Grass with a subtle checker of mowing stripes.
    ctx.fillStyle = '#3f7d3a';
    ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    ctx.fillStyle = '#3a7336';
    const stripe = 260;
    for (let x = b.minX; x < b.maxX; x += stripe * 2) {
      ctx.fillRect(x, b.minY, stripe, b.maxY - b.minY);
    }
    for (const tree of this.decor.trees) {
      ctx.fillStyle = tree.shade > 0.5 ? '#2b5d28' : '#35702f';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(tree.x + 4, tree.y + 5, tree.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const stand of this.decor.stands) {
      ctx.save();
      ctx.translate(stand.x, stand.y);
      ctx.rotate(stand.angle);
      ctx.fillStyle = '#8d99ae';
      ctx.fillRect(-90, -26, 180, 52);
      ctx.fillStyle = '#e9ecef';
      for (let i = 0; i < 6; i++) ctx.fillRect(-82 + i * 28, -18, 20, 36);
      ctx.fillStyle = '#ef476f';
      ctx.fillRect(-90, -26, 180, 10);
      ctx.restore();
    }
  }

  drawTrack(ctx) {
    const pts = this.track.samples;
    const half = CONFIG.trackHalfWidth;
    // Asphalt.
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = '#343a40';
    ctx.lineWidth = half * 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    // Red/white curbs on both edges.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const h = this.track.heading[i];
        const nx = -Math.sin(h) * side;
        const ny = Math.cos(h) * side;
        const x = p[0] + nx * (half + CONFIG.curbWidth / 2);
        const y = p[1] + ny * (half + CONFIG.curbWidth / 2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = '#e9ecef';
      ctx.lineWidth = CONFIG.curbWidth;
      ctx.stroke();
      // Red dashes over the white curb.
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 8) {
        const p = pts[i];
        const q = pts[(i + 4) % pts.length];
        const h = this.track.heading[i];
        const nx = -Math.sin(h) * side;
        const ny = Math.cos(h) * side;
        ctx.moveTo(p[0] + nx * (half + CONFIG.curbWidth / 2), p[1] + ny * (half + CONFIG.curbWidth / 2));
        ctx.lineTo(q[0] + nx * (half + CONFIG.curbWidth / 2), q[1] + ny * (half + CONFIG.curbWidth / 2));
      }
      ctx.strokeStyle = '#d90429';
      ctx.lineWidth = CONFIG.curbWidth;
      ctx.stroke();
    }
    // Centre dashes.
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
    }
    ctx.strokeStyle = 'rgba(233,236,239,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Start/finish line: checkered band across the asphalt.
    const s = this.track.sampleAt(0);
    const nx = -Math.sin(s.heading);
    const ny = Math.cos(s.heading);
    const fx = Math.cos(s.heading);
    const fy = Math.sin(s.heading);
    const cell = 16;
    for (let row = -4; row < 4; row++) {
      for (let col = -1; col <= 1; col++) {
        const dark = (row + col) % 2 === 0;
        ctx.fillStyle = dark ? '#111111' : '#f8f9fa';
        const cx = s.x + nx * row * cell + fx * col * 10;
        const cy = s.y + ny * row * cell + fy * col * 10;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(s.heading);
        ctx.fillRect(-cell / 2, -5, cell, 10);
        ctx.restore();
      }
    }
    // "EMBER RIDGE" painted beside the start line.
    ctx.save();
    ctx.translate(s.x + nx * (half + 55), s.y + ny * (half + 55));
    ctx.rotate(s.heading);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBER RIDGE', 0, 0);
    ctx.restore();
  }

  drawSkids(ctx) {
    ctx.strokeStyle = 'rgba(20,20,20,0.35)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const skid of this.skids) {
      ctx.beginPath();
      ctx.moveTo(skid.x1, skid.y1);
      ctx.lineTo(skid.x2, skid.y2);
      ctx.stroke();
    }
  }

  drawCar(ctx, car, dt, screen) {
    // Skid marks while drifting.
    if (car.drifting && screen === 'racing') {
      const backX = car.x - Math.cos(car.angle) * 16;
      const backY = car.y - Math.sin(car.angle) * 16;
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      for (const side of [-1, 1]) {
        const x = backX + px * side * 9;
        const y = backY + py * side * 9;
        this.skids.push({ x1: x, y1: y, x2: x - car.vx * dt, y2: y - car.vy * dt });
      }
      if (this.skids.length > 420) this.skids.splice(0, this.skids.length - 420);
      if (Math.random() < 0.5) {
        this.particles.push({
          x: backX, y: backY, vx: -car.vx * 0.08, vy: -car.vy * 0.08,
          life: 0.5, size: 5 + Math.random() * 6,
        });
      }
    }
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.roundRect(-20, -10, 42, 24, 7);
    ctx.fill();
    // Body: a low wedge with a nose, cabin and spoiler — silhouette per car.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(16, -11);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-22, -7);
    ctx.lineTo(-22, 7);
    ctx.lineTo(-16, 12);
    ctx.lineTo(16, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = car.accent;
    ctx.beginPath();
    ctx.roundRect(-4, -8, 14, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    ctx.roundRect(-2, -6, 9, 12, 3);
    ctx.fill();
    // Spoiler.
    ctx.fillStyle = '#212529';
    ctx.fillRect(-24, -13, 5, 26);
    // Headlights.
    ctx.fillStyle = '#fff3bf';
    ctx.fillRect(21, -8, 3, 4);
    ctx.fillRect(21, 4, 3, 4);
    // Wheels.
    ctx.fillStyle = '#111111';
    ctx.fillRect(12, -14, 10, 5);
    ctx.fillRect(12, 9, 10, 5);
    ctx.fillRect(-14, -14, 10, 5);
    ctx.fillRect(-14, 9, 10, 5);
    ctx.restore();
    // Name tag above rivals, position tag above the player.
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const label = car.name === 'YOU' ? `P${car.place} · YOU` : car.name;
    const w = ctx.measureText(label).width + 12;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -13, w, 20, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 0, 2);
    ctx.restore();
  }

  drawParticles(ctx, dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.particles) {
      ctx.fillStyle = `rgba(200,200,200,${Math.max(0, p.life)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(12,16,22,0.95)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawHud(ctx, race) {
    const { width } = this.canvas;
    const player = race.player;
    // Top-left: lap counter and position.
    this.panel(ctx, 16, 14, 250, 92);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 34px system-ui, sans-serif';
    const lapText = player.finished ? `LAP ${CONFIG.lapsToWin}/${CONFIG.lapsToWin}` : `LAP ${Math.min(player.lap, CONFIG.lapsToWin)}/${CONFIG.lapsToWin}`;
    ctx.fillText(lapText, 32, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`P${player.place} / 4`, 32, 84);
    // Top-centre: race clock and best lap.
    this.panel(ctx, width / 2 - 150, 14, 300, 60);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(Race.formatTime(race.elapsed), width / 2, 40);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`BEST ${Race.formatTime(player.bestLap)}`, width / 2, 62);
    // Bottom-right: big speed readout.
    this.panel(ctx, width - 236, this.canvas.height - 104, 220, 88);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(String(Race.formatSpeed(player.speed)), width - 96, this.canvas.height - 42);
    ctx.fillStyle = '#adb5bd';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('km/h', width - 40, this.canvas.height - 42);
    if (player.drifting) {
      ctx.fillStyle = '#ffa94d';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DRIFT!', width - 126, this.canvas.height - 116);
    }
    if (player.offTrack) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOW!', width / 2, 128);
    }
  }

  drawMinimap(ctx, race) {
    const b = this.track.bounds;
    const size = 168;
    const x0 = this.canvas.width - size - 16;
    const y0 = 118;
    this.panel(ctx, x0, y0, size, size);
    const scale = (size - 24) / Math.max(b.maxX - b.minX, b.maxY - b.minY);
    const toMap = (x, y) => [
      x0 + 12 + (x - b.minX) * scale,
      y0 + 12 + (y - b.minY) * scale,
    ];
    ctx.beginPath();
    this.track.samples.forEach(([x, y], i) => {
      const [mx, my] = toMap(x, y);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.strokeStyle = '#868e96';
    ctx.lineWidth = 5;
    ctx.stroke();
    for (const car of race.cars) {
      const [mx, my] = toMap(car.x, car.y);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(mx, my, car.name === 'YOU' ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  drawMessage(ctx, text) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(text, this.canvas.width / 2 + 3, 203);
    ctx.fillStyle = '#ffd43b';
    ctx.fillText(text, this.canvas.width / 2, 200);
  }

  drawCountdown(ctx, race) {
    const count = Math.ceil(race.countdown);
    ctx.textAlign = 'center';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 8;
    ctx.strokeText(String(count), this.canvas.width / 2, this.canvas.height / 2 + 40);
    ctx.fillText(String(count), this.canvas.width / 2, this.canvas.height / 2 + 40);
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Get ready — lights out in a moment', this.canvas.width / 2, this.canvas.height / 2 + 100);
  }

  drawTitle(ctx, race) {
    const { width, height } = this.canvas;
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('EMBER RIDGE', width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('GRAND PRIX', width / 2, 244);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#ced4da';
    ctx.fillText('3 laps around the ridge loop — beat Vera, Kiko and Dax to the line.', width / 2, 292);
    ctx.fillText('Arrow keys or WASD to drive · R restart · P pause · M mute', width / 2, 326);
    const bx = width / 2 - 130;
    const by = 380;
    ctx.fillStyle = '#f08c00';
    ctx.beginPath();
    ctx.roundRect(bx, by, 260, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('START RACE', width / 2, by + 42);
    this.buttons.push({ id: 'start', x: bx, y: by, w: 260, h: 64 });
    ctx.fillStyle = '#adb5bd';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('A top-down arcade racer. No downloads, no accounts — just drive.', width / 2, height - 28);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(8,12,18,0.6)';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', this.canvas.width / 2, this.canvas.height / 2);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to keep racing', this.canvas.width / 2, this.canvas.height / 2 + 44);
  }

  drawFinish(ctx, race) {
    const { width, height } = this.canvas;
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    ctx.fillRect(0, 0, width, height);
    const bx = width / 2 - 260;
    const by = height / 2 - 190;
    this.panel(ctx, bx, by, 520, 380);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('RACE OVER', width / 2, by + 62);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const order = [...race.finishOrder];
    order.forEach((car, i) => {
      const y = by + 112 + i * 42;
      ctx.textAlign = 'left';
      ctx.fillStyle = car.color;
      ctx.fillText(`${i + 1}.`, width / 2 - 200, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(car.name, width / 2 - 160, y);
      ctx.textAlign = 'right';
      ctx.fillText(Race.formatTime(car.finishTime), width / 2 + 200, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ced4da';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`Your best lap: ${Race.formatTime(race.player.bestLap)}`, width / 2, by + 300);
    ctx.fillStyle = '#f08c00';
    ctx.beginPath();
    ctx.roundRect(width / 2 - 130, by + 318, 260, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('RACE AGAIN  (R)', width / 2, by + 349);
    this.buttons.push({ id: 'again', x: width / 2 - 130, y: by + 318, w: 260, h: 48 });
  }
}
