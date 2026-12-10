import { h, icon, state, save, gameStore, view, button, isAdult } from '../app.js';
import { draw } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { CARDS, ADULT } from '../../data/content.js';

const MODES = [
  { id: 'wouldRather', type: 'wouldRather', title: 'Wer würde eher …?', tagline: 'Auf drei zeigen alle auf eine Person.', icon: 'users', items: CARDS.wouldRather },
  { id: 'tenOutOf10', type: 'tenOutOf10', title: '10/10 – aber …', tagline: 'Perfekt bis auf einen Haken. Bleibt es eine 10?', icon: 'crown', items: CARDS.tenOutOf10 },
  { id: 'wouldYouRather', type: 'wouldYouRather', title: 'Würdest du eher …?', tagline: 'Zwei Optionen, eine Entscheidung.', icon: 'shuffle', items: CARDS.wouldYouRather },
  { id: 'questions', type: 'questions', title: '100 Fragen', tagline: 'Gesprächsstoff für jede Runde.', icon: 'chat', items: CARDS.questions },
  { id: 'fakeOrFact', type: 'fakeOrFact', title: 'Fake or Fakt', tagline: 'Wahr oder erfunden? Erst tippen, dann aufdecken.', icon: 'question', items: CARDS.fakeOrFact },
];

const ADULT_MODES = [
  { id: 'neverHaveI', type: 'neverHaveI', title: 'Ich hab noch nie …', tagline: 'Wer es schon mal getan hat, trinkt oder steht auf.', icon: 'flame', items: ADULT.cards.neverHaveI },
  { id: 'wouldRatherAdult', type: 'wouldRather', title: 'Wer würde eher … 18+', tagline: 'Die frechere Version – auf drei zeigen.', icon: 'users', items: ADULT.cards.wouldRather },
  { id: 'wouldYouRatherAdult', type: 'wouldYouRather', title: 'Würdest du eher … 18+', tagline: 'Spicy Entscheidungen ohne Ausweg.', icon: 'shuffle', items: ADULT.cards.wouldYouRather },
  { id: 'questionsAdult', type: 'questions', title: 'Spicy Fragen', tagline: 'Flirten, Dates und wilde Nächte.', icon: 'chat', items: ADULT.cards.questions },
].map((mode) => ({ ...mode, adult: true }));

export function mount(root) {
  const store = gameStore('cards', { mode: null });
  const render = (node) => root.replaceChildren(node);

  function modeButton(mode) {
    return h(
      'button',
      {
        type: 'button',
        class: `mode-card${store.mode === mode.id ? ' is-last' : ''}${mode.adult ? ' mode-card--adult' : ''}`,
        onclick: () => {
          sfx.click();
          haptic(8);
          store.mode = mode.id;
          save();
          deck(mode, 1);
        },
      },
      h('span', { class: 'mode-card__icon' }, icon(mode.icon, 24)),
      h('span', { class: 'mode-card__text' }, h('strong', {}, mode.title), h('span', {}, mode.tagline)),
      h('span', { class: 'badge' }, String(mode.items.length)),
    );
  }

  function hub() {
    render(
      view({
        body: [
          h('p', { class: 'muted hub-intro' }, 'Wähle einen Modus. Karten wiederholen sich erst, wenn der Stapel durch ist.'),
          h('div', { class: 'mode-list' }, MODES.map(modeButton)),
          isAdult() ? [h('h2', { class: 'section-title section-title--adult' }, '18+ Karten'), h('div', { class: 'mode-list' }, ADULT_MODES.map(modeButton))] : null,
        ],
      }),
    );
  }

  function questionTarget() {
    const players = state.players;
    if (players.length < 2) return null;
    return draw(`cards:players:${players.map((p) => p.id).join('|')}`, players);
  }

  function face(mode, item) {
    switch (mode.type) {
      case 'wouldRather':
        return {
          body: [h('span', { class: 'play-card__lead' }, 'Wer würde eher …'), h('strong', { class: 'play-card__text' }, `${item}?`)],
          hint: 'Auf drei zeigen alle gleichzeitig auf eine Person.',
        };
      case 'tenOutOf10':
        return {
          body: [h('span', { class: 'play-card__lead' }, 'Eine 10/10 – aber …'), h('strong', { class: 'play-card__text' }, item)],
          hint: 'Daumen hoch oder runter: Bleibt es eine 10?',
        };
      case 'wouldYouRather':
        return { body: [h('span', { class: 'play-card__lead' }, 'Würdest du eher …'), voteOptions(item)], hint: 'Tippe auf deine Wahl – das Handy zählt mit.' };
      case 'neverHaveI':
        return {
          body: [h('span', { class: 'play-card__lead' }, 'Ich hab noch nie …'), h('strong', { class: 'play-card__text' }, item.replace(/^Ich hab noch nie /, '… '))],
          hint: 'Wer es schon getan hat, trinkt einen Schluck oder steht kurz auf.',
        };
      case 'questions': {
        const target = questionTarget();
        return {
          body: [h('span', { class: 'play-card__lead' }, target ? `Frage an ${target.name}` : 'Frage an alle'), h('strong', { class: 'play-card__text' }, item)],
          hint: 'Wer mag, darf die Frage auch an die ganze Runde weitergeben.',
        };
      }
      default:
        return { body: [h('span', { class: 'play-card__lead' }, 'Fake oder Fakt?'), h('strong', { class: 'play-card__text' }, item.statement)], hint: 'Erst stimmen alle ab, dann wird aufgedeckt.' };
    }
  }

  function voteOptions([a, b]) {
    const counts = [0, 0];
    const option = (text, i) => {
      const count = h('span', { class: 'vote__count' }, '0');
      return h(
        'button',
        {
          type: 'button',
          class: `vote vote--${i ? 'b' : 'a'}`,
          onclick: () => {
            counts[i] += 1;
            count.textContent = String(counts[i]);
            sfx.pop();
            haptic(10);
          },
        },
        h('span', { class: 'vote__text' }, text),
        count,
      );
    };
    return h('div', { class: 'votes' }, option(a, 0), h('span', { class: 'votes__or' }, 'oder'), option(b, 1));
  }

  function verdict(item) {
    return h(
      'div',
      { class: `verdict ${item.fact ? 'is-fact' : 'is-fake'} anim-pop` },
      h('strong', {}, icon(item.fact ? 'check' : 'close', 22), item.fact ? 'Fakt' : 'Fake'),
      h('p', {}, item.why),
    );
  }

  function deck(mode, count) {
    const item = draw(`cards:${mode.id}`, mode.items);
    const { body, hint } = face(mode, item);
    const card = h('div', { class: `play-card anim-pop${mode.adult ? ' play-card--adult' : ''}` }, body);
    const next = button('Weiter', { iconName: 'play', onClick: () => deck(mode, count + 1) });
    const dock = [button('Modi', { variant: 'ghost', iconName: 'cards', onClick: hub })];

    if (mode.type === 'fakeOrFact') {
      const reveal = button('Auflösen', {
        iconName: 'question',
        onClick: () => {
          sfx.reveal();
          haptic(20);
          card.after(verdict(item));
          reveal.replaceWith(next);
        },
      });
      dock.push(reveal);
    } else {
      dock.push(next);
    }

    render(
      view({
        className: `view--center${mode.adult ? ' view--adult' : ''}`,
        body: [h('p', { class: 'eyebrow' }, `${mode.title} · Karte ${count}`), card, h('p', { class: 'muted small' }, hint)],
        dock,
      }),
    );
  }

  hub();
}
