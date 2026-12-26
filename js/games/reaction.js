import { h, icon, state, save, gameStore, view, panel, button, segmented, playersPanel, toast, onPlayersChange } from '../app.js';
import { shuffle } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { colorFor } from '../players.js';

const MIN_WAIT = 1500; // Wartezeit bis „JETZT!“, zufällig dazwischen
const MAX_WAIT = 5000;
const GO_TIMEOUT = 3000; // niemand tippt: Runde ungültig
const LOCK_MS = 700; // kurze Sperre nach einer Runde gegen Fehltipper

const DEFAULTS = { mode: 'tournament', bestOf: 3, record: null };

const QUICK_SIDES = [
  { name: 'Blau', color: '#22E4FF' }, // unten
  { name: 'Pink', color: '#FF4FD8' }, // oben
];

const roundLabel = (count) => (count <= 2 ? 'Finale' : count <= 4 ? 'Halbfinale' : count <= 8 ? 'Viertelfinale' : 'Turnier');

const nameChip = (side) => h('span', { class: 'name-chip', style: { '--c': side.color } }, side.name);

export function mount(root) {
  const store = gameStore('reaction', DEFAULTS);
  if (![1, 3, 5].includes(store.bestOf)) store.bestOf = DEFAULTS.bestOf;
  if (!['tournament', 'quick'].includes(store.mode)) store.mode = DEFAULTS.mode;

  let screen = 'setup';
  let stopMatch = () => {};
  const render = (node) => root.replaceChildren(node);

  const leave = () => {
    stopMatch();
    stopMatch = () => {};
  };

  /* ---------- Einstellungen ---------- */

  function setup() {
    leave();
    screen = 'setup';
    render(
      view({
        body: [
          h(
            'div',
            { class: 'hero' },
            h('div', { class: 'hero__icon glow-pulse' }, icon('bolt', 44)),
            h('p', {}, 'Handy flach zwischen zwei Spieler legen. Wird das Feld grün: als Erster tippen. Wer zu früh tippt, verliert die Runde.'),
          ),
          panel(
            'Modus',
            segmented({
              options: [
                { value: 'tournament', label: 'Turnier', icon: 'crown' },
                { value: 'quick', label: 'Schnelles Duell', icon: 'play' },
              ],
              value: store.mode,
              onChange: (mode) => {
                store.mode = mode;
                save();
                setup();
              },
            }),
            h('p', { class: 'muted small' }, store.mode === 'tournament' ? 'K.O.-System mit deiner Spielerliste. Bei ungerader Zahl gibt es ein Freilos.' : 'Zwei Seiten, ohne Namen – ideal für ein schnelles Duell zwischendurch.'),
          ),
          store.mode === 'tournament' ? playersPanel(2) : null,
          panel(
            'Runden pro Duell',
            segmented({
              options: [
                { value: 1, label: 'Eine' },
                { value: 3, label: 'Best of 3' },
                { value: 5, label: 'Best of 5' },
              ],
              value: store.bestOf,
              onChange: (bestOf) => {
                store.bestOf = bestOf;
                save();
              },
            }),
          ),
          store.record
            ? panel('Rekord', h('div', { class: 'score-row' }, h('span', {}, store.record.name), h('span', {}, `${store.record.ms} ms`)))
            : null,
        ],
        dock: [button(store.mode === 'tournament' ? 'Turnier starten' : 'Duell starten', { iconName: 'bolt', onClick: start })],
      }),
    );
  }

  function start() {
    if (store.mode === 'quick') return quick();
    if (state.players.length < 2) {
      sfx.error();
      toast('Mindestens 2 Spieler nötig.');
      return;
    }
    tournament();
  }

  /* ---------- Schnelles Duell ---------- */

  function quick() {
    screen = 'play';
    const [bottom, top] = QUICK_SIDES;
    stopMatch = playMatch({
      bottom,
      top,
      bestOf: store.bestOf,
      finishLabel: 'Neues Duell',
      onFinish: quick,
    });
  }

  /* ---------- Turnier ---------- */

  function tournament() {
    const roster = state.players.map((p, i) => ({ id: p.id, name: p.name, color: colorFor(i) }));
    const stats = { fastest: null, brokeRecord: false };
    const byes = new Set();

    const onRound = (ms, side) => {
      if (!stats.fastest || ms < stats.fastest.ms) stats.fastest = { ms, name: side.name };
      if (!store.record || ms < store.record.ms) {
        store.record = { ms, name: side.name };
        stats.brokeRecord = true;
        save();
      }
    };

    const nextRound = (entrants) => {
      if (entrants.length === 1) return champion(entrants[0], stats);
      const label = roundLabel(entrants.length);
      let pool = shuffle(entrants);
      let bye = null;
      if (pool.length % 2) {
        const candidates = pool.filter((p) => !byes.has(p.id));
        bye = (candidates.length ? candidates : pool)[0];
        byes.add(bye.id);
        pool = pool.filter((p) => p !== bye);
      }
      const duels = [];
      for (let i = 0; i < pool.length; i += 2) duels.push([pool[i], pool[i + 1]]);
      const winners = bye ? [bye] : [];

      const playDuel = (index) => {
        if (index >= duels.length) return nextRound(winners);
        const [bottom, top] = duels[index];
        bracket({
          label,
          index,
          total: duels.length,
          bottom,
          top,
          bye,
          winners,
          onStart: () => {
            screen = 'play';
            stopMatch = playMatch({
              bottom,
              top,
              bestOf: store.bestOf,
              finishLabel: 'Weiter',
              onRound,
              onFinish: (winner) => {
                winners.push(winner);
                playDuel(index + 1);
              },
            });
          },
        });
      };
      playDuel(0);
    };

    nextRound(roster);
  }

  function bracket({ label, index, total, bottom, top, bye, winners, onStart }) {
    leave();
    screen = 'bracket';
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, label),
          h('h2', { class: 'secret__question' }, total > 1 ? `Duell ${index + 1} von ${total}` : label === 'Finale' ? 'Das letzte Duell' : 'Nächstes Duell'),
          h('div', { class: 'duel-vs' }, nameChip(top), h('span', { class: 'duel-vs__x' }, 'VS'), nameChip(bottom)),
          h('p', { class: 'muted' }, `${bottom.name} sitzt unten, ${top.name} oben. Handy flach dazwischen legen.`),
          bye && index === 0 ? h('p', { class: 'muted small' }, `Freilos: ${bye.name} ist automatisch weiter.`) : null,
          winners.length ? h('p', { class: 'muted small' }, `Schon weiter: ${winners.map((p) => p.name).join(', ')}`) : null,
        ],
        dock: [button('Beenden', { variant: 'ghost', iconName: 'close', onClick: setup }), button('Duell starten', { iconName: 'bolt', onClick: onStart })],
      }),
    );
  }

  function champion(winner, stats) {
    leave();
    screen = 'result';
    sfx.win();
    haptic([80, 60, 80, 60, 160]);
    render(
      view({
        className: 'view--center',
        body: [
          h('div', { class: 'hero__icon glow-pulse' }, icon('crown', 56)),
          h('p', { class: 'eyebrow' }, 'Turniersieger'),
          h('h2', { class: 'stage-title anim-pop', style: { color: winner.color } }, winner.name),
          stats.fastest ? h('p', { class: 'muted' }, `Schnellster Finger: ${stats.fastest.name} · ${stats.fastest.ms} ms`) : null,
          stats.brokeRecord ? h('p', { class: 'eyebrow' }, 'Neuer Rekord!') : null,
        ],
        dock: [button('Optionen', { variant: 'ghost', iconName: 'settings', onClick: setup }), button('Neues Turnier', { iconName: 'bolt', onClick: start })],
      }),
    );
  }

  /* ---------- Das Duell selbst ---------- */

  function playMatch({ bottom, top, bestOf, finishLabel, onRound, onFinish }) {
    leave();
    const sides = [bottom, top]; // 0 = unten, 1 = oben (um 180° gedreht)
    const need = Math.ceil(bestOf / 2);
    const wins = [0, 0];
    let phase = 'idle'; // idle | wait | go | result | over
    let timer = null;
    let goAt = 0;

    const pads = sides.map((side, i) => {
      const pips = h('div', { class: 'duel-pips', 'aria-hidden': 'true' }, Array.from({ length: need }, () => h('span', { class: 'duel-pip' })));
      const big = h('div', { class: 'duel-pad__big' });
      const msg = h('div', { class: 'duel-pad__msg' });
      const el = h(
        'div',
        { class: `duel-pad duel-pad--${i === 0 ? 'bottom' : 'top'}`, style: { '--c': side.color }, role: 'button', 'aria-label': `${side.name}: hier tippen` },
        h('div', { class: 'duel-pad__inner' }, h('strong', { class: 'duel-pad__name' }, side.name), pips, big, msg),
      );
      el.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        tap(i, event);
      });
      el.addEventListener('contextmenu', (event) => event.preventDefault());
      return { el, pips, big, msg };
    });

    const action = h('button', { type: 'button', class: 'btn btn--primary btn--sm duel-bar__btn' }, icon('bolt', 18), h('span', {}));
    const label = action.querySelector('span');
    action.addEventListener('click', () => {
      sfx.click();
      if (phase === 'over') onFinish?.(sides[wins[0] >= need ? 0 : 1]);
      else if (phase === 'idle' || phase === 'result') startRound();
    });
    const round = h('span', { class: 'duel-bar__info' });
    const bar = h('div', { class: 'duel-bar' }, round, action);
    const arena = h('div', { class: 'duel', 'data-phase': 'idle' }, pads[1].el, bar, pads[0].el);

    let played = 0;
    const setPhase = (next) => {
      phase = next;
      arena.dataset.phase = next;
      action.hidden = next === 'wait' || next === 'go';
    };
    const say = (i, bigText, msgText) => {
      pads[i].big.textContent = bigText;
      pads[i].msg.textContent = msgText;
    };
    const resetPads = () => {
      pads.forEach((pad, i) => {
        pad.el.classList.remove('is-win', 'is-lose');
        pad.pips.childNodes.forEach((pip, k) => pip.classList.toggle('is-on', k < wins[i]));
      });
    };
    const lockButton = () => {
      action.disabled = true;
      setTimeout(() => {
        action.disabled = false;
      }, LOCK_MS);
    };

    function idle() {
      setPhase('idle');
      resetPads();
      pads.forEach((_, i) => say(i, '', 'Finger bereit halten'));
      round.textContent = bestOf > 1 ? `Best of ${bestOf}` : 'Ein Duell';
      label.textContent = 'Los';
    }

    function startRound() {
      clearTimeout(timer);
      setPhase('wait');
      resetPads();
      pads.forEach((_, i) => say(i, '…', 'Noch nicht tippen!'));
      timer = setTimeout(go, MIN_WAIT + Math.random() * (MAX_WAIT - MIN_WAIT));
    }

    function go() {
      setPhase('go');
      goAt = 0;
      pads.forEach((_, i) => say(i, 'JETZT!', ''));
      requestAnimationFrame(() => {
        goAt = performance.now();
      });
      sfx.pop();
      haptic(20);
      timer = setTimeout(timeout, GO_TIMEOUT);
    }

    function timeout() {
      setPhase('result');
      pads.forEach((_, i) => say(i, 'Zu lahm', 'Niemand hat getippt'));
      sfx.error();
      round.textContent = 'Runde wird wiederholt';
      label.textContent = 'Nochmal';
      lockButton();
    }

    function tap(i, event) {
      if (phase === 'wait') return falseStart(i);
      if (phase !== 'go') return;
      const stamp = event.timeStamp > 1e11 ? performance.now() : event.timeStamp;
      const ms = Math.max(1, Math.round(stamp - (goAt || stamp)));
      clearTimeout(timer);
      endRound(i, { ms });
    }

    function falseStart(i) {
      clearTimeout(timer);
      sfx.error();
      haptic([60, 40, 60]);
      endRound(1 - i, { early: i });
    }

    function endRound(winner, { ms, early } = {}) {
      const loser = 1 - winner;
      played += 1;
      wins[winner] += 1;
      setPhase('result');
      resetPads();
      pads[winner].el.classList.add('is-win');
      pads[loser].el.classList.add('is-lose');
      if (early == null) {
        say(winner, 'Gewonnen', `${ms} ms`);
        say(loser, 'Zu langsam', '');
        onRound?.(ms, sides[winner]);
        sfx.reveal();
        haptic(30);
      } else {
        say(winner, 'Punkt!', `${sides[loser].name} war zu früh`);
        say(loser, 'Falschstart!', 'Zu früh getippt');
      }
      round.textContent = `Runde ${played}`;
      if (wins[winner] >= need) return finishMatch(winner);
      label.textContent = 'Nächste Runde';
      lockButton();
    }

    function finishMatch(winner) {
      const loser = 1 - winner;
      setPhase('over');
      say(winner, 'SIEG', `${wins[winner]} : ${wins[loser]}`);
      say(loser, 'Verloren', `${wins[loser]} : ${wins[winner]}`);
      sfx.win();
      haptic([60, 40, 60, 40, 140]);
      label.textContent = finishLabel;
      lockButton();
    }

    idle();
    render(
      view({
        className: 'view--duel',
        body: [arena],
        dock: [button('Beenden', { variant: 'ghost', iconName: 'close', onClick: setup })],
      }),
    );
    return () => clearTimeout(timer);
  }

  const offPlayers = onPlayersChange(() => {
    if (screen === 'setup') setup();
  });

  setup();
  return () => {
    offPlayers();
    leave();
  };
}
