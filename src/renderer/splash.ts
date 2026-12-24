/** The start-up screen lives in index.html, so it shows before the program has loaded. */
const NAME_KEY = 'mariscos.nombre';
/** Long enough to see the tide come in; after this the program never makes anybody wait. */
const SHOW_MS = 1300;
const LEAVE_MS = 280;

/** Shows the shop's own name, remembered from the last time. */
export function nameSplash(): void {
  const name = localStorage.getItem(NAME_KEY);
  const el = document.getElementById('splash-name');
  if (name && el) el.textContent = name;
}

export function rememberShopName(name: string): void {
  localStorage.setItem(NAME_KEY, name);
}

/** Called when there is something to show underneath. Calling it again does nothing. */
export function finishSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash || splash.dataset['done']) return;
  splash.dataset['done'] = '1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = calm ? 0 : Math.max(0, SHOW_MS - performance.now());
  setTimeout(() => {
    splash.classList.add('leaving');
    setTimeout(() => splash.remove(), LEAVE_MS);
  }, wait);
}
