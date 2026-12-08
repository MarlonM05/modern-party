const STORE_KEY = 'modern-party:decks';

let bags = loadBags();

function loadBags() {
  try {
    return JSON.parse(sessionStorage.getItem(STORE_KEY)) || {};
  } catch {
    return {};
  }
}

function persist() {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(bags));
  } catch {
    /* Speicher nicht verfügbar – Bag lebt nur im RAM weiter */
  }
}

export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function refill(size, last) {
  const queue = shuffle(Array.from({ length: size }, (_, i) => i));
  if (size > 1 && queue[queue.length - 1] === last) {
    [queue[0], queue[queue.length - 1]] = [queue[queue.length - 1], queue[0]];
  }
  return queue;
}

export function draw(key, items) {
  if (!items?.length) return undefined;
  let bag = bags[key];
  if (!bag || bag.size !== items.length || !bag.queue.length) {
    bag = { size: items.length, queue: refill(items.length, bag?.last), last: bag?.last };
    bags[key] = bag;
  }
  const index = bag.queue.pop();
  bag.last = index;
  persist();
  return items[index];
}

export function drawFrom(prefix, categories, source) {
  const pool = categories.filter((name) => source[name]?.length);
  if (!pool.length) return null;
  const category = draw(`${prefix}:cats:${[...pool].sort().join('|')}`, pool);
  return { category, item: draw(`${prefix}:${category}`, source[category]) };
}

export function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function resetDecks() {
  bags = {};
  persist();
}
