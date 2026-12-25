import { decodeHeights, buildNormalMap, buildPyramid, halfHeights, sweepShadows } from './core.js';
import { makeAtmosphere } from './atmo.js';
// One small job runner used both inside the worker and, if workers are blocked, on the main thread.
export function makeJobs() {
  let hh, atm;
  return {
    load({ packed, rivers }) { const { h, lake } = decodeHeights(packed), nrm = buildNormalMap(h, lake, rivers), pyr = buildPyramid(h); hh = halfHeights(h); return { h, nrm, pyr }; },
    sun({ dir, light, alt, haze }) { if (!atm || atm.hz !== haze) { atm = makeAtmosphere(haze); atm.hz = haze; } const v = atm.view(Math.asin(dir[1]), alt), sh = sweepShadows(hh, light[0], light[1], light[2]); return { ...v, sh }; },
  };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const jobs = makeJobs();
  self.onmessage = (e) => { const { id, job, arg } = e.data; try { const r = jobs[job](arg), t = []; for (const v of Object.values(r)) if (v && v.buffer && v.length > 1000) t.push(v.buffer); self.postMessage({ id, r }, t); } catch (err) { self.postMessage({ id, err: String(err && err.stack || err) }); } };
}
