import { SHOP } from '../domain/shop';

/** Long enough to see the tide come in; after this the program never makes anybody wait. */
const SHOW_MS = 1300;
const LEAVE_MS = 280;

/** The start-up screen lives in index.html, so it shows before the program has loaded. */
export function nameSplash(): void {
  const el = document.getElementById('splash-name');
  if (el) el.textContent = SHOP.name;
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
