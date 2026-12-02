// All drawing for Ember Apex GP: the track, the cars, skid marks and dust,
// the HUD and minimap, and the title, countdown, pause and results screens.
// Everything is drawn from code — no image, audio or font files.
import {
  CANVAS_W,
  CANVAS_H,
  COLORS,
  GAME_TITLE,
  KMH_FACTOR,
  LAPS,
  TRACK_NAME,
} from './config.js';

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
  }

  // World -> screen through the camera.
  project(x, y, cam) {
    return { x: x - cam.x + CANVAS_W / 2, y: y - cam.y + CANVAS_H / 2 };
  }

  drawWorld(state, cam, opts) {
    const { ctx, track } = this;
    const shotMode = !!opts.shotMode;
    ctx.save();
    // Grass base.
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Grass patches.
    for (const p of track.patches) {
      const s = this.project(p.x, p.y, cam);
      if (s.x < -220 || s.x > CANVAS_W + 220 || s.y < -140 || s.y > CANVAS_H + 140) continue;
      ctx.fillStyle = p.light ? COLORS.grassLight : COLORS.grassDark;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Asphalt band: one thick round polyline along the centreline.
    const samples = track.samples;
    ctx.beginPath();
    let first = this.project(samples[0].x, samples[0].y, cam);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < samples.length; i++) {
      const p = this.project(samples[i].x, samples[i].y, cam);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.asphalt;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();

    // Thin light edge lines at +/- half width.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= samples.length; i++) {
        const s = samples[i % samples.length];
        const nx = -Math.sin(s.heading);
        const ny = Math.cos(s.heading);
        const p = this.project(
          s.x + nx * side * track.halfWidth,
          s.y + ny * side * track.halfWidth,
          cam,
        );
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = COLORS.asphaltEdge;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Red/white curbs on the outside of bends sharper than 0.00045.
    for (let i = 0; i < samples.length; i += 5) {
      const s = samples[i];
      if (Math.abs(s.curv) < 0.00045) continue;
      const side = s.curv > 0 ? 1 : -1;
      const nx = -Math.sin(s.heading);
      const ny = Math.cos(s.heading);
      const p = this.project(
        s.x + nx * side * (track.halfWidth + 7),
        s.y + ny * side * (track.halfWidth + 7),
        cam,
      );
      ctx.fillStyle =
        Math.floor(i / 5) % 2 === 0 ? COLORS.curbRed : COLORS.curbWhite;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Start/finish checker: a two-column band 14 units deep at progress 0.
    const start = track.pointAt(0);
    const nx0 = -Math.sin(start.heading);
    const ny0 = Math.cos(start.heading);
    const fx0 = Math.cos(start.heading);
    const fy0 = Math.sin(start.heading);
    const cols = 2;
    const rows = 12;
    const cellW = (track.halfWidth * 2) / rows;
    const cellD = 14 / cols;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const along = -7 + c * cellD;
        const across = -track.halfWidth + r * cellW;
        const cx = start.x + fx0 * along + nx0 * across;
        const cy = start.y + fy0 * along + ny0 * across;
        const p = this.project(cx, cy, cam);
        ctx.fillStyle =
          (c + r) % 2 === 0 ? COLORS.checkerLight : COLORS.checkerDark;
        ctx.fillRect(p.x - cellW / 2, p.y - cellD / 2, cellW + 1, cellD + 1);
      }
    }

    // Tyre stacks, then trees.
    for (const t of track.stacks) {
      const p = this.project(t.x, t.y, cam);
      ctx.fillStyle = COLORS.tyreRing;
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.tyre;
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of track.trees) {
      const p = this.project(t.x, t.y, cam);
      if (p.x < -40 || p.x > CANVAS_W + 40 || p.y < -40 || p.y > CANVAS_H + 40) continue;
      ctx.fillStyle = COLORS.treeDark;
      ctx.beginPath();
      ctx.arc(p.x + 3, p.y + 4, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.tree;
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.arc(p.x - t.r * 0.3, p.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fading skid marks.
    ctx.strokeStyle = COLORS.skid;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const m of state.skids) {
      const a = this.project(m.x1, m.y1, cam);
      const b = this.project(m.x2, m.y2, cam);
      ctx.globalAlpha = Math.max(0, m.life / 6) * 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Dust puffs on grass.
    for (const d of state.dust) {
      const p = this.project(d.x, d.y, cam);
      ctx.fillStyle = COLORS.dust;
      ctx.globalAlpha = Math.max(0, d.life / 1.4) * 0.7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Cars slowest first, so the leader paints on top.
    const order = [...state.cars].sort(
      (a, b) => a.raceProgress - b.raceProgress,
    );
    for (const car of order) this.drawCar(car, cam, state);
    ctx.restore();

    // Speed streaks at high speed — never in shot mode (wall clock).
    if (!shotMode) {
      const player = state.cars.find((c) => c.player);
      if (player && Math.abs(player.speed) > 0.75 * 640) {
        this.drawSpeedLines(state.speedPhase ?? 0);
      }
    }
  }

  drawSpeedLines(phase) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = COLORS.speedLine;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const y = ((i * 97 + phase * 900) % (CANVAS_H + 80)) - 40;
      const len = 46 + ((i * 53) % 60);
      const left = i % 2 === 0;
      const x = left ? 14 + ((i * 31) % 40) : CANVAS_W - 14 - ((i * 31) % 40);
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawCar(car, cam, state) {
    const { ctx } = this;
    const p = this.project(car.x, car.y, cam);
    ctx.save();
    ctx.translate(p.x, p.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.beginPath();
    ctx.ellipse(4, 6, 34, 20, car.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.heading);
    // Four wheels.
    ctx.fillStyle = '#151515';
    for (const [wx, wy] of [
      [-20, -17],
      [20, -17],
      [-20, 17],
      [20, 17],
    ]) {
      ctx.fillRect(wx - 8, wy - 5, 16, 10);
    }
    // Body: tapered nose, wider at the rear.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.lineTo(20, -13);
    ctx.lineTo(-26, -16);
    ctx.lineTo(-30, -10);
    ctx.lineTo(-30, 10);
    ctx.lineTo(-26, 16);
    ctx.lineTo(20, 13);
    ctx.closePath();
    ctx.fill();
    // White nose stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(14, -3, 16, 6);
    // Dark cockpit.
    ctx.fillStyle = '#16181d';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rear wing in the car's dark colour.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-34, -19, 6, 38);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -2, 0);
    ctx.restore();

    // The player's car gets a small white chevron above it.
    if (car.player) {
      ctx.save();
      ctx.translate(p.x, p.y - 46);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(-9, -4);
      ctx.lineTo(9, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawHUD(state) {
    const { ctx } = this;
    const player = state.cars.find((c) => c.player);
    const order = state.order;
    const pos = order.indexOf(player) + 1;

    // Top-left: lap, position, race time.
    panel(ctx, 16, 14, 250, 96);
    ctx.fillStyle = COLORS.hudText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 48);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`P${pos}/4`, 168, 48);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(formatTime(state.raceTime), 32, 82);

    // Top-right: speed and surface.
    panel(ctx, CANVAS_W - 216, 14, 200, 96);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(
      `${Math.round(Math.abs(player.speed) * KMH_FACTOR)}`,
      CANVAS_W - 32,
      56,
    );
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = COLORS.hudMuted;
    ctx.fillText('km/h', CANVAS_W - 32, 80);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = player.offTrack ? COLORS.amber : COLORS.green;
    ctx.fillText(player.offTrack ? 'OFF TRACK' : 'ON TRACK', CANVAS_W - 32, 102);

    this.drawMinimap(state);

    // Bottom-centre transient race message, clear of the hint line.
    if (state.message && state.messageT > 0) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(state.message, CANVAS_W / 2 + 2, 648);
      ctx.fillStyle = COLORS.accent;
      ctx.fillText(state.message, CANVAS_W / 2, 646);
    }

    if (state.muted) {
      ctx.textAlign = 'left';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = COLORS.hudMuted;
      ctx.fillText('MUTED', 18, CANVAS_H - 16);
    }
  }

  drawMinimap(state) {
    const { ctx, track } = this;
    const w = 218;
    const h = 148;
    const x0 = CANVAS_W - w - 16;
    const y0 = 126;
    panel(ctx, x0, y0, w, h);
    const scale = Math.min((w - 24) / 4200, (h - 24) / 2600);
    const ox = x0 + (w - 4200 * scale) / 2;
    const oy = y0 + (h - 2600 * scale) / 2;
    ctx.beginPath();
    for (let i = 0; i <= track.samples.length; i++) {
      const s = track.samples[i % track.samples.length];
      const px = ox + s.x * scale;
      const py = oy + s.y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#c8cdd4';
    ctx.lineWidth = 2;
    ctx.stroke();
    // White tick at the start line.
    const start = track.pointAt(0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + start.x * scale - 2, oy + start.y * scale - 2, 4, 4);
    // One dot per car; the player's is ringed in white.
    for (const car of state.cars) {
      const px = ox + car.x * scale;
      const py = oy + car.y * scale;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(px, py, car.player ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  drawCountdownLights(countdownT) {
    const { ctx } = this;
    const lit = Math.min(3, Math.floor(countdownT / 0.8) + 1);
    const go = countdownT >= 2.4;
    for (let i = 0; i < 3; i++) {
      const cx = CANVAS_W / 2 - 90 + i * 90;
      const cy = 120;
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,14,18,0.72)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      if (go) {
        ctx.fillStyle = COLORS.green;
      } else if (i < lit) {
        ctx.fillStyle = '#e5484d';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTitle(state, bestTotal) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(8, 12, 16, 0.62)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(TRACK_NAME, CANVAS_W / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText(GAME_TITLE, CANVAS_W / 2, 240);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${LAPS} LAPS  •  4 CARS  •  SUNSET SHOWDOWN`, CANVAS_W / 2, 292);
    ctx.fillStyle = '#e8ecf0';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Out-brake your rivals into the hairpin. Keep it on the asphalt.', CANVAS_W / 2, 336);
    ctx.fillText('Three laps around Sunset Circuit — first across the line wins.', CANVAS_W / 2, 366);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO RACE', CANVAS_W / 2, 440);
    ctx.fillStyle = COLORS.hudMuted;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD — drive      Space — handbrake      P — pause      R — restart      M — mute', CANVAS_W / 2, 500);
    if (bestTotal) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`BEST TOTAL  ${formatTime(bestTotal)}`, CANVAS_W / 2, 544);
    }
  }

  drawPaused() {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(8, 12, 16, 0.62)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', CANVAS_W / 2, 330);
    ctx.fillStyle = COLORS.hudMuted;
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('P — resume      R — restart from the title', CANVAS_W / 2, 384);
  }

  drawResults(state) {
    const { ctx } = this;
    const player = state.cars.find((c) => c.player);
    const order = state.order;
    const pos = order.indexOf(player) + 1;
    ctx.fillStyle = 'rgba(8, 12, 16, 0.66)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    if (pos === 1) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = 'bold 72px system-ui, sans-serif';
      ctx.fillText('YOU WIN!', CANVAS_W / 2, 130);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 72px system-ui, sans-serif';
      ctx.fillText(`P${pos} — RACE OVER`, CANVAS_W / 2, 130);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText(
      `TOTAL  ${formatTime(player.finishTime || state.raceTime)}      BEST LAP  ${formatTime(player.bestLap)}`,
      CANVAS_W / 2,
      186,
    );
    ctx.font = '24px system-ui, sans-serif';
    order.forEach((car, i) => {
      const y = 248 + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = car.color;
      ctx.fillText(`P${i + 1}`, CANVAS_W / 2 - 190, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${car.name}  #${car.number}`, CANVAS_W / 2 - 140, y);
      ctx.textAlign = 'right';
      ctx.fillText(
        car.finished ? formatTime(car.finishTime) : 'DNF',
        CANVAS_W / 2 + 190,
        y,
      );
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('PRESS R TO RACE AGAIN', CANVAS_W / 2, 470);
  }
}
