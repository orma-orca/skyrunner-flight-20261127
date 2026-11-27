// The screens that sit over the flight: title with the three missions, pause, help, and the
// debrief after a landing or a crash. Plain DOM; the flight keeps its own HUD canvas.
import { MISSIONS } from './missions.js';

const CONTROLS = [
  ['W / S  or  Up / Down', 'push nose down / pull nose up'],
  ['A / D  or  Left / Right', 'roll left / right'],
  ['Q / E', 'rudder (steers on the ground)'],
  ['Shift / Ctrl, wheel, Z / X', 'throttle up / down, full / idle'],
  ['Space', 'wheel brakes'],
  ['C', 'chase view / cockpit view'],
  ['Click or V', 'mouse flying on / off'],
  ['I', 'invert pitch'],
  ['P', 'pause'],
  ['R', 'restart sortie'],
  ['M', 'mission menu'],
  ['N', 'sound on / off'],
];

function element(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function createMenu(root, handlers) {
  function show(node) {
    root.replaceChildren(node);
    root.hidden = false;
  }

  function controlsTable() {
    const table = element('table', 'controls');
    for (const [keys, what] of CONTROLS) table.append(element('tr', '', `<th>${keys}</th><td>${what}</td>`));
    return table;
  }

  return {
    hide() {
      root.hidden = true;
      root.replaceChildren();
    },
    get visible() {
      return !root.hidden;
    },
    title(best) {
      const panel = element('div', 'panel title');
      panel.append(element('h1', '', 'SKYRUNNER'), element('p', 'tagline', 'Island sorties for one small propeller plane. Take off, fly the rings, land it clean.'));
      const cards = element('div', 'cards');
      MISSIONS.forEach((mission, index) => {
        const card = element('button', 'card');
        const record = best[mission.id];
        card.innerHTML = `<span class="num">${index + 1}</span><strong>${mission.name}</strong><span>${mission.blurb}</span><em>${
          record ? `Best ${record.score}  ${record.medal}` : 'Not flown yet'
        }</em>`;
        card.addEventListener('click', () => handlers.startMission(index));
        cards.append(card);
      });
      panel.append(cards, element('p', 'hint', 'Press 1, 2 or 3 to fly.   H for the controls.'));
      show(panel);
    },
    help() {
      const panel = element('div', 'panel help');
      panel.append(element('h2', '', 'Controls'), controlsTable());
      panel.append(
        element(
          'p',
          'hint',
          'Take off at about 120 km/h: full throttle, then pull gently. Land on the runway lights, below 3 m/s of sink, wings level, and stop. The rings count, and so do fuel and a gentle touch.',
        ),
        element('p', 'hint', 'Any key to close.'),
      );
      show(panel);
    },
    pause() {
      const panel = element('div', 'panel small');
      panel.append(element('h2', '', 'Paused'), element('p', 'hint', 'P to resume   R restart   M missions   H controls'));
      show(panel);
    },
    result(state) {
      const success = state.outcome === 'success';
      const panel = element('div', `panel result ${success ? 'win' : 'loss'}`);
      panel.append(element('h2', '', success ? 'Sortie complete' : 'Sortie lost'), element('p', 'reason', state.reason));
      if (success) {
        const stats = state.stats;
        panel.append(
          element(
            'div',
            'stats',
            `<span>Time <b>${formatTime(stats.time)}</b></span><span>Rings <b>${state.ringsPassed}/${state.mission.rings.length}</b></span><span>Landing <b>${stats.grade}</b></span><span>Fuel left <b>${Math.round(
              stats.fuel * 100,
            )}%</b></span><span>Damage <b>${Math.round(stats.damage)}%</b></span>`,
          ),
          element('p', 'score', `${state.score} <small>${state.medal}</small>`),
        );
      }
      panel.append(element('p', 'hint', 'R to fly it again   M for the missions'));
      show(panel);
    },
  };
}
