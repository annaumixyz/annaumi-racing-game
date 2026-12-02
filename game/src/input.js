// Keyboard input for Ember Apex GP: held keys, edge-triggered presses,
// and the per-frame drive state. Arrows or WASD drive, Space is the
// handbrake, P/Escape pauses, R restarts, M mutes, Enter confirms.
export class Input {
  constructor() {
    this.held = new Set();
    this.pressed = new Set();
    this.testHeld = new Set();
    this.onKeyDown = (e) => {
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.held.add(e.code);
        this.pressed.add(e.code);
      }
    };
    this.onKeyUp = (e) => {
      this.held.delete(e.code);
    };
  }

  attach() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  down(code) {
    return this.held.has(code) || this.testHeld.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  // Drive state for one physics frame: steer -1..1, throttle 0..1,
  // brake 0..1, handbrake boolean.
  drive() {
    const steer =
      (this.down('ArrowRight') || this.down('KeyD') ? 1 : 0) -
      (this.down('ArrowLeft') || this.down('KeyA') ? 1 : 0);
    return {
      steer,
      throttle: this.down('ArrowUp') || this.down('KeyW') ? 1 : 0,
      brake: this.down('ArrowDown') || this.down('KeyS') ? 1 : 0,
      handbrake: this.down('Space'),
    };
  }

  // Test helper: pretend a key is held, for automated play tests.
  setTestKey(code, isDown) {
    if (isDown) this.testHeld.add(code);
    else this.testHeld.delete(code);
  }

  // Edge-triggered presses live for one frame only.
  endFrame() {
    this.pressed.clear();
  }
}
