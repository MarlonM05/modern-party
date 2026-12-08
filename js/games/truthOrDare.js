import { h, icon, state, save, gameStore, onPlayersChange, view, panel, button, segmented, playersPanel } from '../app.js';
import { draw, pickRandom } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { TRUTH_OR_DARE } from '../../data/content.js';

const MIN_PLAYERS = 2;
const LEVELS = [
  { value: 'relaxed', label: 'Entspannt', hint: 'Locker und für jede Runde geeignet.' },
  { value: 'brave', label: 'Mutig', hint: 'Persönlicher – mit etwas Überwindung.' },
  { value: 'chaos', label: 'Chaos', hint: 'Für eingespielte Runden, die sich gut kennen.' },
];
const TYPES = {
  truth: { label: 'Wahrheit', icon: 'question' },
  dare: { label: 'Pflicht', icon: 'flame' },
};

export function mount(root) {
  const store = gameStore('truthOrDare', { level: 'relaxed' });
  if (!TRUTH_OR_DARE[store.level]) store.level = 'relaxed';

  let unsubscribe = null;
  const reset = () => {
    unsubscribe?.();
    unsubscribe = null;
  };
  const render = (node) => root.replaceChildren(node);
  const levelOf = (value) => LEVELS.find((level) => level.value === value);

  function setup() {
    reset();
    unsubscribe = onPlayersChange(setup);
    const hint = h('p', { class: 'muted level-hint' }, levelOf(store.level).hint);
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('flame', 44)),
            h('p', {}, 'Das Handy wählt fair reihum – du entscheidest: Wahrheit oder Pflicht?'),
          ),
          playersPanel(MIN_PLAYERS),
          panel(
            'Stufe',
            segmented({
              options: LEVELS,
              value: store.level,
              onChange: (value) => {
                store.level = value;
                save();
                hint.textContent = levelOf(value).hint;
              },
            }),
            hint,
          ),
        ],
        dock: [button('Los geht’s', { iconName: 'play', disabled: state.players.length < MIN_PLAYERS, onClick: turn })],
      }),
    );
  }

  function nextPlayer() {
    const players = state.players;
    return draw(`tod:players:${players.map((p) => p.id).join('|')}`, players);
  }

  function fillNames(text, player) {
    const others = state.players.filter((p) => p.id !== player.id);
    return text.replace(/\{spieler\}/g, () => pickRandom(others)?.name || 'jemand');
  }

  function turn() {
    reset();
    if (state.players.length < MIN_PLAYERS) return setup();
    const player = nextPlayer();
    sfx.pop();
    haptic(15);
    render(
      view({
        className: 'view--center',
        body: [
          h('span', { class: 'badge' }, levelOf(store.level).label),
          h('p', { class: 'eyebrow' }, 'Du bist dran'),
          h('h2', { class: 'big-name anim-pop' }, player.name),
          h('p', { class: 'muted' }, 'Wahrheit oder Pflicht?'),
        ],
        dock: Object.entries(TYPES).map(([type, meta]) =>
          button(meta.label, { variant: type === 'truth' ? 'primary' : 'dare', size: 'tall', iconName: meta.icon, onClick: () => card(player, type, true) }),
        ),
      }),
    );
  }

  function card(player, type, canSkip) {
    const list = TRUTH_OR_DARE[store.level][type];
    const text = fillNames(draw(`tod:${store.level}:${type}`, list), player);
    const meta = TYPES[type];
    sfx.reveal();
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, player.name),
          h(
            'div',
            { class: `tod-card tod-card--${type} anim-pop` },
            h('span', { class: 'tod-card__label' }, icon(meta.icon, 18), meta.label),
            h('strong', { class: 'tod-card__text' }, text),
          ),
          canSkip ? null : h('p', { class: 'muted' }, 'Joker verbraucht – diese Karte gilt.'),
        ],
        dock: [
          button('Andere Karte', { variant: 'ghost', iconName: 'refresh', disabled: !canSkip, onClick: () => card(player, type, false) }),
          button('Weiter', { iconName: 'play', onClick: turn }),
        ],
      }),
    );
  }

  setup();
  return reset;
}
