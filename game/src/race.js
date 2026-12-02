// Race state: countdown, laps, positions, timing and the finish table.
// Screens: 'title' -> 'countdown' -> 'racing' -> 'finished'. Pause overlays racing.
import { CONFIG } from './config.js';
import { Car } from './physics.js';
import { AiDriver } from './ai.js';

export const START_OFFSET = 70; // grid sits 70 world units behind the start line

export class Race {
  constructor(track, sound) {
    this.track = track;
    this.sound = sound;
    this.screen = 'title';
    this.cars = [];
    this.drivers = [];
    this.countdown = CONFIG.countdownSeconds;
    this.lastCount = CONFIG.countdownSeconds + 1;
    this.elapsed = 0;
    this.paused = false;
    this.winner = null;
    this.message = null;
    this.messageTimer = 0;
    this.lapStartTime = 0;
    this.finishOrder = [];
    this.reset();
  }

  reset() {
    this.cars = [];
    this.drivers = [];
    const defs = [CONFIG.player, ...CONFIG.rivals];
    // Grid order is shuffled per race; the player always starts last for the chase.
    const order = [1, 2, 3, 0];
    for (let slot = 0; slot < defs.length; slot++) {
      const car = new Car(defs[order[slot]], this.track, slot);
      car.placeOnGrid();
      this.cars.push(car);
      if (order[slot] !== 0) this.drivers.push(new AiDriver(car, order[slot] - 1));
    }
    this.player = this.cars.find((car) => car.name === 'YOU');
    this.screen = 'title';
    this.countdown = CONFIG.countdownSeconds;
    this.lastCount = CONFIG.countdownSeconds + 1;
    this.elapsed = 0;
    this.paused = false;
    this.winner = null;
    this.message = null;
    this.messageTimer = 0;
    this.finishOrder = [];
  }

  startRace() {
    this.reset();
    this.screen = 'countdown';
    this.countdown = CONFIG.countdownSeconds;
    this.lastCount = CONFIG.countdownSeconds + 1;
    this.sound.ensure();
  }

  // Total race progress of a car, used for positions (grid-corrected).
  progress(car) {
    const rel = (car.distance - (this.track.length - START_OFFSET) + this.track.length) % this.track.length;
    return rel + (car.lap - 1) * this.track.length;
  }

  update(dt, playerControls) {
    if (this.screen === 'racing' && !this.paused) {
      this.elapsed += dt;
      // Player drive.
      this.player.update(dt, playerControls);
      for (const driver of this.drivers) {
        driver.car.update(dt, driver.controls(dt, this.cars));
      }
      // Bumper contact.
      for (let i = 0; i < this.cars.length; i++) {
        for (let j = i + 1; j < this.cars.length; j++) {
          this.cars[i].collideWith(this.cars[j]);
        }
      }
      // Lap timing for the player and the finish line.
      for (const car of this.cars) {
        if (car.lap > CONFIG.lapsToWin && !car.finished) {
          car.finished = true;
          car.finishTime = this.elapsed;
          this.finishOrder.push(car);
          if (car === this.player) {
            this.sound.chime();
            this.showMessage('FINISH!');
          }
          if (this.finishOrder.length === 1) this.winner = car;
        }
      }
      if (this.player.lap > 1 && this.player.lap <= CONFIG.lapsToWin + 1) {
        const lapTime = this.elapsed - this.lapStartTime;
        if (this.player.lapTimes.length < this.player.lap - 1) {
          this.player.lapTimes.push(lapTime);
          if (!this.player.bestLap || lapTime < this.player.bestLap) this.player.bestLap = lapTime;
          this.lapStartTime = this.elapsed;
          this.sound.chime();
          this.showMessage(`LAP ${Math.min(this.player.lap, CONFIG.lapsToWin)}/${CONFIG.lapsToWin}`);
        }
      }
      this.updatePlaces();
      if (this.finishOrder.length === this.cars.length) {
        this.screen = 'finished';
        this.sound.engine(0, false);
      }
      // Engine hum and scrape noise follow the player.
      const ratio = Math.min(1, Math.abs(this.player.speed) / CONFIG.carTopSpeed);
      this.sound.engine(ratio, this.player.drifting);
      if (this.player.scrape > 0.15) this.sound.scrape(this.player.scrape);
    } else if (this.screen === 'countdown') {
      this.countdown -= dt;
      const count = Math.ceil(this.countdown);
      if (count !== this.lastCount && count > 0) {
        this.lastCount = count;
        this.sound.countdownTick(false);
      }
      if (this.countdown <= 0) {
        this.screen = 'racing';
        this.lapStartTime = 0;
        this.elapsed = 0;
        this.sound.countdownTick(true);
        this.showMessage('GO!');
      }
      // Rivals hold still on the grid; the player may rev but not move.
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.speed = 0;
    }
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.message = null;
    }
  }

  updatePlaces() {
    const ranked = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return this.progress(b) - this.progress(a);
    });
    ranked.forEach((car, i) => {
      car.place = i + 1;
    });
  }

  showMessage(text) {
    this.message = text;
    this.messageTimer = 1.6;
  }

  togglePause() {
    if (this.screen === 'racing') {
      this.paused = !this.paused;
      if (this.paused) this.sound.engine(0, false);
    }
  }

  static formatTime(seconds) {
    if (seconds == null) return '--:--.--';
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
  }

  static formatSpeed(unitsPerSecond) {
    // World units map to km/h so the readout feels like a real car.
    return Math.round(Math.abs(unitsPerSecond) * 0.32);
  }
}
