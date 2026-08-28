const Z_ALPHA = { '90': 1.645, '95': 1.96, '99': 2.576 };
const Z_BETA_80 = 0.842;

export function calcSampleSize(baseline, mde, significance = '95') {
  const p1    = baseline / 100;
  const p2    = (baseline + mde) / 100;
  if (p1 <= 0 || p2 <= 0 || p2 > 1 || p1 >= p2) return null;
  const pBar  = (p1 + p2) / 2;
  const zA    = Z_ALPHA[significance] ?? 1.96;
  const zB    = Z_BETA_80;
  const n     = (Math.pow(zA + zB, 2) * 2 * pBar * (1 - pBar)) / Math.pow(p2 - p1, 2);
  return Math.ceil(n);
}

export function calcDuration(samplePerVariant, numVariants, dailySubjects) {
  if (!dailySubjects || dailySubjects <= 0) return null;
  const total = samplePerVariant * numVariants;
  return Math.ceil(total / dailySubjects);
}

export function generateId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function lsGet(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : []; } catch { return []; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* storage unavailable */ } }

const LS_KEY = 'pr_experiments';

export function loadExperiments()           { return lsGet(LS_KEY); }
export function saveExperiment(exp)         { const all = lsGet(LS_KEY).filter(e => e.id !== exp.id); lsSet(LS_KEY, [exp, ...all]); }
export function updateExperiment(id, patch) { const all = lsGet(LS_KEY).map(e => e.id === id ? { ...e, ...patch } : e); lsSet(LS_KEY, all); return all.find(e => e.id === id); }
export function deleteExperiment(id)        { lsSet(LS_KEY, lsGet(LS_KEY).filter(e => e.id !== id)); }
