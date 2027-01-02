import {
  h, icon, state, save, gameStore, onPlayersChange, view, panel, button, segmented, chips,
  playersPanel, timerRing, createTimer, toast, withAdult,
} from '../app.js';
import { CONFIG } from '../config.js';
import { drawFrom, pickRandom, shuffle } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { addPoints, scorePanel, scoreRows } from '../scores.js';
import { LIAR, ADULT } from '../../data/content.js';

const ANSWER_MAX = 60;

export function mount(root) {
  const SOURCE = withAdult(LIAR, ADULT.liar);
  const CATEGORIES = Object.keys(SOURCE);
  const store = gameStore('liar', { categories: CATEGORIES, seconds: 30 });
  store.categories = store.categories.filter((name) => SOURCE[name]);
  if (!store.categories.length) store.categories = [...CATEGORIES];

  if (![15, 30, 60, 0].includes(store.seconds)) store.seconds = 30; // 0 = ohne Zeitlimit

  let unsubscribe = null;
  let timer = null;
  const reset = () => {
    timer?.stop();
    timer = null;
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
            h('p', {}, 'Alle tippen geheim ihre Antwort ein – aber eine Person hatte eine andere Frage. Wer redet sich am besten raus?'),
          ),
          playersPanel(),
          panel(
            'Zeit zum Rechtfertigen',
            segmented({
              options: [
                { value: 15, label: '15 s' },
                { value: 30, label: '30 s' },
                { value: 60, label: '60 s' },
                { value: 0, label: 'Ohne' },
              ],
              value: store.seconds,
              onChange: (value) => {
                store.seconds = value;
                save();
              },
            }),
          ),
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
    // Mal ist die eine, mal die andere Frage die echte – so hilft es nicht, ein Paar schon zu kennen
    const [real, fake] = shuffle([item.real, item.fake]);
    handOver({ players, category, real, fake, liar: pickRandom(players), answers: {} }, 0);
  }

  const dots = (round, index) =>
    h(
      'div',
      { class: 'progress-dots', 'aria-label': `Spieler ${index + 1} von ${round.players.length}` },
      round.players.map((_, i) => h('span', { class: i < index ? 'is-done' : i === index ? 'is-current' : null })),
    );

  const quote = (text) => `„${text}“`;

  /* ---------- 1. Geheim antworten ---------- */

  function handOver(round, index) {
    reset();
    const player = round.players[index];
    render(
      view({
        className: 'view--center',
        body: [
          dots(round, index),
          h('p', { class: 'eyebrow' }, 'Gib das Handy an'),
          h('h2', { class: 'big-name anim-pop' }, player.name),
          h('p', { class: 'muted' }, 'Gleich siehst nur du deine Frage. Alle anderen schauen weg!'),
        ],
        dock: [button(`Ich bin ${player.name}`, { iconName: 'lock', onClick: () => ask(round, index) })],
      }),
    );
  }

  function ask(round, index) {
    const player = round.players[index];
    const last = index === round.players.length - 1;
    const input = h('input', {
      class: 'input answer-input',
      type: 'text',
      maxlength: String(ANSWER_MAX),
      placeholder: 'Deine Antwort',
      autocomplete: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      'aria-label': 'Deine Antwort',
    });
    const submit = () => {
      const answer = input.value.replace(/\s+/g, ' ').trim();
      if (!answer) {
        sfx.error();
        toast('Bitte erst eine Antwort eintippen.');
        input.focus();
        return;
      }
      input.blur();
      round.answers[player.id] = answer;
      haptic(15);
      if (last) answers(round);
      else handOver(round, index + 1);
    };
    const form = h('form', { class: 'answer-form' }, input);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    sfx.reveal();
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, `Nur für ${player.name}`),
          h('div', { class: 'question-card anim-pop' }, h('strong', {}, player.id === round.liar.id ? round.fake : round.real)),
          form,
          h('p', { class: 'muted small' }, 'Antworte kurz und ehrlich. Alle sehen später deine Antwort, aber nicht deine Frage.'),
        ],
        dock: [button(last ? 'Antwort abgeben' : 'Abgeben & weitergeben', { iconName: 'check', onClick: submit })],
      }),
    );
    input.focus({ preventScroll: true });
  }

  /* ---------- 2. Alle Antworten, dann die echte Frage ---------- */

  function answerList(round) {
    return h(
      'div',
      { class: 'answers' },
      round.players.map((player) =>
        h('div', { class: 'answer' }, h('span', { class: 'answer__name' }, player.name), h('strong', {}, round.answers[player.id])),
      ),
    );
  }

  function answers(round) {
    reset();
    sfx.pop();
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Handy in die Mitte'),
          h('h2', { class: 'stage-title anim-pop' }, 'Eure Antworten'),
          answerList(round),
          h('p', { class: 'muted' }, 'Lest alles laut vor. Was könnte die Frage gewesen sein?'),
        ],
        dock: [button('Echte Frage zeigen', { iconName: 'question', onClick: () => truth(round) })],
      }),
    );
  }

  const questionCard = (round, pop = false) =>
    h('div', { class: `question-card question-card--compact${pop ? ' anim-pop' : ''}` }, h('span', { class: 'secret__label' }, 'Die echte Frage'), h('strong', {}, round.real));

  function truth(round) {
    sfx.reveal();
    haptic(20);
    render(
      view({
        className: 'view--center',
        body: [
          questionCard(round, true),
          answerList(round),
          h('p', { class: 'muted' }, 'Eine Person hatte eine andere Frage. Jetzt muss sich jeder rechtfertigen!'),
        ],
        dock: [button('Rechtfertigen', { iconName: 'chat', onClick: () => defend({ ...round, order: shuffle(round.players) }, 0) })],
      }),
    );
  }

  /* ---------- 3. Reihum rechtfertigen ---------- */

  function defend(round, index) {
    reset();
    const player = round.order[index];
    const last = index === round.order.length - 1;
    const total = store.seconds * 1000;
    const ring = total ? timerRing() : null;
    ring?.el.classList.add('timer-ring--small');
    const hint = h('p', { class: 'muted' }, 'Warum passt deine Antwort zur Frage? Die anderen dürfen nachhaken.');
    render(
      view({
        className: 'view--center',
        body: [
          dots(round, index),
          questionCard(round),
          h('p', { class: 'eyebrow' }, 'Rechtfertige dich'),
          h('h2', { class: 'big-name anim-pop' }, player.name),
          h('p', { class: 'answer-quote' }, quote(round.answers[player.id])),
          ring?.el,
          hint,
        ],
        dock: [button(last ? 'Abstimmen' : `Weiter zu ${round.order[index + 1].name}`, { iconName: last ? 'users' : 'play', onClick: () => (last ? vote(round) : defend(round, index + 1)) })],
      }),
    );
    if (!ring) return;
    timer = createTimer({
      duration: total,
      onTick: (remaining) => ring.update(remaining, total),
      onEnd: () => {
        sfx.alarm();
        haptic([120, 60, 120]);
        hint.textContent = 'Zeit um! Genug geredet.';
      },
    });
    timer.start();
  }

  /* ---------- 4. Abstimmen und auflösen ---------- */

  function vote(round) {
    reset();
    let picked = null;
    const done = button('Auflösen', { iconName: 'mask', disabled: true, onClick: () => reveal(round, picked) });
    const rows = round.players.map((player) => {
      const row = h('button', { type: 'button', class: 'answer', 'aria-pressed': 'false' }, h('span', { class: 'answer__name' }, player.name), h('strong', {}, round.answers[player.id]));
      row.addEventListener('click', () => {
        picked = player.id;
        rows.forEach((el) => {
          el.classList.toggle('is-on', el === row);
          el.setAttribute('aria-pressed', String(el === row));
        });
        done.disabled = false;
        sfx.pop();
        haptic(10);
      });
      return row;
    });
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Abstimmung'),
          h('h2', { class: 'stage-title' }, 'Wer hatte die andere Frage?'),
          h('p', { class: 'muted' }, 'Zählt bis drei und zeigt gleichzeitig auf euren Verdacht. Tippt an, wer die meisten Stimmen hat.'),
          h('div', { class: 'answers' }, rows),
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
          h(
            'div',
            { class: 'info-card anim-rise' },
            h('span', { class: 'secret__label' }, `Die Frage von ${round.liar.name}`),
            h('p', {}, h('strong', {}, round.fake)),
            h('p', { class: 'answer-quote' }, quote(round.answers[round.liar.id])),
          ),
          h('p', { class: 'muted small' }, caught ? 'Alle anderen bekommen einen Punkt.' : `${round.liar.name} bekommt zwei Punkte fürs Rausreden.`),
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
