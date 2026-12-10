import { h, icon, save, gameStore, view, panel, button, segmented, toggle, chips, createTimer, formatTime, toast, withAdult } from '../app.js';
import { drawFrom } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { CHARADES, ADULT } from '../../data/content.js';

const TILT_TRIGGER = 0.55;
const TILT_NEUTRAL = 0.3;
const FEEDBACK_MS = 450;

async function allowTilt() {
  const Sensor = window.DeviceOrientationEvent;
  if (!Sensor) return false;
  if (typeof Sensor.requestPermission !== 'function') return true;
  try {
    return (await Sensor.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

function watchTilt(onTilt) {
  let armed = false;
  const rad = Math.PI / 180;
  const handler = (event) => {
    if (event.beta == null || event.gamma == null) return;
    const faceUp = Math.cos(event.beta * rad) * Math.cos(event.gamma * rad);
    if (Math.abs(faceUp) < TILT_NEUTRAL) {
      armed = true;
      return;
    }
    if (!armed || Math.abs(faceUp) < TILT_TRIGGER) return;
    armed = false;
    onTilt(faceUp < 0 ? 'ok' : 'skip');
  };
  window.addEventListener('deviceorientation', handler);
  return () => window.removeEventListener('deviceorientation', handler);
}

export function mount(root) {
  const SOURCE = withAdult(CHARADES, ADULT.charades);
  const CATEGORIES = Object.keys(SOURCE);
  const store = gameStore('charades', { categories: CATEGORIES, seconds: 60, tilt: true });
  store.categories = store.categories.filter((name) => SOURCE[name]);
  if (!store.categories.length) store.categories = [...CATEGORIES];

  let cleanups = [];
  const reset = () => {
    cleanups.forEach((fn) => fn());
    cleanups = [];
  };
  const render = (node) => root.replaceChildren(node);
  const update = (patch) => {
    Object.assign(store, patch);
    save();
  };

  function setup() {
    reset();
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('spark', 44)),
            h('p', {}, 'Handy quer an die Stirn, die anderen erklären – du rätst gegen die Uhr.'),
          ),
          panel('Kategorien', chips({ options: CATEGORIES, selected: store.categories, onChange: (list) => update({ categories: list }) })),
          panel(
            'Rundenzeit',
            segmented({
              options: [60, 90, 120].map((s) => ({ value: s, label: `${s} Sek.` })),
              value: store.seconds,
              onChange: (value) => update({ seconds: value }),
            }),
          ),
          panel(
            null,
            toggle({
              label: 'Neigungssensor',
              hint: 'Nach unten neigen = richtig, nach oben = überspringen.',
              checked: store.tilt,
              onChange: (value) => update({ tilt: value }),
            }),
          ),
        ],
        dock: [button('Runde starten', { iconName: 'play', onClick: start })],
      }),
    );
  }

  async function start() {
    const tilt = store.tilt ? await allowTilt() : false;
    if (store.tilt && !tilt) toast('Neigungssensor nicht verfügbar – tippe auf die Bildschirmhälften.');
    countdown(tilt);
  }

  function overlay() {
    const el = h('div', { class: 'charades', role: 'application' });
    document.body.append(el);
    cleanups.push(() => el.remove());
    return el;
  }

  function countdown(tilt) {
    reset();
    const el = overlay();
    const number = h('strong', { class: 'charades__count' }, '3');
    el.append(
      h(
        'div',
        { class: 'charades__ready' },
        h('p', {}, 'Handy quer an die Stirn halten'),
        h('span', {}, 'Display zeigt zur Gruppe'),
        number,
      ),
    );
    let left = 3;
    sfx.tick();
    const id = setInterval(() => {
      left -= 1;
      if (left > 0) {
        number.textContent = String(left);
        number.classList.remove('anim-pop');
        void number.offsetWidth;
        number.classList.add('anim-pop');
        sfx.tick();
        return;
      }
      clearInterval(id);
      play(el, tilt);
    }, 900);
    cleanups.push(() => clearInterval(id));
  }

  function play(el, tilt) {
    const total = store.seconds * 1000;
    const results = [];
    let current = drawFrom('charades', store.categories, SOURCE);
    let locked = false;
    let lastSecond = null;

    const time = h('span', { class: 'charades__time' }, formatTime(total));
    const score = h('span', { class: 'charades__score' }, '0 richtig');
    const word = h('strong', { class: 'charades__word' });
    const category = h('span', { class: 'charades__category' });
    const close = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Runde abbrechen' }, icon('close', 20));

    const showWord = () => {
      word.textContent = current.item;
      category.textContent = current.category;
      word.classList.remove('anim-pop');
      void word.offsetWidth;
      word.classList.add('anim-pop');
    };

    const answer = (kind) => {
      if (locked) return;
      locked = true;
      results.push({ word: current.item, kind });
      score.textContent = `${results.filter((r) => r.kind === 'ok').length} richtig`;
      el.classList.add(kind === 'ok' ? 'is-ok' : 'is-skip');
      if (kind === 'ok') sfx.pop();
      else sfx.click();
      haptic(kind === 'ok' ? 25 : [15, 30, 15]);
      setTimeout(() => {
        el.classList.remove('is-ok', 'is-skip');
        current = drawFrom('charades', store.categories, SOURCE);
        showWord();
        locked = false;
      }, FEEDBACK_MS);
    };

    const timer = createTimer({
      duration: total,
      onTick: (ms) => {
        time.textContent = formatTime(ms);
        const second = Math.ceil(ms / 1000);
        if (ms > 0 && second <= 5 && second !== lastSecond) {
          lastSecond = second;
          sfx.tick();
        }
      },
      onEnd: () => summary(results),
    });

    close.addEventListener('pointerdown', (event) => event.stopPropagation());
    close.addEventListener('click', () => {
      sfx.click();
      setup();
    });

    el.replaceChildren(
      h('div', { class: 'charades__bar' }, close, time, score),
      h('div', { class: 'charades__center' }, category, word),
      h('div', { class: 'charades__hints' }, h('span', {}, '← Überspringen'), h('span', {}, 'Richtig →')),
    );
    el.addEventListener('pointerdown', (event) => {
      const rect = el.getBoundingClientRect();
      answer(event.clientX - rect.left < rect.width / 2 ? 'skip' : 'ok');
    });
    el.addEventListener('contextmenu', (event) => event.preventDefault());

    if (tilt) cleanups.push(watchTilt(answer));
    showWord();
    timer.start();
    cleanups.push(() => timer.stop());
  }

  function summary(results) {
    reset();
    sfx.alarm();
    haptic([200, 100, 200]);
    const headline = h('h2', { class: 'stage-title' });
    const refresh = () => {
      const count = results.filter((r) => r.kind === 'ok').length;
      headline.textContent = `${count} richtig`;
    };
    const rows = results.map((result) => {
      const status = h('span');
      const row = h('button', { type: 'button', class: 'result-row' }, h('span', {}, result.word), status);
      const paint = () => {
        row.dataset.kind = result.kind;
        status.replaceChildren(icon(result.kind === 'ok' ? 'check' : 'refresh', 16), result.kind === 'ok' ? ' Richtig' : ' Übersprungen');
      };
      row.addEventListener('click', () => {
        result.kind = result.kind === 'ok' ? 'skip' : 'ok';
        sfx.click();
        paint();
        refresh();
      });
      paint();
      return row;
    });
    refresh();
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Zeit um!'),
          headline,
          rows.length
            ? [h('p', { class: 'muted small' }, 'Antippen zum Korrigieren'), h('div', { class: 'result-rows' }, rows)]
            : h('p', { class: 'muted' }, 'Keine Begriffe gespielt.'),
        ],
        dock: [
          button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }),
          button('Nochmal', { iconName: 'refresh', onClick: start }),
        ],
      }),
    );
  }

  setup();
  return reset;
}
