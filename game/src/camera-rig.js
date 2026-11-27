// Two views of the same plane. The chase camera trails behind and above on a soft spring, leans a
// little with the bank, and is lifted clear of the ground; the cockpit camera sits at the pilot's
// eyes and turns with the airframe.
import * as THREE from '../vendor/three.module.min.js';
import { CAMERA } from './config.js';
import { surfaceHeight } from './terrain.js';

export const VIEW_CHASE = 'chase';
export const VIEW_COCKPIT = 'cockpit';

const BACK = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

export function createCameraRig(camera) {
  const rig = {
    view: VIEW_CHASE,
    camera,
    smoothPosition: new THREE.Vector3(),
    smoothUp: new THREE.Vector3(0, 1, 0),
    smoothLook: new THREE.Vector3(),
    ready: false,
    shake: 0,
  };
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const back = new THREE.Vector3();
  const up = new THREE.Vector3();
  const aim = new THREE.Vector3();

  /** Snap the chase camera into place (after a restart or a jump) rather than flying to it. */
  rig.reset = () => {
    rig.ready = false;
  };

  rig.toggle = () => {
    rig.view = rig.view === VIEW_CHASE ? VIEW_COCKPIT : VIEW_CHASE;
  };

  rig.update = (plane, dt) => {
    const orientation = plane.orientation;
    if (rig.view === VIEW_COCKPIT) {
      eye.set(CAMERA.cockpitEye[0], CAMERA.cockpitEye[1], CAMERA.cockpitEye[2]).applyQuaternion(orientation).add(plane.position);
      camera.position.copy(eye);
      camera.quaternion.copy(orientation);
      camera.fov = CAMERA.fov + 4;
      camera.updateProjectionMatrix();
      rig.ready = false;
      return;
    }
    back.copy(BACK).applyQuaternion(orientation);
    up.copy(UP).applyQuaternion(orientation);
    // Aim the camera mostly along the plane's path of travel, so a sideslip or a stall never swings it.
    aim.copy(plane.velocity);
    if (aim.lengthSq() < 4) aim.set(0, 0, -1).applyQuaternion(orientation);
    aim.normalize();
    const heading = new THREE.Vector3(0, 0, -1).applyQuaternion(orientation).lerp(aim, 0.35).normalize();
    const wanted = new THREE.Vector3()
      .copy(plane.position)
      .addScaledVector(heading, -CAMERA.chaseBack)
      .addScaledVector(up.clone().lerp(UP, 0.55).normalize(), CAMERA.chaseUp);
    const target = new THREE.Vector3().copy(plane.position).addScaledVector(heading, 38);
    if (!rig.ready) {
      rig.smoothPosition.copy(wanted);
      rig.smoothLook.copy(target);
      rig.smoothUp.copy(up);
      rig.ready = true;
    }
    const follow = 1 - Math.exp(-dt * 7.5);
    rig.smoothPosition.lerp(wanted, follow);
    rig.smoothLook.lerp(target, 1 - Math.exp(-dt * 9));
    rig.smoothUp.lerp(up.clone().lerp(UP, 0.35), 1 - Math.exp(-dt * 4)).normalize();
    camera.position.copy(rig.smoothPosition);
    const floor = surfaceHeight(camera.position.x, camera.position.z) + 3;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.up.copy(rig.smoothUp);
    camera.lookAt(rig.smoothLook);
    camera.fov = CAMERA.fov + Math.min(8, plane.airspeed * 0.05);
    camera.updateProjectionMatrix();
  };

  return rig;
}
