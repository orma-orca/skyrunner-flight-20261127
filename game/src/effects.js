// Smoke from a damaged engine, the fireball of a crash and dust off the runway: one pool of soft
// round sprites that fade and drift, drawn as a single Points object.
import * as THREE from '../vendor/three.module.min.js';

const POOL = 360;

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createEffects() {
  const positions = new Float32Array(POOL * 3);
  const colors = new Float32Array(POOL * 3);
  const sizes = new Float32Array(POOL);
  const particles = [];
  for (let index = 0; index < POOL; index += 1) {
    particles.push({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, size: 1, grow: 0, r: 1, g: 1, b: 1 });
    positions[index * 3 + 1] = -9999;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: softDot() }, scale: { value: 600 } },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float size;
      varying vec3 vColor;
      uniform float scale;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * scale / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec3 vColor;
      void main() {
        vec4 tex = texture2D(map, gl_PointCoord);
        gl_FragColor = vec4(vColor, tex.a * 0.8);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  let cursor = 0;

  function emit(x, y, z, vx, vy, vz, life, size, grow, r, g, b) {
    const particle = particles[cursor];
    cursor = (cursor + 1) % POOL;
    particle.life = life;
    particle.maxLife = life;
    particle.vx = vx;
    particle.vy = vy;
    particle.vz = vz;
    particle.size = size;
    particle.grow = grow;
    particle.r = r;
    particle.g = g;
    particle.b = b;
    const index = particles.indexOf(particle);
    positions[index * 3] = x;
    positions[index * 3 + 1] = y;
    positions[index * 3 + 2] = z;
  }

  return {
    object: points,
    setViewHeight(pixels) {
      material.uniforms.scale.value = pixels * 0.9;
    },
    /** Engine smoke trailing the plane; `amount` 0..1 thickens it. */
    smoke(position, velocity, amount, dark) {
      if (Math.random() > amount * 0.9) return;
      const shade = dark ? 0.12 : 0.55;
      emit(position.x, position.y, position.z, velocity.x * 0.2 + (Math.random() - 0.5) * 2, 1.2 + Math.random(), velocity.z * 0.2 + (Math.random() - 0.5) * 2, 2.4, 3 + amount * 3, 3.5, shade, shade, shade);
    },
    /** A crash: a burst of fire and then smoke. */
    explode(position) {
      for (let count = 0; count < 90; count += 1) {
        const angle = Math.random() * Math.PI * 2;
        const lift = Math.random();
        const speed = 4 + Math.random() * 16;
        const hot = Math.random() < 0.55;
        emit(position.x, position.y + 1, position.z, Math.cos(angle) * speed, 3 + lift * 14, Math.sin(angle) * speed, 1.2 + Math.random() * 2.2, 6 + Math.random() * 7, 4, hot ? 1 : 0.25, hot ? 0.55 : 0.22, hot ? 0.1 : 0.2);
      }
    },
    /** Dust kicked up by the wheels on rough ground. */
    dust(position, speed) {
      if (Math.random() > Math.min(1, speed / 25)) return;
      emit(position.x, position.y - 1.2, position.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.2, 2.2, 3, 0.78, 0.7, 0.55);
    },
    update(dt) {
      for (let index = 0; index < POOL; index += 1) {
        const particle = particles[index];
        if (particle.life <= 0) {
          sizes[index] = 0;
          continue;
        }
        particle.life -= dt;
        positions[index * 3] += particle.vx * dt;
        positions[index * 3 + 1] += particle.vy * dt;
        positions[index * 3 + 2] += particle.vz * dt;
        particle.vx *= 1 - dt * 0.8;
        particle.vz *= 1 - dt * 0.8;
        particle.size += particle.grow * dt;
        const fade = Math.max(0, particle.life / particle.maxLife);
        sizes[index] = particle.size * (0.4 + 0.6 * fade);
        colors[index * 3] = particle.r;
        colors[index * 3 + 1] = particle.g;
        colors[index * 3 + 2] = particle.b;
        if (particle.life <= 0) sizes[index] = 0;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      geometry.attributes.size.needsUpdate = true;
    },
  };
}
