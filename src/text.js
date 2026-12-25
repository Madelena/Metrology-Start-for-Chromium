// =============================================================================
// INTERFACE TEXT
// =============================================================================
// Looks up interface text in _locales, where all of it lives.


// TEXT FINDER
// Finds the text for `key` in the browser's language, with `subs` in its
// placeholders, or gives the key itself outside the browser.
export function t(key, ...subs) {
  return globalThis.chrome?.i18n?.getMessage(key, subs.map(String)) || key;
}


// COUNTED TEXT FINDER
// Finds the text for a number of things: `key` + "One" for 1, else `key` +
// "Many" with the number in it.
export function count(key, n) {
  return n === 1 ? t(key + "One") : t(key + "Many", n);
}
