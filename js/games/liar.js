import { h, icon, state, save, gameStore, onPlayersChange, view, panel, button, chips, playersPanel, holdToReveal, withAdult } from '../app.js';
import { CONFIG } from '../config.js';
import { drawFrom, pickRandom } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { addPoints, pickPeople, scorePanel, scoreRows } from '../scores.js';
import { LIAR, ADULT } from '../../data/content.js';

export function mount(root) {
  const SOURCE = withAdult(LIAR, ADULT.liar);
  const CATEGORIES = Object.keys(SOURCE);
  const store = gameStore('liar', { categories: CATEGORIES });
  store.categories = store.categories.filter((name) => SOURCE[name]);
  if (!store.categories.length) store.categories = [...CATEGORIES];

  let unsubscribe = null;
  const reset = () => {
    unsubscribe?.();
    unsubscribe = null;
  };
  const render = (node) => root.replaceChildren(node);

  function setup() {
    reset();
    unsubscribe = onPlayersChange(setup);
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('question', 44)),
            h('p', {}, 'Alle bekommen dieselbe Frage – bis auf eine Person. Wer antwortet verdächtig daneben?'),
          ),
          playersPanel(),
          panel(
            'Kategorien',
            chips({
              options: CATEGORIES,
              selected: store.categories,
              onChange: (list) => {
                store.categories = list;
                save();
              },
            }),
          ),
          scorePanel(store, setup),
        ],
        dock: [button('Runde starten', { iconName: 'play', disabled: state.players.length < CONFIG.MIN_PLAYERS, onClick: startRound })],
      }),
    );
  }

  function startRound() {
    const players = [...state.players];
    if (players.length < CONFIG.MIN_PLAYERS) return setup();
    const { category, item } = drawFrom('liar', store.categories, SOURCE);
    pass({ players, category, ...item, liar: pickRandom(players), starter: pickRandom(players) }, 0);
  }

  function pass(round, index) {
    reset();
    const player = round.players[index];
    const last = index === round.players.length - 1;
    const question = player.id === round.liar.id ? round.fake : round.real;
    const next = button(last ? 'Alle haben gelesen' : 'Weiter', {
      iconName: last ? 'check' : null,
      disabled: true,
      onClick: () => (last ? answers(round) : pass(round, index + 1)),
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
            secret: [
              h('span', { class: 'secret__label' }, 'Deine Frage'),
              h('strong', { class: 'secret__question' }, question),
              h('span', { class: 'secret__meta' }, 'Merk dir deine Antwort – nicht verraten!'),
            ],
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

  function answers(round) {
    sfx.pop();
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'starter anim-pop' }, icon('crown', 18), h('span', {}, h('strong', {}, round.starter.name), ' beginnt')),
          h('h2', { class: 'stage-title' }, 'Antworten!'),
          h('p', { class: 'info-card' }, 'Reihum sagt jeder ', h('strong', {}, 'nur seine Antwort'), ' – ohne die Frage zu verraten. Danach wird die echte Frage aufgedeckt.'),
        ],
        dock: [button('Echte Frage zeigen', { iconName: 'question', onClick: () => truth(round) })],
      }),
    );
  }

  function truth(round) {
    sfx.reveal();
    haptic(20);
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Die echte Frage war'),
          h('div', { class: 'question-card anim-pop' }, h('strong', {}, round.real), h('span', { class: 'secret__meta' }, round.category)),
          h('p', { class: 'muted' }, 'Wessen Antwort passt nicht? Diskutiert und stimmt dann ab.'),
        ],
        dock: [button('Abstimmen', { iconName: 'users', onClick: () => vote(round) })],
      }),
    );
  }

  function vote(round) {
    let picked = null;
    const done = button('Auflösen', { iconName: 'mask', disabled: true, onClick: () => reveal(round, picked) });
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Abstimmung'),
          h('h2', { class: 'stage-title' }, 'Wer hatte die andere Frage?'),
          h('p', { class: 'muted' }, 'Zählt bis drei und zeigt gleichzeitig auf euren Verdacht. Tippt an, wer die meisten Stimmen hat.'),
          pickPeople({
            players: round.players,
            onChange: ([id]) => {
              picked = id || null;
              done.disabled = !id;
            },
          }),
        ],
        dock: [button('Unentschieden', { variant: 'ghost', onClick: () => reveal(round, null) }), done],
      }),
    );
  }

  function reveal(round, picked) {
    const caught = picked === round.liar.id;
    const gains = {};
    if (caught) round.players.filter((p) => p.id !== round.liar.id).forEach((p) => { gains[p.id] = 1; });
    else gains[round.liar.id] = 2;
    addPoints(store, gains);
    sfx.win();
    haptic([40, 60, 120]);
    render(
      view({
        className: 'view--center',
        body: [
          h('h2', { class: 'stage-title anim-pop' }, caught ? 'Erwischt!' : 'Rausgeredet!'),
          h('p', { class: 'eyebrow' }, 'Die andere Frage hatte'),
          h('div', { class: 'result-list anim-pop' }, h('span', { class: 'result-name' }, icon('mask', 24), round.liar.name)),
          h('div', { class: 'info-card anim-rise' }, h('span', { class: 'secret__label' }, 'Abweichende Frage'), h('p', {}, h('strong', {}, round.fake))),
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
