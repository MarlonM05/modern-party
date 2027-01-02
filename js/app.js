import { CONFIG, IS_EMBED, IS_STANDALONE, IS_IOS, IS_DEV } from './config.js';
import { sfx, haptic, setAudioPrefs } from './sound.js';
import { addPlayer, removePlayer, renamePlayer, colorFor } from './players.js';
import { resetDecks } from './deck.js';
import { RULES } from '../data/content.js';

export const GAMES = [
  { id: 'impostor', players: '3+', adult: true, title: 'Impostor', tagline: 'Einer kennt das Wort nicht.', accent: '#22E4FF', icon: 'mask', load: () => import('./games/impostor.js') },
  { id: 'bomb', players: '2+', adult: true, title: 'Wer hat die Bombe?', tagline: 'Begriff nennen, weitergeben – bevor es knallt.', accent: '#FF6B3D', icon: 'bomb', load: () => import('./games/bomb.js') },
  { id: 'chooser', players: '2+', adult: false, title: 'Chooser', tagline: 'Finger drauf – das Schicksal wählt.', accent: '#7CFF6B', icon: 'target', load: () => import('./games/chooser.js') },
  { id: 'reaction', players: '2+', adult: false, title: 'Reaktionsduell', tagline: 'Grün? Tippen! Wer zuerst tippt, gewinnt.', accent: '#F43F5E', icon: 'bolt', load: () => import('./games/reaction.js') },
  { id: 'sync', players: '4+', adult: false, title: 'Gleichklang', tagline: 'Alle rufen dasselbe Wort – oder nicht?', accent: '#2DD4BF', icon: 'rings', load: () => import('./games/sync.js') },
  { id: 'liar', players: '3+', adult: true, title: 'Wer lügt?', tagline: 'Antworten, rechtfertigen, entlarven.', accent: '#FFC53D', icon: 'question', load: () => import('./games/liar.js') },
  { id: 'truthOrDare', players: '2+', adult: true, title: 'Wahrheit oder Pflicht', tagline: 'Entspannt, mutig oder Chaos.', accent: '#A78BFA', icon: 'flame', load: () => import('./games/truthOrDare.js') },
  { id: 'taboom', players: '4+', adult: true, title: 'Taboom', tagline: 'Erklären ohne verbotene Wörter.', accent: '#FF4FD8', icon: 'chat', load: () => import('./games/taboom.js') },
  { id: 'charades', players: '2+', adult: true, title: 'Stirnraten', tagline: 'Handy an die Stirn, alle helfen.', accent: '#38BDF8', icon: 'spark', load: () => import('./games/charades.js') },
  { id: 'cards', players: '2+', adult: true, title: 'Karten-Klassiker', tagline: 'Quiz, Fragen, Wer würde eher und mehr.', accent: '#34D399', icon: 'cards', load: () => import('./games/cardsHub.js') },
];

const ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 4.6a3.5 3.5 0 010 6.8M18 14.6a6.5 6.5 0 013.5 5.4"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  mask: '<path d="M4 6c5-2 11-2 16 0v5a8 8 0 01-16 0z"/><path d="M8 11h2.5M13.5 11H16M9.5 15.5c1.5 1 3.5 1 5 0"/>',
  bomb: '<circle cx="10" cy="14.5" r="7"/><path d="M13.2 8.4l2.4-2.4 2.4 2.4-2.4 2.4z"/><path d="M16.8 7.2c.6-2.2 2.4-3.2 4.2-2.7"/><path d="M6.8 12.3a3.4 3.4 0 012.2-2"/>',
  target: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01"/>',
  flame: '<path d="M12 3c1 3 5 5 5 10a5 5 0 01-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  cards: '<rect x="3" y="6" width="12" height="15" rx="2"/><path d="M8 3h11a2 2 0 012 2v13"/>',
  play: '<path d="M7 4.5l12 7.5-12 7.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  refresh: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 3.5-1.5 4.5-3.5M13.5 10C14.5 8.5 16 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  rings: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
};

const $ = (selector) => document.querySelector(selector);
const DOM_PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'textContent']);

export function icon(name, size = 24) {
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  return tpl.content.firstElementChild;
}

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') Object.entries(value).forEach(([prop, val]) => el.style.setProperty(prop, val));
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (DOM_PROPS.has(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

/* ---------- State & Persistenz ---------- */

const DEFAULT_STATE = { players: [], settings: { sound: true, vibration: true, adult: false }, games: {}, installDismissed: false };

function loadState() {
  const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
  try {
    const data = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY) || '{}');
    return {
      ...base,
      ...data,
      settings: { ...base.settings, ...data.settings },
      games: data.games || {},
      players: Array.isArray(data.players) ? data.players : [],
    };
  } catch {
    return base;
  }
}

export const state = loadState();

export function save() {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* z. B. privater Modus oder blockierter Speicher im iframe */
  }
}

export function gameStore(id, defaults) {
  state.games[id] = { ...defaults, ...state.games[id] };
  return state.games[id];
}

/* Neue Kategorien einmalig einschalten, auch wenn schon eine Auswahl gespeichert ist.
   added: Kategorien, die nach der ersten gespeicherten Auswahl dazugekommen sind. */
export function enableNewCategories(store, all, added) {
  const known = store.known || all.filter((name) => !added.includes(name));
  store.categories = [...new Set([...(store.categories || []), ...all.filter((name) => !known.includes(name))])];
  store.known = [...new Set([...known, ...all])];
  save();
}

const playerListeners = new Set();

export const isAdult = () => Boolean(state.settings.adult);

export function withAdult(base, extra) {
  return isAdult() && extra ? { ...base, ...extra } : base;
}

export function onPlayersChange(fn) {
  playerListeners.add(fn);
  return () => playerListeners.delete(fn);
}

function playersChanged() {
  save();
  renderPlayerList();
  renderPlayerSummary();
  [...playerListeners].forEach((fn) => fn());
}

/* ---------- Gemeinsame UI-Bausteine ---------- */

let toastTimer = null;

export function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
}

export function view({ body = [], dock = [], className = '' }) {
  return h(
    'div',
    { class: `view ${className}`.trim() },
    h('div', { class: 'view__body' }, body),
    dock.length ? h('div', { class: 'dock' }, dock) : null,
  );
}

export function panel(title, ...content) {
  return h('section', { class: 'panel' }, title ? h('h3', { class: 'panel__title' }, title) : null, content);
}

export function button(label, { variant = 'primary', iconName, onClick, disabled = false, size = '' } = {}) {
  return h(
    'button',
    {
      type: 'button',
      class: `btn btn--${variant}${size ? ` btn--${size}` : ''}`,
      disabled,
      onclick: (event) => {
        sfx.click();
        onClick?.(event);
      },
    },
    iconName ? icon(iconName, 20) : null,
    h('span', {}, label),
  );
}

export function stepper({ value, min, max, onChange, format = (v) => v }) {
  let current = Math.min(max, Math.max(min, value));
  const output = h('output', { class: 'stepper__value' }, String(format(current)));
  const minus = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Weniger', onclick: () => set(current - 1) }, icon('minus'));
  const plus = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Mehr', onclick: () => set(current + 1) }, icon('plus'));
  function sync() {
    minus.disabled = current <= min;
    plus.disabled = current >= max;
  }
  function set(next) {
    const clamped = Math.min(max, Math.max(min, next));
    if (clamped === current) return;
    current = clamped;
    output.textContent = String(format(current));
    sync();
    sfx.click();
    onChange(current);
  }
  sync();
  return h('div', { class: 'stepper' }, minus, output, plus);
}

export function toggle({ label, hint, checked, onChange }) {
  const input = h('input', { type: 'checkbox', class: 'switch__input', checked });
  input.addEventListener('change', () => {
    sfx.click();
    haptic(10);
    onChange(input.checked);
  });
  return h(
    'label',
    { class: 'toggle-row' },
    h('span', { class: 'toggle-row__text' }, h('span', { class: 'toggle-row__label' }, label), hint ? h('span', { class: 'toggle-row__hint' }, hint) : null),
    h('span', { class: 'switch' }, input, h('span', { class: 'switch__track' })),
  );
}

export function segmented({ options, value, onChange }) {
  const buttons = options.map((opt) =>
    h('button', { type: 'button', role: 'radio', class: 'segmented__btn', onclick: () => select(opt.value) }, opt.icon ? icon(opt.icon, 18) : null, h('span', {}, opt.label)),
  );
  function select(next, silent = false) {
    buttons.forEach((btn, i) => {
      const on = options[i].value === next;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', String(on));
    });
    if (silent || next === value) return;
    value = next;
    sfx.click();
    onChange(next);
  }
  select(value, true);
  return h('div', { class: 'segmented', role: 'radiogroup', style: { '--count': options.length } }, buttons);
}

export function chips({ options, selected, onChange, min = 1 }) {
  const active = new Set(selected);
  const items = options.map((option) => {
    const chip = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(active.has(option)) }, option);
    chip.classList.toggle('is-on', active.has(option));
    chip.addEventListener('click', () => {
      if (active.has(option) && active.size <= min) {
        sfx.error();
        toast(`Mindestens ${min} Kategorie auswählen.`);
        return;
      }
      if (active.has(option)) active.delete(option);
      else active.add(option);
      chip.classList.toggle('is-on', active.has(option));
      chip.setAttribute('aria-pressed', String(active.has(option)));
      sfx.click();
      onChange(options.filter((o) => active.has(o)));
    });
    return chip;
  });
  return h('div', { class: 'chips' }, items);
}

export function playersPanel(min = CONFIG.MIN_PLAYERS) {
  const count = state.players.length;
  const enough = count >= min;
  return h(
    'section',
    { class: `panel players-panel${enough ? '' : ' is-warning'}` },
    h('span', { class: 'players-panel__icon' }, icon('users', 22)),
    h(
      'div',
      { class: 'players-panel__text' },
      h('strong', {}, `${count} Spieler`),
      h('span', {}, enough ? state.players.map((p) => p.name).join(', ') : `Mindestens ${min} Spieler nötig`),
    ),
    button(enough ? 'Ändern' : 'Hinzufügen', { variant: enough ? 'ghost' : 'primary', size: 'sm', onClick: openPlayers }),
  );
}

export function capture(el, pointerId) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    /* Pointer bereits beendet */
  }
}

export function holdToReveal({ secret, label = 'Gedrückt halten zum Aufdecken', onReveal }) {
  const card = h(
    'div',
    { class: 'reveal', role: 'button', tabindex: '0', 'aria-label': label },
    h(
      'div',
      { class: 'reveal__inner' },
      h('div', { class: 'reveal__face reveal__front' }, icon('lock', 38), h('strong', {}, 'Verdeckt'), h('span', {}, label)),
      h('div', { class: 'reveal__face reveal__back' }, secret),
    ),
  );
  let seen = false;
  const show = () => {
    if (card.classList.contains('is-revealed')) return;
    card.classList.add('is-revealed');
    haptic(15);
    if (seen) return;
    seen = true;
    sfx.reveal();
    onReveal?.();
  };
  const hide = () => card.classList.remove('is-revealed');
  card.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    capture(card, event.pointerId);
    show();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => card.addEventListener(type, hide));
  card.addEventListener('contextmenu', (event) => event.preventDefault());
  card.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    show();
  });
  card.addEventListener('keyup', hide);
  return card;
}

export function formatTime(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function timerRing() {
  const radius = 54;
  const length = 2 * Math.PI * radius;
  const el = h('div', { class: 'timer-ring' });
  el.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="timer-ring__track" cx="60" cy="60" r="${radius}"/><circle class="timer-ring__bar" cx="60" cy="60" r="${radius}" stroke-dasharray="${length}" stroke-dashoffset="0"/></svg><div class="timer-ring__label">0:00</div>`;
  const bar = el.querySelector('.timer-ring__bar');
  const label = el.querySelector('.timer-ring__label');
  return {
    el,
    update(remaining, total) {
      const fraction = Math.max(0, Math.min(1, remaining / total));
      bar.style.strokeDashoffset = String(length * (1 - fraction));
      label.textContent = formatTime(remaining);
      el.classList.toggle('is-low', remaining <= 10000);
    },
  };
}

export function createTimer({ duration, onTick, onEnd, interval = 200 }) {
  let remaining = duration;
  let endAt = 0;
  let id = null;
  const stop = () => {
    clearInterval(id);
    id = null;
  };
  const tick = () => {
    remaining = Math.max(0, endAt - performance.now());
    onTick?.(remaining);
    if (remaining > 0) return;
    end();
    onEnd?.();
  };
  const run = () => {
    if (id || remaining <= 0) return;
    endAt = performance.now() + remaining;
    id = setInterval(tick, interval);
    tick();
  };
  const halt = () => {
    if (!id) return;
    remaining = Math.max(0, endAt - performance.now());
    stop();
  };
  // Handy gesperrt oder App gewechselt: Die Zeit bleibt stehen und läuft danach weiter
  let away = false;
  const onVisibility = () => {
    if (document.hidden && id) {
      away = true;
      halt();
    } else if (!document.hidden && away) {
      away = false;
      run();
    }
  };
  const end = () => {
    away = false;
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
  };
  return {
    start() {
      document.addEventListener('visibilitychange', onVisibility);
      run();
    },
    pause() {
      away = false;
      halt();
    },
    stop: end,
    get running() {
      return id !== null;
    },
  };
}

/* ---------- Modals ---------- */

function openModal(id) {
  const modal = document.getElementById(id);
  clearTimeout(modal.closeTimer);
  modal.hidden = false;
  void modal.offsetWidth;
  modal.classList.add('is-open');
}

function closeModal(modal) {
  if (!modal || modal.hidden) return;
  modal.classList.remove('is-open');
  modal.closeTimer = setTimeout(() => {
    modal.hidden = true;
    applyUpdate();
  }, 240);
}

function closeModals() {
  document.querySelectorAll('.modal:not([hidden])').forEach(closeModal);
}

export function openPlayers() {
  renderPlayerList();
  setPlayerError('');
  openModal('modal-players');
  if (state.players.length < CONFIG.MIN_PLAYERS) $('#player-input').focus({ preventScroll: true });
}

export function openRules(game) {
  $('#rules-title').textContent = game.title;
  $('#modal-rules').style.setProperty('--accent', game.accent);
  $('#rules-list').replaceChildren(...(RULES[game.id] || []).map((rule) => h('li', {}, rule)));
  openModal('modal-rules');
}

function setPlayerError(message) {
  $('#player-error').textContent = message;
}

function renderPlayerList() {
  const list = $('#player-list');
  $('#players-count').textContent = `${state.players.length}/${CONFIG.MAX_PLAYERS}`;
  $('#players-clear').hidden = state.players.length === 0;
  if (!state.players.length) {
    list.replaceChildren(h('li', { class: 'player-list__empty' }, 'Noch niemand dabei. Tippe Namen ein – sie gelten für alle Spiele.'));
    return;
  }
  list.replaceChildren(...state.players.map(playerRow));
}

function playerRow(player, index) {
  const row = h('li', { class: 'player-row', style: { '--c': colorFor(index) } });
  const name = h('button', { type: 'button', class: 'player-row__name', 'aria-label': `${player.name} umbenennen`, onclick: () => startRename(row, name, player) }, player.name);
  const remove = h(
    'button',
    {
      type: 'button',
      class: 'icon-btn icon-btn--sm',
      'aria-label': `${player.name} entfernen`,
      onclick: () => {
        removePlayer(state.players, player.id);
        sfx.click();
        playersChanged();
      },
    },
    icon('close', 18),
  );
  row.append(h('span', { class: 'player-row__dot' }, String(index + 1)), name, remove);
  return row;
}

function startRename(row, nameEl, player) {
  const input = h('input', { class: 'input input--inline', value: player.name, maxlength: '18', enterkeyhint: 'done', 'aria-label': 'Neuer Name' });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') input.value = player.name;
    if (event.key === 'Enter' || event.key === 'Escape') input.blur();
  });
  input.addEventListener(
    'blur',
    () => {
      const result = renamePlayer(state.players, player.id, input.value);
      if (!result.ok && result.error && input.value.trim()) toast(result.error);
      playersChanged();
    },
    { once: true },
  );
  nameEl.replaceWith(input);
  input.focus();
  input.select();
}

function bindPlayers() {
  const form = $('#player-form');
  const input = $('#player-input');
  const clear = $('#players-clear');
  let clearArmed = null;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = addPlayer(state.players, input.value);
    if (!result.ok) {
      setPlayerError(result.error);
      sfx.error();
      haptic(30);
      return;
    }
    input.value = '';
    setPlayerError('');
    sfx.pop();
    playersChanged();
    const added = $('#player-list').lastElementChild;
    added?.classList.add('anim-pop');
    added?.scrollIntoView({ block: 'nearest' });
  });

  clear.addEventListener('click', () => {
    if (!clearArmed) {
      clear.textContent = 'Sicher? Nochmal tippen';
      clear.classList.add('is-armed');
      clearArmed = setTimeout(() => {
        clearArmed = null;
        clear.textContent = 'Alle entfernen';
        clear.classList.remove('is-armed');
      }, 3000);
      return;
    }
    clearTimeout(clearArmed);
    clearArmed = null;
    clear.textContent = 'Alle entfernen';
    clear.classList.remove('is-armed');
    state.players.splice(0);
    sfx.click();
    playersChanged();
  });
}

function bindSettings() {
  const sound = $('#setting-sound');
  const vibration = $('#setting-vibration');
  sound.checked = state.settings.sound;
  vibration.checked = state.settings.vibration;
  const update = () => {
    state.settings.sound = sound.checked;
    state.settings.vibration = vibration.checked;
    setAudioPrefs(state.settings);
    save();
    sfx.click();
    haptic(10);
  };
  sound.addEventListener('change', update);
  vibration.addEventListener('change', update);
  const adult = $('#setting-adult');
  adult.checked = isAdult();
  adult.addEventListener('change', () => {
    const wanted = adult.checked;
    adult.checked = isAdult();
    setAdult(wanted);
  });
  $('#setting-reset-decks').addEventListener('click', () => {
    resetDecks();
    sfx.click();
    toast('Verlauf zurückgesetzt – alle Karten sind wieder im Stapel.');
  });
  $('#settings-install').addEventListener('click', install);
  $('#settings-version').textContent = `${CONFIG.APP_NAME} · Version ${CONFIG.VERSION}`;
}

function bindModals() {
  document.addEventListener('click', (event) => {
    const closer = event.target.closest('[data-close]');
    if (closer) closeModal(closer.closest('.modal'));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModals();
  });
}

/* ---------- 18+ Modus ---------- */

async function enableAdultCategories() {
  const { ADULT } = await import('../data/content.js');
  ['impostor', 'bomb', 'liar', 'charades'].forEach((id) => {
    const store = state.games[id];
    if (!store?.categories) return;
    Object.keys(ADULT[id]).forEach((name) => {
      if (!store.categories.includes(name)) store.categories.push(name);
    });
  });
  save();
}

function applyAdult() {
  const on = isAdult();
  document.documentElement.classList.toggle('is-adult', on);
  $('#setting-adult').checked = on;
  renderModeSwitch();
  document.querySelectorAll('.game-card').forEach((card) => card.classList.toggle('has-adult', on && card.dataset.adult === 'true'));
}

async function commitAdult(on) {
  state.settings.adult = on;
  if (on) await enableAdultCategories();
  save();
  applyAdult();
  haptic(on ? [20, 40, 20] : 10);
  if (on) sfx.reveal();
  else sfx.click();
  toast(on ? '18+ Modus an – anzügliche Inhalte sind freigeschaltet.' : '18+ Modus aus.');
}

export function setAdult(on) {
  if (on === isAdult()) return;
  if (!on) return commitAdult(false);
  openModal('modal-age');
}

function bindAgeGate() {
  $('#age-confirm').addEventListener('click', () => {
    closeModal($('#modal-age'));
    commitAdult(true);
  });
}

function renderModeSwitch() {
  const box = $('#mode-switch');
  const on = isAdult();
  const option = (value, title, hint) =>
    h(
      'button',
      {
        type: 'button',
        class: `mode-option${on === value ? ' is-active' : ''}${value ? ' mode-option--adult' : ''}`,
        'aria-pressed': String(on === value),
        onclick: () => {
          sfx.click();
          setAdult(value);
        },
      },
      h('strong', {}, title),
      h('span', {}, hint),
    );
  box.replaceChildren(option(false, 'Normal', 'Für jede Runde'), option(true, '18+', 'Anzüglich & frech'));
}

/* ---------- Home ---------- */

function renderPlayerSummary() {
  const box = $('#player-summary');
  const count = state.players.length;
  $('#home-players-count').textContent = String(count);
  if (!count) {
    box.replaceChildren(
      h('div', { class: 'summary__text' }, h('strong', {}, 'Wer spielt mit?'), h('span', {}, 'Einmal eintragen – gilt für alle Spiele.')),
      button('Spieler hinzufügen', { iconName: 'plus', onClick: openPlayers }),
    );
    return;
  }
  const visible = state.players.slice(0, 8);
  box.replaceChildren(
    h('div', { class: 'summary__head' }, h('strong', {}, `${count} Spieler`), button('Bearbeiten', { variant: 'ghost', size: 'sm', onClick: openPlayers })),
    h(
      'div',
      { class: 'summary__chips' },
      visible.map((p, i) => h('span', { class: 'name-chip', style: { '--c': colorFor(i) } }, p.name)),
      count > visible.length ? h('span', { class: 'name-chip name-chip--more' }, `+${count - visible.length}`) : null,
    ),
  );
}

function gameCard(game) {
  const ready = Boolean(game.load);
  return h(
    'button',
    {
      type: 'button',
      class: `game-card${ready ? '' : ' is-soon'}`,
      'data-adult': String(game.adult),
      style: { '--accent': game.accent },
      disabled: !ready,
      onclick: () => {
        sfx.click();
        haptic(8);
        location.hash = `#/${game.id}`;
        cameFromHome = true;
      },
    },
    h(
      'span',
      { class: 'game-card__top' },
      h('span', { class: 'game-card__icon' }, icon(game.icon, 26)),
      h('span', { class: 'game-card__badges' }, h('span', { class: 'game-card__adult' }, '18+'), h('span', { class: 'game-card__players' }, icon('users', 13), game.players)),
    ),
    h('span', { class: 'game-card__title' }, game.title),
    h('span', { class: 'game-card__tag' }, game.tagline),
    ready ? null : h('span', { class: 'badge' }, 'Bald'),
  );
}

let installPrompt = null;

async function install() {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  renderInstall();
}

function renderInstall() {
  const box = $('#install-hint');
  $('#settings-install').hidden = !installPrompt || IS_EMBED;
  const show = !IS_EMBED && !IS_STANDALONE && !state.installDismissed && (installPrompt || IS_IOS);
  box.hidden = !show;
  if (!show) return;
  const dismiss = () => {
    state.installDismissed = true;
    save();
    renderInstall();
  };
  box.replaceChildren(
    h('span', { class: 'install__icon' }, icon('download', 22)),
    h(
      'div',
      { class: 'install__text' },
      h('strong', {}, 'Als App installieren'),
      h('span', {}, installPrompt ? 'Offline spielen – direkt vom Home-Bildschirm.' : 'Tippe auf „Teilen“ und dann „Zum Home-Bildschirm“.'),
    ),
    installPrompt ? button('Installieren', { size: 'sm', onClick: install }) : '',
    h('button', { type: 'button', class: 'icon-btn icon-btn--sm', 'aria-label': 'Hinweis ausblenden', onclick: dismiss }, icon('close', 18)),
  );
}

/* ---------- Router ---------- */

const screens = {};
let activeGame = null;
let teardown = null;
let cameFromHome = false;
let wakeLock = null;

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.hidden = key !== name;
  });
  const el = screens[name];
  el.classList.remove('screen-enter');
  void el.offsetWidth;
  el.classList.add('screen-enter');
}

function setAccent(color) {
  if (color) document.documentElement.style.setProperty('--accent', color);
  else document.documentElement.style.removeProperty('--accent');
}

async function requestWakeLock() {
  try {
    wakeLock = (await navigator.wakeLock?.request('screen')) || null;
  } catch {
    wakeLock = null;
  }
}

function releaseWakeLock() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

function stopGame() {
  teardown?.();
  teardown = null;
  activeGame = null;
  releaseWakeLock();
}

export function goHome() {
  if (cameFromHome) {
    cameFromHome = false;
    history.back();
    return;
  }
  history.replaceState(null, '', location.pathname + location.search);
  route();
}

async function route() {
  const id = location.hash.replace(/^#\/?/, '');
  const game = GAMES.find((g) => g.id === id && g.load);
  closeModals();
  stopGame();
  if (updateReady) {
    location.reload();
    return;
  }
  if (!game) {
    cameFromHome = false;
    setAccent(null);
    renderPlayerSummary();
    showScreen('home');
    return;
  }
  activeGame = game;
  setAccent(game.accent);
  $('#game-title').textContent = game.title;
  const root = $('#game-root');
  root.replaceChildren(h('div', { class: 'loader', 'aria-label': 'Lädt' }));
  showScreen('game');
  requestWakeLock();
  try {
    const module = await game.load();
    if (activeGame !== game) return;
    root.replaceChildren();
    teardown = module.mount(root, game) || null;
  } catch (error) {
    console.error(error);
    root.replaceChildren(
      h('div', { class: 'empty' }, h('p', {}, 'Das Spiel konnte nicht geladen werden.'), button('Neu laden', { iconName: 'refresh', onClick: () => location.reload() })),
    );
  }
}

/* ---------- Start ---------- */

function bindViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  const sync = () => {
    root.style.setProperty('--vvh', `${vv.height}px`);
    root.style.setProperty('--vvtop', `${vv.offsetTop}px`);
    root.classList.toggle('has-keyboard', window.innerHeight - vv.height > 120);
  };
  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  sync();
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext || IS_DEV) return;
  const { serviceWorker } = navigator;
  const hadVersion = Boolean(serviceWorker.controller);
  serviceWorker.addEventListener('controllerchange', () => {
    if (!hadVersion || updateReady) return;
    updateReady = true;
    applyUpdate();
  });
  serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });
    })
    .catch(() => {});
}

/* Neue Version geladen: auf der Startseite sofort neu starten, mitten im Spiel erst danach */
let updateReady = false;

function applyUpdate() {
  if (!updateReady || activeGame || document.querySelector('.modal:not([hidden])')) return;
  location.reload();
}

function init() {
  screens.home = $('#screen-home');
  screens.game = $('#screen-game');
  document.title = CONFIG.APP_NAME;
  document.documentElement.classList.toggle('is-embed', IS_EMBED);
  $('#app-name').textContent = CONFIG.APP_NAME;
  $('#app-tagline').textContent = CONFIG.APP_TAGLINE;
  document.querySelectorAll('[data-icon]').forEach((el) => el.replaceWith(icon(el.dataset.icon, Number(el.dataset.size) || 24)));

  const backLink = $('#back-link');
  backLink.hidden = IS_EMBED;
  backLink.href = CONFIG.MODERN_GAMES_URL;
  $('#settings-modern-games').hidden = IS_EMBED;
  $('#settings-modern-games').href = CONFIG.MODERN_GAMES_URL;

  setAudioPrefs(state.settings);
  bindModals();
  bindPlayers();
  bindSettings();
  bindAgeGate();
  bindViewport();

  $('#game-grid').replaceChildren(...GAMES.map(gameCard));
  applyAdult();
  $('#btn-back').addEventListener('click', () => {
    sfx.click();
    goHome();
  });
  $('#btn-rules').addEventListener('click', () => {
    sfx.click();
    if (activeGame) openRules(activeGame);
  });
  $('#btn-players-home').addEventListener('click', () => {
    sfx.click();
    openPlayers();
  });
  $('#btn-players-game').addEventListener('click', () => {
    sfx.click();
    openPlayers();
  });
  $('#btn-settings').addEventListener('click', () => {
    sfx.click();
    openModal('modal-settings');
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    renderInstall();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    state.installDismissed = true;
    save();
    renderInstall();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeGame) requestWakeLock();
  });

  renderInstall();
  route();
  registerServiceWorker();
}

init();
