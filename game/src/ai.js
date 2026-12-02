// Rival drivers: follow the racing line, brake for corners, make small
// mistakes, and ease off when a faster car is right ahead.
import { CONFIG } from './config.js';
import { mulberry32 } from './rng.js';

export class AiDriver {
  constructor(car, index) {
    this.car = car;
    this.skill = CONFIG.rivals[index].skill;
    this.aggression = CONFIG.rivals[index].aggression;
    this.random = mulberry32(CONFIG.raceSeed + index * 977 + 13);
    // Each rival prefers a slightly different line through corners.
    this.lineOffset = (this.random() - 0.5) * 70;
    this.wobble = 0;
    this.wobbleTimer = 0;
    this.targetSpeed = CONFIG.carTopSpeed;
  }

  controls(dt, cars) {
    const car = this.car;
    const track = car.track;
    // Look ahead along the centreline; the further the look, the earlier the brake.
    const lookDist = 150 + Math.max(0, car.speed) * 0.55;
    const ahead = track.sampleAt(car.distance + lookDist);
    const near = track.sampleAt(car.distance + 55);
    // Corner sharpness ahead: how much the heading turns over the lookahead.
    let turn = ahead.heading - near.heading;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    const corner = Math.abs(turn);
    const cornerSpeed = 640 - Math.min(430, corner * 620);
    this.targetSpeed = Math.min(CONFIG.carTopSpeed, cornerSpeed) * this.skill;

    // Aim at a point ahead on the racing line, with the rival's own offset.
    this.wobbleTimer -= dt;
    if (this.wobbleTimer <= 0) {
      this.wobble = (this.random() - 0.5) * 26;
      this.wobbleTimer = 0.4 + this.random() * 0.9;
    }
    const target = track.sampleAt(car.distance + 120);
    const nx = -Math.sin(target.heading);
    const ny = Math.cos(target.heading);
    const aimX = target.x + nx * (this.lineOffset + this.wobble);
    const aimY = target.y + ny * (this.lineOffset + this.wobble);
    const desired = Math.atan2(aimY - car.y, aimX - car.x);
    let steerAngle = desired - car.angle;
    while (steerAngle > Math.PI) steerAngle -= 2 * Math.PI;
    while (steerAngle < -Math.PI) steerAngle += 2 * Math.PI;
    let steer = Math.max(-1, Math.min(1, steerAngle * 2.4));

    // Lift off when a slower car is directly ahead, unless feeling bold.
    let throttle = 1;
    let brake = 0;
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const aheadDist = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      const sideDist = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
      if (aheadDist > 0 && aheadDist < 95 && sideDist < 46) {
        const otherSpeed = Math.hypot(other.vx, other.vy);
        if (otherSpeed < car.speed - 30 && this.random() > this.aggression * 0.4) {
          throttle = 0.25;
        }
      }
    }
    const speed = Math.hypot(car.vx, car.vy);
    if (speed > this.targetSpeed) {
      brake = Math.min(1, (speed - this.targetSpeed) / 160);
      throttle = 0;
    }
    // Occasional small mistake: a wobble of the wheel mid-corner.
    if (corner > 0.35 && this.random() < 0.012) steer *= -0.4;
    return { throttle, brake, steer };
  }
}
