// Builds the whole three.js scene once (sky, light, fog, land, sea, trees, runways, clouds, the
// plane and the particle effects) and swaps the rings and beacons for each mission.
import * as THREE from '../vendor/three.module.min.js';
import { CAMERA } from './config.js';
import { createAircraftModel } from './aircraft-model.js';
import { createEffects } from './effects.js';
import { ringDirections, ringHeight } from './missions.js';
import { createBeacon, createClouds, createRing, createRunways, createSky, HORIZON_COLOR, setRingState, SUN_DIRECTION } from './scenery.js';
import { createSea, createTerrainMesh, createTrees } from './terrain-mesh.js';

const RING_RADIUS = 40;

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = HORIZON_COLOR.clone();
  scene.fog = new THREE.Fog(HORIZON_COLOR.clone(), 700, 6200);
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);

  const sky = createSky();
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xd6ecff, 0x728250, 1.05));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.1);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(1000);
  scene.add(sun);
  scene.add(createTerrainMesh(), createSea(), createTrees(3600), createRunways(), createClouds());

  const aircraft = createAircraftModel();
  scene.add(aircraft);
  const effects = createEffects();
  scene.add(effects.object);

  const props = new THREE.Group();
  scene.add(props);
  let rings = [];
  let beacon = null;

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    effects.setViewHeight(height * renderer.getPixelRatio());
  }

  return {
    renderer,
    scene,
    camera,
    aircraft,
    effects,
    resize,
    /** Build the rings of a mission and return their hit-test descriptions. */
    loadMission(mission) {
      props.clear();
      const directions = ringDirections(mission);
      rings = mission.rings.map((ring, index) => {
        const centre = new THREE.Vector3(ring.x, ringHeight(ring), ring.z);
        const axis = new THREE.Vector3(directions[index].x, directions[index].y, directions[index].z);
        const mesh = createRing(axis, RING_RADIUS);
        mesh.position.copy(centre);
        props.add(mesh);
        return { centre, axis, radius: RING_RADIUS, mesh };
      });
      beacon = createBeacon();
      props.add(beacon);
      return rings;
    },
    /** Colour the rings by progress and stand the beacon on the next one. */
    showProgress(passed, time) {
      rings.forEach((ring, index) => {
        setRingState(ring.mesh, index < passed ? 'passed' : index === passed ? 'active' : 'waiting');
        const pulse = index === passed ? 1 + Math.sin(time * 5) * 0.04 : 1;
        ring.mesh.scale.setScalar(pulse);
      });
      if (passed < rings.length) {
        beacon.visible = true;
        beacon.position.set(rings[passed].centre.x, rings[passed].centre.y - 30, rings[passed].centre.z);
      } else {
        beacon.visible = false;
      }
    },
    get rings() {
      return rings;
    },
    render() {
      sky.position.copy(camera.position);
      renderer.render(scene, camera);
    },
  };
}
