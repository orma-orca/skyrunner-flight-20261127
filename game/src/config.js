// Every tuning number of the game in one place: world size, the little plane's flight constants,
// camera and storage keys. Distances are metres, speeds metres per second, angles radians.
export const PHYSICS_STEP = 1 / 120;
export const MAX_FRAME = 0.25;
export const BEST_KEY = 'skyrunner-best-v1';

export const WORLD = {
  half: 3200,
  cells: 256,
  seaLevel: 0,
  /** Steady wind the plane flies in (x east, z south), metres per second. */
  wind: { x: 3.2, z: -1.6 },
  gravity: 9.81,
};

export const PLANE = {
  gearHeight: 1.45,
  /** Lift acceleration per radian of angle of attack per (m/s)^2. */
  liftSlope: 0.0447,
  stallAlpha: 0.29,
  maxThrust: 12.5,
  propSpeed: 165,
  dragBase: 7.6e-4,
  /** Extra drag at idle, as a share of the base drag: a windmilling propeller steepens the glide. */
  idleDrag: 1.7,
  dragInduced: 11,
  stallSpeed: 29,
  neverExceed: 98,
  maxLoad: 5.4,
  minLoad: -2.2,
  pitchRateMax: 1.35,
  rollRate: 2.3,
  yawRate: 0.5,
  rotateSpeed: 28,
  fuelBurnIdle: 0.0011,
  fuelBurnFull: 0.0062,
  /** Sink rate (m/s) up to which a landing is clean, then hard, then a crash. */
  softSink: 2.6,
  hardSink: 3.8,
  crashSink: 8.5,
  maxLandingBank: 0.5,
};

export const CAMERA = {
  fov: 62,
  near: 0.15,
  far: 11000,
  chaseBack: 17,
  chaseUp: 5.4,
  cockpitEye: [0, 0.62, -0.55],
};
