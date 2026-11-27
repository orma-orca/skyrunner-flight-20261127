// The plane's body as three.js meshes: a lathe-turned fuselage, low wings with painted tips, a tail,
// a glass canopy, fixed landing gear and a spinning propeller. The nose points down -Z, the
// origin is the centre of gravity, and the wheels touch the ground gearHeight below it.
import * as THREE from '../vendor/three.module.min.js';

const PAINT_BODY = 0xf4efe4;
const PAINT_ACCENT = 0xd8342b;
const PAINT_DARK = 0x2b3340;

function material(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, flatShading: false, ...extra });
}

function buildFuselage() {
  // Profile of radius against distance from the nose; the lathe spins it around Y, then it is laid along -Z.
  const profile = [
    [0.0, 0.0],
    [0.34, 0.15],
    [0.62, 0.9],
    [0.8, 2.0],
    [0.84, 3.2],
    [0.7, 4.8],
    [0.46, 6.2],
    [0.26, 7.4],
    [0.12, 8.0],
    [0.0, 8.1],
  ].map(([radius, along]) => new THREE.Vector2(radius, along));
  const geometry = new THREE.LatheGeometry(profile, 18);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, 0, 0.9);
  const mesh = new THREE.Mesh(geometry, material(PAINT_BODY));
  mesh.scale.set(1, 0.94, 1);
  return mesh;
}

function buildWings() {
  const group = new THREE.Group();
  const wingMaterial = material(PAINT_BODY);
  const tipMaterial = material(PAINT_ACCENT);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.17, 2.15), wingMaterial);
    wing.position.set(side * 2.9, -0.42, 0.25);
    wing.rotation.z = side * -0.05;
    wing.rotation.y = side * 0.05;
    group.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.75), tipMaterial);
    tip.position.set(side * 5.55, -0.28, 0.5);
    tip.rotation.z = side * -0.05;
    group.add(tip);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.19, 0.38), tipMaterial);
    stripe.position.set(side * 3.0, -0.415, 0.55);
    stripe.rotation.z = side * -0.05;
    group.add(stripe);
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.5), material(PAINT_DARK));
    aileron.position.set(side * 3.9, -0.45, 1.25);
    aileron.rotation.z = side * -0.05;
    group.add(aileron);
  }
  return group;
}

function buildTail() {
  const group = new THREE.Group();
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.lineTo(1.4, 0);
  fin.lineTo(0.55, 1.75);
  fin.lineTo(0, 1.9);
  fin.lineTo(0, 0);
  const finGeometry = new THREE.ExtrudeGeometry(fin, { depth: 0.14, bevelEnabled: false });
  finGeometry.translate(-1.4, 0, -0.07);
  finGeometry.rotateY(Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeometry, material(PAINT_ACCENT));
  finMesh.position.set(0, 0.35, 6.4);
  group.add(finMesh);
  for (const side of [-1, 1]) {
    const stabilizer = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 1.15), material(PAINT_BODY));
    stabilizer.position.set(side * 1.0, 0.2, 7.3);
    stabilizer.rotation.y = side * -0.18;
    group.add(stabilizer);
    const elevator = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.38), material(PAINT_ACCENT));
    elevator.position.set(side * 1.1, 0.2, 7.95);
    elevator.rotation.y = side * -0.18;
    group.add(elevator);
  }
  return group;
}

function buildCanopy() {
  const geometry = new THREE.SphereGeometry(0.78, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  geometry.scale(1, 0.85, 2.3);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({ color: 0x7fb7d8, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.62 }),
  );
  mesh.position.set(0, 0.5, 3.0);
  return mesh;
}

function buildGear() {
  const group = new THREE.Group();
  const darkMaterial = material(PAINT_DARK);
  const wheelAt = (x, z, strutLength, lean) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, strutLength, 6), darkMaterial);
    strut.position.set(x * 0.92, -0.45 - strutLength / 2 + 0.2, z);
    strut.rotation.z = lean;
    group.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 14), darkMaterial);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, -1.05, z);
    group.add(wheel);
  };
  wheelAt(-1.15, 3.9, 0.85, 0.28);
  wheelAt(1.15, 3.9, 0.85, -0.28);
  wheelAt(0, 1.5, 0.8, 0);
  return group;
}

function buildPropeller() {
  const group = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.62, 12), material(PAINT_ACCENT));
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.28;
  group.add(spinner);
  const blades = new THREE.Group();
  for (let index = 0; index < 2; index += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 0.05), material(PAINT_DARK));
    blade.rotation.z = (index * Math.PI) / 2 + Math.PI / 2;
    blade.rotation.x = 0.2;
    blades.add(blade);
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.25, 28),
    new THREE.MeshBasicMaterial({ color: 0xdfe6ee, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }),
  );
  group.add(blades, disc);
  group.position.set(0, 0, -0.62);
  group.userData.blades = blades;
  group.userData.disc = disc;
  return group;
}

export function createAircraftModel() {
  const root = new THREE.Group();
  root.name = 'aircraft';
  const body = new THREE.Group();
  const wings = buildWings();
  wings.position.z = 2.7;
  body.add(buildFuselage(), wings, buildTail(), buildCanopy(), buildGear());
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.3, 18, 1, true), material(PAINT_ACCENT, { side: THREE.DoubleSide }));
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 0, 4.6);
  stripe.scale.set(1, 1, 0.96);
  body.add(stripe);
  const propeller = buildPropeller();
  body.add(propeller);
  root.add(body);
  body.position.set(0, 0, -3.1);
  root.userData.propeller = propeller;
  return root;
}

/** Spin the blades with the engine: blurred into a disc at speed. */
export function animateAircraft(model, propAngle, power) {
  const propeller = model.userData.propeller;
  propeller.userData.blades.rotation.z = propAngle;
  const blur = Math.min(1, Math.max(0, (power - 0.12) * 2.2));
  propeller.userData.blades.visible = blur < 0.85;
  propeller.userData.disc.material.opacity = blur * 0.38;
}
