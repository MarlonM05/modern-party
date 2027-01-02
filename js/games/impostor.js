import {
  h, icon, state, save, gameStore, enableNewCategories, onPlayersChange, view, panel, button, stepper, toggle,
  segmented, chips, playersPanel, holdToReveal, timerRing, createTimer, withAdult,
} from '../app.js';
import { CONFIG } from '../config.js';
import { drawFrom, pickRandom } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { pickPlayers } from '../players.js';
import { addPoints, pickPeople, scorePanel, scoreRows } from '../scores.js';
import { IMPOSTOR, ADULT } from '../../data/content.js';

const maxImpostors = (count) => Math.max(1, Math.min(3, Math.floor((count - 1) / 2)));

export function mount(root) {
  const SOURCE = withAdult(IMPOSTOR, ADULT.impostor);
  const CATEGORIES = Object.keys(SOURCE);
  const store = gameStore('impostor', { impostors: 1, hint: true, minutes: 3, categories: CATEGORIES });
  enableNewCategories(store, CATEGORIES, ['Natur & Wetter', 'Fahrzeuge & Technik', 'Kleidung & Mode', 'Schule & Büro', 'Alltag & Gefühle']);
  store.categories = store.categories.filter((name) => SOURCE[name]);
  if (!store.categories.length) store.categories = [...CATEGORIES];

  let cleanups = [];
  const reset = () => {
    cleanups.forEach((fn) => fn());
    cleanups = [];
  };
  const render = (node) => root.replaceChildren(node);

  function setup() {
    reset();
    cleanups.push(onPlayersChange(setup));
    const count = state.players.length;
    const limit = maxImpostors(count);
    render(
      view({
        body: [
          playersPanel(),
          panel(
            'Impostors',
            h(
              'div',
              { class: 'panel__row' },
              h('span', { class: 'muted' }, limit > 1 ? `Bis zu ${limit} bei ${count} Spielern` : 'Ab 5 Spielern sind 2 möglich'),
              stepper({ value: store.impostors, min: 1, max: limit, onChange: (value) => update({ impostors: value }) }),
            ),
          ),
          panel(
            null,
            toggle({
              label: 'Hinweis für Impostor',
              hint: 'Der Impostor sieht ein vages Stichwort.',
              checked: store.hint,
              onChange: (value) => update({ hint: value }),
            }),
          ),
          panel(
            'Diskussionszeit',
            segmented({
              options: [2, 3, 5].map((min) => ({ value: min, label: `${min} Min` })),
              value: store.minutes,
              onChange: (value) => update({ minutes: value }),
            }),
          ),
          panel('Kategorien', chips({ options: CATEGORIES, selected: store.categories, onChange: (list) => update({ categories: list }) })),
          scorePanel(store, setup),
        ],
        dock: [button('Runde starten', { iconName: 'play', disabled: count < CONFIG.MIN_PLAYERS, onClick: startRound })],
      }),
    );
  }

  function update(patch) {
    Object.assign(store, patch);
    save();
  }

  function startRound() {
    const players = [...state.players];
    if (players.length < CONFIG.MIN_PLAYERS) return setup();
    const { category, item } = drawFrom('impostor', store.categories, SOURCE);
    const count = Math.min(store.impostors, maxImpostors(players.length));
    const round = {
      players,
      category,
      word: item.word,
      hint: item.hint,
      impostors: new Set(pickPlayers(players, count).map((p) => p.id)),
      starter: pickRandom(players),
    };
    pass(round, 0);
  }

  function secretFor(round, player) {
    if (!round.impostors.has(player.id)) {
      return [
        h('span', { class: 'secret__label' }, 'Das geheime Wort'),
        h('strong', { class: 'secret__word' }, round.word),
        h('span', { class: 'secret__meta' }, `Kategorie: ${round.category}`),
      ];
    }
    return [
      h('span', { class: 'secret__label' }, 'Deine Rolle'),
      h('strong', { class: 'secret__word secret__word--danger' }, 'Impostor'),
      h('span', { class: 'secret__meta' }, `Kategorie: ${round.category}`),
      store.hint
        ? h('span', { class: 'secret__hint' }, `Hinweis: ${round.hint}`)
        : h('span', { class: 'secret__meta' }, 'Kein Hinweis – bluffe dich durch!'),
    ];
  }

  function pass(round, index) {
    reset();
    const player = round.players[index];
    const last = index === round.players.length - 1;
    const next = button(last ? 'Diskussion starten' : 'Weiter', {
      iconName: last ? 'play' : null,
      disabled: true,
      onClick: () => (last ? discuss(round) : pass(round, index + 1)),
    });
    render(
      view({
        className: 'view--center',
        body: [
          h(
            'div',
            { class: 'progress-dots', 'aria-label': `Spieler ${index + 1} von ${round.players.length}` },
            round.players.map((_, i) => h('span', { class: i < index ? 'is-done' : i === index ? 'is-current' : null })),
          ),
          h('p', { class: 'eyebrow' }, 'Gib das Handy an'),
          h('h2', { class: 'big-name anim-pop' }, player.name),
          holdToReveal({
            secret: secretFor(round, player),
            onReveal: () => {
              next.disabled = false;
            },
          }),
          h('p', { class: 'muted' }, 'Loslassen = sofort wieder verdeckt.'),
        ],
        dock: [next],
      }),
    );
  }

  function discuss(round) {
    reset();
    const total = store.minutes * 60000;
    const ring = timerRing();
    const status = h('p', { class: 'muted' }, 'Reihum ein passendes Wort nennen – danach abstimmen.');
    let lastSecond = null;

    const pauseBtn = button('Pause', {
      variant: 'ghost',
      iconName: 'pause',
      onClick: () => {
        if (timer.running) timer.pause();
        else timer.start();
        pauseBtn.querySelector('span').textContent = timer.running ? 'Pause' : 'Weiter';
        pauseBtn.querySelector('svg').replaceWith(icon(timer.running ? 'pause' : 'play', 20));
      },
    });

    const timer = createTimer({
      duration: total,
      onTick: (ms) => {
        ring.update(ms, total);
        const second = Math.ceil(ms / 1000);
        if (ms > 0 && second <= 10 && second !== lastSecond) {
          lastSecond = second;
          sfx.tick();
        }
      },
      onEnd: () => {
        sfx.alarm();
        haptic([200, 100, 200]);
        status.textContent = 'Zeit ist um – stimmt jetzt ab!';
        status.classList.add('anim-shake');
        pauseBtn.disabled = true;
      },
    });

    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'starter anim-pop' }, icon('crown', 18), h('span', {}, h('strong', {}, round.starter.name), ' beginnt')),
          ring.el,
          h('p', { class: 'secret__meta' }, `Kategorie: ${round.category}`),
          status,
        ],
        dock: [pauseBtn, button('Abstimmen', { iconName: 'users', onClick: () => vote(round) })],
      }),
    );
    timer.start();
    cleanups.push(() => timer.stop());
  }

  const isImpostor = (round, id) => round.impostors.has(id);
  const nameOf = (round, id) => round.players.find((p) => p.id === id).name;

  function vote(round) {
    reset();
    const max = round.impostors.size;
    let picked = [];
    const done = button('Auflösen', { iconName: 'mask', disabled: true, onClick: () => unmask(round, picked) });
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Abstimmung'),
          h('h2', { class: 'stage-title' }, max > 1 ? `Wer sind die ${max} Impostors?` : 'Wer ist der Impostor?'),
          h('p', { class: 'muted' }, 'Zählt bis drei und zeigt gleichzeitig auf euren Verdacht. Tippt an, wer die meisten Stimmen hat.'),
          pickPeople({
            players: round.players,
            max,
            onChange: (ids) => {
              picked = ids;
              done.disabled = !ids.length;
            },
          }),
        ],
        dock: [button('Unentschieden', { variant: 'ghost', onClick: () => unmask(round, []) }), done],
      }),
    );
  }

  /* Erst zeigen, wer enttarnt wurde – das Wort bleibt geheim, bis die Enttarnten geraten haben */
  function unmask(round, picked) {
    const caught = picked.filter((id) => isImpostor(round, id));
    if (!caught.length) return result(round, [], []);
    sfx.reveal();
    haptic([40, 60, 120]);
    const innocent = picked.filter((id) => !isImpostor(round, id));
    guess(round, caught, innocent, 0, []);
  }

  function guess(round, caught, innocent, index, guessed) {
    if (index >= caught.length) return result(round, caught, guessed);
    const name = nameOf(round, caught[index]);
    const secret = h('div', { class: 'info-card' }, 'Das geheime Wort bleibt noch verdeckt.');
    const yes = button('Erraten', { variant: 'ghost', iconName: 'check', disabled: true, onClick: () => next(true) });
    const no = button('Falsch', { iconName: 'close', disabled: true, onClick: () => next(false) });
    const next = (ok) => guess(round, caught, innocent, index + 1, ok ? [...guessed, caught[index]] : guessed);
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Enttarnt!'),
          h('div', { class: 'result-list anim-pop' }, h('span', { class: 'result-name' }, icon('mask', 24), name)),
          index === 0 && innocent.length ? h('p', { class: 'muted' }, `${innocent.map((id) => nameOf(round, id)).join(', ')} war unschuldig.`) : null,
          h('p', {}, h('strong', {}, name), ' hat noch eine Chance: Sag laut, was das geheime Wort ist.'),
          secret,
          button('Wort zeigen', {
            variant: 'ghost',
            onClick: (event) => {
              sfx.reveal();
              secret.replaceChildren('Das geheime Wort war ', h('strong', {}, round.word), ` (${round.category}).`);
              event.currentTarget.remove();
              yes.disabled = false;
              no.disabled = false;
            },
          }),
        ],
        dock: [yes, no],
      }),
    );
  }

  function result(round, caught, guessed) {
    reset();
    sfx.win();
    haptic([40, 60, 120]);
    const impostors = round.players.filter((p) => isImpostor(round, p.id));
    const gains = {};
    impostors.forEach(({ id }) => {
      if (!caught.includes(id)) gains[id] = 3;
      else if (guessed.includes(id)) gains[id] = 2;
      else round.players.filter((p) => !isImpostor(round, p.id)).forEach((p) => { gains[p.id] = (gains[p.id] || 0) + 1; });
    });
    addPoints(store, gains);
    const escaped = impostors.filter((p) => !caught.includes(p.id));
    let headline = 'Die Gruppe gewinnt!';
    if (escaped.length) headline = escaped.length > 1 ? 'Die Impostors sind entkommen!' : 'Der Impostor ist entkommen!';
    else if (guessed.length) headline = 'Enttarnt, aber Wort erraten!';
    render(
      view({
        className: 'view--center',
        body: [
          h('h2', { class: 'stage-title anim-pop' }, headline),
          h('p', { class: 'eyebrow' }, impostors.length > 1 ? 'Die Impostors waren' : 'Der Impostor war'),
          h('div', { class: 'result-list' }, impostors.map((p) => h('span', { class: 'result-name' }, icon('mask', 24), p.name))),
          h('div', { class: 'info-card anim-rise' }, 'Das geheime Wort war ', h('strong', {}, round.word), ` (${round.category}).`),
          scoreRows(round.players, store.points, gains),
        ],
        dock: [
          button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }),
          button('Neue Runde', { iconName: 'refresh', onClick: startRound }),
        ],
      }),
    );
  }

  setup();
  return reset;
}
