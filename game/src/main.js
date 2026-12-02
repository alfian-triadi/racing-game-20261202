// Ember Ridge Grand Prix — bootstrap and game loop.
// A top-down arcade racer: 3 laps, 4 cars, countdown start, live HUD.
import { CONFIG } from './config.js';
import { Track } from './track.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { applyShot } from './shots.js';
import { AiDriver } from './ai.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

const track = new Track();
const sound = new SoundBank();
const race = new Race(track, sound);
const renderer = new Renderer(canvas, track);
const input = new Input(canvas);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
let shotApplied = false;
// In a screenshot pose the player car is driven by the same AI as the
// rivals, so the pose stays a live race instead of coasting to a stop.
let shotDriver = null;

function announce(text) {
  if (status) status.textContent = text;
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!shotApplied) {
    shotApplied = true;
    if (applyShot(race, shot)) {
      announce(`Ember Ridge Grand Prix — screenshot pose ${shot}`);
    }
  }

  // Title and finish buttons (mouse or touch).
  if (input.mouse.clicked) {
    for (const button of renderer.buttons) {
      if (
        input.mouse.x >= button.x && input.mouse.x <= button.x + button.w &&
        input.mouse.y >= button.y && input.mouse.y <= button.y + button.h
      ) {
        if (button.id === 'start' || button.id === 'again') race.startRace();
      }
    }
  }
  if (input.wasPressed('enter') && (race.screen === 'title' || race.screen === 'finished')) {
    race.startRace();
  }
  if (input.wasPressed('r') && race.screen !== 'title') {
    race.startRace();
  }
  if (input.wasPressed('p')) race.togglePause();
  if (input.wasPressed('m')) {
    sound.ensure();
    sound.setMuted(!sound.muted);
  }
  if (input.wasPressed('arrowup', 'w', 'arrowdown', 's')) sound.ensure();

  if (race.screen === 'countdown' || race.screen === 'racing') {
    if (shot && race.screen === 'racing') {
      if (!shotDriver) {
        shotDriver = new AiDriver(race.player, 0);
        shotDriver.skill = 1.0;
      }
      race.update(dt, shotDriver.controls(dt, race.cars));
    } else {
      race.update(dt, input.driveControls());
    }
  }

  renderer.draw(race, dt);
  if (race.screen === 'racing' && Math.floor(now / 500) !== Math.floor((now - dt * 1000) / 500)) {
    announce(
      `Lap ${Math.min(race.player.lap, CONFIG.lapsToWin)} of ${CONFIG.lapsToWin}, ` +
      `position ${race.player.place} of 4, ` +
      `${Race.formatSpeed(race.player.speed)} kilometres per hour.`,
    );
  }
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
