const params = new URLSearchParams(window.location.search);

function inIframe() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export const CONFIG = Object.freeze({
  APP_NAME: 'Modern Party',
  APP_TAGLINE: 'Partyspiele für ein Handy',
  VERSION: '1.3.1',
  MODERN_GAMES_URL: 'https://www.marlongames.com',
  STORAGE_KEY: 'modern-party:v1',
  MIN_PLAYERS: 3,
  MAX_PLAYERS: 20,
});

export const IS_EMBED = params.get('embed') === 'true' || inIframe();

export const IS_STANDALONE =
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

export const IS_IOS =
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const IS_TOUCH = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;

export const IS_DEV =
  ['localhost', '127.0.0.1'].includes(window.location.hostname) && !params.has('sw');
