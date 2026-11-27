// The three sorties and the rules that judge them: where each starts, which rings to fly through,
// where to land, how much fuel and time there is, and how a finished flight is scored.
import { RUNWAYS, runwayAt, runwayFrame, surfaceHeight } from './terrain.js';

export const PHASE_BRIEFING = 'briefing';
export const PHASE_FLIGHT = 'flight';
export const PHASE_DONE = 'done';

const runway = (id) => RUNWAYS.find((candidate) => candidate.id === id);

/** Ring altitude is metres above sea level; `agl` rings are lifted off the ground instead. */
export const MISSIONS = [
  {
    id: 'circuit',
    name: 'Harbor Circuit',
    blurb: 'Take off from Harbor Field, thread five rings round the bay and bring her back to the same runway.',
    goal: 'Fly all rings, land on Harbor Field',
    start: { kind: 'runway', runway: 'harbor' },
    fuel: 1,
    timeLimit: 0,
    parTime: 330,
    rings: [
      { x: -250, z: 720, y: 190 },
      { x: 250, z: 250, y: 210 },
      { x: -200, z: -450, y: 200 },
      { x: -1500, z: -700, y: 175 },
      { x: -2750, z: -150, y: 140 },
    ],
    landing: 'harbor',
    finalHeading: 90,
  },
  {
    id: 'courier',
    name: 'Island Courier',
    blurb: 'A half-empty tank and a parcel for Cliff Strip, the short mountain runway across the strait.',
    goal: 'Fly the strait rings, land on Cliff Strip',
    start: { kind: 'runway', runway: 'harbor' },
    fuel: 0.4,
    timeLimit: 300,
    parTime: 220,
    rings: [
      { x: -560, z: 640, y: 150 },
      { x: -40, z: 330, y: 210 },
      { x: 440, z: 60, y: 245 },
    ],
    landing: 'cliff',
    finalHeading: 30,
    finalGate: true,
  },
  {
    id: 'canyon',
    name: 'Canyon Run',
    blurb: 'Dive into the canyon on Cliff Isle, slalom the valley floor and set down on the strip at its end.',
    goal: 'Fly the canyon rings, land on Cliff Strip',
    start: { kind: 'air', x: 2330, z: -2650, y: 330, heading: 222, speed: 60 },
    fuel: 0.55,
    timeLimit: 240,
    parTime: 140,
    rings: [
      { x: 2080, z: -2260, agl: 70 },
      { x: 1820, z: -2000, agl: 60 },
      { x: 1560, z: -1760, agl: 58 },
      { x: 1360, z: -1540, agl: 62 },
    ],
    landing: 'cliff',
    finalHeading: 210,
    finalGate: true,
  },
];

export function ringHeight(ring) {
  return ring.y !== undefined ? ring.y : surfaceHeight(ring.x, ring.z) + ring.agl;
}

/** Where (and how) the plane starts a mission: a runway threshold or a point in the air. */
export function startPose(mission) {
  const start = mission.start;
  if (start.kind === 'air') return { x: start.x, y: start.y, z: start.z, heading: start.heading, speed: start.speed, onGround: false };
  const strip = runway(start.runway);
  const heading = (strip.heading * Math.PI) / 180;
  const along = -strip.length / 2 + 45;
  return {
    x: strip.x + Math.sin(heading) * along,
    z: strip.z - Math.cos(heading) * along,
    y: strip.elevation + 1.5,
    heading: strip.heading,
    speed: 0,
    onGround: true,
  };
}

/** Axis a ring is flown through: the direction from the previous point to the next one. */
export function ringDirections(mission) {
  const pose = startPose(mission);
  const points = [{ x: pose.x, y: pose.y, z: pose.z }, ...mission.rings.map((ring) => ({ x: ring.x, y: ringHeight(ring), z: ring.z }))];
  const target = runway(mission.landing);
  points.push({ x: target.x, y: target.elevation, z: target.z });
  const directions = [];
  for (let index = 1; index < points.length - 1; index += 1) {
    const before = points[index - 1];
    const after = points[index + 1];
    const dx = after.x - before.x;
    const dy = (after.y - before.y) * 0.25;
    const dz = after.z - before.z;
    const length = Math.hypot(dx, dy, dz) || 1;
    directions.push({ x: dx / length, y: dy / length, z: dz / length });
  }
  // A final-gate ring sits on the glide path and faces down the runway the plane is meant to land on.
  if (mission.finalGate) {
    const heading = (mission.finalHeading * Math.PI) / 180;
    directions[directions.length - 1] = { x: Math.sin(heading), y: -0.08, z: -Math.cos(heading) };
  }
  return directions;
}

export function createMissionState(mission) {
  return {
    mission,
    phase: PHASE_BRIEFING,
    elapsed: 0,
    ringsPassed: 0,
    outcome: null,
    reason: '',
    landed: false,
    seenTouchdown: null,
    landingGrade: '',
    score: 0,
    medal: '',
    message: '',
    messageTime: 0,
    stats: null,
  };
}

function say(state, text, seconds = 3.2) {
  state.message = text;
  state.messageTime = seconds;
}

/** Did the segment from `before` to `after` pass through the ring (centre, axis, radius)? */
export function crossedRing(before, after, ring, centre, axis, radius = 28) {
  const s0 = (before.x - centre.x) * axis.x + (before.y - centre.y) * axis.y + (before.z - centre.z) * axis.z;
  const s1 = (after.x - centre.x) * axis.x + (after.y - centre.y) * axis.y + (after.z - centre.z) * axis.z;
  if (s0 === s1 || s0 * s1 > 0) return false;
  const t = s0 / (s0 - s1);
  const hx = before.x + (after.x - before.x) * t - centre.x;
  const hy = before.y + (after.y - before.y) * t - centre.y;
  const hz = before.z + (after.z - before.z) * t - centre.z;
  return Math.hypot(hx, hy, hz) <= radius;
}

export function beginMission(state) {
  state.phase = PHASE_FLIGHT;
  state.elapsed = 0;
  state.ringsPassed = 0;
  state.outcome = null;
  state.landed = false;
  state.message = '';
  say(state, state.mission.goal, 5);
}

/** Next thing to fly to: the next ring, or the landing runway once every ring is behind. */
export function currentTarget(state) {
  const mission = state.mission;
  if (state.ringsPassed < mission.rings.length) {
    const ring = mission.rings[state.ringsPassed];
    return { kind: 'ring', x: ring.x, y: ringHeight(ring), z: ring.z, label: `RING ${state.ringsPassed + 1}/${mission.rings.length}` };
  }
  const strip = runway(mission.landing);
  return { kind: 'runway', x: strip.x, y: strip.elevation, z: strip.z, label: strip.name.toUpperCase(), runway: strip };
}

function finish(state, success, reason, plane) {
  state.phase = PHASE_DONE;
  state.outcome = success ? 'success' : 'failed';
  state.reason = reason;
  if (!success) {
    state.score = 0;
    state.medal = '';
    return;
  }
  const mission = state.mission;
  const gradeBonus = { butter: 400, smooth: 250, firm: 150, hard: 50, rough: 0 }[state.landingGrade] ?? 100;
  const timeBonus = Math.max(0, Math.round((mission.parTime * 1.6 - state.elapsed) * 3));
  const fuelBonus = Math.round(plane.fuel * 300);
  const ringBonus = state.ringsPassed * 100;
  const damagePenalty = Math.round(plane.damage * 4);
  state.score = Math.max(0, 1000 + gradeBonus + timeBonus + fuelBonus + ringBonus - damagePenalty);
  state.medal = state.elapsed <= mission.parTime && plane.damage < 15 ? 'GOLD' : plane.damage < 40 ? 'SILVER' : 'BRONZE';
  state.stats = { time: state.elapsed, fuel: plane.fuel, damage: plane.damage, grade: state.landingGrade };
}

/**
 * Advance the mission by one frame after the plane moved from `before` to its current position.
 * `rings` are the in-world ring descriptions: {centre, axis}. Returns a list of event names.
 */
export function updateMission(state, plane, before, rings, dt, events) {
  const notes = [];
  if (state.phase !== PHASE_FLIGHT) return notes;
  const mission = state.mission;
  state.elapsed += dt;
  state.messageTime = Math.max(0, state.messageTime - dt);
  if (state.ringsPassed < mission.rings.length) {
    const ring = rings[state.ringsPassed];
    if (crossedRing(before, plane.position, ring, ring.centre, ring.axis, ring.radius + 4)) {
      state.ringsPassed += 1;
      notes.push('ring');
      say(state, state.ringsPassed === mission.rings.length ? 'All rings flown. Land on ' + runway(mission.landing).name : `Ring ${state.ringsPassed} of ${mission.rings.length}`);
    }
  }
  if (plane.outcome === 'crashed') {
    finish(state, false, plane.crashReason || 'Crashed', plane);
    notes.push('crash');
    return notes;
  }
  if (events & 4) return notes;
  if (plane.lastTouchdown && plane.lastTouchdown !== state.seenTouchdown) {
    state.seenTouchdown = plane.lastTouchdown;
    state.landed = true;
    state.landingGrade = plane.lastTouchdown.grade;
    const strip = runwayAt(plane.position.x, plane.position.z, 6);
    if (strip && strip.id === mission.landing && state.ringsPassed >= mission.rings.length) say(state, `Touchdown: ${plane.lastTouchdown.grade}`, 4);
    else if (strip && state.ringsPassed >= mission.rings.length) say(state, `That is ${strip.name}, not ${runway(mission.landing).name}`, 4);
  }
  if (plane.onGround && plane.groundSpeed < 2.2 && state.landed && state.elapsed > 12) {
    const strip = runwayAt(plane.position.x, plane.position.z, 6);
    if (strip && strip.id === mission.landing && state.ringsPassed >= mission.rings.length) {
      finish(state, true, 'Landed and stopped on ' + strip.name, plane);
      notes.push('success');
    } else if (plane.fuel <= 0 || state.landed) {
      // Stopped somewhere else: keep flying only if a takeoff is still possible.
      state.landed = plane.groundSpeed < 2.2 ? state.landed : false;
    }
  }
  if (plane.fuel <= 0 && plane.onGround && plane.groundSpeed < 2.2 && state.phase === PHASE_FLIGHT) {
    finish(state, false, 'Out of fuel on the ground', plane);
    notes.push('failed');
  }
  if (mission.timeLimit > 0 && state.elapsed > mission.timeLimit && state.phase === PHASE_FLIGHT) {
    finish(state, false, 'Out of time', plane);
    notes.push('failed');
  }
  return notes;
}

/** Position of the plane in a runway's frame, for the landing guidance on the HUD. */
export function runwayGuidance(plane, strip, heading) {
  // Pick the end of the strip the plane is lining up for, from its travel direction.
  const frame = runwayFrame(strip, plane.position.x, plane.position.z);
  const direction = Math.sin(heading) * frame.dirX - Math.cos(heading) * frame.dirZ >= 0 ? 1 : -1;
  const threshold = (-direction * strip.length) / 2;
  const toThreshold = (threshold - frame.u) * direction;
  const offset = frame.v * direction;
  const height = plane.position.y - PLANE_EYE - strip.elevation;
  return { distance: toThreshold, offset, height, direction };
}
const PLANE_EYE = 1.45;
