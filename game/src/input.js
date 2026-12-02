// Keyboard and mouse input: arrows/WASD drive, R restarts, P pauses,
// M mutes, Enter starts from the title screen. Clicks work on the buttons.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false };
    this.canvas = canvas;
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    });
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
      this.mouse.clicked = true;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  down(...names) {
    return names.some((name) => this.keys.has(name));
  }

  wasPressed(...names) {
    return names.some((name) => this.pressed.has(name));
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }

  driveControls() {
    const throttle = this.down('arrowup', 'w') ? 1 : 0;
    const brake = this.down('arrowdown', 's') ? 1 : 0;
    let steer = 0;
    if (this.down('arrowleft', 'a')) steer -= 1;
    if (this.down('arrowright', 'd')) steer += 1;
    return { throttle, brake, steer };
  }
}
