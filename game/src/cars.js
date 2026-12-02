// Cars: creation on the grid, the fixed-step physics, car-car separation,
// the AI driver and the race ranking.
import { CAR_DEFS, LAPS, PHYSICS, SECTORS, STEP } from './config.js';

const TAU = Math.PI * 2;

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Place the four cars on the grid: two by two, rows a car-length apart,
// just behind the start/finish line. The player takes the front row.
export function createCars(track) {
  return CAR_DEFS.map((def, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const progress = 1 - (row + 1) * PHYSICS.gridRowGap;
    const pt = track.pointAt(progress);
    const nx = -Math.sin(pt.heading);
    const ny = Math.cos(pt.heading);
    const lat = col * PHYSICS.gridCol + def.offset;
    return {
      name: def.name,
      color: def.color,
      dark: def.dark,
      number: def.number,
      skill: def.skill,
      offset: def.offset,
      player: !!def.player,
      x: pt.x + nx * lat,
      y: pt.y + ny * lat,
      heading: pt.heading,
      speed: 0,
      slide: 0,
      offTrack: false,
      drifting: false,
      beyond: false,
      lap: 1,
      nextSector: 0,
      sectorsDone: 0,
      started: false,
      crossedThisLap: false,
      finished: false,
      finishTime: 0,
      bestLap: 0,
      lapStart: 0,
      hint: 0,
      progress: progress,
      raceProgress: progress - 1,
      totalDistance: 0,
    };
  });
}

// One fixed 1/120 s step, in the order the spec fixes: nearest sample,
// longitudinal forces, steering and drift, integration, soft boundary,
// then lap and sector logic.
export function stepCar(car, drive, dt, track, raceTime) {
  const P = PHYSICS;
  const near = track.nearest(car.x, car.y, car.hint);
  car.hint = near.index;
  const lat = track.lateralAt(car.x, car.y, near.index);
  car.offTrack = Math.abs(lat) > track.halfWidth;

  const top = (car.offTrack ? P.topGrass : P.topRoad) * car.skill;
  const accel = car.offTrack ? P.accelGrass : P.accelRoad;

  if (drive.throttle > 0) car.speed += accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (car.speed > 5) car.speed -= P.brake * drive.brake * dt;
    else car.speed -= P.reverseAccel * drive.brake * dt;
  }
  car.speed -= car.speed * P.drag * dt;
  if (car.speed < -P.reverseCap) car.speed = -P.reverseCap;
  if (car.speed > top) {
    // Ease back down to the cap instead of snapping.
    car.speed -= Math.min(car.speed - top, 600 * dt);
  }

  const speedRatio = Math.min(1, Math.abs(car.speed) / top);
  const rate = P.turnRate * (1 - P.turnFade * speedRatio);
  const dir = car.speed >= 0 ? 1 : -1;
  car.heading += drive.steer * rate * dir * dt;

  const wantDrift =
    drive.handbrake ||
    (Math.abs(drive.steer) > 0.85 && Math.abs(car.speed) > 0.55 * top);
  const grip = wantDrift ? P.gripDrift : P.gripNormal;
  const targetSlide = wantDrift
    ? -drive.steer * P.maxSlideRatio * Math.abs(car.speed)
    : 0;
  car.slide += (targetSlide - car.slide) * Math.min(1, grip * dt);
  car.drifting =
    Math.abs(car.slide) > P.driftSlide && Math.abs(car.speed) > P.driftSpeed;

  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const nx = -Math.sin(car.heading);
  const ny = Math.cos(car.heading);
  car.x += (fx * car.speed + nx * car.slide) * dt;
  car.y += (fy * car.speed + ny * car.slide) * dt;
  car.totalDistance += Math.abs(car.speed) * dt;

  // Soft boundary: pull back to the grass limit and halve the speed ONCE
  // per excursion. Cutting speed every step would pin the car at a crawl
  // with no way back.
  const latAfter = track.lateralAt(car.x, car.y, car.hint);
  if (Math.abs(latAfter) > track.grassLimit) {
    const s = track.samples[car.hint];
    const sx = -Math.sin(s.heading);
    const sy = Math.cos(s.heading);
    const clamped = Math.sign(latAfter) * track.grassLimit;
    car.x = s.x + sx * clamped;
    car.y = s.y + sy * clamped;
    if (!car.beyond) {
      car.speed *= 0.5;
      car.beyond = true;
    }
  } else {
    car.beyond = false;
  }

  // Sectors must be entered in order 0..7, then 0 again. The first
  // sector-0 crossing is the race start, not a lap.
  const sector = track.sectorOf(car.hint);
  if (sector === car.nextSector) {
    if (sector === 0) {
      if (!car.started) {
        car.started = true;
        car.crossedThisLap = true;
      } else if (car.sectorsDone >= SECTORS - 1) {
        car.lap += 1;
        const lapTime = raceTime - car.lapStart;
        if (lapTime > 5 && (car.bestLap === 0 || lapTime < car.bestLap)) {
          car.bestLap = lapTime;
        }
        car.lapStart = raceTime;
        car.sectorsDone = 0;
        car.crossedThisLap = true;
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishTime = raceTime;
        }
      }
    } else {
      car.sectorsDone += 1;
    }
    car.nextSector = (sector + 1) % SECTORS;
  }

  const prog = track.progressOf(car.hint);
  car.progress = prog;
  car.raceProgress =
    (car.lap - 1) + (car.crossedThisLap ? prog : prog - 1);
}

// Push overlapping cars apart (circles of radius 26 plus a small margin)
// and blend their speeds slightly toward the average.
export function separateCars(cars) {
  const r = PHYSICS.carRadius + 2;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= 2 * r || d === 0) continue;
      const push = (2 * r - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      a.x -= ux * push;
      a.y -= uy * push;
      b.x += ux * push;
      b.y += uy * push;
      const avg = (a.speed + b.speed) / 2;
      a.speed += (avg - a.speed) * 0.12;
      b.speed += (avg - b.speed) * 0.12;
      const top = PHYSICS.topRoad;
      a.speed = clamp(a.speed, -PHYSICS.reverseCap, top);
      b.speed = clamp(b.speed, -PHYSICS.reverseCap, top);
    }
  }
}

// The AI driver: aim at a point on its own racing line ahead, read the
// sharpest bend in the next 90 samples and brake for it early.
export function aiDrive(car, track) {
  const P = PHYSICS;
  const ahead = 150 + car.speed * 0.45;
  const p = (((car.progress + ahead / track.length) % 1) + 1) % 1;
  const pt = track.pointAt(p);
  const nx = -Math.sin(pt.heading);
  const ny = Math.cos(pt.heading);
  const tx = pt.x + nx * car.offset;
  const ty = pt.y + ny * car.offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(wrapAngle(want - car.heading) * 2.2, -1, 1);

  let maxBend = 0;
  for (let i = 1; i <= 90; i++) {
    const c = Math.abs(track.samples[(car.hint + i) % track.count].curv);
    if (c > maxBend) maxBend = c;
  }
  const top = P.topRoad * car.skill;
  const cornerSpeed = top - (top - 210) * Math.min(1, maxBend / 0.0016);
  const target = Math.min(top, cornerSpeed);

  let throttle = 0;
  let brake = 0;
  if (car.speed < target) throttle = 1;
  else if (car.speed < target * 1.06) throttle = 0.25;
  else brake = 1;
  return { steer, throttle, brake, handbrake: false };
}

// Finished cars first, ordered by finish time; the rest by race progress,
// ties by total distance.
export function rankCars(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (b.raceProgress !== a.raceProgress) return b.raceProgress - a.raceProgress;
    return b.totalDistance - a.totalDistance;
  });
}

export { STEP };
