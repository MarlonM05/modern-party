import { CONFIG } from './config.js';
import { shuffle } from './deck.js';

export const PLAYER_COLORS = [
  '#22E4FF', '#FF4FD8', '#FFC53D', '#7CFF6B', '#A78BFA',
  '#FF7A45', '#38BDF8', '#F472B6', '#34D399', '#FACC15',
];

export const TEAMS = [
  { name: 'Team Cyan', color: '#22E4FF' },
  { name: 'Team Pink', color: '#FF4FD8' },
  { name: 'Team Gold', color: '#FFC53D' },
];

export function colorFor(index) {
  return PLAYER_COLORS[index % PLAYER_COLORS.length];
}

function uid() {
  return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

export function normalizeName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 18);
}

function validate(name, players, ignoreId = null) {
  const clean = normalizeName(name);
  if (!clean) return { ok: false, error: 'Bitte einen Namen eingeben.' };
  const taken = players.some((p) => p.id !== ignoreId && p.name.toLowerCase() === clean.toLowerCase());
  if (taken) return { ok: false, error: `„${clean}“ ist schon dabei.` };
  return { ok: true, name: clean };
}

export function addPlayer(players, name) {
  if (players.length >= CONFIG.MAX_PLAYERS) {
    return { ok: false, error: `Maximal ${CONFIG.MAX_PLAYERS} Spieler.` };
  }
  const result = validate(name, players);
  if (!result.ok) return result;
  const player = { id: uid(), name: result.name };
  players.push(player);
  return { ok: true, player };
}

export function renamePlayer(players, id, name) {
  const player = players.find((p) => p.id === id);
  if (!player) return { ok: false };
  const result = validate(name, players, id);
  if (!result.ok) return result;
  player.name = result.name;
  return { ok: true };
}

export function removePlayer(players, id) {
  const index = players.findIndex((p) => p.id === id);
  if (index >= 0) players.splice(index, 1);
}

export function pickPlayers(players, count = 1) {
  return shuffle(players).slice(0, count);
}

export function makeTeams(items, teamCount) {
  const teams = Array.from({ length: teamCount }, () => []);
  shuffle(items).forEach((item, i) => teams[i % teamCount].push(item));
  return teams;
}
