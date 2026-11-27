// The cockpit view's furniture, drawn over the 3D scene: canopy struts, the glare shield and an
// instrument panel with five round dials (airspeed, attitude, altimeter, heading, engine) whose
// needles read the real flight state.
import { attitudeOf } from './flight-model.js';

const KNOTS = 1.94384;
const attitude = { heading: 0, pitch: 0, bank: 0 };
const LIT = '#c9ffe9';
const AMBER = '#ffb347';

function dialFace(ctx, cx, cy, r, label) {
  const gradient = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  gradient.addColorStop(0, '#1b2430');
  gradient.addColorStop(1, '#070a10');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a929c';
  ctx.lineWidth = r * 0.07;
  ctx.stroke();
  ctx.strokeStyle = '#2b323c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.07, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(201,255,233,0.75)';
  ctx.font = `bold ${Math.round(r * 0.17)}px "Cascadia Mono", Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + r * 0.52);
}

function needle(ctx, cx, cy, length, angle, width, color = LIT, tail = 0.15) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, length * tail);
  ctx.lineTo(0, -length);
  ctx.stroke();
  ctx.restore();
}

/** Ticks and numbers on a dial: values from `min` to `max` swept over `sweep` radians starting at `start` (from 12 o'clock). */
function scale(ctx, cx, cy, r, min, max, stepMinor, stepMajor, start, sweep, format = (value) => String(value)) {
  ctx.fillStyle = LIT;
  ctx.strokeStyle = LIT;
  ctx.font = `bold ${Math.round(r * 0.15)}px "Cascadia Mono", Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let value = min; value <= max + 1e-6; value += stepMinor) {
    const angle = start + ((value - min) / (max - min)) * sweep;
    const major = Math.abs(value / stepMajor - Math.round(value / stepMajor)) < 1e-6;
    const outer = r * 0.88;
    const inner = r * (major ? 0.72 : 0.8);
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(angle) * inner, cy - Math.cos(angle) * inner);
    ctx.lineTo(cx + Math.sin(angle) * outer, cy - Math.cos(angle) * outer);
    ctx.stroke();
    if (major) ctx.fillText(format(value), cx + Math.sin(angle) * r * 0.55, cy - Math.cos(angle) * r * 0.55);
  }
}

function airspeedDial(ctx, cx, cy, r, plane) {
  dialFace(ctx, cx, cy, r, 'KNOTS');
  const knots = plane.airspeed * KNOTS;
  scale(ctx, cx, cy, r, 0, 200, 10, 20, -2.3, 4.6, (value) => String(value / 10));
  ctx.strokeStyle = '#4ad07a';
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.93, -Math.PI / 2 - 2.3 + (60 / 200) * 4.6, -Math.PI / 2 - 2.3 + (130 / 200) * 4.6);
  ctx.stroke();
  needle(ctx, cx, cy, r * 0.78, -2.3 + Math.min(1.05, knots / 200) * 4.6, r * 0.05);
}

function attitudeDial(ctx, cx, cy, r, plane) {
  attitudeOf(plane, attitude);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-attitude.bank * Math.PI) / 180);
  const shift = Math.max(-1.6, Math.min(1.6, attitude.pitch / 30)) * r * 0.95;
  ctx.fillStyle = '#3d86d6';
  ctx.fillRect(-r, -r * 2 + shift, r * 2, r * 2);
  ctx.fillStyle = '#7a5530';
  ctx.fillRect(-r, shift, r * 2, r * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, shift);
  ctx.lineTo(r, shift);
  for (let pitch = -20; pitch <= 20; pitch += 10) {
    if (pitch === 0) continue;
    const y = shift - (pitch / 30) * r * 0.95;
    ctx.moveTo(-r * 0.22, y);
    ctx.lineTo(r * 0.22, y);
  }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#8a929c';
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.1);
  ctx.moveTo(cx + r * 0.55, cy);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.1, cy + r * 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fillStyle = AMBER;
  ctx.fill();
}

function altimeterDial(ctx, cx, cy, r, plane) {
  dialFace(ctx, cx, cy, r, 'ALT M');
  const altitude = Math.max(0, plane.position.y - 1.45);
  scale(ctx, cx, cy, r, 0, 10, 1, 1, 0, Math.PI * 2 * 0.9);
  needle(ctx, cx, cy, r * 0.5, (altitude / 1000) * Math.PI * 2, r * 0.08);
  needle(ctx, cx, cy, r * 0.78, ((altitude % 100) / 100) * Math.PI * 2, r * 0.045);
  ctx.fillStyle = LIT;
  ctx.font = `bold ${Math.round(r * 0.19)}px "Cascadia Mono", Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(altitude)), cx, cy - r * 0.32);
}

function headingDial(ctx, cx, cy, r, plane) {
  attitudeOf(plane, attitude);
  dialFace(ctx, cx, cy, r, 'HDG');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-attitude.heading * Math.PI) / 180);
  ctx.fillStyle = LIT;
  ctx.strokeStyle = LIT;
  ctx.font = `bold ${Math.round(r * 0.2)}px "Cascadia Mono", Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let degrees = 0; degrees < 360; degrees += 10) {
    ctx.save();
    ctx.rotate((degrees * Math.PI) / 180);
    ctx.lineWidth = degrees % 30 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.lineTo(0, -r * (degrees % 30 === 0 ? 0.74 : 0.8));
    ctx.stroke();
    if (degrees % 90 === 0) ctx.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[degrees], 0, -r * 0.58);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.2);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.16);
  ctx.lineTo(cx, cy + r * 0.08);
  ctx.lineTo(cx + r * 0.1, cy + r * 0.16);
  ctx.closePath();
  ctx.fill();
}

function engineDial(ctx, cx, cy, r, plane) {
  dialFace(ctx, cx, cy, r, 'PWR  FUEL');
  scale(ctx, cx, cy, r, 0, 10, 1, 5, -2.2, 2.2 * 2 * 0.5, (value) => String(value * 10));
  needle(ctx, cx, cy, r * 0.74, -2.2 + plane.power * 2.2, r * 0.05);
  ctx.strokeStyle = plane.fuel < 0.18 ? '#ff5d4f' : '#4ad07a';
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.62, Math.PI * 0.2, Math.PI * 0.2 + Math.PI * 0.6 * plane.fuel);
  ctx.stroke();
  if (plane.damage > 20) {
    ctx.fillStyle = plane.damage > 55 ? '#ff5d4f' : AMBER;
    ctx.beginPath();
    ctx.arc(cx + r * 0.55, cy - r * 0.55, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draw canopy, glare shield and panel. `time` makes the instruments shimmer slightly. */
export function drawCockpit(ctx, width, height, plane, time) {
  ctx.save();
  ctx.shadowBlur = 0;
  // Canopy frame: side posts and the top bow.
  const post = Math.max(18, width * 0.022);
  ctx.fillStyle = '#151a22';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width * 0.2, 0);
  ctx.lineTo(width * 0.07 + post, height * 0.66);
  ctx.lineTo(0, height * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width, 0);
  ctx.lineTo(width * 0.8, 0);
  ctx.lineTo(width * 0.93 - post, height * 0.66);
  ctx.lineTo(width, height * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#10151c';
  ctx.fillRect(0, 0, width, height * 0.035);
  // Panel and glare shield.
  const top = height * 0.74;
  const panel = ctx.createLinearGradient(0, top, 0, height);
  panel.addColorStop(0, '#2a313c');
  panel.addColorStop(0.12, '#181d25');
  panel.addColorStop(1, '#0b0e13');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(0, height * 0.78);
  ctx.quadraticCurveTo(width / 2, top - height * 0.05, width, height * 0.78);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3b4452';
  ctx.lineWidth = 3;
  ctx.stroke();
  const r = Math.min(height * 0.105, width * 0.075);
  const baseY = height - r * 1.4;
  const gap = Math.min(width * 0.15, r * 2.5);
  const flicker = 0.96 + Math.sin(time * 9) * 0.01;
  ctx.globalAlpha = flicker;
  airspeedDial(ctx, width / 2 - gap * 2, baseY, r, plane);
  attitudeDial(ctx, width / 2 - gap, baseY - r * 0.12, r * 1.08, plane);
  altimeterDial(ctx, width / 2, baseY, r, plane);
  headingDial(ctx, width / 2 + gap, baseY - r * 0.12, r * 1.08, plane);
  engineDial(ctx, width / 2 + gap * 2, baseY, r, plane);
  ctx.globalAlpha = 1;
  ctx.restore();
}
