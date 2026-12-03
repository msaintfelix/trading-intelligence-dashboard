import type { FeatureName } from "./features.js";

export interface TrainingRowLike {
  features: Record<FeatureName, number>;
  target: number;
}

export interface RidgeModel {
  featureNames: FeatureName[];
  means: number[];
  stds: number[];
  weights: number[];
  intercept: number;
  r2: number;
  samples: number;
}

function solveLinearSystem(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    }
    if (Math.abs(m[pivot][col]) < 1e-12) continue;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) {
        m[r][c] -= factor * m[col][c];
      }
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    x[i] = Math.abs(m[i][i]) < 1e-12 ? 0 : m[i][n] / m[i][i];
  }
  return x;
}

export function trainRidge(rows: TrainingRowLike[], featureNames: FeatureName[], lambda = 1): RidgeModel {
  const n = rows.length;
  const p = featureNames.length;
  const means = featureNames.map((f) => rows.reduce((acc, r) => acc + r.features[f], 0) / n);
  const stds = featureNames.map((f, j) => {
    const m = means[j];
    const variance = rows.reduce((acc, r) => acc + (r.features[f] - m) ** 2, 0) / n;
    return Math.sqrt(variance) || 1;
  });
  const xs = rows.map((r) => featureNames.map((f, j) => (r.features[f] - means[j]) / stds[j]));
  const ys = rows.map((r) => r.target);

  const size = p + 1;
  const a: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const b: number[] = new Array<number>(size).fill(0);
  a[0][0] = n;
  b[0] = ys.reduce((acc, y) => acc + y, 0);
  for (let j = 0; j < p; j++) {
    const colSum = xs.reduce((acc, x) => acc + x[j], 0);
    a[0][j + 1] = colSum;
    a[j + 1][0] = colSum;
    b[j + 1] = xs.reduce((acc, x, i) => acc + x[j] * ys[i], 0);
    for (let k = 0; k < p; k++) {
      a[j + 1][k + 1] = xs.reduce((acc, x) => acc + x[j] * x[k], 0) + (j === k ? lambda : 0);
    }
  }
  const beta = solveLinearSystem(a, b);

  const preds = xs.map((x) => beta[0] + x.reduce((acc, v, j) => acc + v * beta[j + 1], 0));
  const yMean = ys.reduce((acc, y) => acc + y, 0) / n;
  const ssRes = ys.reduce((acc, y, i) => acc + (y - preds[i]) ** 2, 0);
  const ssTot = ys.reduce((acc, y) => acc + (y - yMean) ** 2, 0);
  const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;

  return {
    featureNames,
    means,
    stds,
    weights: beta.slice(1),
    intercept: beta[0],
    r2,
    samples: n
  };
}

const MAX_DAILY_MOVE = 0.1;

export function predictReturn(model: RidgeModel, features: Record<FeatureName, number>): number {
  let r = model.intercept;
  for (let j = 0; j < model.featureNames.length; j++) {
    const z = (features[model.featureNames[j]] - model.means[j]) / model.stds[j];
    r += model.weights[j] * z;
  }
  return Math.max(-MAX_DAILY_MOVE, Math.min(MAX_DAILY_MOVE, r));
}

export interface Contribution {
  name: FeatureName;
  featureValue: number;
  contribution: number;
}

export function contributions(model: RidgeModel, features: Record<FeatureName, number>): Contribution[] {
  return model.featureNames.map((name, j) => {
    const z = (features[name] - model.means[j]) / model.stds[j];
    return { name, featureValue: features[name], contribution: model.weights[j] * z };
  });
}
