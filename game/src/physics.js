// Car physics: arcade handling with acceleration, braking, steering that
// bites harder at speed, a touch of drift, and slow going off the asphalt.
import { CONFIG } from './config.js';

export class Car {
  constructor(def, track, gridSlot) {
    this.name = def.name;
    this.color = def.color;
    this.accent = def.accent;
    this.track = track;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    // Velocity kept separately so the car can slide sideways while drifting.
    this.vx = 0;
    this.vy = 0;
    this.distance = 0;
    this.lap = 1;
    this.nextGate = 1;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.bestLap = null;
    this.offTrack = false;
    this.drifting = false;
    this.scrape = 0; // 0..1, how hard the car is scraping the edge
    this.place = gridSlot + 1;
    this.gridSlot = gridSlot;
    this.distanceDriven = 0;
  }

  placeOnGrid() {
    // Grid slots sit just behind the start line, two abreast.
    const start = this.track.sampleAt(-70 - Math.floor(this.gridSlot / 2) * 55);
    const lateral = this.gridSlot % 2 === 0 ? -42 : 42;
    const nx = -Math.sin(start.heading);
    const ny = Math.cos(start.heading);
    this.x = start.x + nx * lateral;
    this.y = start.y + ny * lateral;
    this.angle = start.heading;
    this.distance = this.track.length - 70 - Math.floor(this.gridSlot / 2) * 55;
    this.speed = 0;
    this.vx = 0;
    this.vy = 0;
  }

  // controls: { throttle: 0..1, brake: 0..1, steer: -1..1 }
  update(dt, controls) {
    const near = this.track.nearest(this.x, this.y);
    this.offTrack = !near.onTrack;
    const forwardX = Math.cos(this.angle);
    const forwardY = Math.sin(this.angle);
    const forwardSpeed = this.vx * forwardX + this.vy * forwardY;
    const rightX = -forwardY;
    const rightY = forwardX;
    const lateralSpeed = this.vx * rightX + this.vy * rightY;

    // Longitudinal force.
    let accel = 0;
    if (controls.throttle > 0) accel += CONFIG.carAccel * controls.throttle;
    if (controls.brake > 0) {
      accel -= forwardSpeed > 5 ? CONFIG.carBrake * controls.brake : CONFIG.carAccel * 0.55 * controls.brake;
    }
    // Drag grows with speed; grass drags much harder.
    const drag = 0.22 + Math.abs(forwardSpeed) * 0.00042 + (this.offTrack ? CONFIG.offTrackDrag : 0);
    let newForward = forwardSpeed + accel * dt - forwardSpeed * drag * dt;
    if (newForward > CONFIG.carTopSpeed) newForward = CONFIG.carTopSpeed;
    if (newForward < -CONFIG.carReverseSpeed) newForward = -CONFIG.carReverseSpeed;
    if (controls.throttle === 0 && controls.brake === 0 && Math.abs(newForward) < 4) newForward = 0;

    // Steering: sharper at moderate speed, numb at a standstill.
    const steerAuthority = Math.min(1, Math.abs(forwardSpeed) / 160);
    const turn = controls.steer * CONFIG.carTurnRate * steerAuthority * (forwardSpeed >= 0 ? 1 : -1);
    this.angle += turn * dt * (1 - Math.min(0.45, Math.abs(lateralSpeed) / 500));

    // Drift: hard steering at speed keeps some sideways velocity alive.
    const grip = CONFIG.carGrip * (this.offTrack ? 0.45 : 1);
    let newLateral = lateralSpeed * Math.exp(-grip * dt);
    this.drifting = Math.abs(controls.steer) > 0.75 && Math.abs(forwardSpeed) > 320 && Math.abs(newLateral) > 40;
    if (this.drifting) newLateral += controls.steer * 26 * dt;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const rx = -fy;
    const ry = fx;
    this.vx = fx * newForward + rx * newLateral;
    this.vy = fy * newForward + ry * newLateral;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = Math.hypot(this.vx, this.vy);
    this.distanceDriven += Math.abs(newForward) * dt;

    // Edge scrape: too far off the asphalt pushes the car back and scrubs speed.
    const after = this.track.nearest(this.x, this.y);
    const over = Math.abs(after.lateral) - CONFIG.trackHalfWidth;
    if (over > 0) {
      this.scrape = Math.min(1, over / 60);
      const push = Math.min(over, 260 * dt);
      const nx = -Math.sin(this.track.heading[after.index]);
      const ny = Math.cos(this.track.heading[after.index]);
      const side = after.lateral > 0 ? -1 : 1;
      this.x += nx * side * push;
      this.y += ny * side * push;
      this.vx *= 1 - 0.9 * dt;
      this.vy *= 1 - 0.9 * dt;
    } else {
      this.scrape = Math.max(0, this.scrape - 3 * dt);
    }

    // Progress along the track and lap counting through the gates.
    const prog = this.track.nearest(this.x, this.y);
    const gate = this.track.gateIndex(prog.distance);
    if (gate === this.nextGate) {
      this.nextGate = (this.nextGate + 1) % 8;
      if (this.nextGate === 0) {
        // Crossed the start line after a full tour.
        this.lap += 1;
      }
    }
    this.distance = prog.distance;
  }

  // Soft bumper-to-bumper push between two cars.
  collideWith(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = 44;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      this.x -= nx * push;
      this.y -= ny * push;
      other.x += nx * push;
      other.y += ny * push;
      const rel = (this.vx - other.vx) * nx + (this.vy - other.vy) * ny;
      if (rel > 0) {
        this.vx -= nx * rel * 0.4;
        this.vy -= ny * rel * 0.4;
        other.vx += nx * rel * 0.4;
        other.vy += ny * rel * 0.4;
      }
    }
  }
}
