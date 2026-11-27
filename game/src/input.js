// Keyboard and mouse. The keys ramp the control surfaces up and back so a tap is a nudge and a hold
// is a full deflection; the mouse (click to switch it on) acts as a stick around the screen centre;
// the wheel and Shift/Ctrl move the throttle. One-shot presses come out of takeActions().
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CAMERA = 4;
export const ACTION_RESTART = 8;
export const ACTION_MENU = 16;
export const ACTION_HELP = 32;
export const ACTION_MOUSE = 64;
export const ACTION_INVERT = 128;
export const ACTION_MISSION_1 = 256;
export const ACTION_MISSION_2 = 512;
export const ACTION_MISSION_3 = 1024;
export const ACTION_MUTE = 2048;

const ACTION_KEYS = {
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyC: ACTION_CAMERA,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MENU,
  KeyH: ACTION_HELP,
  KeyV: ACTION_MOUSE,
  KeyI: ACTION_INVERT,
  Digit1: ACTION_MISSION_1,
  Digit2: ACTION_MISSION_2,
  Digit3: ACTION_MISSION_3,
  KeyN: ACTION_MUTE,
};

const HELD_KEYS = new Set([
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space', 'KeyX', 'KeyZ', 'Equal', 'Minus', 'PageUp', 'PageDown', 'KeyB',
]);

function ramp(value, target, dt) {
  const rate = target === 0 ? 6 : 3.2;
  const step = rate * dt;
  return Math.abs(target - value) <= step ? target : value + Math.sign(target - value) * step;
}

export function createInput(element) {
  const down = new Set();
  let pending = 0;
  let wheelDelta = 0;
  const state = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: 0, mouseFlight: false, invertPitch: false };
  const mouse = { x: 0, y: 0, inside: false };

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.altKey) return;
    if (HELD_KEYS.has(event.code) || ACTION_KEYS[event.code]) event.preventDefault();
    if (event.repeat) return;
    down.add(event.code);
    const action = ACTION_KEYS[event.code];
    if (action) pending |= action;
    if (event.code === 'Space' && !state.mouseFlight) pending |= ACTION_CONFIRM;
  });
  window.addEventListener('keyup', (event) => down.delete(event.code));
  window.addEventListener('blur', () => down.clear());
  element.addEventListener('mousemove', (event) => {
    const box = element.getBoundingClientRect();
    mouse.x = ((event.clientX - box.left) / box.width) * 2 - 1;
    mouse.y = ((event.clientY - box.top) / box.height) * 2 - 1;
    mouse.inside = true;
  });
  element.addEventListener('mouseleave', () => {
    mouse.inside = false;
  });
  element.addEventListener('mousedown', () => {
    pending |= ACTION_MOUSE;
  });
  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      wheelDelta -= Math.sign(event.deltaY);
    },
    { passive: false },
  );

  const held = (...codes) => codes.some((code) => down.has(code));

  return {
    state,
    /** Bits of the one-shot actions pressed since the last call. */
    takeActions() {
      const bits = pending;
      pending = 0;
      return bits;
    },
    setMouseFlight(on) {
      state.mouseFlight = on;
    },
    /** Read the held keys and mouse, advance the smoothed controls by dt seconds. */
    update(dt) {
      const pull = (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0);
      const bank = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
      const turn = (held('KeyE') ? 1 : 0) - (held('KeyQ') ? 1 : 0);
      let pitchTarget = state.invertPitch ? -pull : pull;
      let rollTarget = bank;
      if (state.mouseFlight && mouse.inside) {
        const dead = (value) => Math.sign(value) * Math.max(0, Math.abs(value) - 0.06) / 0.94;
        pitchTarget += (state.invertPitch ? -1 : 1) * dead(mouse.y) * 1.25;
        rollTarget += dead(mouse.x) * 1.25;
      }
      state.pitch = ramp(state.pitch, Math.max(-1, Math.min(1, pitchTarget)), dt);
      state.roll = ramp(state.roll, Math.max(-1, Math.min(1, rollTarget)), dt);
      state.yaw = ramp(state.yaw, turn, dt);
      if (held('ShiftLeft', 'ShiftRight', 'Equal', 'PageUp')) state.throttle = Math.min(1, state.throttle + 0.55 * dt);
      if (held('ControlLeft', 'ControlRight', 'Minus', 'PageDown')) state.throttle = Math.max(0, state.throttle - 0.55 * dt);
      if (held('KeyZ')) state.throttle = 1;
      if (held('KeyX')) state.throttle = 0;
      if (wheelDelta !== 0) {
        state.throttle = Math.max(0, Math.min(1, state.throttle + wheelDelta * 0.05));
        wheelDelta = 0;
      }
      state.brake = held('Space', 'KeyB') ? 1 : 0;
      return state;
    },
  };
}
