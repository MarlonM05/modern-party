import { h, icon, state, save, gameStore, view, panel, button, chips, openPlayers, withAdult } from '../app.js';
import { drawFrom } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { BOMB, ADULT } from '../../data/content.js';

const MIN_FUSE = 15000;
const MAX_FUSE = 45000;

const BOMB_SVG = `<svg viewBox="0 0 200 200" aria-hidden="true">
  <defs>
    <radialGradient id="bomb-shine" cx="35%" cy="35%" r="70%">
      <stop offset="0" stop-color="#4a5578"/><stop offset="0.55" stop-color="#1b2238"/><stop offset="1" stop-color="#0a0d18"/>
    </radialGradient>
  </defs>
  <g class="bomb__body">
    <path d="M124 60q18-26 38-22" fill="none" stroke="#c9a46a" stroke-width="7" stroke-linecap="round"/>
    <rect x="104" y="54" width="30" height="24" rx="6" transform="rotate(35 119 66)" fill="#2b3350" stroke="#5a6690" stroke-width="3"/>
    <circle cx="92" cy="120" r="62" fill="url(#bomb-shine)" style="stroke: var(--accent)" stroke-width="3"/>
    <ellipse cx="70" cy="94" rx="16" ry="10" fill="rgba(255,255,255,0.18)" transform="rotate(-35 70 94)"/>
  </g>
  <g class="bomb__spark" style="transform-origin: 162px 38px">
    <circle cx="162" cy="38" r="10" fill="#ffd166"/>
    <circle cx="162" cy="38" r="19" fill="none" stroke="#ff6b3d" stroke-width="4" stroke-dasharray="4 7"/>
  </g>
</svg>`;

export function mount(root) {
  const SOURCE = withAdult(BOMB, ADULT.bomb);
  const CATEGORIES = Object.keys(SOURCE);
  const store = gameStore('bomb', { categories: CATEGORIES });
  store.categories = store.categories.filter((name) => SOURCE[name]);
  if (!store.categories.length) store.categories = [...CATEGORIES];

  const losses = new Map();
  let timeoutId = null;
  const stop = () => {
    clearTimeout(timeoutId);
    timeoutId = null;
  };
  const render = (node) => root.replaceChildren(node);
  const nextPrompt = () => drawFrom('bomb', store.categories, SOURCE).item;

  function scoreboard() {
    const rows = [...losses.entries()]
      .map(([id, count]) => [state.players.find((p) => p.id === id), count])
      .filter(([player]) => player)
      .sort((a, b) => b[1] - a[1]);
    if (!rows.length) return null;
    return panel(
      'Explosionen',
      h('div', { class: 'scoreboard' }, rows.map(([player, count]) => h('div', { class: 'score-row' }, h('span', {}, player.name), h('span', {}, `${count}×`)))),
    );
  }

  function setup() {
    stop();
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('bomb', 44)),
            h('p', {}, 'Passenden Begriff nennen, Handy weitergeben – wer es hält, wenn die Bombe hochgeht, verliert.'),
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
          scoreboard(),
        ],
        dock: [button('Bombe scharf machen', { iconName: 'bomb', onClick: arm })],
      }),
    );
  }

  function arm() {
    stop();
    let prompt = nextPrompt();
    const fuse = MIN_FUSE + Math.random() * (MAX_FUSE - MIN_FUSE);
    const started = performance.now();
    const bomb = h('div', { class: 'bomb' });
    bomb.innerHTML = BOMB_SVG;
    const promptEl = h('h2', { class: 'bomb-prompt anim-pop' }, prompt);

    const swap = () => {
      prompt = nextPrompt();
      promptEl.textContent = prompt;
      promptEl.classList.remove('anim-pop');
      void promptEl.offsetWidth;
      promptEl.classList.add('anim-pop');
    };

    render(
      view({
        body: [
          h(
            'div',
            { class: 'bomb-stage is-live' },
            h('p', { class: 'eyebrow' }, 'Kategorie'),
            promptEl,
            bomb,
            h('p', { class: 'muted' }, 'Begriff nennen → weitergeben!'),
          ),
        ],
        dock: [button('Anderer Begriff', { variant: 'ghost', iconName: 'refresh', onClick: swap })],
      }),
    );
    haptic(30);

    let flip = false;
    const loop = () => {
      const elapsed = performance.now() - started;
      if (elapsed >= fuse) {
        explode(prompt);
        return;
      }
      const beat = Math.max(140, 850 - elapsed * 0.022);
      bomb.style.setProperty('--beat', `${Math.round(beat)}ms`);
      flip = !flip;
      if (flip) sfx.tick();
      else sfx.tock();
      timeoutId = setTimeout(loop, Math.min(beat, fuse - elapsed));
    };
    loop();
  }

  function explode(prompt) {
    stop();
    sfx.boom();
    haptic([400, 80, 250]);
    const flash = h('div', { class: 'flash' });
    document.body.append(flash);
    setTimeout(() => flash.remove(), 800);

    const question = 'Wer hatte das Handy in der Hand?';
    const note = h('p', { class: 'muted' }, question);
    let picked = null;

    const choose = (player, chip) => {
      if (picked) {
        const rest = losses.get(picked.id) - 1;
        if (rest > 0) losses.set(picked.id, rest);
        else losses.delete(picked.id);
        picks.querySelector('.is-on')?.classList.remove('is-on');
      }
      sfx.click();
      if (picked?.id === player.id) {
        picked = null;
        note.textContent = question;
        return;
      }
      picked = player;
      losses.set(player.id, (losses.get(player.id) || 0) + 1);
      chip.classList.add('is-on');
      note.textContent = `${player.name} ist ${losses.get(player.id)}× explodiert.`;
    };

    const picks = h(
      'div',
      { class: 'pick-grid' },
      state.players.map((player) => {
        const chip = h('button', { type: 'button', class: 'chip' }, player.name);
        chip.addEventListener('click', () => choose(player, chip));
        return chip;
      }),
    );

    render(
      view({
        className: 'view--center anim-shake',
        body: [
          h('div', { class: 'boom-wrap' }, h('div', { class: 'burst' }), h('h2', { class: 'boom-title' }, 'BOOM!')),
          h('p', { class: 'secret__meta' }, `Kategorie: ${prompt}`),
          state.players.length
            ? [note, picks]
            : [
                h('p', {}, 'Wer das Handy hält, hat verloren!'),
                button('Spieler eintragen', { variant: 'ghost', size: 'sm', iconName: 'users', onClick: openPlayers }),
              ],
        ],
        dock: [
          button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }),
          button('Nochmal', { iconName: 'bomb', onClick: arm }),
        ],
      }),
    );
  }

  setup();
  return stop;
}
