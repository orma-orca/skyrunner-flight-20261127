// A Node check of the flight model: takes off from Harbor Field with a scripted pilot, climbs,
// levels off, holds heading, and prints what happened every few seconds. Run: node tools/flight-check.mjs
import { PHYSICS_STEP } from '../game/src/config.js';
import { attitudeOf, createPlane, placePlane, stepPlane, headingOf } from '../game/src/flight-model.js';
import { RUNWAYS, runwayFrame, surfaceHeight } from '../game/src/terrain.js';

const runway = RUNWAYS[0];
const heading = (runway.heading * Math.PI) / 180;
const plane = createPlane();
const startU = -runway.length / 2 + 40;
placePlane(plane, runway.x + Math.sin(heading) * startU, runway.elevation + 1.5, runway.z - Math.cos(heading) * startU, runway.heading, 0, 0, true);
plane.fuel = 1;

const controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, brake: 0 };
const attitude = { heading: 0, pitch: 0, bank: 0 };
let time = 0;
let events = 0;
for (let step = 0; step < 90 * 120; step += 1) {
  const agl = plane.position.y - surfaceHeight(plane.position.x, plane.position.z) - 1.45;
  const speed = plane.airspeed;
  attitudeOf(plane, attitude);
  controls.throttle = time < 40 ? 1 : 0.55;
  if (time < 3) controls.pitch = 0;
  else if (agl < 3 && speed > 31) controls.pitch = 0.6;
  else controls.pitch = Math.max(-1, Math.min(1, (10 - attitude.pitch) * 0.1));
  if (agl > 30 || time > 20) {
    const targetPitch = Math.max(-8, Math.min(12, (180 - agl) * 0.1));
    controls.pitch = Math.max(-1, Math.min(1, (targetPitch - attitude.pitch) * 0.12));
  }
  // keep the runway heading on the ground
  const error = ((runway.heading - attitude.heading + 540) % 360) - 180;
  controls.yaw = Math.max(-1, Math.min(1, error * 0.08));
  controls.roll = agl > 5 ? Math.max(-1, Math.min(1, error * 0.03 - attitude.bank * 0.05)) : 0;
  events |= stepPlane(plane, controls, PHYSICS_STEP);
  time += PHYSICS_STEP;
  if (step % (5 * 120) === 0) {
    console.log(
      `t=${time.toFixed(0).padStart(3)}s  ias=${plane.airspeed.toFixed(1).padStart(5)}  agl=${agl.toFixed(0).padStart(4)}  vs=${plane.verticalSpeed.toFixed(1).padStart(5)}  pitch=${attitude.pitch.toFixed(1).padStart(5)}  hdg=${attitude.heading.toFixed(0).padStart(3)}  thr=${plane.throttle.toFixed(2)}  fuel=${plane.fuel.toFixed(3)} g=${plane.loadFactor.toFixed(2)} ${plane.onGround ? 'GND' : 'AIR'} ${plane.outcome}`,
    );
  }
  if (plane.outcome !== 'flying') {
    console.log('ended', plane.crashReason, time.toFixed(1));
    break;
  }
}
console.log('events', events);
