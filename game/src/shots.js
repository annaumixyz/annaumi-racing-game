// Staged screenshot scenes for the dossier (?shot=start|corner|straight|
// finish&seed=N). Each scene freezes a deterministic moment: the four cars
// placed along the loop at the scene's progress, spread across the road,
// heading with the track, at scene speeds, physics frozen, camera snapped
// behind the player, no race message, and window.__shotReady raised on the
// next animation frame so the harness can capture it. No wall-clock visuals
// run in shot mode, so every capture is identical.
import { PHYSICS } from './config.js';

const SCENES = {
  start: { progress: 0.0, speeds: [180, 180, 180, 180], lap: 1, raceTime: 38.2 },
  corner: { progress: 0.52, speeds: [260, 260, 260, 260], lap: 1, raceTime: 38.2 },
  straight: { progress: 0.12, speeds: [520, 550, 580, 540], lap: 1, raceTime: 38.2 },
  finish: { progress: 0.985, speeds: [180, 180, 180, 180], lap: 3, raceTime: 142.5 },
};

// Lateral spread across the road for the four cars, in car order.
const SPREAD = [-38, 12, 38, -12];

export function stageShot(game, sceneName) {
  const scene = SCENES[sceneName];
  if (!scene) return false;
  const { track, cars } = game;
  const gap = 0.008;
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const progress = (((scene.progress - i * gap) % 1) + 1) % 1;
    const pt = track.pointAt(progress);
    const nx = -Math.sin(pt.heading);
    const ny = Math.cos(pt.heading);
    const lat = SPREAD[i] + car.offset * 0.5;
    car.x = pt.x + nx * lat;
    car.y = pt.y + ny * lat;
    car.heading = pt.heading;
    car.speed = scene.speeds[i];
    car.slide = sceneName === 'corner' && i === 0 ? 95 : 0;
    car.drifting = sceneName === 'corner' && i === 0;
    car.offTrack = false;
    car.lap = scene.lap;
    car.hint = track.nearest(car.x, car.y, 0).index;
    car.progress = progress;
    car.raceProgress = (scene.lap - 1) + progress;
    car.crossedThisLap = true;
    car.started = true;
    car.nextSector = (track.sectorOf(car.hint) + 1) % 8;
    car.sectorsDone = track.sectorOf(car.hint);
    car.finished = false;
  }
  game.raceTime = scene.raceTime;
  game.state = 'play';
  game.shotMode = true;
  game.message = '';
  game.messageT = 0;
  // The corner scene drops a few skid marks behind the leader.
  if (sceneName === 'corner') {
    const leader = cars[0];
    const back = {
      x: leader.x - Math.cos(leader.heading) * 40,
      y: leader.y - Math.sin(leader.heading) * 40,
    };
    for (let i = 0; i < 5; i++) {
      game.skids.push({
        x1: back.x - Math.cos(leader.heading) * i * 14,
        y1: back.y - Math.sin(leader.heading) * i * 14,
        x2: back.x - Math.cos(leader.heading) * (i + 1) * 14,
        y2: back.y - Math.sin(leader.heading) * (i + 1) * 14,
        life: 6,
      });
    }
  }
  // Snap the camera behind the player and freeze.
  game.snapCamera();
  game.renderFrame();
  window.requestAnimationFrame(() => {
    window.__shotReady = true;
  });
  return true;
}
