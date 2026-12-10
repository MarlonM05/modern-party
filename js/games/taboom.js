import { h, icon, state, save, gameStore, onPlayersChange, view, panel, button, segmented, createTimer, formatTime, isAdult } from '../app.js';
import { draw } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { TEAMS, makeTeams } from '../players.js';
import { TABOOM, ADULT } from '../../data/content.js';

const DEFAULTS = { seconds: 60, target: 20, deck: 'normal' };
const DECKS = {
  normal: { label: 'Normal', list: TABOOM },
  mixed: { label: 'Gemischt', list: [...TABOOM, ...ADULT.taboom] },
  adult: { label: 'Nur 18+', list: ADULT.taboom },
};
const RESULTS = {
  ok: { label: 'Erraten', points: 1, icon: 'check' },
  skip: { label: 'Übersprungen', points: 0, icon: 'refresh' },
  taboo: { label: 'Tabu', points: -1, icon: 'close' },
};
const ORDER = ['ok', 'skip', 'taboo'];

const pointsOf = (results) => results.reduce((sum, r) => sum + RESULTS[r.kind].points, 0);
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

export function mount(root) {
  const store = gameStore('taboom', DEFAULTS);
  const deck = () => (isAdult() && DECKS[store.deck] ? store.deck : 'normal');
  const nextWord = () => draw(`taboom:${deck()}`, DECKS[deck()].list);
  const game = { members: [[], []], scores: [0, 0], turn: 0, explainers: [0, 0] };

  let cleanups = [];
  const reset = () => {
    cleanups.forEach((fn) => fn());
    cleanups = [];
  };
  const render = (node) => root.replaceChildren(node);

  function shuffleTeams() {
    game.members = state.players.length >= 4 ? makeTeams(state.players, 2) : [[], []];
  }

  function scoreboard(active = null) {
    return h(
      'div',
      { class: 'team-scores' },
      TEAMS.slice(0, 2).map((team, i) =>
        h('div', { class: `team-score${active === i ? ' is-active' : ''}`, style: { '--c': team.color } }, h('span', {}, team.name), h('strong', {}, String(game.scores[i]))),
      ),
    );
  }

  function setup() {
    reset();
    cleanups.push(
      onPlayersChange(() => {
        shuffleTeams();
        setup();
      }),
    );
    const hasTeams = game.members[0].length > 0;
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('chat', 44)),
            h('p', {}, 'Begriff erklären, ohne die fünf verbotenen Wörter zu sagen. Zwei Teams, eine Uhr.'),
          ),
          panel(
            'Teams',
            h(
              'div',
              { class: 'team-columns' },
              TEAMS.slice(0, 2).map((team, i) =>
                h(
                  'div',
                  { class: 'team-column', style: { '--c': team.color } },
                  h('strong', {}, team.name),
                  hasTeams ? game.members[i].map((p) => h('span', {}, p.name)) : h('span', { class: 'muted' }, 'Freie Aufteilung'),
                ),
              ),
            ),
            hasTeams
              ? button('Teams neu mischen', {
                  variant: 'ghost',
                  size: 'sm',
                  iconName: 'shuffle',
                  onClick: () => {
                    shuffleTeams();
                    setup();
                  },
                })
              : h('p', { class: 'muted small' }, 'Ab 4 eingetragenen Spielern werden die Teams automatisch gebildet.'),
          ),
          isAdult()
            ? panel(
                'Begriffe',
                segmented({
                  options: Object.entries(DECKS).map(([value, d]) => ({ value, label: d.label })),
                  value: deck(),
                  onChange: (value) => {
                    store.deck = value;
                    save();
                  },
                }),
              )
            : null,
          panel(
            'Rundenzeit',
            segmented({
              options: [45, 60, 90].map((s) => ({ value: s, label: `${s} Sek.` })),
              value: store.seconds,
              onChange: (value) => {
                store.seconds = value;
                save();
              },
            }),
          ),
          panel(
            'Gewonnen bei',
            segmented({
              options: [10, 20, 30].map((p) => ({ value: p, label: `${p} Punkten` })),
              value: store.target,
              onChange: (value) => {
                store.target = value;
                save();
              },
            }),
          ),
        ],
        dock: [button('Spiel starten', { iconName: 'play', onClick: startGame })],
      }),
    );
  }

  function startGame() {
    game.scores = [0, 0];
    game.turn = 0;
    game.explainers = [0, 0];
    intro();
  }

  function explainerOf(team) {
    const members = game.members[team];
    return members.length ? members[game.explainers[team] % members.length] : null;
  }

  function intro() {
    reset();
    const team = TEAMS[game.turn];
    const explainer = explainerOf(game.turn);
    render(
      view({
        className: 'view--center',
        body: [
          scoreboard(game.turn),
          h('p', { class: 'eyebrow' }, 'Jetzt dran'),
          h('h2', { class: 'big-name anim-pop', style: { '--accent': team.color } }, team.name),
          explainer ? h('p', { class: 'starter' }, icon('chat', 18), h('span', {}, h('strong', {}, explainer.name), ' erklärt')) : null,
          h('p', { class: 'info-card' }, 'Gib das Handy der erklärenden Person. Das andere Team schaut mit und passt auf die verbotenen Wörter auf.'),
        ],
        dock: [button(`${store.seconds} Sekunden starten`, { iconName: 'play', onClick: play })],
      }),
    );
  }

  function play() {
    reset();
    const total = store.seconds * 1000;
    const results = [];
    let current = nextWord();
    let lastSecond = null;

    const time = h('span', { class: 'tb-time' }, formatTime(total));
    const fill = h('span');
    const bar = h('div', { class: 'timer-bar' }, fill);
    const turnPoints = h('span', { class: 'tb-points' }, '0');
    const word = h('h2', { class: 'taboo-card__word' });
    const list = h('ul', { class: 'taboo-card__list' });
    const cardEl = h('div', { class: 'taboo-card' }, word, list);

    const showCard = () => {
      word.textContent = current.word;
      list.replaceChildren(...current.taboo.map((t) => h('li', {}, t)));
      cardEl.classList.remove('anim-pop');
      void cardEl.offsetWidth;
      cardEl.classList.add('anim-pop');
    };

    const actions = ['taboo', 'skip', 'ok'].map((kind) =>
      h(
        'button',
        { type: 'button', class: `btn btn--${kind === 'ok' ? 'success' : kind === 'taboo' ? 'danger' : 'ghost'}`, onclick: () => mark(kind) },
        icon(RESULTS[kind].icon, 22),
        h('span', {}, `${kind === 'ok' ? 'Erraten' : kind === 'skip' ? 'Skip' : 'Tabu'} (${signed(RESULTS[kind].points)})`),
      ),
    );

    const timer = createTimer({
      duration: total,
      onTick: (ms) => {
        time.textContent = formatTime(ms);
        fill.style.transform = `scaleX(${ms / total})`;
        bar.classList.toggle('is-low', ms <= 10000);
        const second = Math.ceil(ms / 1000);
        if (ms > 0 && second <= 5 && second !== lastSecond) {
          lastSecond = second;
          sfx.tick();
        }
      },
      onEnd: () => summary(results),
    });

    const pauseBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Pause', onclick: togglePause }, icon('pause', 20));

    function togglePause() {
      sfx.click();
      if (timer.running) timer.pause();
      else timer.start();
      const paused = !timer.running;
      cardEl.classList.toggle('is-paused', paused);
      actions.forEach((btn) => {
        btn.disabled = paused;
      });
      pauseBtn.replaceChildren(icon(paused ? 'play' : 'pause', 20));
    }

    function mark(kind) {
      results.push({ word: current.word, kind });
      turnPoints.textContent = signed(pointsOf(results));
      if (kind === 'ok') sfx.pop();
      else if (kind === 'taboo') sfx.error();
      else sfx.click();
      haptic(kind === 'taboo' ? [30, 40, 30] : 12);
      current = nextWord();
      showCard();
    }

    render(
      view({
        body: [
          h('div', { class: 'tb-top' }, pauseBtn, bar, time),
          h('p', { class: 'tb-status' }, h('span', { style: { color: TEAMS[game.turn].color } }, TEAMS[game.turn].name), ' · Punkte diese Runde: ', turnPoints),
          cardEl,
        ],
        dock: actions,
        className: 'view--taboom',
      }),
    );
    showCard();
    timer.start();
    cleanups.push(() => timer.stop());
  }

  function summary(results) {
    reset();
    sfx.alarm();
    haptic([200, 100, 200]);
    const team = game.turn;
    const before = game.scores[team];
    const headline = h('h2', { class: 'stage-title' });
    const board = h('div');

    const refresh = () => {
      const points = pointsOf(results);
      game.scores[team] = before + points;
      headline.textContent = `${signed(points)} ${Math.abs(points) === 1 ? 'Punkt' : 'Punkte'}`;
      board.replaceChildren(scoreboard(team));
    };

    const rows = results.map((result) => {
      const status = h('span');
      const row = h('button', { type: 'button', class: 'result-row' }, h('span', {}, result.word), status);
      const paint = () => {
        row.dataset.kind = result.kind;
        status.replaceChildren(icon(RESULTS[result.kind].icon, 16), ` ${RESULTS[result.kind].label}`);
      };
      row.addEventListener('click', () => {
        result.kind = ORDER[(ORDER.indexOf(result.kind) + 1) % ORDER.length];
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
          h('p', { class: 'eyebrow' }, `Zeit um – ${TEAMS[team].name}`),
          headline,
          board,
          rows.length
            ? [h('p', { class: 'muted small' }, 'Antippen zum Korrigieren'), h('div', { class: 'result-rows' }, rows)]
            : h('p', { class: 'muted' }, 'Keine Begriffe gespielt.'),
        ],
        dock: [button('Weiter', { iconName: 'play', onClick: () => nextTurn(team) })],
      }),
    );
  }

  function nextTurn(team) {
    game.explainers[team] += 1;
    const roundComplete = team === 1;
    const [a, b] = game.scores;
    if (roundComplete && Math.max(a, b) >= store.target && a !== b) {
      winner(a > b ? 0 : 1);
      return;
    }
    game.turn = 1 - team;
    intro();
  }

  function winner(team) {
    reset();
    sfx.win();
    haptic([60, 40, 140]);
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Gewonnen hat'),
          h('h2', { class: 'big-name anim-pop', style: { '--accent': TEAMS[team].color } }, TEAMS[team].name),
          icon('crown', 48),
          scoreboard(team),
        ],
        dock: [
          button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }),
          button('Revanche', { iconName: 'refresh', onClick: startGame }),
        ],
      }),
    );
  }

  shuffleTeams();
  setup();
  return reset;
}
