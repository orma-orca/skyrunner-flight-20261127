// Still scenes for the screenshots (?shot=cover|cockpit|flare|canyon). Each one sets up the real
// game objects (plane, mission, rings, camera, HUD) in a chosen moment of a sortie and paints it,
// so the picture is what the game itself draws at that moment.
import { VIEW_CHASE, VIEW_COCKPIT } from './camera-rig.js';
import { attitudeOf, placePlane } from './flight-model.js';
import { ringHeight } from './missions.js';

const SCENES = {
  // Courier flight, final gate ahead on the glide path to Cliff Strip with the mountains beyond.
  cover: { mission: 1, passed: 2, view: VIEW_CHASE, x: 175, y: 262, z: 520, heading: 30, speed: 46, pitch: -2, bank: 0, seconds: 93, message: 'Ring 2 of 3' },
  // Cockpit, over the western sea, heading for the last ring of the circuit.
  cockpit: { mission: 0, passed: 4, view: VIEW_COCKPIT, x: -2250, y: 165, z: -360, heading: 246, speed: 56, pitch: -3, bank: -14, seconds: 126, message: 'Ring 4 of 5' },
  // Over the threshold of Harbor Field, flaring for touchdown.
  flare: { mission: 0, passed: 5, view: VIEW_CHASE, x: -2012, y: 24, z: 764, heading: 89, speed: 41, pitch: 4, bank: 0, seconds: 168, message: 'All rings flown. Land on Harbor Field' },
  // Low in the canyon on Cliff Isle with the next ring ahead.
  canyon: { mission: 2, passed: 2, view: VIEW_CHASE, canyon: true, speed: 60, pitch: 3, bank: 12, seconds: 52, message: 'Ring 2 of 4' },
};

export function stageShot(name, { world, sortie, rig, hud, drawCockpit }) {
  const scene = SCENES[name] ?? SCENES.cover;
  sortie.start(scene.mission);
  const plane = sortie.plane;
  const state = sortie.state;
  let { x, y, z, heading } = scene;
  if (scene.canyon) {
    const first = state.mission.rings[1];
    const second = state.mission.rings[2];
    x = first.x + (second.x - first.x) * 0.45;
    z = first.z + (second.z - first.z) * 0.45;
    y = ringHeight(first) + (ringHeight(second) - ringHeight(first)) * 0.45 + 10;
    heading = (Math.atan2(second.x - first.x, -(second.z - first.z)) * 180) / Math.PI;
  }
  placePlane(plane, x, y, z, heading, scene.speed, scene.pitch, false);
  // Bank by turning the orientation about its own nose axis.
  plane.orientation.multiply(new plane.orientation.constructor().setFromAxisAngle({ x: 0, y: 0, z: -1 }, (scene.bank * Math.PI) / 180));
  plane.airspeed = scene.speed;
  plane.groundSpeed = scene.speed;
  plane.throttle = 0.6;
  plane.power = 0.6;
  plane.fuel = name === 'cockpit' ? 0.74 : 0.82;
  plane.loadFactor = 1.1;
  plane.propAngle = 1.2;
  state.ringsPassed = scene.passed;
  state.elapsed = scene.seconds;
  state.message = scene.message;
  state.messageTime = 5;
  world.showProgress(scene.passed, 0.4);
  world.aircraft.position.copy(plane.position);
  world.aircraft.quaternion.copy(plane.orientation);
  rig.view = scene.view;
  rig.reset();
  world.camera.aspect = window.innerWidth / window.innerHeight;
  rig.update(plane, 1 / 60);
  world.aircraft.visible = scene.view === VIEW_CHASE;
  attitudeOf(plane);
  hud.resize();
  const underlay = scene.view === VIEW_COCKPIT ? (context, width, height) => drawCockpit(context, width, height, plane, 3.1) : null;
  hud.draw(world.camera, plane, scene.view, state, sortie.target(), 3.1, { underlay, hints: false });
  return scene;
}
