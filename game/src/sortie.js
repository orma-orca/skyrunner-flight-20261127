// One sortie: the plane, the mission rules and the world's rings tied together. start() lays the
// plane on its starting runway (or in the air), step() advances the physics and the mission by one
// fixed step and says what happened.
import * as THREE from '../vendor/three.module.min.js';
import { createPlane, placePlane, stepPlane } from './flight-model.js';
import { beginMission, createMissionState, currentTarget, MISSIONS, startPose, updateMission } from './missions.js';

export function createSortie(world) {
  const plane = createPlane();
  const previous = new THREE.Vector3();
  const idle = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: 1 };
  const sortie = {
    plane,
    mission: MISSIONS[0],
    state: createMissionState(MISSIONS[0]),
    startThrottle: 0,
    /** Put the plane at the start of mission `index` and begin the clock. */
    start(index) {
      const mission = MISSIONS[index];
      const pose = startPose(mission);
      placePlane(plane, pose.x, pose.y, pose.z, pose.heading, pose.speed, 0, pose.onGround);
      plane.fuel = mission.fuel;
      plane.damage = 0;
      plane.airspeed = pose.speed;
      plane.groundSpeed = pose.speed;
      sortie.startThrottle = pose.onGround ? 0 : 0.6;
      plane.throttle = sortie.startThrottle;
      plane.power = sortie.startThrottle;
      sortie.mission = mission;
      sortie.state = createMissionState(mission);
      beginMission(sortie.state);
      world.loadMission(mission);
      previous.copy(plane.position);
    },
    target() {
      return currentTarget(sortie.state);
    },
    /** One fixed physics step. Returns the flight-model event bits and the mission's notes. */
    step(controls, dt) {
      previous.copy(plane.position);
      const finished = sortie.state.phase !== 'flight';
      const events = stepPlane(plane, finished ? idle : controls, dt);
      const notes = updateMission(sortie.state, plane, previous, world.rings, dt, events);
      return { events, notes };
    },
  };
  return sortie;
}
