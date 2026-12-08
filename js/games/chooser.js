import { h, icon, state, save, gameStore, button, segmented, capture, openPlayers, onPlayersChange } from '../app.js';
import { IS_TOUCH } from '../config.js';
import { shuffle } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { PLAYER_COLORS, TEAMS, makeTeams, colorFor } from '../players.js';

const HOLD_MS = 2500;
const MAX_FINGERS = 10;
const SPIN_MS = 4200;
const DEFAULTS = { mode: IS_TOUCH ? 'finger' : 'wheel', teams: 2 };

const mod = (value, n) => ((value % n) + n) % n;

const escapeXml = (text) =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function mount(root) {
  const store = gameStore('chooser', DEFAULTS);
  const stage = h('div', { class: 'chooser__stage' });
  let cleanup = () => {};

  const show = () => {
    cleanup();
    cleanup = store.mode === 'wheel' ? wheelMode(stage) : fingerMode(stage, store, store.mode === 'teams');
  };

  const modes = segmented({
    options: [
      { value: 'finger', label: 'Finger', icon: 'target' },
      { value: 'teams', label: 'Teams', icon: 'users' },
      { value: 'wheel', label: 'Rad', icon: 'wheel' },
    ],
    value: store.mode,
    onChange: (mode) => {
      store.mode = mode;
      save();
      show();
    },
  });

  root.replaceChildren(h('div', { class: 'chooser' }, modes, stage));
  show();
  return () => cleanup();
}

function fingerEl(color) {
  const el = h('div', { class: 'finger', style: { '--c': color } }, h('div', { class: 'finger__core' }));
  el.insertAdjacentHTML('beforeend', '<svg class="finger__ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="finger__track" cx="50" cy="50" r="46"/><circle class="finger__bar" cx="50" cy="50" r="46"/></svg>');
  return el;
}

function fingerMode(stage, store, teamsMode) {
  const touches = new Map();
  let phase = 'waiting';
  let countdown = null;
  let palette = shuffle(PLAYER_COLORS);

  const hintTitle = h('strong');
  const hintText = h('span');
  const area = h('div', { class: 'touch-area', 'aria-label': 'Spielfläche: Finger auflegen' }, h('div', { class: 'touch-area__hint' }, icon('target', 40), hintTitle, hintText));
  const legend = h('div', { class: 'team-legend' });
  const teamPicker = teamsMode
    ? segmented({
        options: [
          { value: 2, label: '2 Teams' },
          { value: 3, label: '3 Teams' },
        ],
        value: store.teams,
        onChange: (value) => {
          store.teams = value;
          save();
          reset();
        },
      })
    : null;

  stage.replaceChildren(...[teamPicker, area, legend].filter(Boolean));

  const minFingers = () => (teamsMode ? Math.max(2, store.teams) : 2);
  const seconds = (HOLD_MS / 1000).toLocaleString('de-DE');

  function setHint() {
    area.classList.toggle('has-fingers', touches.size > 0 && phase !== 'done');
    area.classList.toggle('is-done', phase === 'done');
    if (phase === 'done') {
      hintTitle.textContent = '';
      hintText.textContent = touches.size ? 'Finger loslassen …' : 'Neue Runde: einfach wieder Finger auflegen.';
      return;
    }
    hintTitle.textContent = teamsMode ? `Finger drauf – ${store.teams} Teams` : 'Alle legen einen Finger auf';
    hintText.textContent = IS_TOUCH
      ? `Mindestens ${minFingers()} Finger, dann ${seconds} Sek. stillhalten.`
      : 'Kein Touchscreen erkannt – nutze am PC den Modus „Rad“.';
  }

  function place(finger) {
    finger.el.style.transform = `translate3d(${finger.x}px, ${finger.y}px, 0)`;
  }

  function locate(finger, event) {
    const rect = area.getBoundingClientRect();
    finger.x = event.clientX - rect.left;
    finger.y = event.clientY - rect.top;
    place(finger);
  }

  function clearAll() {
    phase = 'waiting';
    area.querySelectorAll('.finger').forEach((el) => el.remove());
    legend.replaceChildren();
    palette = shuffle(PLAYER_COLORS);
  }

  function reset() {
    clearTimeout(countdown);
    touches.clear();
    area.classList.remove('is-counting');
    clearAll();
    setHint();
  }

  function restartCountdown() {
    clearTimeout(countdown);
    area.classList.remove('is-counting');
    if (touches.size >= minFingers()) {
      void area.offsetWidth;
      area.classList.add('is-counting');
      countdown = setTimeout(decide, HOLD_MS);
    }
    setHint();
  }

  function decide() {
    phase = 'done';
    area.classList.remove('is-counting');
    const fingers = [...touches.values()];
    if (teamsMode) {
      const teams = makeTeams(fingers, store.teams);
      teams.forEach((members, t) =>
        members.forEach((finger) => {
          finger.el.style.setProperty('--c', TEAMS[t].color);
          finger.el.querySelector('.finger__core').textContent = String(t + 1);
        }),
      );
      legend.replaceChildren(...teams.map((members, t) => h('span', { class: 'name-chip', style: { '--c': TEAMS[t].color } }, `${t + 1} · ${TEAMS[t].name} (${members.length})`)));
    } else {
      const winner = fingers[Math.floor(Math.random() * fingers.length)];
      fingers.forEach((finger) => finger.el.classList.add(finger === winner ? 'is-winner' : 'is-loser'));
    }
    sfx.win();
    haptic([60, 40, 140]);
    setHint();
  }

  function addFinger(event) {
    event.preventDefault();
    if (phase === 'done') {
      if (touches.size) return;
      clearAll();
    }
    if (touches.size >= MAX_FINGERS || touches.has(event.pointerId)) return;
    capture(area, event.pointerId);
    const used = new Set([...touches.values()].map((f) => f.color));
    const color = palette.find((c) => !used.has(c)) || palette[0];
    const finger = { el: fingerEl(color), color, x: 0, y: 0 };
    area.append(finger.el);
    locate(finger, event);
    touches.set(event.pointerId, finger);
    sfx.pop();
    haptic(10);
    restartCountdown();
  }

  function moveFinger(event) {
    const finger = touches.get(event.pointerId);
    if (finger) locate(finger, event);
  }

  function removeFinger(event) {
    const finger = touches.get(event.pointerId);
    if (!finger) return;
    touches.delete(event.pointerId);
    if (phase !== 'done') {
      finger.el.classList.add('is-leaving');
      setTimeout(() => finger.el.remove(), 300);
      restartCountdown();
      return;
    }
    setHint();
  }

  const block = (event) => event.preventDefault();
  area.addEventListener('pointerdown', addFinger);
  area.addEventListener('pointermove', moveFinger);
  area.addEventListener('pointerup', removeFinger);
  area.addEventListener('pointercancel', removeFinger);
  area.addEventListener('touchstart', block, { passive: false });
  area.addEventListener('touchmove', block, { passive: false });
  area.addEventListener('contextmenu', block);
  setHint();

  return () => clearTimeout(countdown);
}

function wheelSvg(players) {
  const c = 150;
  const r = 146;
  const seg = 360 / players.length;
  const point = (deg) => {
    const rad = (deg * Math.PI) / 180;
    return `${(c + r * Math.sin(rad)).toFixed(2)} ${(c - r * Math.cos(rad)).toFixed(2)}`;
  };
  const font = players.length > 12 ? 11 : players.length > 8 ? 13 : 16;
  const slices = players
    .map((player, i) => {
      const mid = i * seg + seg / 2;
      const label = escapeXml(player.name.length > 12 ? `${player.name.slice(0, 11)}…` : player.name);
      return `<path d="M${c} ${c} L${point(i * seg)} A${r} ${r} 0 0 1 ${point((i + 1) * seg)} Z" fill="${colorFor(i)}" fill-opacity="${i % 2 ? 0.8 : 0.96}" stroke="#0B0F1A" stroke-width="2"/>
<text x="${c + r * 0.6}" y="${c}" transform="rotate(${mid - 90} ${c} ${c})" text-anchor="middle" dominant-baseline="central" font-size="${font}" font-weight="800" fill="#061018">${label}</text>`;
    })
    .join('');
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg viewBox="0 0 300 300" role="img" aria-label="Glücksrad"><g class="wheel__rotor">${slices}</g><circle cx="${c}" cy="${c}" r="22" fill="#0B0F1A" stroke="rgba(255,255,255,0.35)" stroke-width="3"/></svg>`;
  return tpl.content.firstElementChild;
}

function wheelMode(stage) {
  let angle = 0;
  let frame = null;
  let rotor = null;
  const result = h('p', { class: 'wheel-result', 'aria-live': 'polite' });
  const wrap = h('div', { class: 'wheel-wrap' }, h('div', { class: 'wheel-pointer' }));
  const spinBtn = button('Drehen', { iconName: 'refresh', onClick: spin });
  spinBtn.classList.add('btn--block');

  const setRotation = () => rotor?.setAttribute('transform', `rotate(${angle.toFixed(2)} 150 150)`);
  const segmentAt = (deg, seg) => Math.floor(mod(-deg, 360) / seg);

  function draw() {
    cancelAnimationFrame(frame);
    spinBtn.disabled = false;
    if (state.players.length < 2) {
      stage.replaceChildren(
        h('div', { class: 'empty' }, icon('wheel', 48), h('p', {}, 'Für das Rad braucht ihr mindestens 2 Spieler.'), button('Spieler hinzufügen', { iconName: 'plus', onClick: openPlayers })),
      );
      return;
    }
    wrap.querySelector('svg')?.remove();
    const svg = wheelSvg(state.players);
    rotor = svg.querySelector('.wheel__rotor');
    wrap.append(svg);
    setRotation();
    result.textContent = '';
    stage.replaceChildren(h('div', { class: 'wheel-stage' }, wrap, result), spinBtn);
  }

  function spin() {
    const players = [...state.players];
    if (players.length < 2 || spinBtn.disabled) return;
    spinBtn.disabled = true;
    result.textContent = '';
    const seg = 360 / players.length;
    const winner = Math.floor(Math.random() * players.length);
    const jitter = (Math.random() - 0.5) * seg * 0.7;
    const start = angle;
    let end = start - mod(start, 360) + mod(-(winner + 0.5) * seg - jitter, 360) + 360 * 5;
    if (end - start < 360 * 4) end += 360;
    const t0 = performance.now();
    let lastSegment = segmentAt(start, seg);

    const step = (now) => {
      const progress = Math.min(1, (now - t0) / SPIN_MS);
      angle = start + (end - start) * (1 - (1 - progress) ** 4);
      setRotation();
      const segment = segmentAt(angle, seg);
      if (segment !== lastSegment) {
        lastSegment = segment;
        sfx.tick();
      }
      if (progress < 1) {
        frame = requestAnimationFrame(step);
        return;
      }
      angle = mod(angle, 360);
      spinBtn.disabled = false;
      result.textContent = players[winner].name;
      result.classList.remove('anim-pop');
      void result.offsetWidth;
      result.classList.add('anim-pop');
      sfx.win();
      haptic([60, 40, 140]);
    };
    frame = requestAnimationFrame(step);
  }

  const unsubscribe = onPlayersChange(draw);
  draw();
  return () => {
    cancelAnimationFrame(frame);
    unsubscribe();
  };
}
