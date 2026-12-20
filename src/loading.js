// The loading screen. #loading is in the page from the start, in front of everything; it stays up until every
// part of the page that is still being made has said it is ready, so nothing is seen arriving late: the world
// and its textures, the pictures on the buttons, the lit wood and stone of the interface, the menu's sign.
//
//   waitFor(promise, name)   one more thing to wait for (it counts as ready whether it succeeds or fails).
//                      When it arrives is marked on the page's timeline as `loaded:name`, for looking into a slow start.
//   setProgress(f)     how far along (0 to 1) the thing now being made is, for a long one made in many steps
//   allAsked()         everything there is to wait for has been named: lift the screen as soon as it is all ready
//   loadingNow()       true until the screen has lifted (the game holds its clock still meanwhile)

const el = document.getElementById('loading');
let total = 0, done = 0, part = 0, shown = 0, armed = false, lifted = !el;

function paint() {
  shown = Math.max(shown, lifted ? 1 : total ? Math.min(1, (done + part) / total) : 0);
  el?.style.setProperty('--p', shown.toFixed(3));
}

function lift() {
  if (lifted) return;
  lifted = true;
  performance.mark('loaded:all');
  paint();
  // two pictures later, so that what was made last has been drawn underneath
  const go = () => { el.classList.add('done'); setTimeout(() => el.remove(), 700); };
  const t = setTimeout(go, 400); // (frames do not come to a tab that is out of sight)
  requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); go(); }));
}

export function waitFor(promise, name = '') {
  total++;
  const end = () => { done++; part = 0; if (name) performance.mark(`loaded:${name}`); paint(); if (armed && done >= total) lift(); };
  Promise.resolve(promise).then(end, end);
  paint();
  return promise;
}

export function setProgress(f) { part = Math.max(0, Math.min(0.999, f)); paint(); }
export function allAsked() { armed = true; if (done >= total) lift(); }
export const loadingNow = () => !lifted;

setTimeout(lift, 30000); // whatever has gone wrong, the page is not held behind the screen for ever
