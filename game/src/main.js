// Ember Apex GP — boot, race state machine, fixed-step loop, camera,
// effects, autopilot and shot-mode wiring.
//
// States: title -> countdown -> play <-> paused -> results.
// The race clock only advances inside fixed physics steps, so a race plays
// the same on any machine. ?autopilot=1 skips the title and lets the AI
// drive the player too; ?shot=<scene> freezes a staged scene for screenshots.
import { CANVAS_W, CANVAS_H, LAPS, STEP } from './config.js';
import { buildTrack } from './track.js';
import {
  aiDrive,
  createCars,
  rankCars,
  separateCars,
  stepCar,
} from './cars.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Renderer, formatTime } from './render.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'ember-apex-gp-best-total';

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.track = buildTrack();
    this.renderer = new Renderer(canvas, this.track);
    this.input = new Input();
    this.input.attach();
    this.audio = new SoundBank();
    this.cars = createCars(this.track);
    this.order = rankCars(this.cars);
    this.state = 'title';
    this.raceTime = 0;
    this.countdownT = 0;
    this.countdownBeep = 0;
    this.skids = [];
    this.dust = [];
    this.cam = { x: 0, y: 0 };
    this.shake = 0;
    this.message = '';
    this.messageT = 0;
    this.finalLapShown = false;
    this.muted = false;
    this.shotMode = false;
    this.speedPhase = 0;
    this.accumulator = 0;
    this.lastT = 0;
    this.bestTotal = this.loadBest();
    const params = new URLSearchParams(window.location.search);
    this.autopilot = params.get('autopilot') === '1';
    this.shotScene = params.get('shot');
    this.snapCamera();
  }

  loadBest() {
    try {
      const raw = window.localStorage.getItem(BEST_KEY);
      const v = raw === null ? 0 : Number(raw);
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  saveBest(total) {
    if (this.bestTotal && total >= this.bestTotal) return;
    this.bestTotal = total;
    try {
      window.localStorage.setItem(BEST_KEY, String(total));
    } catch {
      // Best time is a nicety; storage may be unavailable.
    }
  }

  get player() {
    return this.cars.find((c) => c.player);
  }

  resetRace() {
    this.cars = createCars(this.track);
    this.order = rankCars(this.cars);
    this.raceTime = 0;
    this.countdownT = 0;
    this.countdownBeep = 0;
    this.skids = [];
    this.dust = [];
    this.message = '';
    this.messageT = 0;
    this.finalLapShown = false;
    this.accumulator = 0;
    this.shake = 0;
    this.snapCamera();
  }

  snapCamera() {
    const p = this.player;
    this.cam.x = p.x + Math.cos(p.heading) * 40;
    this.cam.y = p.y + Math.sin(p.heading) * 40;
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageT = seconds;
  }

  startCountdown() {
    this.resetRace();
    this.state = 'countdown';
    this.countdownT = 0;
    this.countdownBeep = 0;
  }

  openResults() {
    this.state = 'results';
    const player = this.player;
    const pos = this.order.indexOf(player) + 1;
    this.audio.fanfare();
    if (player.finished) this.saveBest(player.finishTime);
    window.__raceDone = {
      done: true,
      position: pos,
      totalTime: player.finishTime || this.raceTime,
      bestLap: player.bestLap,
      order: this.order.map((c) => c.name),
      finishTimes: this.order.map((c) =>
        c.finished ? Number(c.finishTime.toFixed(2)) : null,
      ),
    };
  }

  // One fixed physics step for every car, then separation and ranking.
  physicsStep() {
    this.raceTime += STEP;
    for (const car of this.cars) {
      const drive =
        car.player && !this.autopilot
          ? this.input.drive()
          : aiDrive(car, this.track);
      const prevX = car.x;
      const prevY = car.y;
      const prevLap = car.lap;
      stepCar(car, drive, STEP, this.track, this.raceTime);
      if (car.drifting) {
        const bx = car.x - Math.cos(car.heading) * 26;
        const by = car.y - Math.sin(car.heading) * 26;
        const px = prevX - Math.cos(car.heading) * 26;
        const py = prevY - Math.sin(car.heading) * 26;
        this.skids.push({ x1: px, y1: py, x2: bx, y2: by, life: 6 });
        if (this.skids.length > 420) this.skids.splice(0, this.skids.length - 420);
      }
      if (car.offTrack && Math.abs(car.speed) > 150) {
        this.dust.push({
          x: car.x + (Math.random() - 0.5) * 30,
          y: car.y + (Math.random() - 0.5) * 30,
          r: 8 + Math.random() * 10,
          life: 1.4,
        });
        if (this.dust.length > 120) this.dust.splice(0, this.dust.length - 120);
      }
      if (car.player && car.lap === LAPS && prevLap < LAPS && !this.finalLapShown) {
        this.finalLapShown = true;
        this.showMessage('FINAL LAP', 2.5);
      }
    }
    separateCars(this.cars);
    this.order = rankCars(this.cars);
    const player = this.player;
    this.audio.updateEngine(
      Math.min(1, Math.abs(player.speed) / 640),
      player.drifting,
    );
    if (player.finished && this.state === 'play') {
      this.showMessage('FINISH!', 3);
      this.openResults();
    }
  }

  updateCamera(frameDt) {
    const p = this.player;
    const look = Math.min(120, Math.abs(p.speed) * 0.22);
    const tx = p.x + Math.cos(p.heading) * look;
    const ty = p.y + Math.sin(p.heading) * look;
    const k = Math.min(1, 5 * frameDt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    if (p.offTrack && Math.abs(p.speed) > 200) {
      this.shake = Math.min(7, this.shake + 2);
    } else {
      this.shake = Math.max(0, this.shake - 30 * frameDt);
    }
  }

  renderFrame() {
    const cam = {
      x: this.cam.x + (this.shake ? (Math.random() - 0.5) * this.shake : 0),
      y: this.cam.y + (this.shake ? (Math.random() - 0.5) * this.shake : 0),
    };
    const view = {
      cars: this.cars,
      order: this.order,
      raceTime: this.raceTime,
      skids: this.skids,
      dust: this.dust,
      message: this.message,
      messageT: this.messageT,
      muted: this.muted,
      speedPhase: this.speedPhase,
    };
    this.renderer.drawWorld(view, cam, { shotMode: this.shotMode });
    if (this.state === 'title') {
      this.renderer.drawTitle(view, this.bestTotal);
    } else if (this.state === 'countdown') {
      this.renderer.drawCountdownLights(this.countdownT);
      this.renderer.drawHUD(view);
    } else if (this.state === 'paused') {
      this.renderer.drawHUD(view);
      this.renderer.drawPaused();
    } else if (this.state === 'results') {
      this.renderer.drawHUD(view);
      this.renderer.drawResults(view);
    } else {
      this.renderer.drawHUD(view);
    }
  }

  frame(now) {
    const frameDt = Math.min(0.1, Math.max(0, (now - this.lastT) / 1000 || 0.016));
    this.lastT = now;
    this.speedPhase = (now / 1000) % 1;

    // Global keys, checked every frame before the state logic.
    if (this.input.wasPressed('KeyM')) {
      this.muted = !this.muted;
      this.audio.setMuted(this.muted);
    }
    // R restarts from anywhere except results, where it starts a new race.
    if (this.input.wasPressed('KeyR') && this.state !== 'results') {
      if (this.autopilot) this.startCountdown();
      else {
        this.resetRace();
        this.state = 'title';
      }
    }
    if (
      this.input.wasPressed('KeyP') ||
      this.input.wasPressed('Escape')
    ) {
      if (this.state === 'play') this.state = 'paused';
      else if (this.state === 'paused') this.state = 'play';
    }
    this.audio.unlock();

    if (this.state === 'title') {
      if (this.input.wasPressed('Enter') || this.autopilot) {
        this.startCountdown();
      }
    } else if (this.state === 'countdown') {
      const prev = this.countdownT;
      this.countdownT += frameDt;
      const light = Math.min(3, Math.floor(this.countdownT / 0.8) + 1);
      if (light > this.countdownBeep && this.countdownT < 2.4) {
        this.countdownBeep = light;
        this.audio.beep(880);
      }
      if (prev < 2.4 && this.countdownT >= 2.4) {
        this.audio.beep(1320, 0.3);
        this.state = 'play';
        this.showMessage('GO!', 2);
      }
    } else if (this.state === 'play') {
      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= STEP && steps < 10) {
        this.physicsStep();
        this.accumulator -= STEP;
        steps += 1;
        if (this.state !== 'play') break;
      }
      if (steps >= 10) this.accumulator = 0;
      // Skid and dust lifetimes decay in real time.
      for (const m of this.skids) m.life -= frameDt;
      this.skids = this.skids.filter((m) => m.life > 0);
      for (const d of this.dust) {
        d.life -= frameDt;
        d.r += 14 * frameDt;
      }
      this.dust = this.dust.filter((d) => d.life > 0);
      if (this.messageT > 0) this.messageT -= frameDt;
    } else if (this.state === 'results') {
      if (this.input.wasPressed('KeyR') || this.input.wasPressed('Enter')) {
        if (this.autopilot) this.startCountdown();
        else this.startCountdown();
      }
    }

    this.updateCamera(frameDt);
    this.renderFrame();
    this.input.endFrame();
  }

  run() {
    // Shot mode stages a frozen scene and never runs the loop.
    if (this.shotScene) {
      const ok = stageShot(this, this.shotScene);
      if (!ok) {
        document.title = `Unknown shot: ${this.shotScene}`;
      }
      return;
    }
    const loop = (now) => {
      this.frame(now);
      window.requestAnimationFrame(loop);
    };
    window.requestAnimationFrame(loop);
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
// Test hooks: the play-test harness reads state and pretends keys are held.
window.__game = game;
window.__raceDone = null;
window.__shotReady = false;
window.__testKey = (code, down) => game.input.setTestKey(code, down);
game.run();

// Keep the document title useful for a quick load check.
document.title = `${formatTime(0)} — Ember Apex GP`;
