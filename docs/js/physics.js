// One qubit starts in |0>. A noisy X gate runs n times and the result is
// compared with ideal X^n, so the target is |0> for even n and |1> for odd n.
// Both noise models are calibrated to the same average gate fidelity F.

/** Extra-X probability p that gives average gate fidelity F. F = 1 - 2p/3. */
export const flipProbability = (F) => (3 * (1 - F)) / 2;

/** Overrotation angle theta (radians) with the same F: sin^2(theta/2) = p. */
export const overrotation = (p) => 2 * Math.asin(Math.sqrt(p));

/** Independent random extra X after each gate: P(wrong) = (1 - (1-2p)^n) / 2. */
export const stochasticError = (n, p) => (1 - (1 - 2 * p) ** n) / 2;

/** The same small overrotation about X every time: P(wrong) = sin^2(n asin sqrt p). */
export const coherentError = (n, p) => Math.sin(n * Math.asin(Math.sqrt(p))) ** 2;

/** Smallest whole n with error(n) >= threshold, or null. */
export function firstCrossing(error, threshold, max = 100000) {
  for (let n = 0; n <= max; n++) if (error(n) >= threshold) return n;
  return null;
}

// --- Independent check: apply the gates one by one instead of using the formulas.

/** State vector [re0, im0, re1, im1] through n gates RX(pi + theta). */
export function simulateCoherent(n, p) {
  const half = (Math.PI + overrotation(p)) / 2;
  const c = Math.cos(half), s = Math.sin(half);
  let [a, b, d, e] = [1, 0, 0, 0];
  // RX(phi) = [[c, -i s], [-i s, c]]
  for (let k = 0; k < n; k++) [a, b, d, e] = [c * a + s * e, c * b - s * d, c * d + s * b, c * e - s * a];
  return n % 2 ? a * a + b * b : d * d + e * e;
}

/** Populations through n gates: ideal X, then an extra X with probability p. */
export function simulateStochastic(n, p) {
  let [p0, p1] = [1, 0];
  for (let k = 0; k < n; k++) {
    [p0, p1] = [p1, p0];
    [p0, p1] = [(1 - p) * p0 + p * p1, (1 - p) * p1 + p * p0];
  }
  return n % 2 ? p0 : p1;
}
