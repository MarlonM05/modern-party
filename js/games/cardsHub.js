import { h, icon, state, save, gameStore, view, panel, button, segmented, chips, playersPanel, isAdult, onPlayersChange } from '../app.js';
import { draw, drawFrom } from '../deck.js';
import { sfx, haptic } from '../sound.js';
import { scoreRows } from '../scores.js';
import { CARDS, ADULT, flipFact } from '../../data/content.js';

const MODES = [
  { id: 'wouldRather', type: 'wouldRather', title: 'Wer würde eher …?', tagline: 'Auf drei zeigen alle auf eine Person.', icon: 'users', color: '#22E4FF', items: CARDS.wouldRather },
  { id: 'neverHaveISoft', type: 'neverHaveI', title: 'Ich hab noch nie …', tagline: 'Wer hat es doch schon getan?', icon: 'flame', color: '#FF8A4C', items: CARDS.neverHaveI },
  { id: 'fakeOrFact', type: 'fakeOrFact', title: 'Fake or Fakt', tagline: 'Das Quiz: Wer durchschaut die meisten Fakes?', icon: 'question', color: '#38BDF8', cats: CARDS.fakeOrFact, items: Object.values(CARDS.fakeOrFact).flat() },
  { id: 'hotTakes', type: 'hotTakes', title: 'Steile These', tagline: 'Stimmt oder Quatsch? Jetzt wird diskutiert.', icon: 'bolt', color: '#FF4FD8', items: CARDS.hotTakes },
  { id: 'wouldYouRather', type: 'wouldYouRather', title: 'Würdest du eher …?', tagline: 'Zwei Optionen, eine Entscheidung.', icon: 'shuffle', color: '#A78BFA', items: CARDS.wouldYouRather },
  { id: 'tenOutOf10', type: 'tenOutOf10', title: '10/10 – aber …', tagline: 'Perfekt bis auf einen Haken. Wie viele Punkte bleiben?', icon: 'crown', color: '#FFC53D', items: CARDS.tenOutOf10 },
  { id: 'questions', type: 'questions', title: `${Object.values(CARDS.questions).flat().length} Fragen`, tagline: 'Reden oder raten: Wer kennt wen am besten?', icon: 'chat', color: '#34D399', cats: CARDS.questions, items: Object.values(CARDS.questions).flat() },
];

const ADULT_MODES = [
  { id: 'neverHaveI', type: 'neverHaveI', title: 'Ich hab noch nie … 18+', tagline: 'Wer es schon mal getan hat, trinkt oder steht auf.', icon: 'flame', items: ADULT.cards.neverHaveI },
  { id: 'wouldRatherAdult', type: 'wouldRather', title: 'Wer würde eher … 18+', tagline: 'Die frechere Version – auf drei zeigen.', icon: 'users', items: ADULT.cards.wouldRather },
  { id: 'wouldYouRatherAdult', type: 'wouldYouRather', title: 'Würdest du eher … 18+', tagline: 'Spicy Entscheidungen ohne Ausweg.', icon: 'shuffle', items: ADULT.cards.wouldYouRather },
  { id: 'questionsAdult', type: 'questions', title: 'Spicy Fragen', tagline: 'Flirten, Dates und wilde Nächte.', icon: 'chat', items: ADULT.cards.questions },
].map((mode) => ({ ...mode, adult: true }));

/* Gemischte Stapel ziehen reihum zufällig aus mehreren Modi */
const MIX = { id: 'mix', title: 'Alles gemischt', tagline: 'Jede Karte ein anderer Modus.', icon: 'cards', color: '#34D399', modes: MODES };
const ADULT_MIX = { id: 'mixAdult', title: 'Alles gemischt 18+', tagline: 'Jede Karte ein anderer 18+ Modus.', icon: 'cards', adult: true, modes: ADULT_MODES };

const MODE_BY_ID = Object.fromEntries([...MODES, ...ADULT_MODES].map((mode) => [mode.id, mode]));
const STEP_MS = 700; // Abstand der Countdown-Zahlen
const LOG_LIMIT = 300;
const SWIPE_PX = 70;

const sum = (list) => list.reduce((total, n) => total + n, 0);
const average = (votes) => sum(votes) / votes.length;
const comma = (n) => n.toFixed(1).replace('.', ',');
const neverText = (item) => item.replace(/^Ich hab noch nie /, '');

/* Wurde auf dieser Karte etwas eingetragen? */
function hasResult({ r }) {
  return Boolean(r.picked?.length || r.votes?.length || (r.open && Object.keys(r.guess || {}).length));
}

export function mount(root) {
  const store = gameStore('cards', { mode: null });
  store.cats = store.cats || {}; // gewählte Kategorien je Modus
  if (![10, 20, 0].includes(store.quizLength)) store.quizLength = 10; // 0 = endlos
  if (!['talk', 'know'].includes(store.questionStyle)) store.questionStyle = 'talk';
  // Jede gespielte Karte: { mode, item, target, r }. Die Auswertung wird immer daraus berechnet.
  store.log = (store.log || []).filter((entry) => MODE_BY_ID[entry.mode] && entry.item);
  let deckMode = null;
  let limit = 0; // Länge der Quizrunde, 0 = endlos
  let first = 0; // ab hier beginnt der aktuelle Stapel im Verlauf
  let pos = -1;
  let refresh = () => {};
  let timers = [];

  const render = (node) => root.replaceChildren(node);
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const players = () => state.players;
  const group = () => players().length >= 2;
  const nameOf = (id) => players().find((p) => p.id === id)?.name;

  /* ---------- Übersicht ---------- */

  function modeButton(mode) {
    const count = mode.modes ? sum(mode.modes.map((m) => m.items.length)) : mode.items.length;
    return h(
      'button',
      {
        type: 'button',
        class: `mode-card${store.mode === mode.id ? ' is-last' : ''}${mode.modes ? ' mode-card--mix' : ''}${mode.adult ? ' mode-card--adult' : ''}`,
        style: mode.color ? { '--accent': mode.color } : null,
        onclick: () => {
          sfx.click();
          haptic(8);
          store.mode = mode.id;
          if (mode.cats) setup(mode);
          else startDeck(mode);
        },
      },
      h('span', { class: 'mode-card__icon' }, icon(mode.icon, 24)),
      h('span', { class: 'mode-card__text' }, h('strong', {}, mode.title), h('span', {}, mode.tagline)),
      h('span', { class: 'badge' }, String(count)),
    );
  }

  function hub() {
    clearTimers();
    refresh = hub;
    const played = store.log.filter(hasResult).length;
    render(
      view({
        body: [
          played
            ? h(
                'div',
                { class: 'panel cards-status' },
                h('div', {}, h('strong', {}, 'Eure Runde läuft'), h('span', { class: 'muted small' }, `${played} ${played === 1 ? 'Karte' : 'Karten'} gewertet`)),
                button('Auswertung', { size: 'sm', iconName: 'crown', onClick: summary }),
              )
            : h(
                'p',
                { class: 'muted hub-intro' },
                group() ? 'Wähle einen Modus. Am Ende gibt es eine Auswertung für eure Runde.' : 'Wähle einen Modus. Mit eingetragenen Spielern gibt es Punkte und eine Auswertung.',
              ),
          h('div', { class: 'mode-list' }, [MIX, ...MODES].map(modeButton)),
          isAdult() ? [h('h2', { class: 'section-title section-title--adult' }, '18+ Karten'), h('div', { class: 'mode-list' }, [ADULT_MIX, ...ADULT_MODES].map(modeButton))] : null,
        ],
      }),
    );
  }

  /* ---------- Einstellungen für Quiz und Fragen ---------- */

  function categoriesOf(mode) {
    const all = Object.keys(mode.cats);
    const chosen = (store.cats[mode.id] || all).filter((name) => all.includes(name));
    return chosen.length ? chosen : all;
  }

  function setup(mode) {
    clearTimers();
    refresh = () => setup(mode);
    const quiz = mode.type === 'fakeOrFact';
    const set = (key) => (value) => {
      store[key] = value;
      save();
      setup(mode);
    };
    const style = quiz
      ? panel(
          'Länge der Runde',
          segmented({ options: [{ value: 10, label: '10 Fragen' }, { value: 20, label: '20 Fragen' }, { value: 0, label: 'Endlos' }], value: store.quizLength, onChange: set('quizLength') }),
        )
      : panel(
          'Spielart',
          segmented({ options: [{ value: 'talk', label: 'Einfach reden' }, { value: 'know', label: 'Wer kennt wen?' }], value: store.questionStyle, onChange: set('questionStyle') }),
          h(
            'p',
            { class: 'muted small cards-note' },
            store.questionStyle === 'talk'
              ? 'Die Karte sucht jemanden aus, der antwortet.'
              : `Alle raten zuerst, was die Person antwortet. Wer richtig liegt, bekommt einen Punkt.${group() ? '' : ' Dafür braucht ihr mindestens zwei eingetragene Spieler.'}`,
          ),
        );
    const el = view({
      body: [
        h('div', { class: 'hero' }, h('div', { class: 'hero__icon glow-pulse' }, icon(mode.icon, 44)), h('h2', { class: 'stage-title' }, mode.title), h('p', {}, mode.tagline)),
        playersPanel(2),
        style,
        panel(
          'Kategorien',
          chips({
            options: Object.keys(mode.cats),
            selected: categoriesOf(mode),
            onChange: (list) => {
              store.cats[mode.id] = list;
              save();
            },
          }),
        ),
      ],
      dock: [button('Modi', { variant: 'ghost', iconName: 'cards', onClick: hub }), button('Los geht’s', { iconName: 'play', onClick: () => startDeck(mode, quiz ? store.quizLength : 0) })],
    });
    el.style.setProperty('--accent', mode.color);
    render(el);
  }

  /* ---------- Stapel ---------- */

  function startDeck(mode, length = 0) {
    deckMode = mode;
    limit = length;
    first = store.log.length;
    pos = first - 1;
    forward();
  }

  function newTarget(not = null) {
    const list = players();
    if (list.length < 2) return null;
    const key = `cards:players:${list.map((p) => p.id).join('|')}`;
    let target = draw(key, list);
    for (let i = 0; target.id === not && i < list.length; i += 1) target = draw(key, list);
    return target.id;
  }

  function forward() {
    if (pos < store.log.length - 1) pos += 1;
    else if (limit && store.log.length - first >= limit) {
      roundResult();
      return;
    } else {
      const mode = deckMode.modes ? MODE_BY_ID[draw(`cards:${deckMode.id}`, deckMode.modes.map((m) => m.id))] : deckMode;
      const card = mode.cats ? drawFrom(`cards:${mode.id}`, categoriesOf(mode), mode.cats) : { item: draw(`cards:${mode.id}`, mode.items) };
      const entry = { mode: mode.id, ...card, r: {} };
      if (mode.type === 'fakeOrFact') entry.item = flipFact(card.item);
      if (mode.type === 'questions') {
        entry.target = newTarget();
        entry.know = Boolean(entry.target) && store.questionStyle === 'know';
      }
      store.log.push(entry);
      if (store.log.length > LOG_LIMIT) {
        store.log.shift();
        first = Math.max(0, first - 1);
      }
      pos = store.log.length - 1;
    }
    save();
    showCard();
  }

  /* Nicht gewertete Karte gegen eine neue tauschen; in einer Quizrunde zählt sie damit nicht mit */
  function skip() {
    if (pos === store.log.length - 1 && !hasResult(store.log[pos])) {
      store.log.splice(pos, 1);
      pos -= 1;
    }
    forward();
  }

  function back() {
    if (pos <= first) return;
    pos -= 1;
    showCard('back');
  }

  function leave() {
    clearTimers();
    if (store.log.slice(first).some(hasResult)) summary();
    else hub();
  }

  function showCard(direction = 'next') {
    clearTimers();
    refresh = () => showCard('none');
    const entry = store.log[pos];
    const mode = MODE_BY_ID[entry.mode];
    const ui = FACES[mode.type](entry, mode);
    const motion = { next: ' card-in', back: ' card-in card-in--back', none: '' }[direction];
    const card = h('div', { class: `play-card${ui.short ? ' play-card--short' : ''}${motion}${mode.adult ? ' play-card--adult' : ''}` }, h('span', { class: 'play-card__lead' }, ui.lead), ui.body);
    swipe(card);
    const prev = h('button', { type: 'button', class: 'icon-btn dock__back', 'aria-label': 'Vorherige Karte', disabled: pos <= first }, icon('back', 22));
    prev.addEventListener('click', () => {
      sfx.click();
      back();
    });
    const el = view({
      className: `view--center${mode.adult ? ' view--adult' : ''}`,
      body: [
        h('p', { class: 'eyebrow' }, limit ? `${entry.category} · Frage ${pos - first + 1} von ${limit}` : `${deckMode.modes ? mode.title : entry.category || mode.title} · Karte ${pos - first + 1}`),
        limit ? h('div', { class: 'quiz-progress', style: { '--done': `${((pos - first + (entry.r.open ? 1 : 0)) / limit) * 100}%` } }) : null,
        card,
        ui.hint ? h('p', { class: 'muted small' }, ui.hint) : null,
        ui.below,
      ],
      dock: [prev, button('Ende', { variant: 'ghost', onClick: leave }), ui.action || button(limit && pos - first + 1 >= limit ? 'Zum Ergebnis' : 'Weiter', { iconName: 'play', onClick: forward })],
    });
    if (!mode.adult) el.style.setProperty('--accent', mode.color);
    // Beim Antippen auf derselben Karte bleibt die Scrollposition stehen
    const top = direction === 'none' ? root.querySelector('.view__body')?.scrollTop : 0;
    render(el);
    if (top) el.querySelector('.view__body').scrollTop = top;
  }

  const skipButton = () => button('Überspringen', { variant: 'ghost', size: 'sm', onClick: skip });
  const update = () => {
    save();
    showCard('none');
  };

  /* Nach links wischen: weiter, nach rechts: zurück */
  function swipe(card) {
    let start = null;
    let moved = false;
    card.addEventListener('pointerdown', (event) => {
      start = { x: event.clientX, y: event.clientY };
      moved = false;
    });
    card.addEventListener('pointermove', (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      if (!moved && (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(event.clientY - start.y))) return;
      if (!moved) {
        moved = true;
        card.setPointerCapture?.(event.pointerId);
        card.classList.remove('card-in');
      }
      card.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`;
    });
    const release = (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      start = null;
      if (!moved) return;
      if (event.type === 'pointerup' && dx < -SWIPE_PX) {
        if (limit && !store.log[pos].r.open) skip();
        else forward();
      }
      else if (event.type === 'pointerup' && dx > SWIPE_PX && pos > first) back();
      else card.style.transform = '';
    };
    card.addEventListener('pointerup', release);
    card.addEventListener('pointercancel', release);
    card.addEventListener(
      'click',
      (event) => {
        if (!moved) return;
        event.preventDefault();
        event.stopPropagation();
        moved = false;
      },
      true,
    );
  }

  /* ---------- Bausteine für die Karten ---------- */

  const cardText = (text) => h('strong', { class: 'play-card__text' }, text);

  function namePicker(entry, people = players()) {
    const picked = (entry.r.picked || []).filter(nameOf);
    return h(
      'div',
      { class: 'pick-grid' },
      people.map((player) => {
        const on = picked.includes(player.id);
        return h(
          'button',
          {
            type: 'button',
            class: `chip${on ? ' is-on' : ''}`,
            'aria-pressed': String(on),
            onclick: () => {
              entry.r.picked = on ? picked.filter((id) => id !== player.id) : [...picked, player.id];
              sfx.pop();
              haptic(10);
              update();
            },
          },
          player.name,
        );
      }),
    );
  }

  function undoButton(entry) {
    if (!entry.r.votes?.length) return null;
    return button('Letzte Stimme zurück', {
      variant: 'ghost',
      size: 'sm',
      iconName: 'refresh',
      onClick: () => {
        entry.r.votes.pop();
        update();
      },
    });
  }

  function vote(entry, value) {
    entry.r.votes = [...(entry.r.votes || []), value];
    sfx.pop();
    haptic(10);
    update();
  }

  /* Zwei Antworten mit Stimmenzähler und Balken */
  function duelVotes(entry, options, or = null) {
    const votes = entry.r.votes || [];
    const counts = [0, 1].map((i) => votes.filter((v) => v === i).length);
    const option = (text, i) => {
      const share = votes.length ? Math.round((counts[i] / votes.length) * 100) : 0;
      return h(
        'button',
        { type: 'button', class: `vote vote--${i ? 'b' : 'a'}`, style: { '--share': `${share}%` }, onclick: () => vote(entry, i) },
        h('span', { class: 'vote__text' }, text),
        h('span', { class: 'vote__count' }, votes.length ? `${share} %` : '0'),
      );
    };
    return h('div', { class: 'votes' }, option(options[0], 0), or ? h('span', { class: 'votes__or' }, or) : null, option(options[1], 1));
  }

  function duelResult(entry) {
    const votes = entry.r.votes || [];
    if (votes.length < 2) return 'Tippt nacheinander auf eure Wahl.';
    const ones = sum(votes);
    const count = `${votes.length} Stimmen`;
    if (!ones || ones === votes.length) return `${count}: Ihr seid euch völlig einig!`;
    if (ones * 2 === votes.length) return `${count}: Genau geteilt. Diskutiert es aus!`;
    return `${count}: Die Minderheit muss sich erklären.`;
  }

  /* ---------- Die Modi ---------- */

  const FACES = {
    wouldRather(entry) {
      const face = { lead: 'Wer würde eher …', body: cardText(`${entry.item}?`) };
      if (entry.r.shown) {
        face.hint = group() ? 'Wer hat die meisten Stimmen? Bei Gleichstand mehrere antippen.' : null;
        face.below = group() ? namePicker(entry) : null;
        return face;
      }
      const big = h('div', { class: 'sync-count cards-count', hidden: true });
      const action = button('3, 2, 1!', {
        iconName: 'users',
        onClick: () => {
          action.disabled = true;
          big.hidden = false;
          ['3', '2', '1'].forEach((n, i) =>
            later(() => {
              big.textContent = n;
              sfx.tick();
              haptic(10);
            }, STEP_MS * i),
          );
          later(() => {
            big.textContent = 'ZEIGEN!';
            big.classList.add('is-now');
            sfx.pop();
            haptic(40);
          }, STEP_MS * 3);
          later(() => {
            entry.r.shown = true;
            update();
          }, STEP_MS * 3 + 1300);
        },
      });
      return { ...face, hint: 'Auf drei zeigen alle gleichzeitig auf eine Person.', below: [big, skipButton()], action };
    },

    neverHaveI(entry, mode) {
      return {
        lead: 'Ich hab noch nie …',
        body: cardText(`… ${neverText(entry.item)}`),
        hint: `${mode.adult ? 'Wer es schon getan hat, trinkt einen Schluck oder steht kurz auf.' : 'Wer es schon getan hat, hebt die Hand.'}${group() ? ' Tippt die Ertappten an:' : ''}`,
        below: group() ? namePicker(entry) : null,
      };
    },

    tenOutOf10(entry) {
      const votes = entry.r.votes || [];
      const avg = votes.length ? average(votes) : null;
      const comment = avg >= 8 ? 'Immer noch ein Volltreffer!' : avg >= 5 ? 'Mit Abstrichen okay.' : 'Das wird wohl nichts.';
      return {
        lead: 'Eine 10/10 – aber …',
        short: true,
        body: [cardText(entry.item), avg ? h('div', { class: 'rating-result' }, h('strong', {}, comma(avg)), h('span', {}, `Ø aus ${votes.length} ${votes.length === 1 ? 'Stimme' : 'Stimmen'}`)) : null],
        hint: avg ? comment : 'Wie viele Punkte bleiben? Tippt nacheinander eure Zahl.',
        below: [
          h(
            'div',
            { class: 'rating' },
            Array.from({ length: 10 }, (_, i) => h('button', { type: 'button', class: 'rating__btn', 'aria-label': `${i + 1} Punkte`, onclick: () => vote(entry, i + 1) }, String(i + 1))),
          ),
          undoButton(entry),
        ],
      };
    },

    wouldYouRather(entry) {
      return { lead: 'Würdest du eher …', body: duelVotes(entry, entry.item, 'oder'), hint: duelResult(entry), below: undoButton(entry) };
    },

    hotTakes(entry) {
      return { lead: 'Steile These', body: [cardText(entry.item), duelVotes(entry, ['Stimmt!', 'Quatsch!'])], hint: duelResult(entry), below: undoButton(entry) };
    },

    questions(entry) {
      const target = group() ? nameOf(entry.target) : null;
      const pass = () =>
        button('Weitergeben', {
          variant: 'ghost',
          size: 'sm',
          iconName: 'shuffle',
          onClick: () => {
            entry.target = newTarget(entry.target);
            entry.r = {};
            update();
          },
        });
      if (target && entry.know) {
        return {
          lead: `Wie antwortet ${target}?`,
          body: cardText(entry.item),
          hint: entry.r.shown ? `Wer lag richtig? ${target} entscheidet.` : `Alle außer ${target} sagen reihum ihren Tipp. Danach kommt die echte Antwort.`,
          below: entry.r.shown ? namePicker(entry, players().filter((p) => p.id !== entry.target)) : h('div', { class: 'panel__row' }, pass(), skipButton()),
          action: entry.r.shown
            ? null
            : button('Alle haben getippt', {
                iconName: 'check',
                onClick: () => {
                  entry.r.shown = true;
                  sfx.reveal();
                  update();
                },
              }),
        };
      }
      return {
        lead: target ? `Frage an ${target}` : 'Frage an alle',
        body: cardText(entry.item),
        hint: target ? 'Keine Lust auf die Frage? Gib sie weiter.' : 'Reihum antwortet jeder.',
        below: target ? pass() : null,
      };
    },

    fakeOrFact(entry) {
      const { item } = entry;
      const guess = entry.r.guess || {};
      const people = group() ? players() : [{ id: 'all', name: 'Euer Tipp' }];
      // In einer Quizrunde zählen nur deren Karten, sonst der ganze Abend
      const points = quizPoints(limit ? store.log.slice(first) : store.log);
      const row = (person) => {
        const mine = guess[person.id];
        const right = mine === item.fact;
        const choice = (value, label) =>
          h(
            'button',
            {
              type: 'button',
              class: `guess__btn${mine === value ? ' is-on' : ''} ${value ? 'guess__btn--fact' : 'guess__btn--fake'}`,
              'aria-pressed': String(mine === value),
              onclick: () => {
                entry.r.guess = { ...guess, [person.id]: value };
                sfx.pop();
                haptic(10);
                update();
              },
            },
            label,
          );
        let end = [choice(true, 'Fakt'), choice(false, 'Fake')];
        if (entry.r.open) {
          end = mine === undefined
            ? h('span', { class: 'muted small' }, 'kein Tipp')
            : h(
                'span',
                { class: `guess__result ${right ? 'is-right' : 'is-wrong'}` },
                streak(person.id) >= 3 ? `🔥 ${streak(person.id)}` : null,
                icon(right ? 'check' : 'close', 18),
                `${points[person.id] || 0} P.`,
              );
        }
        return h('div', { class: 'guess' }, h('span', { class: 'guess__name' }, person.name), h('span', { class: 'guess__end' }, end));
      };
      const rows = h('div', { class: 'guesses' }, people.map(row));
      if (entry.r.open) {
        const tips = people.map((person) => guess[person.id]).filter((tip) => tip !== undefined);
        const right = tips.filter((tip) => tip === item.fact).length;
        let comment = null;
        if (group() && tips.length >= 2) comment = !right ? 'Alle reingefallen!' : right === tips.length ? 'Alle richtig!' : `${right} von ${tips.length} lagen richtig.`;
        return {
          lead: 'Fake oder Fakt?',
          short: true,
          body: cardText(item.statement),
          hint: comment,
          below: [
            h(
              'div',
              { class: `verdict ${item.fact ? 'is-fact' : 'is-fake'} anim-pop` },
              h('strong', {}, icon(item.fact ? 'check' : 'close', 22), item.fact ? 'Fakt' : 'Fake'),
              h('p', {}, item.why),
            ),
            rows,
          ],
        };
      }
      return {
        lead: 'Fake oder Fakt?',
        short: true,
        body: cardText(item.statement),
        hint: group() ? 'Was glaubt ihr? Jeder richtige Tipp zählt einen Punkt.' : 'Was glaubt ihr?',
        below: [rows, skipButton()],
        action: button('Auflösen', {
          iconName: 'question',
          onClick: () => {
            entry.r.open = true;
            root.querySelector('.view__body').scrollTop = 0; // Auflösung steht oben
            const tips = Object.values(guess);
            if (tips.length && !tips.includes(item.fact)) sfx.error();
            else sfx.reveal();
            haptic(20);
            update();
          },
        }),
      };
    },
  };

  /* ---------- Auswertung ---------- */

  const byType = (type) => store.log.filter((entry) => MODE_BY_ID[entry.mode].type === type && hasResult(entry));

  function quizPoints(entries = store.log) {
    const points = {};
    entries.filter((entry) => entry.mode === 'fakeOrFact' && hasResult(entry)).forEach(({ item, r }) =>
      Object.entries(r.guess).forEach(([id, value]) => {
        if (value === item.fact) points[id] = (points[id] || 0) + 1;
      }),
    );
    return points;
  }

  /* Richtige Tipps in Folge bis zur aktuellen Karte */
  function streak(id) {
    let count = 0;
    for (let i = pos; i >= 0; i -= 1) {
      const { item, r, mode } = store.log[i];
      if (mode !== 'fakeOrFact' || !r.open || r.guess?.[id] === undefined) continue;
      if (r.guess[id] !== item.fact) break;
      count += 1;
    }
    return count;
  }

  function roundResult() {
    clearTimers();
    refresh = roundResult;
    const entries = store.log.slice(first);
    const points = quizPoints(entries);
    const mode = deckMode;
    const people = players();
    const best = Math.max(0, ...people.map((p) => points[p.id] || 0));
    const winners = people.filter((p) => best && (points[p.id] || 0) === best);
    const solo = points.all || 0;
    const trap = entries.filter(({ item, r }) => r.guess && Object.keys(r.guess).length && !Object.values(r.guess).includes(item.fact)).slice(0, 2);
    sfx.win();
    haptic([40, 60, 120]);
    const share = solo / entries.length;
    const head = group()
      ? [
          h('p', { class: 'eyebrow' }, !winners.length ? 'Quizrunde vorbei' : winners.length > 1 ? 'Gleichstand!' : 'Quizsieg für'),
          winners.length ? h('div', { class: 'result-list anim-pop' }, winners.map((p) => h('span', { class: 'result-name' }, icon('crown', 24), p.name))) : h('p', { class: 'muted' }, 'Diesmal hat niemand gepunktet.'),
          scoreRows(people, points),
        ]
      : [
          h('p', { class: 'eyebrow' }, 'Quizrunde vorbei'),
          h('h2', { class: 'big-name anim-pop' }, `${solo} von ${entries.length}`),
          h('p', { class: 'muted' }, share >= 0.8 ? 'Dir macht so schnell niemand etwas vor!' : share >= 0.5 ? 'Gar nicht schlecht!' : 'Da waren wohl einige gute Fakes dabei.'),
        ];
    const el = view({
      className: 'view--center',
      body: [
        head,
        trap.length
          ? h('div', { class: 'awards' }, h('p', { class: 'eyebrow' }, 'Da seid ihr reingefallen'), trap.map(({ item }) => award(item.fact ? 'check' : 'close', item.fact ? '#7CFF6B' : '#FF4D6D', item.fact ? 'Doch ein Fakt' : 'War ein Fake', item.statement)))
          : null,
      ],
      dock: [
        button('Ende', { variant: 'ghost', onClick: leave }),
        button('Neue Runde', { iconName: 'refresh', onClick: () => startDeck(mode, store.quizLength) }),
      ],
    });
    el.style.setProperty('--accent', mode.color);
    render(el);
  }

  function tally(type) {
    const counts = Object.fromEntries(players().map((p) => [p.id, 0]));
    byType(type).forEach(({ r }) => r.picked?.forEach((id) => id in counts && (counts[id] += 1)));
    return counts;
  }

  function leaders(counts, pick = Math.max) {
    const best = pick(...Object.values(counts));
    return { best, names: Object.keys(counts).filter((id) => counts[id] === best).map(nameOf), ids: Object.keys(counts).filter((id) => counts[id] === best) };
  }

  function award(iconName, color, title, winner, text) {
    return h(
      'div',
      { class: 'award anim-rise', style: { '--accent': color } },
      h('span', { class: 'mode-card__icon' }, icon(iconName, 24)),
      h('div', { class: 'award__text' }, h('span', { class: 'award__title' }, title), h('strong', {}, winner), text ? h('span', { class: 'muted small' }, text) : null),
    );
  }

  function awards() {
    const list = [];
    if (group()) {
      const points = quizPoints();
      if (players().some((p) => points[p.id])) {
        const counts = Object.fromEntries(players().map((p) => [p.id, points[p.id] || 0]));
        const top = leaders(counts);
        list.push(award('question', '#38BDF8', 'Faktencheck-Champion', top.names.join(' & '), `${top.best} ${top.best === 1 ? 'Tipp' : 'Tipps'} richtig`));
      }
      const likely = leaders(tally('wouldRather'));
      if (likely.best > 0) {
        const entry = byType('wouldRather').filter(({ r }) => r.picked?.includes(likely.ids[0])).pop();
        list.push(award('users', '#22E4FF', 'Traut ihr alles zu', likely.names.join(' & '), `${likely.best}× gewählt, zum Beispiel: „${entry.item}“`));
      }
      const know = leaders(tally('questions'));
      if (know.best > 0) list.push(award('chat', '#34D399', 'Beste Menschenkenntnis', know.names.join(' & '), `${know.best} ${know.best === 1 ? 'Antwort' : 'Antworten'} vorhergesehen`));
      const never = tally('neverHaveI');
      const wild = leaders(never);
      if (wild.best > 0) {
        list.push(award('flame', '#FF8A4C', 'Hat schon alles erlebt', wild.names.join(' & '), `${wild.best}× ertappt`));
        const angel = leaders(never, Math.min);
        if (angel.best < wild.best && byType('neverHaveI').length >= 3) list.push(award('spark', '#7CFF6B', 'Unschuldslamm', angel.names.join(' & '), angel.best ? `Nur ${angel.best}× ertappt` : 'Kein einziges Mal ertappt'));
      }
    }
    const alone = byType('fakeOrFact').filter(({ r }) => r.guess.all !== undefined);
    if (!group() && alone.length) list.push(award('question', '#38BDF8', 'Faktencheck', `${quizPoints().all || 0} von ${alone.length} richtig`));
    const rated = byType('tenOutOf10').map(({ item, r }) => ({ item, avg: average(r.votes) })).sort((a, b) => b.avg - a.avg);
    if (rated.length) {
      const [top] = rated;
      const last = rated[rated.length - 1];
      list.push(award('crown', '#FFC53D', 'Darüber seht ihr hinweg', `${comma(top.avg)} Punkte`, `„… ${top.item}“`));
      if (last.avg < top.avg) list.push(award('close', '#FF4D6D', 'Absolutes No-Go', `${comma(last.avg)} Punkte`, `„… ${last.item}“`));
    }
    const split = [...byType('hotTakes'), ...byType('wouldYouRather')]
      .filter(({ r }) => r.votes.length >= 2)
      .map(({ item, r }) => ({ item, gap: Math.abs(sum(r.votes) / r.votes.length - 0.5), size: r.votes.length }))
      .sort((a, b) => a.gap - b.gap || b.size - a.size)[0];
    if (split && split.gap < 0.5) {
      const share = Math.round((0.5 + split.gap) * 100);
      list.push(award('bolt', '#FF4FD8', 'Streitthema des Abends', `${share} zu ${100 - share} Prozent`, Array.isArray(split.item) ? `„${split.item[0]}“ oder „${split.item[1]}“` : `„${split.item}“`));
    }
    return list;
  }

  function summary() {
    clearTimers();
    refresh = summary;
    const list = awards();
    const points = quizPoints();
    const ranked = group() && players().some((p) => points[p.id]);
    sfx.win();
    haptic([40, 60, 120]);
    render(
      view({
        className: 'view--center',
        body: [
          h('p', { class: 'eyebrow' }, `${store.log.filter(hasResult).length} Karten gewertet`),
          h('h2', { class: 'stage-title' }, 'Eure Auswertung'),
          list.length ? h('div', { class: 'awards' }, list) : h('p', { class: 'muted' }, 'Spielt noch ein paar Karten, dann gibt es hier Auszeichnungen.'),
          ranked ? h('div', { class: 'awards' }, h('p', { class: 'eyebrow' }, 'Punkte bei Fake or Fakt'), scoreRows(players(), points)) : null,
          button('Neue Runde beginnen', {
            variant: 'ghost',
            size: 'sm',
            iconName: 'trash',
            onClick: () => {
              store.log = [];
              deckMode = null;
              save();
              hub();
            },
          }),
        ],
        dock: [
          button('Modi', { variant: 'ghost', iconName: 'cards', onClick: hub }),
          deckMode ? button('Weiter', { iconName: 'play', onClick: () => (limit && store.log.length - first >= limit ? startDeck(deckMode, limit) : forward()) }) : null,
        ].filter(Boolean),
      }),
    );
  }

  hub();
  const offPlayers = onPlayersChange(() => refresh());
  return () => {
    offPlayers();
    clearTimers();
  };
}
