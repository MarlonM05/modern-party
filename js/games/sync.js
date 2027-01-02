import { h, icon, state, save, gameStore, enableNewCategories, view, panel, button, segmented, chips, playersPanel, toast, onPlayersChange } from '../app.js';
import { drawFrom } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { TEAMS, makeTeams } from '../players.js';
import { SYNC } from '../../data/content.js';

const CATEGORIES = Object.keys(SYNC);
const STEP_MS = 800; // Abstand der Countdown-Zahlen

export function mount(root) {
  const store = gameStore('sync', { teams: 2, target: 7, categories: CATEGORIES });
  enableNewCategories(store, CATEGORIES, ['Entweder oder', 'Woran denkst du bei …']);
  // „Zahlen & Farben“ war bis 1.5 eine gemeinsame Kategorie
  store.categories = (store.categories || []).flatMap((name) => (name === 'Zahlen & Farben' ? ['Zahlen', 'Farben'] : name)).filter((name) => SYNC[name]);
  if (!store.categories.length) store.categories = [...CATEGORIES];
  if (![2, 3].includes(store.teams)) store.teams = 2;
  if (![5, 7, 10].includes(store.target)) store.target = 7;

  const game = { members: [], scores: [], turn: 0 };
  let turn = null; // { points, swapped, category, prompt }
  let screen = 'setup';
  let timers = [];
  const render = (node) => root.replaceChildren(node);
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  const teams = () => TEAMS.slice(0, store.teams);
  const need = () => store.teams * 2;

  function formTeams() {
    game.members = state.players.length >= need() ? makeTeams(state.players, store.teams) : teams().map(() => []);
  }

  function scoreboard(active = null, pending = 0) {
    return h(
      'div',
      { class: 'team-scores', style: { 'grid-template-columns': `repeat(${store.teams}, 1fr)` } },
      teams().map((team, i) =>
        h(
          'div',
          { class: `team-score${active === i ? ' is-active' : ''}`, style: { '--c': team.color } },
          h('span', {}, team.name),
          h('strong', {}, String(game.scores[i] ?? 0)),
          active === i && pending ? h('span', { class: 'sync-pending' }, `+${pending} offen`) : null,
        ),
      ),
    );
  }

  function draw() {
    const card = drawFrom('sync', store.categories, SYNC);
    turn.category = card.category;
    turn.prompt = card.item;
  }

  /* ---------- Einstellungen ---------- */

  function setup() {
    clearTimers();
    screen = 'setup';
    formTeams();
    const ready = game.members[0]?.length > 0;
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('rings', 44)),
            h('p', {}, 'Alle im Team rufen gleichzeitig ein Wort. Stimmt es überein, gibt es Punkte. Weiterraten ist riskant!'),
          ),
          playersPanel(need()),
          panel(
            'Teams',
            segmented({
              options: [
                { value: 2, label: '2 Teams' },
                { value: 3, label: '3 Teams' },
              ],
              value: store.teams,
              onChange: (value) => {
                store.teams = value;
                save();
                setup();
              },
            }),
            h(
              'div',
              { class: 'team-columns', style: { 'grid-template-columns': `repeat(${store.teams}, 1fr)`, 'margin-top': '12px' } },
              teams().map((team, i) =>
                h(
                  'div',
                  { class: 'team-column', style: { '--c': team.color } },
                  h('strong', {}, team.name),
                  ready ? game.members[i].map((p) => h('span', {}, p.name)) : h('span', { class: 'muted' }, 'Freie Aufteilung'),
                ),
              ),
            ),
            ready
              ? button('Teams neu mischen', { variant: 'ghost', size: 'sm', iconName: 'shuffle', onClick: setup })
              : h('p', { class: 'muted small' }, `Ab ${need()} eingetragenen Spielern werden die Teams automatisch gebildet.`),
          ),
          panel(
            'Ziel',
            segmented({
              options: [
                { value: 5, label: '5 Punkte' },
                { value: 7, label: '7 Punkte' },
                { value: 10, label: '10 Punkte' },
              ],
              value: store.target,
              onChange: (value) => {
                store.target = value;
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
        ],
        dock: [button('Spiel starten', { iconName: 'rings', onClick: start })],
      }),
    );
  }

  function start() {
    if (state.players.length < need()) {
      sfx.error();
      toast(`Mindestens ${need()} Spieler nötig.`);
      return;
    }
    if (!game.members[0]?.length) formTeams();
    game.scores = teams().map(() => 0);
    game.turn = 0;
    turnIntro();
  }

  /* ---------- Ein Zug ---------- */

  function turnIntro() {
    clearTimers();
    screen = 'play';
    turn = { points: 0, swapped: false, category: '', prompt: '' };
    const team = teams()[game.turn];
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, 'Als Nächstes dran'),
          h('h2', { class: 'big-name anim-pop', style: { '--accent': team.color } }, team.name),
          h('div', { class: 'pick-grid' }, game.members[game.turn].map((p) => h('span', { class: 'name-chip', style: { '--c': team.color } }, p.name))),
          scoreboard(game.turn),
          h('p', { class: 'muted small' }, `Ziel: ${store.target} Punkte`),
        ],
        dock: [button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }), button('Zug starten', { iconName: 'play', onClick: showCard })],
      }),
    );
  }

  function showCard() {
    clearTimers();
    if (!turn.prompt) draw();
    const team = teams()[game.turn];
    render(
      view({
        className: 'view--center',
        body: [
          scoreboard(game.turn, turn.points),
          h('p', { class: 'eyebrow' }, turn.category),
          h('div', { class: 'question-card anim-pop' }, h('strong', {}, turn.prompt)),
          h('p', { class: 'muted' }, `${team.name}: Überlegt still, ohne Absprache. Gleich wird gezählt.`),
        ],
        dock: [
          button('Andere Karte', {
            variant: 'ghost',
            iconName: 'refresh',
            disabled: turn.swapped,
            onClick: () => {
              turn.swapped = true;
              draw();
              showCard();
            },
          }),
          button('Bereit: 3, 2, 1', { iconName: 'play', onClick: countdown }),
        ],
      }),
    );
  }

  function countdown() {
    clearTimers();
    const team = teams()[game.turn];
    const big = h('div', { class: 'sync-count', style: { '--accent': team.color } }, '3');
    const same = button('Alle gleich', { iconName: 'check', disabled: true, onClick: success });
    const diff = button('Nicht gleich', { variant: 'danger', iconName: 'close', disabled: true, onClick: fail });
    render(
      view({
        className: 'view--center',
        body: [h('p', { class: 'eyebrow' }, turn.category), h('div', { class: 'question-card' }, h('strong', {}, turn.prompt)), big, h('p', { class: 'muted' }, 'Bei JETZT ruft jede Person ihr Wort.')],
        dock: [diff, same],
      }),
    );
    sfx.tick();
    haptic(10);
    ['2', '1'].forEach((n, i) =>
      later(() => {
        big.textContent = n;
        big.classList.remove('is-now');
        sfx.tick();
        haptic(10);
      }, STEP_MS * (i + 1)),
    );
    later(() => {
      big.textContent = 'JETZT!';
      big.classList.add('is-now');
      sfx.pop();
      haptic(40);
    }, STEP_MS * 3);
    later(() => {
      same.disabled = false;
      diff.disabled = false;
    }, STEP_MS * 3 + 700);
  }

  function success() {
    clearTimers();
    turn.points += 1;
    const total = game.scores[game.turn] + turn.points;
    const win = total >= store.target;
    sfx.reveal();
    haptic(30);
    const team = teams()[game.turn];
    render(
      view({
        className: 'view--center',
        body: [
          scoreboard(game.turn, turn.points),
          h('h2', { class: 'stage-title anim-pop', style: { color: team.color } }, 'Gleichklang!'),
          h('p', {}, win ? `Damit habt ihr ${total} Punkte und das Ziel erreicht.` : `Ungesicherte Punkte: ${turn.points}`),
          win ? null : h('p', { class: 'muted small' }, 'Sichern oder weiterraten? Bei einer Abweichung sind alle offenen Punkte weg.'),
        ],
        dock: win
          ? [button('Sichern und gewinnen', { iconName: 'crown', onClick: bank })]
          : [
              button('Weiterraten', { variant: 'ghost', iconName: 'shuffle', onClick: () => {
                draw();
                showCard();
              } }),
              button(`Sichern (+${turn.points})`, { iconName: 'lock', onClick: bank }),
            ],
      }),
    );
  }

  function bank() {
    game.scores[game.turn] += turn.points;
    if (game.scores[game.turn] >= store.target) return winner(game.turn);
    sfx.click();
    next();
  }

  function fail() {
    clearTimers();
    sfx.error();
    haptic([60, 40, 60]);
    const lost = turn.points;
    render(
      view({
        className: 'view--center anim-shake',
        body: [
          scoreboard(game.turn),
          h('h2', { class: 'stage-title' }, 'Daneben!'),
          h('p', {}, lost ? `${lost} ungesicherte ${lost === 1 ? 'Punkt ist' : 'Punkte sind'} weg.` : 'Diesmal gibt es keine Punkte.'),
        ],
        dock: [button('Nächstes Team', { iconName: 'play', onClick: next })],
      }),
    );
  }

  function next() {
    game.turn = (game.turn + 1) % store.teams;
    turnIntro();
  }

  function winner(index) {
    clearTimers();
    const team = teams()[index];
    sfx.win();
    haptic([80, 60, 80, 60, 160]);
    render(
      view({
        className: 'view--center',
        body: [
          h('div', { class: 'hero__icon glow-pulse' }, icon('crown', 56)),
          h('p', { class: 'eyebrow' }, 'Gewonnen hat'),
          h('h2', { class: 'big-name anim-pop', style: { '--accent': team.color } }, team.name),
          h('div', { class: 'pick-grid' }, game.members[index].map((p) => h('span', { class: 'name-chip', style: { '--c': team.color } }, p.name))),
          scoreboard(index),
        ],
        dock: [button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }), button('Neue Partie', { iconName: 'rings', onClick: start })],
      }),
    );
  }

  const offPlayers = onPlayersChange(() => {
    if (screen === 'setup') setup();
  });

  setup();
  return () => {
    offPlayers();
    clearTimers();
  };
}
