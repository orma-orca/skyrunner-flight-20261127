// The heads-up display, drawn on a 2D canvas laid over the 3D view: a world-anchored horizon and
// pitch ladder, heading tape, speed and altitude tapes, vertical speed, throttle, fuel and damage
// gauges, a marker on the next ring or runway, landing guidance, and warnings.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './config.js';
import { attitudeOf } from './flight-model.js';
import { runwayGuidance } from './missions.js';
import { surfaceHeight } from './terrain.js';

export const HUD_GREEN = '#8dffc2';
export const HUD_AMBER = '#ffbf47';
export const HUD_RED = '#ff5d4f';
const KNOTS = 1.94384;
const FONT = '"Cascadia Mono", "Consolas", "SF Mono", Menlo, monospace';

const point = new THREE.Vector3();
const direction = new THREE.Vector3();
const attitude = { heading: 0, pitch: 0, bank: 0 };

/** Project a world point to canvas pixels; returns null when it is behind the camera. */
function toScreen(camera, x, y, z, width, height, out) {
  point.set(x, y, z).project(camera);
  if (point.z > 1) return null;
  out.x = (point.x * 0.5 + 0.5) * width;
  out.y = (-point.y * 0.5 + 0.5) * height;
  return out;
}

function text(ctx, value, x, y, size, color = HUD_GREEN, align = 'center') {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,12,10,0.55)';
  ctx.fillText(value, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function lineStyle(ctx, color, width = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = 'rgba(0,10,8,0.7)';
  ctx.shadowBlur = 3;
  ctx.lineCap = 'round';
}

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  const a = { x: 0, y: 0 };
  const b = { x: 0, y: 0 };
  let width = 0;
  let height = 0;
  let ratio = 1;

  function resize() {
    ratio = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  /** Pitch ladder and horizon, anchored in the world and drawn through the camera. */
  function drawLadder(camera, plane, chase) {
    attitudeOf(plane, attitude);
    const headingRadians = (attitude.heading * Math.PI) / 180;
    const alpha = chase ? 0.55 : 0.95;
    ctx.save();
    if (!chase) {
      // Keep the ladder off the instrument panel.
      ctx.beginPath();
      ctx.rect(0, 0, width, height * 0.72);
      ctx.clip();
    }
    ctx.globalAlpha = alpha;
    lineStyle(ctx, HUD_GREEN, chase ? 1.5 : 2);
    for (let pitch = -30; pitch <= 30; pitch += 5) {
      const p = (pitch * Math.PI) / 180;
      const span = pitch === 0 ? 40 : 7;
      const left = headingRadians - (span * Math.PI) / 180;
      const right = headingRadians + (span * Math.PI) / 180;
      const eye = camera.position;
      const reach = 2000;
      const l = toScreen(camera, eye.x + Math.sin(left) * Math.cos(p) * reach, eye.y + Math.sin(p) * reach, eye.z - Math.cos(left) * Math.cos(p) * reach, width, height, a);
      const r = toScreen(camera, eye.x + Math.sin(right) * Math.cos(p) * reach, eye.y + Math.sin(p) * reach, eye.z - Math.cos(right) * Math.cos(p) * reach, width, height, b);
      if (!l || !r) continue;
      if (pitch === 0) {
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();
      } else {
        const gap = 0.32;
        const dx = r.x - l.x;
        const dy = r.y - l.y;
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(l.x + dx * gap, l.y + dy * gap);
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - dx * gap, r.y - dy * gap);
        ctx.stroke();
        if (!chase) {
          text(ctx, String(Math.abs(pitch)), l.x - 16, l.y, 12);
          text(ctx, String(Math.abs(pitch)), r.x + 16, r.y, 12);
        }
      }
    }
    ctx.restore();
  }

  /** Flight-path marker: a small ring with wings where the plane is really heading. */
  function drawVelocityMarker(camera, plane) {
    const speed = plane.velocity.length();
    if (speed < 3) return;
    direction.copy(plane.velocity).multiplyScalar(1500 / speed);
    const eye = camera.position;
    const p = toScreen(camera, eye.x + direction.x, eye.y + direction.y, eye.z + direction.z, width, height, a);
    if (!p) return;
    lineStyle(ctx, HUD_GREEN, 2.2);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.moveTo(p.x - 22, p.y);
    ctx.lineTo(p.x - 9, p.y);
    ctx.moveTo(p.x + 9, p.y);
    ctx.lineTo(p.x + 22, p.y);
    ctx.moveTo(p.x, p.y - 9);
    ctx.lineTo(p.x, p.y - 17);
    ctx.stroke();
  }

  function drawHeadingTape(plane) {
    attitudeOf(plane, attitude);
    const heading = attitude.heading;
    const w = Math.min(420, width * 0.42);
    const x0 = width / 2 - w / 2;
    const y0 = 36;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0 - 18, w, 52);
    ctx.clip();
    lineStyle(ctx, HUD_GREEN, 2);
    const pixelsPerDegree = w / 70;
    const first = Math.floor((heading - 36) / 5) * 5;
    for (let mark = first; mark <= heading + 36; mark += 5) {
      const x = width / 2 + (mark - heading) * pixelsPerDegree;
      const normalized = ((mark % 360) + 360) % 360;
      ctx.beginPath();
      ctx.moveTo(x, y0 + 4);
      ctx.lineTo(x, y0 + (normalized % 10 === 0 ? 14 : 9));
      ctx.stroke();
      if (normalized % 10 === 0) {
        const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[normalized] ?? String(normalized / 10).padStart(2, '0');
        text(ctx, label, x, y0 - 6, 13);
      }
    }
    ctx.restore();
    lineStyle(ctx, HUD_AMBER, 2);
    ctx.beginPath();
    ctx.moveTo(width / 2 - 7, y0 + 26);
    ctx.lineTo(width / 2, y0 + 17);
    ctx.lineTo(width / 2 + 7, y0 + 26);
    ctx.closePath();
    ctx.stroke();
    text(ctx, `HDG ${String(Math.round(heading) % 360).padStart(3, '0')}`, width / 2, y0 + 44, 15, HUD_GREEN);
  }

  /** A vertical tape of one value with ticks every `step`, a label every few ticks, and a readout box on the outer side. */
  function drawTape(x, side, value, step, labelEvery, readout, caption, color = HUD_GREEN) {
    const h = Math.min(260, height * 0.4);
    const cy = height / 2;
    const pixelsPerUnit = 22 / step;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 80, cy - h / 2, 160, h);
    ctx.clip();
    lineStyle(ctx, color, 1.8);
    ctx.beginPath();
    ctx.moveTo(x, cy - h / 2);
    ctx.lineTo(x, cy + h / 2);
    ctx.stroke();
    const first = Math.floor((value - h / 2 / pixelsPerUnit) / step) * step;
    for (let mark = first; mark <= value + h / 2 / pixelsPerUnit; mark += step) {
      const y = cy - (mark - value) * pixelsPerUnit;
      const major = Math.round(mark / step) % labelEvery === 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * (major ? 14 : 7), y);
      ctx.stroke();
      if (major && mark >= 0) text(ctx, String(Math.round(mark)), x + side * 38, y, 12, color);
    }
    ctx.restore();
    const boxX = side > 0 ? x - 76 : x + 14;
    ctx.fillStyle = 'rgba(0,18,14,0.62)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(boxX, cy - 15, 62, 30);
    ctx.fill();
    ctx.stroke();
    text(ctx, readout, boxX + 31, cy, 17, color);
    text(ctx, caption, x, cy - h / 2 - 12, 12, color);
  }

  function drawTargetMarker(camera, plane, target) {
    const eye = camera.position;
    const p = toScreen(camera, target.x, target.y, target.z, width, height, a);
    const distance = Math.hypot(target.x - plane.position.x, target.y - plane.position.y, target.z - plane.position.z);
    const margin = 46;
    let x;
    let y;
    let onScreen = false;
    if (p && p.x > margin && p.x < width - margin && p.y > margin + 40 && p.y < height - margin) {
      x = p.x;
      y = p.y;
      onScreen = true;
    } else {
      // Off screen: put an arrow on the screen edge towards it.
      const local = new THREE.Vector3(target.x, target.y, target.z).applyMatrix4(camera.matrixWorldInverse);
      let dx = local.x;
      let dy = -local.y;
      if (Math.abs(dx) + Math.abs(dy) < 1e-3) dx = 1;
      const scale = Math.min((width / 2 - margin) / Math.max(Math.abs(dx), 1e-3), (height / 2 - margin - 40) / Math.max(Math.abs(dy), 1e-3));
      x = width / 2 + dx * scale;
      y = height / 2 + 20 + dy * scale;
      lineStyle(ctx, HUD_AMBER, 3);
      const angle = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -11);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 11);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
    void eye;
    if (onScreen) {
      lineStyle(ctx, HUD_AMBER, 2.4);
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x + 20, y);
      ctx.lineTo(x, y + 20);
      ctx.lineTo(x - 20, y);
      ctx.closePath();
      ctx.stroke();
    }
    const label = distance > 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`;
    text(ctx, `${target.label}  ${label}`, x, onScreen ? y + 34 : y + (y > height / 2 ? -26 : 26), 13, HUD_AMBER);
  }

  function drawLanding(camera, plane, target) {
    const strip = target.runway;
    attitudeOf(plane, attitude);
    const heading = (attitude.heading * Math.PI) / 180;
    const guide = runwayGuidance(plane, strip, heading);
    if (guide.distance < 80 || guide.distance > 4200 || Math.abs(guide.offset) > guide.distance * 1.2) return;
    const cx = width / 2 + 180;
    const cy = height / 2 + 150;
    const size = 66;
    lineStyle(ctx, HUD_GREEN, 1.8);
    ctx.strokeRect(cx - size, cy - size, size * 2, size * 2);
    ctx.beginPath();
    ctx.moveTo(cx - size, cy);
    ctx.lineTo(cx + size, cy);
    ctx.moveTo(cx, cy - size);
    ctx.lineTo(cx, cy + size);
    ctx.stroke();
    const glide = Math.atan2(guide.height, Math.max(guide.distance, 1));
    const verticalError = Math.max(-1, Math.min(1, (glide - 0.07) / 0.05));
    const lateralError = Math.max(-1, Math.min(1, Math.atan2(guide.offset, guide.distance) / 0.07));
    lineStyle(ctx, HUD_AMBER, 3);
    ctx.beginPath();
    ctx.moveTo(cx + lateralError * size * -1, cy - size);
    ctx.lineTo(cx + lateralError * size * -1, cy + size);
    ctx.moveTo(cx - size, cy + verticalError * size);
    ctx.lineTo(cx + size, cy + verticalError * size);
    ctx.stroke();
    text(ctx, `${strip.name.toUpperCase()}`, cx, cy - size - 14, 12);
    text(ctx, `${Math.round(guide.distance)} m  ${Math.round(guide.height)} m up`, cx, cy + size + 14, 12);
  }

  function drawWarnings(plane, time) {
    const blink = Math.floor(time * 4) % 2 === 0;
    let row = 0;
    const warn = (label, color = HUD_RED) => {
      if (blink) text(ctx, label, width / 2, height * 0.28 + row * 30, 24, color);
      row += 1;
    };
    if (plane.outcome === 'crashed') return;
    if (plane.stalled) warn('STALL  -  LOWER THE NOSE');
    if (!plane.onGround) {
      const speed = plane.velocity.length();
      const lookahead = 5;
      const px = plane.position.x + plane.velocity.x * lookahead;
      const pz = plane.position.z + plane.velocity.z * lookahead;
      const py = plane.position.y + plane.velocity.y * lookahead;
      if (speed > 25 && py < surfaceHeight(px, pz) + 6 && plane.velocity.y < -2) warn('PULL UP');
    }
    if (plane.fuel <= 0) warn('NO FUEL  -  GLIDE', HUD_AMBER);
    else if (plane.fuel < 0.15) warn('LOW FUEL', HUD_AMBER);
    if (plane.damage > 60) warn('ENGINE DAMAGE', HUD_AMBER);
    if (plane.airspeed > 92) warn('OVERSPEED', HUD_AMBER);
    const edge = Math.max(Math.abs(plane.position.x), Math.abs(plane.position.z));
    if (edge > WORLD.half - 350) warn('LEAVING THE MAP', HUD_AMBER);
  }

  return {
    resize,
    /**
     * Draw one frame. `view` is 'chase' or 'cockpit'; `missionState` and `target` come from missions.js.
     */
    draw(camera, plane, view, missionState, target, time, options = {}) {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.shadowBlur = 0;
      if (options.underlay) options.underlay(ctx, width, height);
      camera.updateMatrixWorld();
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      const chase = view === 'chase';
      drawLadder(camera, plane, chase);
      drawVelocityMarker(camera, plane);
      drawHeadingTape(plane);

      const speedKnots = plane.airspeed * KNOTS;
      const altitude = plane.position.y - 1.45;
      const agl = Math.max(0, altitude - surfaceHeight(plane.position.x, plane.position.z));
      const leftX = Math.max(110, width * 0.12);
      const rightX = width - Math.max(110, width * 0.12);
      drawTape(leftX, 1, speedKnots, 10, 2, String(Math.round(speedKnots)), 'KT', plane.stalled || plane.airspeed > 92 ? HUD_AMBER : HUD_GREEN);
      drawTape(rightX, -1, altitude, 20, 5, String(Math.round(altitude)), 'ALT M');
      text(ctx, `AGL ${Math.round(agl)}`, rightX + 45, height / 2 + 30, 13);
      const vs = plane.verticalSpeed;
      text(ctx, `VS ${vs >= 0 ? '+' : ''}${vs.toFixed(1)}`, rightX + 45, height / 2 + 48, 13, vs < -6 && agl < 150 ? HUD_RED : HUD_GREEN);
      text(ctx, `G ${plane.loadFactor.toFixed(1)}`, leftX - 45, height / 2 + 30, 13);
      text(ctx, `GS ${Math.round(plane.groundSpeed * KNOTS)}`, leftX - 45, height / 2 + 48, 13);

      // Throttle, fuel and damage bars.
      const barX = Math.max(24, leftX - 92);
      const barTop = height / 2 + 74;
      const bars = [
        ['THR', plane.throttle, HUD_GREEN],
        ['FUEL', plane.fuel, plane.fuel < 0.18 ? HUD_RED : HUD_GREEN],
        ['DMG', plane.damage / 100, plane.damage > 50 ? HUD_RED : HUD_AMBER],
      ];
      bars.forEach(([label, value, color], index) => {
        const x = barX + index * 34;
        ctx.fillStyle = 'rgba(0,18,14,0.55)';
        ctx.fillRect(x, barTop, 14, 84);
        ctx.fillStyle = color;
        ctx.fillRect(x, barTop + 84 * (1 - Math.min(1, value)), 14, 84 * Math.min(1, value));
        ctx.strokeStyle = HUD_GREEN;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, barTop, 14, 84);
        text(ctx, label, x + 7, barTop + 96, 10, color);
      });

      // Mission panel.
      const mission = missionState.mission;
      text(ctx, mission.name.toUpperCase(), 24, 30, 16, HUD_GREEN, 'left');
      const minutes = Math.floor(missionState.elapsed / 60);
      const seconds = Math.floor(missionState.elapsed % 60);
      const clock = `${minutes}:${String(seconds).padStart(2, '0')}`;
      const limit = mission.timeLimit > 0 ? `  /  ${Math.floor(mission.timeLimit / 60)}:${String(mission.timeLimit % 60).padStart(2, '0')}` : '';
      text(ctx, `TIME ${clock}${limit}`, 24, 54, 14, mission.timeLimit > 0 && mission.timeLimit - missionState.elapsed < 30 ? HUD_RED : HUD_GREEN, 'left');
      text(ctx, `RINGS ${missionState.ringsPassed}/${mission.rings.length}`, 24, 76, 14, HUD_GREEN, 'left');
      text(ctx, plane.onGround ? 'ON GROUND' : 'AIRBORNE', 24, 98, 12, HUD_GREEN, 'left');
      if (missionState.messageTime > 0 && missionState.message) {
        text(ctx, missionState.message, width / 2, 118, 20, '#ffffff');
      }
      if (target && missionState.phase === 'flight') {
        drawTargetMarker(camera, plane, target);
        if (target.kind === 'runway') drawLanding(camera, plane, target);
      }
      drawWarnings(plane, time);
      if (options.mouse) text(ctx, 'MOUSE FLIGHT  (click or V to stop)', 24, height - 24, 12, HUD_AMBER, 'left');
      if (plane.onGround && plane.groundSpeed < 3 && missionState.elapsed < 8 && missionState.phase === 'flight' && options.hints !== false) {
        text(ctx, 'SHIFT: throttle up    S / DOWN: pull up at 100 km/h    SPACE: brake', width / 2, height * 0.72, 16, '#ffffff');
      }
      return { width, height, ratio };
    },
    clear() {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
    },
    ratioInfo() {
      return { width, height, ratio };
    },
  };
}
