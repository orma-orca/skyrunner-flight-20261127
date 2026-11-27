// The height field of the archipelago: four islands built from layered noise, a canyon cut into
// Cliff Isle, and flat ground under each runway. Everything here is plain maths (no browser, no
// three.js), so the flight model, the missions and the Node checks all ask the same questions.
import { WORLD } from './config.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const top = mix(hash(ix, iz), hash(ix + 1, iz), sx);
  const bottom = mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), sx);
  return mix(top, bottom, sz);
}

export function fractalNoise(x, z, octaves) {
  let amplitude = 0.5;
  let frequency = 1;
  let sum = 0;
  let total = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += amplitude * valueNoise(x * frequency, z * frequency);
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return sum / total;
}

export const ISLANDS = [
  { name: 'Harbor Isle', x: -1300, z: 700, r: 1250, peak: 150 },
  { name: 'Cliff Isle', x: 1300, z: -1250, r: 1300, peak: 440 },
  { name: 'Twin Spires', x: 1500, z: 1500, r: 800, peak: 270 },
  { name: 'North Reef', x: -800, z: -1700, r: 700, peak: 170 },
];

/**
 * Runways: centre, heading (degrees, 0 = north, clockwise), length and width in metres, and the
 * height of the flat ground under them.
 */
export const RUNWAYS = [
  { id: 'harbor', name: 'Harbor Field', x: -1500, z: 760, heading: 90, length: 900, width: 42, elevation: 14 },
  { id: 'cliff', name: 'Cliff Strip', x: 1010, z: -930, heading: 210, length: 560, width: 32, elevation: 150 },
  { id: 'reef', name: 'Reef Strip', x: -830, z: -1640, heading: 165, length: 520, width: 30, elevation: 20 },
];

/** The canyon through Cliff Isle: a chain of points the valley floor follows. */
export const CANYON = [
  { x: 2230, z: -2420, floor: 8 },
  { x: 2080, z: -2260, floor: 15 },
  { x: 1820, z: -2000, floor: 40 },
  { x: 1560, z: -1760, floor: 95 },
  { x: 1360, z: -1540, floor: 130 },
  { x: 1230, z: -1380, floor: 150 },
];

const FLAT_MARGIN = 45;
const BLEND_MARGIN = 260;
const CORRIDOR_LENGTH = 1500;
const CORRIDOR_WIDTH = 320;

/** A point in a runway's own frame: u along it (towards its heading), v across it (to the right). */
export function runwayFrame(runway, x, z) {
  const heading = (runway.heading * Math.PI) / 180;
  const dirX = Math.sin(heading);
  const dirZ = -Math.cos(heading);
  const dx = x - runway.x;
  const dz = z - runway.z;
  return { u: dx * dirX + dz * dirZ, v: -dx * dirZ + dz * dirX, dirX, dirZ };
}

function distanceOutside(runway, x, z) {
  const frame = runwayFrame(runway, x, z);
  const outU = Math.max(0, Math.abs(frame.u) - runway.length / 2);
  const outV = Math.max(0, Math.abs(frame.v) - runway.width / 2);
  return Math.hypot(outU, outV);
}

function islandHeight(island, x, z) {
  const warp = (fractalNoise((x + island.x * 0.3) * 0.0016, z * 0.0016, 3) - 0.5) * 0.55;
  const distance = Math.hypot(x - island.x, z - island.z) / island.r + warp;
  if (distance >= 1.2) return -12;
  const mask = smooth(1.0, 0.22, distance);
  const rough = fractalNoise(x * 0.004, z * 0.004, 5);
  const ridge = 1 - Math.abs(2 * fractalNoise(x * 0.0025 + 40, z * 0.0025 + 7, 4) - 1);
  const shape = 0.3 + 0.7 * (0.55 * rough + 0.45 * ridge * ridge);
  const body = island.peak * Math.pow(mask, 1.3) * shape;
  return body - 9 + mask * 9 - (1 - mask) * 3;
}

function canyonCarve(x, z, height) {
  let strength = 0;
  let floor = 0;
  for (let index = 0; index < CANYON.length - 1; index += 1) {
    const a = CANYON[index];
    const b = CANYON[index + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const t = clamp(((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz), 0, 1);
    const distance = Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t));
    const s = smooth(230, 70, distance);
    if (s > strength) {
      strength = s;
      floor = mix(a.floor, b.floor, t);
    }
  }
  if (strength <= 0 || height <= floor) return height;
  return mix(height, floor, strength);
}

/** Beyond each end of a runway the land is cut down to a gentle slope, so a landing or a takeoff has a way in and out. */
function approachCorridor(runway, x, z, height) {
  const frame = runwayFrame(runway, x, z);
  const beyond = Math.abs(frame.u) - runway.length / 2;
  if (beyond <= 0 || beyond > CORRIDOR_LENGTH) return height;
  const across = smooth(CORRIDOR_WIDTH, CORRIDOR_WIDTH * 0.4, Math.abs(frame.v));
  const along = smooth(CORRIDOR_LENGTH, CORRIDOR_LENGTH * 0.7, beyond);
  const cap = runway.elevation + 12 + beyond * 0.075;
  return height > cap ? mix(height, cap, across * along) : height;
}

export function heightAt(x, z) {
  let height = -12;
  for (let index = 0; index < ISLANDS.length; index += 1) {
    height = Math.max(height, islandHeight(ISLANDS[index], x, z));
  }
  height = canyonCarve(x, z, height);
  for (let index = 0; index < RUNWAYS.length; index += 1) {
    const runway = RUNWAYS[index];
    height = approachCorridor(runway, x, z, height);
    const outside = distanceOutside(runway, x, z);
    if (outside > FLAT_MARGIN + BLEND_MARGIN) continue;
    const blend = 1 - smooth(FLAT_MARGIN, FLAT_MARGIN + BLEND_MARGIN, outside);
    height = mix(height, runway.elevation, blend);
  }
  return height;
}

/** Which runway (if any) a point lies on, with a little slack around the paved strip. */
export function runwayAt(x, z, slack = 0) {
  for (let index = 0; index < RUNWAYS.length; index += 1) {
    const runway = RUNWAYS[index];
    const frame = runwayFrame(runway, x, z);
    if (Math.abs(frame.u) <= runway.length / 2 + slack && Math.abs(frame.v) <= runway.width / 2 + slack) return runway;
  }
  return null;
}

/** Ground height with the sea as a floor at sea level. */
export function surfaceHeight(x, z) {
  return Math.max(heightAt(x, z), WORLD.seaLevel);
}

/** Unit normal of the ground at a point, from nearby heights. */
export function groundNormal(x, z, out = { x: 0, y: 1, z: 0 }) {
  const e = 6;
  const dx = surfaceHeight(x + e, z) - surfaceHeight(x - e, z);
  const dz = surfaceHeight(x, z + e) - surfaceHeight(x, z - e);
  const length = Math.hypot(dx, 2 * e, dz);
  out.x = -dx / length;
  out.y = (2 * e) / length;
  out.z = -dz / length;
  return out;
}
