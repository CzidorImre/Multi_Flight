import { decodeHeights, buildNormalMap, buildPyramid, halfHeights, sweepShadows } from './core.js';
import { makeAtmosphere } from './atmo.js';
import { unpackLines, unpackBuildings, buildStrips, buildAreas, busyMap } from './lines.js';
// One small job runner used both inside the worker and, if workers are blocked, on the main thread.
export function makeJobs() {
  let hh, atm;
  return {
    // roads and everything else that is painted on the ground
    lines({ packed, houses, list, boxes }) {
      const d = packed ? unpackLines(packed) : { lines: list, areas: [], trees: [], power: [] }, b = houses ? unpackBuildings(houses) : null;
      if (b) { boxes = new Float32Array(b.n * 5); for (let i = 0; i < b.n; i++) for (let k = 0; k < 5; k++) boxes[i * 5 + k] = b.f[i * 7 + k]; }
      return { tiles: buildStrips(d.lines), areas: buildAreas(d.areas), trees: new Float32Array(d.trees), power: d.power, bridges: d.lines.filter((l) => l.f & 4), roads: d.lines.filter((l) => l.k < 3 && l.p.length > 5), lots: d.areas.filter((a) => a.k === 0), busy: busyMap(d.lines, boxes, d.areas), houses: b };
    },
    load({ packed, rivers }) { const { h, lake, shore } = decodeHeights(packed), nrm = buildNormalMap(h, lake, rivers || [], shore), pyr = buildPyramid(h); hh = halfHeights(h); return { h, nrm, pyr }; },
    sun({ dir, light, alt, haze }) { if (!atm || atm.hz !== haze) { atm = makeAtmosphere(haze); atm.hz = haze; } const v = atm.view(Math.asin(dir[1]), alt), sh = sweepShadows(hh, light[0], light[1], light[2]); return { ...v, sh }; },
  };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const jobs = makeJobs();
  self.onmessage = (e) => { const { id, job, arg } = e.data; try { const r = jobs[job](arg), t = new Set(), walk = (o) => { if (!o || typeof o !== 'object') return; if (ArrayBuffer.isView(o)) { if (o.byteLength > 4096 && o.byteLength === o.buffer.byteLength) t.add(o.buffer); } else for (const v of Object.values(o)) walk(v); }; walk(r); self.postMessage({ id, r }, [...t]); } catch (err) { self.postMessage({ id, err: String(err && err.stack || err) }); } };
}
