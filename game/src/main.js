// Boot and the frame loop. The title screen shows the parked plane from an orbiting camera; a
// sortie runs the flight model in fixed steps, then the camera, effects, HUD and sound follow it.
// ?shot=cover|cockpit|flare|canyon stages a still scene for the screenshots instead of the loop.
import { BEST_KEY, MAX_FRAME, PHYSICS_STEP } from './config.js';
import { createAudio } from './audio.js';
import { animateAircraft } from './aircraft-model.js';
import { createCameraRig, VIEW_CHASE, VIEW_COCKPIT } from './camera-rig.js';
import { drawCockpit } from './cockpit-panel.js';
import { EVENT_CRASH, EVENT_HARD_LANDING, EVENT_TOUCHDOWN } from './flight-model.js';
import { createHud } from './hud.js';
import * as actions from './input.js';
import { createInput } from './input.js';
import { PHASE_DONE, PHASE_FLIGHT } from './missions.js';
import { createMenu } from './menu.js';
import { stageShot } from './shots.js';
import { createSortie } from './sortie.js';
import { createWorld } from './world.js';

const SCREEN_TITLE = 'title';
const SCREEN_FLYING = 'flying';
const SCREEN_PAUSED = 'paused';
const SCREEN_HELP = 'help';
const SCREEN_RESULT = 'result';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const canvas = document.getElementById('scene');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');

const world = createWorld(canvas);
const sortie = createSortie(world);
const rig = createCameraRig(world.camera);
const hud = createHud(hudCanvas);
const audio = createAudio();

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be off in private windows; the record then lasts this visit only.
  }
}

function syncAircraft(plane) {
  world.aircraft.position.copy(plane.position);
  world.aircraft.quaternion.copy(plane.orientation);
  animateAircraft(world.aircraft, plane.propAngle, plane.power);
}

function resize() {
  world.resize();
  hud.resize();
}
window.addEventListener('resize', resize);
resize();

function runShot(name) {
  const scene = stageShot(name, { world, sortie, rig, hud, drawCockpit });
  let painted = 0;
  function paint() {
    world.render();
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
  return scene;
}

function runGame() {
  const input = createInput(hudCanvas);
  const menu = createMenu(document.getElementById('menu'), { startMission: (index) => beginSortie(index) });
  const best = readBest();
  let screen = SCREEN_TITLE;
  let missionIndex = 0;
  let accumulator = 0;
  let last = performance.now();
  let clock = 0;
  let resultTimer = 0;
  let crashShown = false;
  let titleSpin = 0;
  const controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: 0 };

  function announce(message) {
    status.textContent = message;
  }

  function beginSortie(index) {
    audio.start();
    missionIndex = index;
    sortie.start(index);
    input.state.throttle = sortie.startThrottle;
    rig.reset();
    accumulator = 0;
    crashShown = false;
    resultTimer = 0;
    screen = SCREEN_FLYING;
    menu.hide();
    announce(`${sortie.mission.name}. ${sortie.mission.goal}.`);
  }

  function showTitle() {
    sortie.start(0);
    sortie.state.phase = 'briefing';
    screen = SCREEN_TITLE;
    menu.title(best);
    announce('Skyrunner. Press 1, 2 or 3 to choose a sortie.');
  }

  function handleActions(bits) {
    if (bits) audio.start();
    if (bits & actions.ACTION_MUTE) announce(audio.toggleMute() ? 'Sound off' : 'Sound on');
    if (bits & actions.ACTION_MOUSE) {
      input.setMouseFlight(!input.state.mouseFlight);
      announce(input.state.mouseFlight ? 'Mouse flying on' : 'Mouse flying off');
    }
    if (bits & actions.ACTION_INVERT) input.state.invertPitch = !input.state.invertPitch;
    if (bits & actions.ACTION_HELP) {
      if (screen === SCREEN_HELP) {
        screen = missionIndex >= 0 && sortie.state.phase === PHASE_FLIGHT ? SCREEN_PAUSED : SCREEN_TITLE;
        if (screen === SCREEN_TITLE) menu.title(best);
        else menu.pause();
      } else if (screen === SCREEN_TITLE || screen === SCREEN_PAUSED) {
        screen = SCREEN_HELP;
        menu.help();
      }
      return;
    }
    if (screen === SCREEN_HELP) {
      if (bits & ~actions.ACTION_MOUSE) {
        screen = sortie.state.phase === PHASE_FLIGHT && sortie.state.elapsed > 0 ? SCREEN_PAUSED : SCREEN_TITLE;
        if (screen === SCREEN_TITLE) menu.title(best);
        else menu.pause();
      }
      return;
    }
    if (screen === SCREEN_TITLE) {
      if (bits & actions.ACTION_MISSION_1) beginSortie(0);
      else if (bits & actions.ACTION_MISSION_2) beginSortie(1);
      else if (bits & actions.ACTION_MISSION_3) beginSortie(2);
      else if (bits & actions.ACTION_CONFIRM) beginSortie(missionIndex);
      return;
    }
    if (bits & actions.ACTION_CAMERA) rig.toggle();
    if (bits & actions.ACTION_RESTART) beginSortie(missionIndex);
    if (bits & actions.ACTION_MENU) showTitle();
    if (bits & actions.ACTION_PAUSE) {
      if (screen === SCREEN_FLYING) {
        screen = SCREEN_PAUSED;
        menu.pause();
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_FLYING;
        menu.hide();
      }
    }
  }

  function noteEvents(result) {
    const { events, notes } = result;
    if (notes.includes('ring')) audio.ring();
    if (events & EVENT_TOUCHDOWN) audio.touchdown(Boolean(events & EVENT_HARD_LANDING));
    if (events & EVENT_CRASH && !crashShown) {
      crashShown = true;
      audio.crash();
      world.effects.explode(sortie.plane.position);
    }
    if (notes.includes('success')) audio.success();
  }

  function finishCheck(dt) {
    if (sortie.state.phase !== PHASE_DONE) return;
    resultTimer += dt;
    if (screen === SCREEN_FLYING && resultTimer > (sortie.state.outcome === 'success' ? 1.2 : 2.2)) {
      screen = SCREEN_RESULT;
      if (sortie.state.outcome === 'success') {
        const record = best[sortie.mission.id];
        if (!record || sortie.state.score > record.score) {
          best[sortie.mission.id] = { score: sortie.state.score, medal: sortie.state.medal };
          saveBest(best);
        }
      }
      menu.result(sortie.state);
      announce(`${sortie.state.outcome === 'success' ? 'Sortie complete' : 'Sortie lost'}. ${sortie.state.reason}`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    clock += dt;
    handleActions(input.takeActions());
    const plane = sortie.plane;
    const live = screen === SCREEN_FLYING || screen === SCREEN_RESULT;
    if (screen === SCREEN_FLYING || screen === SCREEN_RESULT) {
      input.update(dt);
      controls.pitch = input.state.pitch;
      controls.roll = input.state.roll;
      controls.yaw = input.state.yaw;
      controls.throttle = input.state.throttle;
      controls.brake = input.state.brake;
      accumulator += dt;
      while (accumulator >= PHYSICS_STEP) {
        noteEvents(sortie.step(controls, PHYSICS_STEP));
        accumulator -= PHYSICS_STEP;
      }
      finishCheck(dt);
    } else {
      accumulator = 0;
    }

    syncAircraft(plane);
    if (screen === SCREEN_TITLE || screen === SCREEN_HELP) {
      titleSpin += dt * 0.22;
      const camera = world.camera;
      camera.position.set(plane.position.x + Math.sin(titleSpin) * 22, plane.position.y + 6, plane.position.z + Math.cos(titleSpin) * 22);
      camera.up.set(0, 1, 0);
      camera.lookAt(plane.position.x, plane.position.y + 1, plane.position.z);
      world.aircraft.visible = true;
    } else {
      rig.update(plane, dt);
      world.aircraft.visible = rig.view === VIEW_CHASE;
    }
    if (live) {
      if (plane.smoke > 0.05) world.effects.smoke(plane.position, plane.velocity, plane.smoke, plane.outcome === 'crashed' || plane.damage > 70);
      if (plane.onGround && plane.outcome === 'flying' && plane.groundSpeed > 8) world.effects.dust(plane.position, plane.groundSpeed);
    }
    world.effects.update(dt);
    world.showProgress(sortie.state.ringsPassed, clock);
    audio.update(plane, screen === SCREEN_FLYING);
    world.render();

    if (screen === SCREEN_TITLE || screen === SCREEN_HELP) {
      hud.clear();
    } else {
      const underlay = rig.view === VIEW_COCKPIT ? (context, width, height) => drawCockpit(context, width, height, plane, clock) : null;
      hud.draw(world.camera, plane, rig.view, sortie.state, sortie.target(), clock, { underlay, mouse: input.state.mouseFlight });
    }
  }

  showTitle();
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
