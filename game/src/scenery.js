// Everything in the world that is not land or sea: the sky dome and sun, clouds, the three
// runways with their markings, lights and a few buildings, and the rings and beacons that
// mark a mission. All of it is built once from the maths in terrain.js.
import * as THREE from '../vendor/three.module.min.js';
import { createRandom } from './random.js';
import { RUNWAYS, heightAt } from './terrain.js';

export const HORIZON_COLOR = new THREE.Color(0xbfdcee);
export const SUN_DIRECTION = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();

/** A large dome whose vertex colours fade from a hazy horizon to a deep blue overhead. */
export function createSky() {
  const geometry = new THREE.SphereGeometry(9000, 24, 16);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const horizon = HORIZON_COLOR;
  const zenith = new THREE.Color(0x2f6fc4);
  const color = new THREE.Color();
  for (let index = 0; index < position.count; index += 1) {
    const height = position.getY(index) / 9000;
    color.copy(horizon).lerp(zenith, Math.pow(Math.max(0, height), 0.55));
    if (height < 0) color.copy(horizon).multiplyScalar(0.92);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sky = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.name = 'sky';
  sky.renderOrder = -2;
  const sun = new THREE.Mesh(new THREE.SphereGeometry(260, 16, 10), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }));
  sun.position.copy(SUN_DIRECTION).multiplyScalar(8200);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(620, 16, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe9b0, fog: false, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  glow.position.copy(sun.position);
  sky.add(sun, glow);
  return sky;
}

/** Soft white cloud banks: clumps of flattened spheres at a few heights, merged into one mesh each. */
export function createClouds() {
  const random = createRandom(31);
  const group = new THREE.Group();
  group.name = 'clouds';
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x5a6670, transparent: true, opacity: 0.93 });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  const total = 34;
  const mesh = new THREE.InstancedMesh(puff, material, total * 9);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let used = 0;
  for (let cloud = 0; cloud < total; cloud += 1) {
    const cx = (random() * 2 - 1) * 4200;
    const cz = (random() * 2 - 1) * 4200;
    const cy = 520 + random() * 380;
    const size = 70 + random() * 90;
    for (let part = 0; part < 9; part += 1) {
      const spread = (random() - 0.5) * size * 2.6;
      position.set(cx + spread, cy + (random() - 0.4) * size * 0.35, cz + (random() - 0.5) * size * 1.3);
      const grow = size * (0.45 + random() * 0.55);
      scale.set(grow * 1.5, grow * 0.55, grow);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(used, matrix);
      used += 1;
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  return group;
}

function paintRunwayTexture(runway) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 2048;
  const context = canvas.getContext('2d');
  const W = 2048;
  const H = 256;
  // Paint as if the strip ran left to right, then turn the canvas so it runs along the plane's length.
  context.setTransform(0, 1, -1, 0, 256, 0);
  context.fillStyle = '#3b3f46';
  context.fillRect(0, 0, W, H);
  for (let index = 0; index < 900; index += 1) {
    const shade = 50 + Math.floor(Math.random() * 18);
    context.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    context.fillRect(Math.random() * W, Math.random() * H, 6 + Math.random() * 30, 2);
  }
  context.fillStyle = '#e9e6dc';
  context.fillRect(0, 6, W, 5);
  context.fillRect(0, H - 11, W, 5);
  for (let x = 330; x < W - 330; x += 130) context.fillRect(x, H / 2 - 4, 70, 8);
  for (const end of [0, 1]) {
    for (let bar = 0; bar < 8; bar += 1) {
      const y = 28 + bar * 25;
      const x = end === 0 ? 28 : W - 100;
      context.fillRect(x, y, 72, 12);
    }
    context.save();
    context.translate(end === 0 ? 220 : W - 220, H / 2);
    context.rotate(end === 0 ? Math.PI / 2 : -Math.PI / 2);
    context.font = 'bold 110px "Arial Narrow", Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const heading = Math.round(runway.heading / 10) % 36 || 36;
    const opposite = Math.round(((runway.heading + 180) % 360) / 10) % 36 || 36;
    context.fillText(String(end === 0 ? heading : opposite).padStart(2, '0'), 0, 0);
    context.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildRunway(runway) {
  const group = new THREE.Group();
  group.name = `runway-${runway.id}`;
  const heading = (runway.heading * Math.PI) / 180;
  group.position.set(runway.x, runway.elevation + 0.12, runway.z);
  group.rotation.y = -heading;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(runway.width, runway.length),
    new THREE.MeshLambertMaterial({ map: paintRunwayTexture(runway), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.rotation.z = 0;
  group.add(strip);
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(runway.width * 1.5, runway.length * 0.16),
    new THREE.MeshLambertMaterial({ color: 0x6d7076, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(runway.width * 1.1, -0.02, runway.length * 0.1);
  group.add(apron);
  const lightGeometry = new THREE.BoxGeometry(0.9, 0.7, 0.9);
  const lights = new THREE.InstancedMesh(lightGeometry, new THREE.MeshBasicMaterial({ color: 0xfff0b0 }), Math.floor(runway.length / 30) * 2 + 2);
  const matrix = new THREE.Matrix4();
  let lightIndex = 0;
  for (let along = -runway.length / 2; along <= runway.length / 2 + 1; along += 30) {
    for (const side of [-1, 1]) {
      matrix.makeTranslation(side * (runway.width / 2 + 1.6), 0.35, along);
      lights.setMatrixAt(lightIndex, matrix);
      lightIndex += 1;
    }
  }
  lights.count = lightIndex;
  group.add(lights);
  // Hangar, tower and windsock beside the apron.
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(26, 9, 18), new THREE.MeshLambertMaterial({ color: 0xc9ced6 }));
  hangar.position.set(runway.width * 2.2, 4.5, runway.length * 0.1);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 26, 12, 1, false, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0xa63a34 }));
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.set(1, 1, 0.9);
  roof.position.set(runway.width * 2.2, 9, runway.length * 0.1);
  roof.rotation.set(0, 0, Math.PI / 2);
  roof.rotation.order = 'YXZ';
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5, 14, 5), new THREE.MeshLambertMaterial({ color: 0xf0ece0 }));
  tower.position.set(runway.width * 1.6, 7, -runway.length * 0.1);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 8), new THREE.MeshPhongMaterial({ color: 0x5aa0c8, shininess: 80 }));
  cab.position.set(runway.width * 1.6, 16, -runway.length * 0.1);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 7, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd }));
  pole.position.set(-runway.width * 1.2, 3.5, runway.length * 0.3);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.4, 8, 1, true), new THREE.MeshLambertMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }));
  sock.rotation.z = -Math.PI / 2;
  sock.rotation.y = 0.5;
  sock.position.set(-runway.width * 1.2 + 1.6, 6.8, runway.length * 0.3);
  group.add(hangar, roof, tower, cab, pole, sock);
  return group;
}

export function createRunways() {
  const group = new THREE.Group();
  group.name = 'runways';
  for (const runway of RUNWAYS) group.add(buildRunway(runway));
  return group;
}

/** The glowing hoop that marks a point to fly through, facing along `direction`. */
export function createRing(direction, radius = 24) {
  const group = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, 2.3, 10, 44), new THREE.MeshBasicMaterial({ color: 0xffc233, transparent: true, opacity: 0.95 }));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 5.5, 8, 44), new THREE.MeshBasicMaterial({ color: 0xffc233, transparent: true, opacity: 0.22, depthWrite: false }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  group.add(torus, halo, disc);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
  group.userData = { torus, halo, disc };
  return group;
}

/** Colour a ring as passed, active (next to fly) or waiting. */
export function setRingState(ring, state) {
  const { torus, halo, disc } = ring.userData;
  const palette = {
    active: { color: 0xffe14a, opacity: 1, halo: 0.34, disc: 0.14 },
    waiting: { color: 0xff9a3a, opacity: 0.55, halo: 0.1, disc: 0.04 },
    passed: { color: 0x58e08a, opacity: 0.12, halo: 0, disc: 0 },
  }[state];
  for (const mesh of [torus, halo, disc]) mesh.material.color.setHex(palette.color);
  torus.material.opacity = palette.opacity;
  halo.material.opacity = palette.halo;
  disc.material.opacity = palette.disc;
}

/** A tall pale pillar of light above a point, so the next target can be found from far off. */
export function createBeacon(color = 0xffe14a) {
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 3, 700, 10, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = 350;
  const group = new THREE.Group();
  group.add(beam);
  return group;
}

/** Height of the ground, exposed here so mission code can stand things on it. */
export function groundAt(x, z) {
  return heightAt(x, z);
}
