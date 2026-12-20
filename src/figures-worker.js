// The other end of figures.js: models one figure at a time, away from the page, and posts it back.
import { packFigure } from './people.js';

self.onmessage = (e) => {
  const { id, kind, variant, pal, team, albedo } = e.data;
  try {
    const { data, transfer } = packFigure(kind, variant, pal, team, albedo);
    self.postMessage({ id, data }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String(err?.stack || err) });
  }
};
