// A scripted pilot that flies a whole mission in Node (no drawing): takeoff, rings, an approach on
// the glide path, a flare and the roll-out. It shows the missions can be flown and the landing
// rules can be met. Run: node tools/autopilot-check.mjs [missionIndex] [verbose]
import { PHYSICS_STEP } from '../game/src/config.js';
import { attitudeOf } from '../game/src/flight-model.js';
import { MISSIONS, ringDirections, ringHeight, runwayGuidance } from '../game/src/missions.js';
import { createSortie } from '../game/src/sortie.js';
import { RUNWAYS, runwayFrame, surfaceHeight } from '../game/src/terrain.js';
import * as THREE from '../game/vendor/three.module.min.js';

const index = Number(process.argv[2] ?? 0);
const verbose = process.argv[3] === 'v';
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const wrap = (degrees) => ((degrees + 540) % 360) - 180;

const world = {
  rings: [],
  loadMission(mission) {
    const directions = ringDirections(mission);
    this.rings = mission.rings.map((ring, i) => ({
      centre: new THREE.Vector3(ring.x, ringHeight(ring), ring.z),
      axis: new THREE.Vector3(directions[i].x, directions[i].y, directions[i].z),
      radius: 40,
    }));
    return this.rings;
  },
};
const sortie = createSortie(world);
sortie.start(index);
const plane = sortie.plane;
const mission = sortie.mission;
const controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, brake: 0 };
const attitude = { heading: 0, pitch: 0, bank: 0 };
const strip = RUNWAYS.find((candidate) => candidate.id === mission.landing);

function bearingTo(x, z) {
  return ((Math.atan2(x - plane.position.x, -(z - plane.position.z)) * 180) / Math.PI + 360) % 360;
}

function holdHeading(target, maxBank = 58) {
  const error = wrap(target - attitude.heading);
  const bankTarget = clamp(error * 1.6, -maxBank, maxBank);
  controls.roll = clamp((bankTarget - attitude.bank) * 0.1, -1, 1);
}

let trim = 0;
function holdAltitude(targetAltitude, speedTarget) {
  const verticalTarget = clamp((targetAltitude - plane.position.y) * 0.12, -6, 8);
  const error = verticalTarget - plane.verticalSpeed;
  trim = clamp(trim + error * 0.12 * PHYSICS_STEP, -0.5, 0.8);
  controls.pitch = clamp(trim + error * 0.1, -1, 1);
  controls.throttle = clamp(0.55 + (speedTarget - plane.airspeed) * 0.08, 0.1, 1);
}

let time = 0;
let landingLogged = false;
const runwayDirection = (finalHeading) => ({ x: Math.sin((finalHeading * Math.PI) / 180), z: -Math.cos((finalHeading * Math.PI) / 180) });
const finalDirection = runwayDirection(mission.finalHeading);
// Threshold: the end of the strip the plane lands towards, so it sits before the centre against the flight direction.
const threshold = { x: strip.x - finalDirection.x * strip.length / 2, z: strip.z - finalDirection.z * strip.length / 2 };
if (process.argv[4] === 'land') {
  // Start on a long final: skip the takeoff and the rings.
  const d = finalDirection;
  const back = 1500;
  plane.position.set(strip.x - d.x * (strip.length / 2 + back), strip.elevation + 1.45 + 130, strip.z - d.z * (strip.length / 2 + back) + 20);
  const heading = Math.atan2(d.x, -d.z);
  plane.orientation.setFromEuler(new THREE.Euler(0, -heading, 0, 'YXZ'));
  plane.velocity.set(d.x * 46, 0, d.z * 46);
  plane.onGround = false;
  sortie.state.ringsPassed = mission.rings.length;
  plane.throttle = 0.4;
}

for (let step = 0; step < 600 * 120; step += 1) {
  attitudeOf(plane, attitude);
  const agl = plane.position.y - 1.45 - surfaceHeight(plane.position.x, plane.position.z);
  const state = sortie.state;
  if (plane.onGround && state.ringsPassed === 0 && time < 60) {
    controls.throttle = 1;
    controls.brake = 0;
    const strip0 = RUNWAYS.find((candidate) => candidate.id === mission.start.runway);
    controls.yaw = clamp(wrap(strip0.heading - attitude.heading) * 0.08, -1, 1);
    controls.pitch = plane.airspeed > 31 ? 0.55 : 0;
    controls.roll = 0;
  } else if (state.ringsPassed < mission.rings.length) {
    const ring = world.rings[state.ringsPassed];
    holdHeading(bearingTo(ring.centre.x, ring.centre.z));
    holdAltitude(ring.centre.y, 44);
  } else {
    // Landing: line up on the centreline from far out, then follow the glide path.
    const frame = runwayFrame(strip, plane.position.x, plane.position.z);
    const direction = finalDirection.x * frame.dirX + finalDirection.z * frame.dirZ >= 0 ? 1 : -1;
    const toThreshold = (direction * (-strip.length / 2 * direction) - frame.u) * direction;
    const alongNow = (plane.position.x - threshold.x) * finalDirection.x + (plane.position.z - threshold.z) * finalDirection.z;
    const distance = -alongNow;
    const lateral = (plane.position.x - threshold.x) * -finalDirection.z + (plane.position.z - threshold.z) * finalDirection.x;
    void toThreshold;
    if (distance > 1000 || Math.abs(lateral) > 220) {
      // Head for a point on the final approach course.
      const aim = { x: threshold.x - finalDirection.x * 1000, z: threshold.z - finalDirection.z * 1000 };
      const heading = distance > 1000 || Math.abs(lateral) > 220 ? bearingTo(aim.x, aim.z) : (Math.atan2(finalDirection.x, -finalDirection.z) * 180) / Math.PI + clamp(-lateral * 0.06, -30, 30);
      holdHeading((heading + 360) % 360, 28);
      const glideAltitude = strip.elevation + 1.45 + Math.max(0, Math.min(distance, 1500)) * 0.08 + 12;
      holdAltitude(Math.max(glideAltitude, strip.elevation + 60), 46);
    } else if (!plane.onGround) {
      const finalHeading = (Math.atan2(finalDirection.x, -finalDirection.z) * 180) / Math.PI;
      holdHeading((finalHeading + 360) % 360 - clamp(lateral * 0.07, -18, 18) * 0, 18);
      const correction = clamp(lateral * -0.12, -15, 15);
      holdHeading(((finalHeading + correction) % 360 + 360) % 360, 18);
      const glide = strip.elevation + 1.45 + (Math.max(0, distance) + 120) * 0.07 + 0.5;
      const speedTarget = agl < 30 ? 36 : 40;
      holdAltitude(glide, speedTarget);
      if (agl < 22) {
        const flarePitch = plane.verticalSpeed < -1.6 ? 5 : 1.5;
        controls.pitch = clamp((flarePitch - attitude.pitch) * 0.2, -1, 1);
        controls.throttle = agl < 9 ? 0.0 : 0.25;
        controls.roll = clamp(-attitude.bank * 0.1, -1, 1);
      }
      controls.yaw = 0;
    } else {
      controls.throttle = 0;
      controls.pitch = -0.2;
      controls.roll = 0;
      const finalHeading = (Math.atan2(finalDirection.x, -finalDirection.z) * 180) / Math.PI;
      controls.yaw = clamp(wrap(finalHeading - attitude.heading) * 0.08, -1, 1);
      controls.brake = plane.groundSpeed < 25 ? 1 : 0.4;
    }
  }
  const result = sortie.step(controls, PHYSICS_STEP);
  time += PHYSICS_STEP;
  if (plane.lastTouchdown && !landingLogged) {
    landingLogged = true;
    console.log(`touchdown at ${time.toFixed(1)}s`, JSON.stringify(plane.lastTouchdown));
  }
  if (verbose && step % (3 * 120) === 0) {
    console.log(
      `t=${time.toFixed(0).padStart(3)} rings=${state.ringsPassed} pos=(${plane.position.x.toFixed(0)},${plane.position.z.toFixed(0)}) alt=${plane.position.y.toFixed(0)} agl=${agl.toFixed(0)} ias=${plane.airspeed.toFixed(0)} hdg=${attitude.heading.toFixed(0)} bank=${attitude.bank.toFixed(0)} fuel=${plane.fuel.toFixed(2)} ${plane.onGround ? 'GND' : 'AIR'}`,
    );
  }
  if (result.notes.length) console.log(`t=${time.toFixed(1)} notes`, result.notes.join(','), state.message);
  if (state.phase === 'done') break;
}
console.log(mission.name, '->', sortie.state.outcome, '|', sortie.state.reason, '| rings', sortie.state.ringsPassed, '| time', time.toFixed(1), '| score', sortie.state.score, sortie.state.medal, '| fuel', plane.fuel.toFixed(2), 'damage', plane.damage.toFixed(0));
