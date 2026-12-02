// Deterministic screenshot poses: the same game code, driven to a fixed
// moment so the maker can capture real renders of the race.
// ?shot=start — cars on the grid under the countdown.
// ?shot=play  — mid-race, lap 2, the player drafting a rival through a corner.
// ?shot=chase — the player closing on the leader on the back straight.
// ?shot=end   — the finish table after a completed race.
import { CONFIG } from './config.js';

export function applyShot(race, shot) {
  if (!shot) return false;
  const track = race.track;
  if (shot === 'start') {
    race.startRace();
    return true;
  }
  if (shot === 'play' || shot === 'chase') {
    race.startRace();
    race.screen = 'racing';
    race.elapsed = shot === 'play' ? 74.2 : 118.6;
    race.lapStartTime = race.elapsed - 31.4;
    const base = shot === 'play' ? 0.42 : 0.68;
    race.cars.forEach((car, i) => {
      const dist = (base + i * 0.012) * track.length;
      const s = track.sampleAt(dist);
      const lateral = [-30, 25, -8, 40][i];
      const nx = -Math.sin(s.heading);
      const ny = Math.cos(s.heading);
      car.x = s.x + nx * lateral;
      car.y = s.y + ny * lateral;
      car.angle = s.heading + (i === 0 ? 0.14 : -0.05);
      const speed = shot === 'play' ? 430 + i * 12 : 560 - i * 18;
      car.vx = Math.cos(car.angle) * speed;
      car.vy = Math.sin(car.angle) * speed;
      car.speed = speed;
      car.distance = dist;
      car.lap = 2;
      car.nextGate = (track.gateIndex(dist) + 1) % 8;
      if (i === 0) car.drifting = shot === 'play';
    });
    race.player.lapTimes = [62.41];
    race.player.bestLap = 62.41;
    race.updatePlaces();
    return true;
  }
  if (shot === 'end') {
    race.startRace();
    race.screen = 'finished';
    race.elapsed = 196.42;
    race.cars.forEach((car, i) => {
      // Spread the cars just past the finish line, as they crossed it.
      const dist = 45 + i * 34;
      const s = track.sampleAt(dist);
      const lateral = [-30, 25, -8, 40][i];
      const nx = -Math.sin(s.heading);
      const ny = Math.cos(s.heading);
      car.x = s.x + nx * lateral;
      car.y = s.y + ny * lateral;
      car.angle = s.heading;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.distance = dist;
      car.finished = true;
      car.finishTime = 188.12 + i * 3.87;
      car.lap = CONFIG.lapsToWin + 1;
      race.finishOrder.push(car);
    });
    race.player.bestLap = 60.83;
    race.player.lapTimes = [61.2, 60.83, 62.4];
    race.updatePlaces();
    return true;
  }
  return false;
}
