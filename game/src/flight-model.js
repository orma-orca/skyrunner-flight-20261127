// The flight model: one small propeller plane, stepped at a fixed rate. Lift comes from angle of
// attack and airspeed (so a stall is real), thrust fades with speed, drag has a parasitic and an
// induced part, and the same code rolls the plane along the ground and judges every touchdown.
// No browser and no drawing in here: the game, the missions and the Node checks all call it.
import * as THREE from '../vendor/three.module.min.js';
import { PLANE, WORLD } from './config.js';
import { groundNormal, runwayAt, surfaceHeight } from './terrain.js';

const FORWARD = new THREE.Vector3(0, 0, -1);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const approach = (value, target, rate, dt) => value + clamp(target - value, -rate * dt, rate * dt);

export const OUTCOME_FLYING = 'flying';
export const OUTCOME_CRASHED = 'crashed';

export const EVENT_TOUCHDOWN = 1;
export const EVENT_HARD_LANDING = 2;
export const EVENT_CRASH = 4;
export const EVENT_STALL = 8;
export const EVENT_LIFTOFF = 16;
export const EVENT_OVERSPEED = 32;
export const EVENT_OUT_OF_FUEL = 64;

/** A plane standing on `runway` at its far end, nose down the strip, engine idling. */
export function createPlane() {
  return {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    orientation: new THREE.Quaternion(),
    throttle: 0,
    power: 0,
    fuel: 1,
    damage: 0,
    elevator: 0,
    aileron: 0,
    rudder: 0,
    onGround: true,
    outcome: OUTCOME_FLYING,
    crashReason: '',
    airspeed: 0,
    groundSpeed: 0,
    verticalSpeed: 0,
    angleOfAttack: 0,
    loadFactor: 1,
    stalled: false,
    lastTouchdown: null,
    propAngle: 0,
    smoke: 0,
  };
}

/** Put the plane at a place, pointing at `heading` degrees, flying at `speed` (0 for on the ground). */
export function placePlane(plane, x, y, z, heading, speed, pitchDegrees = 0, onGround = false) {
  plane.position.set(x, y, z);
  const euler = new THREE.Euler((pitchDegrees * Math.PI) / 180, (-heading * Math.PI) / 180, 0, 'YXZ');
  plane.orientation.setFromEuler(euler);
  plane.velocity.copy(FORWARD).applyQuaternion(plane.orientation).multiplyScalar(speed);
  plane.onGround = onGround;
  plane.elevator = 0;
  plane.aileron = 0;
  plane.rudder = 0;
  plane.outcome = OUTCOME_FLYING;
  plane.crashReason = '';
  plane.lastTouchdown = null;
  plane.stalled = false;
  plane.smoke = 0;
}

const scratch = {
  forward: new THREE.Vector3(),
  up: new THREE.Vector3(),
  right: new THREE.Vector3(),
  air: new THREE.Vector3(),
  airDirection: new THREE.Vector3(),
  liftDirection: new THREE.Vector3(),
  acceleration: new THREE.Vector3(),
  delta: new THREE.Quaternion(),
  euler: new THREE.Euler(0, 0, 0, 'YXZ'),
  normal: { x: 0, y: 1, z: 0 },
};

/** Heading in degrees (0 north, clockwise) of a world direction. */
export function headingOf(direction) {
  const degrees = (Math.atan2(direction.x, -direction.z) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

/** Attitude read back as heading, pitch and bank in degrees (bank positive with the right wing down). */
export function attitudeOf(plane, out = { heading: 0, pitch: 0, bank: 0 }) {
  scratch.euler.setFromQuaternion(plane.orientation, 'YXZ');
  out.heading = ((((-scratch.euler.y * 180) / Math.PI) % 360) + 360) % 360;
  out.pitch = (scratch.euler.x * 180) / Math.PI;
  out.bank = (-scratch.euler.z * 180) / Math.PI;
  return out;
}

/** Steady-state angle of attack that carries one g at this airspeed. */
function trimAlpha(speed) {
  return clamp(WORLD.gravity / (PLANE.liftSlope * Math.max(speed * speed, 400)), 0.01, 0.9);
}

function liftCoefficient(alpha) {
  const sign = Math.sign(alpha);
  const size = Math.abs(alpha);
  const stall = PLANE.stallAlpha;
  const shaped = size <= stall ? size : stall * (1 - 0.5 * Math.min(1, (size - stall) / 0.2));
  return sign * shaped * (sign < 0 ? 0.8 : 1);
}

function crash(plane, reason) {
  plane.outcome = OUTCOME_CRASHED;
  plane.crashReason = reason;
  plane.damage = 100;
  plane.velocity.multiplyScalar(0.05);
  plane.throttle = 0;
  plane.power = 0;
  return EVENT_CRASH;
}

/**
 * Judge the first moment the wheels meet the ground: a clean landing, a hard one that costs
 * damage, a rough field landing, or a crash. Returns the event bits it caused.
 */
function judgeTouchdown(plane, groundHeight, normal) {
  const attitude = attitudeOf(plane, scratchAttitude);
  const along = plane.velocity.x * normal.x + plane.velocity.y * normal.y + plane.velocity.z * normal.z;
  const sink = Math.max(0, -along);
  const speed = Math.hypot(plane.velocity.x, plane.velocity.z);
  const runway = runwayAt(plane.position.x, plane.position.z, 6);
  const slope = 1 - normal.y;
  let events = EVENT_TOUCHDOWN;
  const record = { sink, speed, bank: Math.abs(attitude.bank), pitch: attitude.pitch, runway: runway ? runway.id : null, grade: 'smooth' };
  plane.lastTouchdown = record;
  if (groundHeight <= WORLD.seaLevel + 0.01) {
    record.grade = 'crash';
    return events | crash(plane, 'Ditched in the sea');
  }
  if (sink > PLANE.crashSink) {
    record.grade = 'crash';
    return events | crash(plane, runway ? 'Hit the runway too hard' : 'Flew into the ground');
  }
  if (Math.abs(attitude.bank) * 0.01745 > PLANE.maxLandingBank + (runway ? 0 : -0.15)) {
    record.grade = 'crash';
    return events | crash(plane, 'Wing hit the ground');
  }
  if (attitude.pitch < -9) {
    record.grade = 'crash';
    return events | crash(plane, 'Nose dug into the ground');
  }
  if (!runway) {
    if (slope > 0.2 && speed > 14) {
      record.grade = 'crash';
      return events | crash(plane, 'Struck a steep slope');
    }
    if (speed > 48) {
      record.grade = 'crash';
      return events | crash(plane, 'Too fast for a field landing');
    }
    plane.damage = Math.min(99, plane.damage + 4 + sink * 4 + speed * 0.25);
    record.grade = 'rough';
    return events | EVENT_HARD_LANDING;
  }
  if (sink > PLANE.hardSink) {
    plane.damage = Math.min(99, plane.damage + 10 + (sink - PLANE.hardSink) * 14);
    record.grade = 'hard';
    events |= EVENT_HARD_LANDING;
  } else if (sink > PLANE.softSink) {
    plane.damage = Math.min(99, plane.damage + (sink - PLANE.softSink) * 6);
    record.grade = 'firm';
  } else if (sink < 1.3) {
    record.grade = 'butter';
  }
  return events;
}
const scratchAttitude = { heading: 0, pitch: 0, bank: 0 };

/**
 * Advance the plane by `dt` seconds. `controls` holds pitch, roll, yaw (each -1..1; pitch +1 pulls
 * the nose up, roll +1 banks right, yaw +1 yaws right), throttle (0..1 target) and brake (0..1).
 * Returns a bit set of EVENT_* things that happened during the step.
 */
export function stepPlane(plane, controls, dt) {
  if (plane.outcome !== OUTCOME_FLYING) {
    settleWreck(plane, dt);
    return 0;
  }
  let events = 0;
  const { forward, up, right, air, airDirection, liftDirection, acceleration, delta } = scratch;
  forward.copy(FORWARD).applyQuaternion(plane.orientation);
  up.copy(UP).applyQuaternion(plane.orientation);
  right.copy(RIGHT).applyQuaternion(plane.orientation);

  // The engine spools towards the throttle setting, weaker when damaged, dead when dry.
  plane.throttle = approach(plane.throttle, clamp(controls.throttle, 0, 1), 0.9, dt);
  const hasFuel = plane.fuel > 0;
  const health = 1 - 0.65 * clamp((plane.damage - 35) / 65, 0, 1);
  plane.power = approach(plane.power, hasFuel ? plane.throttle * health : 0, 1.4, dt);
  if (hasFuel) {
    const burn = PLANE.fuelBurnIdle + PLANE.fuelBurnFull * plane.throttle * plane.throttle;
    plane.fuel = Math.max(0, plane.fuel - burn * dt);
    if (plane.fuel === 0) events |= EVENT_OUT_OF_FUEL;
  }
  plane.propAngle += (6 + plane.power * 70) * dt;

  // Airflow over the wings: the plane's velocity relative to the moving air.
  air.set(plane.velocity.x - WORLD.wind.x, plane.velocity.y, plane.velocity.z - WORLD.wind.z);
  const airspeed = air.length();
  plane.airspeed = airspeed;
  airDirection.copy(air).multiplyScalar(1 / Math.max(airspeed, 0.001));
  const alpha = airspeed > 2 ? Math.atan2(-air.dot(up), air.dot(forward)) : 0;
  const beta = airspeed > 2 ? Math.atan2(air.dot(right), air.dot(forward)) : 0;
  plane.angleOfAttack = alpha;

  // Pilot inputs move the control surfaces smoothly.
  plane.elevator = approach(plane.elevator, clamp(controls.pitch, -1, 1), 5, dt);
  plane.aileron = approach(plane.aileron, clamp(controls.roll, -1, 1), 6, dt);
  plane.rudder = approach(plane.rudder, clamp(controls.yaw, -1, 1), 4, dt);
  const authority = clamp(airspeed / 42, 0.12, 1.2);

  // Pitch: the stick asks for an angle of attack, limited to what the airframe can carry in g.
  const speedSquared = Math.max(airspeed * airspeed, 400);
  const alphaLimitUp = (PLANE.maxLoad * WORLD.gravity) / (PLANE.liftSlope * speedSquared);
  const alphaLimitDown = (PLANE.minLoad * WORLD.gravity) / (PLANE.liftSlope * speedSquared);
  const trim = trimAlpha(airspeed);
  const wanted = clamp(trim + plane.elevator * 0.24, alphaLimitDown, Math.min(alphaLimitUp, PLANE.stallAlpha * 1.35));
  let pitchRate = clamp(3.2 * (wanted - alpha), -PLANE.pitchRateMax, PLANE.pitchRateMax) * clamp(authority, 0.2, 1);
  const stalling = alpha > PLANE.stallAlpha * 0.98 || (airspeed < PLANE.stallSpeed * 0.88 && !plane.onGround);
  if (stalling && !plane.onGround) {
    pitchRate -= 0.9;
    if (!plane.stalled) events |= EVENT_STALL;
  }
  plane.stalled = stalling && !plane.onGround;

  // Roll with a gentle pull back to level, yaw from the rudder and from weathervaning into the airflow.
  attitudeOf(plane, scratchAttitude);
  const bankRadians = (scratchAttitude.bank * Math.PI) / 180;
  let rollRate = plane.aileron * PLANE.rollRate * authority - 0.22 * Math.sin(bankRadians) * (1 - Math.abs(plane.aileron));
  let yawRate = plane.rudder * -PLANE.yawRate * authority - 1.6 * beta * clamp(authority, 0.3, 1);
  if (plane.stalled) rollRate += Math.sin(plane.propAngle * 0.7) * 0.5;

  if (plane.onGround) {
    // Wheels steer on the ground; the wings do nothing until there is airflow.
    const steer = clamp(Math.hypot(plane.velocity.x, plane.velocity.z) / 7, 0, 1) * (1 - 0.6 * clamp(airspeed / 40, 0, 1));
    yawRate = (plane.rudder + plane.aileron * 0.35) * -0.75 * steer;
    rollRate = 0;
    pitchRate = 0;
  }

  delta.setFromAxisAngle(RIGHT, pitchRate * dt);
  plane.orientation.multiply(delta);
  delta.setFromAxisAngle(FORWARD, rollRate * dt);
  plane.orientation.multiply(delta);
  delta.setFromAxisAngle(UP, yawRate * dt);
  plane.orientation.multiply(delta);
  plane.orientation.normalize();
  forward.copy(FORWARD).applyQuaternion(plane.orientation);
  up.copy(UP).applyQuaternion(plane.orientation);
  right.copy(RIGHT).applyQuaternion(plane.orientation);

  // Forces, as accelerations.
  const lift = PLANE.liftSlope * liftCoefficient(alpha) * speedSquared * (airspeed < 6 ? airspeed / 6 : 1);
  liftDirection.crossVectors(right, airDirection);
  if (liftDirection.lengthSq() > 1e-6) liftDirection.normalize();
  else liftDirection.copy(up);
  const thrust = PLANE.maxThrust * plane.power * Math.max(0, 1 - Math.max(0, air.dot(forward)) / PLANE.propSpeed);
  const drag = PLANE.dragBase * airspeed * airspeed * (1 + PLANE.idleDrag * (1 - plane.power)) + (PLANE.dragInduced * lift * lift) / speedSquared;
  acceleration.set(0, -WORLD.gravity, 0);
  acceleration.addScaledVector(liftDirection, lift);
  acceleration.addScaledVector(forward, thrust);
  acceleration.addScaledVector(airDirection, -drag);
  acceleration.addScaledVector(right, -0.9 * air.dot(right));
  plane.loadFactor = lift / WORLD.gravity;
  plane.velocity.addScaledVector(acceleration, dt);
  plane.position.addScaledVector(plane.velocity, dt);

  if (airspeed > PLANE.neverExceed) {
    plane.damage = Math.min(99, plane.damage + (airspeed - PLANE.neverExceed) * 0.5 * dt);
    events |= EVENT_OVERSPEED;
  }

  events |= resolveGround(plane, controls, dt);
  plane.groundSpeed = Math.hypot(plane.velocity.x, plane.velocity.z);
  plane.verticalSpeed = plane.velocity.y;
  plane.smoke = clamp((plane.damage - 30) / 60, 0, 1);
  return events;
}

/** Keep the wheels on the ground, roll along it, and rule on the moment of touchdown. */
function resolveGround(plane, controls, dt) {
  const { x, z } = plane.position;
  const groundHeight = surfaceHeight(x, z);
  const normal = groundNormal(x, z, scratch.normal);
  const wheels = plane.position.y - PLANE.gearHeight;
  let events = 0;
  if (wheels > groundHeight + 0.25) {
    if (plane.onGround) {
      plane.onGround = false;
      events |= EVENT_LIFTOFF;
    }
    return events;
  }
  if (wheels <= groundHeight) {
    if (!plane.onGround) {
      events |= judgeTouchdown(plane, groundHeight, normal);
      if (plane.outcome !== OUTCOME_FLYING) return events;
      plane.onGround = true;
    }
    plane.position.y = groundHeight + PLANE.gearHeight;
    const along = plane.velocity.x * normal.x + plane.velocity.y * normal.y + plane.velocity.z * normal.z;
    if (along < 0) {
      plane.velocity.x -= normal.x * along;
      plane.velocity.y -= normal.y * along;
      plane.velocity.z -= normal.z * along;
    }
  }
  if (!plane.onGround) return events;
  // Rolling on the wheels: the plane only slides along where it points; brakes and rough ground slow it.
  scratch.forward.copy(FORWARD).applyQuaternion(plane.orientation);
  const runway = runwayAt(plane.position.x, plane.position.z, 4);
  const speed = Math.hypot(plane.velocity.x, plane.velocity.z);
  const heading = Math.hypot(scratch.forward.x, scratch.forward.z) || 1;
  const headX = scratch.forward.x / heading;
  const headZ = scratch.forward.z / heading;
  const forwardSpeed = plane.velocity.x * headX + plane.velocity.z * headZ;
  const grip = clamp(dt * 7, 0, 1);
  plane.velocity.x += (headX * forwardSpeed - plane.velocity.x) * grip;
  plane.velocity.z += (headZ * forwardSpeed - plane.velocity.z) * grip;
  let slowing = (runway ? 0.55 : 2.6) + (controls.brake || 0) * 5.5 + (plane.power < 0.05 ? 0.5 : 0);
  if (speed < 0.6 && plane.power < 0.1) slowing = 99;
  const loss = Math.min(speed, slowing * dt);
  if (speed > 1e-3) {
    plane.velocity.x -= (plane.velocity.x / speed) * loss;
    plane.velocity.z -= (plane.velocity.z / speed) * loss;
  }
  // Attitude on the ground: wings level, nose follows the slope, and the pilot can rotate the nose up.
  scratch.euler.setFromQuaternion(plane.orientation, 'YXZ');
  const slopePitch = Math.atan2(-(normal.x * headX + normal.z * headZ), normal.y);
  const rotate = clamp((speed - PLANE.rotateSpeed * 0.7) / 14, 0, 1) * Math.max(0, plane.elevator) * 0.2;
  const pitchTarget = slopePitch + 0.05 + rotate;
  scratch.euler.x = approach(scratch.euler.x, pitchTarget, 0.5, dt);
  scratch.euler.z = approach(scratch.euler.z, 0, 1.8, dt);
  plane.orientation.setFromEuler(scratch.euler);
  if (plane.damage >= 99.5) events |= crash(plane, 'The airframe gave out');
  return events;
}

/** After a crash the wreck slides to a stop on the ground. */
function settleWreck(plane, dt) {
  plane.velocity.multiplyScalar(Math.max(0, 1 - 2.2 * dt));
  plane.position.addScaledVector(plane.velocity, dt);
  const ground = surfaceHeight(plane.position.x, plane.position.z);
  if (plane.position.y < ground + PLANE.gearHeight * 0.4) plane.position.y = ground + PLANE.gearHeight * 0.4;
  plane.groundSpeed = Math.hypot(plane.velocity.x, plane.velocity.z);
  plane.verticalSpeed = 0;
  plane.smoke = 1;
}
