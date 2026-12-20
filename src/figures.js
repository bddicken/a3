// Figures modelled ahead of time, on other threads.
//
// The first villager of a kind, a build and a set of colours has to be modelled before it can be drawn, and
// that is some tens of milliseconds of work. Done on the page's own thread the picture stops for it: a
// stutter each time somebody new steps out of a door, a quarter of a second when an enemy company marches
// in, and seconds of every level's loading with nothing else able to go on meanwhile. Here the work is
// handed to a few helpers; whoever is wanted is asked for with wantFigure, and is in the picture a frame
// or two after the answer comes back.
//
// Where there are no helpers to be had (an old browser, a page opened from a file) wantFigure says yes
// straight away and the figure is modelled on the spot, as it always was.

import { figureKey, figureMade, figureAlbedo, unpackFigure, peopleEpoch } from './people.js';

const jobs = new Map(); // key -> the order for it, while it is being made
const queue = [];
let crew = null, broken = typeof Worker === 'undefined', nextId = 1;

function giveUp(why) {
  if (!broken) console.warn('figures: modelling on the page from here on', why || '');
  broken = true;
  for (const hand of crew || []) hand.w.terminate();
  crew = null; queue.length = 0; jobs.clear();
}

function hire() {
  crew = [];
  const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  try {
    for (let i = 0; i < n; i++) {
      const hand = { w: new Worker(new URL('./figures-worker.js', import.meta.url), { type: 'module' }), job: null };
      hand.w.onmessage = (e) => {
        const job = hand.job;
        hand.job = null;
        if (!job || e.data.id !== job.id) return;
        if (e.data.error) { giveUp(e.data.error); return; }
        if (jobs.get(job.key) === job) {
          jobs.delete(job.key);
          if (job.epoch === peopleEpoch) unpackFigure(job.key, e.data.data);
        }
        pump();
      };
      hand.w.onerror = (e) => giveUp(e.message);
      crew.push(hand);
    }
  } catch (err) { giveUp(err); }
}

function pump() {
  for (const hand of crew || []) {
    if (hand.job) continue;
    let job = queue.shift();
    while (job && jobs.get(job.key) !== job) job = queue.shift(); // (an order that was withdrawn)
    if (!job) return;
    hand.job = job;
    hand.w.postMessage({ id: job.id, ...job.ask });
  }
}

// Is this figure ready to be made into a villager without a wait? If not it is put on order (once) and will be:
// ask again next frame.
export function wantFigure(kind, variant, mats, pal, team) {
  if (broken) return true;
  const key = figureKey(kind, variant, team);
  if (figureMade(key)) return true;
  let job = jobs.get(key);
  if (job && job.epoch === peopleEpoch) {
    if (performance.now() - job.t > 15000) { giveUp('no answer'); return true; }
    return false;
  }
  if (!crew) hire();
  if (broken) return true;
  job = { id: nextId++, key, epoch: peopleEpoch, t: performance.now(), ask: { kind, variant, pal, team: team ? { color: team.color, dark: team.dark, trim: team.trim } : null, albedo: figureAlbedo(mats) } };
  jobs.set(key, job);
  queue.push(job);
  pump();
  return false;
}

// How many figures are on order.
export const figuresOnOrder = () => jobs.size;
