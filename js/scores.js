import { h, save, state, panel, button } from './app.js';

/* Gemeinsame Punktezählung für Spiele mit Spielerliste. Die Punkte liegen im Speicher des Spiels
   (store.points: Spieler-ID → Punkte) und bleiben bis zum Zurücksetzen erhalten. */

export function addPoints(store, gains) {
  store.points = store.points || {};
  Object.entries(gains).forEach(([id, value]) => {
    store.points[id] = (store.points[id] || 0) + value;
  });
  save();
}

export function scoreRows(players, points, gains = {}) {
  const rows = players.map((player) => ({ player, total: points?.[player.id] || 0 })).sort((a, b) => b.total - a.total);
  return h(
    'div',
    { class: 'scoreboard' },
    rows.map(({ player, total }) =>
      h(
        'div',
        { class: 'score-row' },
        h('span', {}, player.name, gains[player.id] ? h('em', { class: 'score-gain' }, ` +${gains[player.id]}`) : null),
        h('span', {}, String(total)),
      ),
    ),
  );
}

export function scorePanel(store, onReset) {
  if (!state.players.some((player) => store.points?.[player.id])) return null;
  return panel(
    'Punktestand',
    scoreRows(state.players, store.points),
    h(
      'div',
      { class: 'panel__row panel__row--end' },
      button('Zurücksetzen', {
        variant: 'ghost',
        size: 'sm',
        onClick: () => {
          store.points = {};
          save();
          onReset();
        },
      }),
    ),
  );
}

/* Namen zum Antippen. max = 1: Auswahl springt um, sonst bis zu max Personen. */
export function pickPeople({ players, max = 1, onChange }) {
  const picked = new Set();
  const items = players.map((player) => {
    const chip = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, player.name);
    chip.addEventListener('click', () => {
      if (picked.has(player.id)) picked.delete(player.id);
      else {
        if (max === 1) picked.clear();
        if (picked.size >= max) return;
        picked.add(player.id);
      }
      items.forEach((el, i) => {
        const on = picked.has(players[i].id);
        el.classList.toggle('is-on', on);
        el.setAttribute('aria-pressed', String(on));
      });
      onChange([...picked]);
    });
    return chip;
  });
  return h('div', { class: 'pick-grid' }, items);
}
