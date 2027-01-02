import {
  h, icon, state, save, gameStore, enableNewCategories, onPlayersChange, view, panel, button, segmented, toggle, chips,
  playersPanel, createTimer, formatTime, toast, withAdult,
} from '../app.js';
import { drawFrom, shuffle } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { scoreRows } from '../scores.js';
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
  const store = gameStore('charades', { categories: CATEGORIES, seconds: 60, tilt: true, mode: state.players.length > 1 ? 'turns' : 'free', rounds: 1 });
  enableNewCategories(store, CATEGORIES, ['Sport', 'Berühmte Figuren', 'Orte', 'Natur & Wetter', 'Alltag & Situationen']);
  store.categories = store.categories.filter((name) => SOURCE[name]);
  if (!store.categories.length) store.categories = [...CATEGORIES];

  let cleanups = [];
  let match = null; // { players, rounds, turn, points } – nur im Modus „Reihum“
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
    match = null;
    cleanups.push(onPlayersChange(setup));
    const turns = store.mode === 'turns';
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('spark', 44)),
            h('p', {}, 'Handy quer an die Stirn, die anderen erklären – du rätst gegen die Uhr.'),
          ),
          panel(
            'Modus',
            segmented({
              options: [{ value: 'turns', label: 'Mit Punkten' }, { value: 'free', label: 'Freies Spiel' }],
              value: store.mode,
              onChange: (value) => {
                update({ mode: value });
                setup();
              },
            }),
          ),
          turns ? playersPanel(2) : null,
          turns
            ? panel(
                'Runden pro Person',
                segmented({ options: [1, 2, 3].map((n) => ({ value: n, label: String(n) })), value: store.rounds, onChange: (value) => update({ rounds: value }) }),
              )
            : null,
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
        dock: [
          turns
            ? button('Spiel starten', { iconName: 'play', disabled: state.players.length < 2, onClick: newMatch })
            : button('Runde starten', { iconName: 'play', onClick: start }),
        ],
      }),
    );
  }

  function newMatch() {
    if (state.players.length < 2) return setup();
    match = { players: shuffle(state.players), rounds: store.rounds, turn: 0, points: {} };
    ready();
  }

  const current = () => match.players[match.turn % match.players.length];

  function ready() {
    reset();
    const round = Math.floor(match.turn / match.players.length) + 1;
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, match.rounds > 1 ? `Runde ${round} von ${match.rounds}` : 'Als Nächstes rät'),
          h('h2', { class: 'big-name anim-pop' }, current().name),
          h('p', { class: 'muted' }, 'Nimm das Handy und halte es quer an die Stirn. Alle anderen erklären.'),
          match.turn ? scoreRows(match.players, match.points) : null,
        ],
        dock: [button('Abbrechen', { variant: 'ghost', onClick: setup }), button('Los geht’s', { iconName: 'play', onClick: start })],
      }),
    );
  }

  function finish() {
    reset();
    sfx.win();
    haptic([40, 60, 120]);
    const best = Math.max(...match.players.map((p) => match.points[p.id] || 0));
    const winners = match.players.filter((p) => (match.points[p.id] || 0) === best);
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, winners.length > 1 ? 'Gleichstand!' : 'Gewonnen hat'),
          h('div', { class: 'result-list anim-pop' }, winners.map((p) => h('span', { class: 'result-name' }, icon('crown', 24), p.name))),
          scoreRows(match.players, match.points),
        ],
        dock: [
          button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }),
          button('Nochmal', { iconName: 'refresh', onClick: newMatch }),
        ],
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
    let paused = false;
    let streak = 0;
    let feedback = null;
    let lastSecond = null;

    const time = h('span', { class: 'charades__time' }, formatTime(total));
    const score = h('span', { class: 'charades__score' }, '0 richtig');
    const word = h('strong', { class: 'charades__word' });
    const category = h('span', { class: 'charades__category' });
    const streakEl = h('div', { class: 'charades__streak', 'aria-live': 'polite' });
    const pauseBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Pause' }, icon('pause', 20));
    const resume = h('button', { type: 'button', class: 'charades__pause', hidden: true }, icon('play', 54), 'Weiter');
    const close = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Runde abbrechen' }, icon('close', 20));

    const showWord = () => {
      word.textContent = current.item;
      category.textContent = current.category;
      word.classList.remove('anim-pop');
      void word.offsetWidth;
      word.classList.add('anim-pop');
    };

    const answer = (kind) => {
      if (locked || paused) return;
      locked = true;
      streak = kind === 'ok' ? streak + 1 : 0;
      streakEl.textContent = streak >= 3 ? `🔥 ${streak} in Folge` : '';
      results.push({ word: current.item, kind });
      score.textContent = `${results.filter((r) => r.kind === 'ok').length} richtig`;
      el.classList.add(kind === 'ok' ? 'is-ok' : 'is-skip');
      if (kind === 'ok') sfx.pop();
      else sfx.click();
      haptic(kind === 'ok' ? 25 : [15, 30, 15]);
      feedback = setTimeout(() => {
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
      onEnd: () => {
        if (!locked) results.push({ word: current.item, kind: 'open' });
        summary(results);
      },
    });

    const setPaused = (value) => {
      if (paused === value) return;
      paused = value;
      el.classList.toggle('is-paused', paused);
      resume.hidden = !paused;
      if (paused) timer.pause();
      else timer.start();
      sfx.click();
    };
    [pauseBtn, resume].forEach((btn) => btn.addEventListener('pointerdown', (event) => event.stopPropagation()));
    pauseBtn.addEventListener('click', () => setPaused(!paused));
    resume.addEventListener('click', () => setPaused(false));

    close.addEventListener('pointerdown', (event) => event.stopPropagation());
    close.addEventListener('click', () => {
      sfx.click();
      if (match) ready();
      else setup();
    });

    el.replaceChildren(
      h('div', { class: 'charades__bar' }, h('div', { class: 'charades__tools' }, close, pauseBtn), time, score),
      h('div', { class: 'charades__center' }, category, word, streakEl),
      h('div', { class: 'charades__hints' }, h('span', {}, '← Überspringen'), h('span', {}, 'Richtig →')),
      resume,
    );
    el.addEventListener('pointerdown', (event) => {
      const rect = el.getBoundingClientRect();
      answer(event.clientX - rect.left < rect.width / 2 ? 'skip' : 'ok');
    });
    el.addEventListener('contextmenu', (event) => event.preventDefault());

    if (tilt) cleanups.push(watchTilt(answer));
    showWord();
    timer.start();
    cleanups.push(() => {
      timer.stop();
      clearTimeout(feedback);
    });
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
        status.replaceChildren(icon({ ok: 'check', skip: 'refresh', open: 'question' }[result.kind], 16), { ok: ' Richtig', skip: ' Übersprungen', open: ' Offen' }[result.kind]);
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
          h('p', { class: 'eyebrow' }, match ? `Zeit um, ${current().name}!` : 'Zeit um!'),
          headline,
          rows.length
            ? [h('p', { class: 'muted small' }, 'Antippen zum Korrigieren'), h('div', { class: 'result-rows' }, rows)]
            : h('p', { class: 'muted' }, 'Keine Begriffe gespielt.'),
        ],
        dock: match
          ? [button(match.turn + 1 < match.players.length * match.rounds ? 'Weitergeben' : 'Zum Ergebnis', { iconName: 'check', onClick: () => bank(results) })]
          : [
              button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }),
              button('Nochmal', { iconName: 'refresh', onClick: start }),
            ],
      }),
    );
  }

  /* Punkte erst beim Weitergeben zählen – vorher lässt sich die Liste noch korrigieren */
  function bank(results) {
    const { id } = current();
    match.points[id] = (match.points[id] || 0) + results.filter((r) => r.kind === 'ok').length;
    match.turn += 1;
    if (match.turn < match.players.length * match.rounds) ready();
    else finish();
  }

  setup();
  return reset;
}
