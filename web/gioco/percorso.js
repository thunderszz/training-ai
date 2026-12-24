// Finds the way between the furniture: a 20 cm grid, A*, then needless turns are straightened.
const P = .2, X0 = -8.8, Z0 = -5.8, W = 89, H = 59, RAGGIO = .24;

export function creaPercorso(ostacoli) {
  const pieno = new Uint8Array(W * H);
  const cella = (x, z) => [Math.round((x - X0) / P), Math.round((z - Z0) / P)];
  const punto = (i, j) => [X0 + i * P, Z0 + j * P];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const [x, z] = punto(i, j); if (ostacoli.some(([a, b, c, d]) => x > a - RAGGIO && x < c + RAGGIO && z > b - RAGGIO && z < d + RAGGIO)) pieno[j * W + i] = 1; }
  const libero = (i, j) => i >= 0 && j >= 0 && i < W && j < H && !pieno[j * W + i];
  const vicino = (x, z) => {
    const [i, j] = cella(x, z); if (libero(i, j)) return [i, j];
    let m = null, dm = 1e9; for (let b = Math.max(0, j - 9); b < Math.min(H, j + 10); b++) for (let a = Math.max(0, i - 9); a < Math.min(W, i + 10); a++) if (libero(a, b)) { const d = (a - i) ** 2 + (b - j) ** 2; if (d < dm) { dm = d; m = [a, b]; } }
    return m;
  };
  const vista = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2.5); for (let k = 0; k <= n; k++) if (!libero(Math.round(a[0] + (b[0] - a[0]) * k / n), Math.round(a[1] + (b[1] - a[1]) * k / n))) return false; return true; };
  return {
    libero: (x, z) => libero(...cella(x, z)),
    /* From point a to point b. The last step may enter an obstacle: it is needed to sit down. */
    strada([ax, az], [bx, bz]) {
      const a = vicino(ax, az), b = vicino(bx, bz); if (!a || !b) return [[bx, bz]];
      const id = ([i, j]) => j * W + i, costo = new Map([[id(a), 0]]), da = new Map(), aperti = [[0, a]], fatti = new Set();
      while (aperti.length) {
        let m = 0; for (let k = 1; k < aperti.length; k++) if (aperti[k][0] < aperti[m][0]) m = k;
        const [, c] = aperti.splice(m, 1)[0], ic = id(c); if (ic === id(b)) break; if (fatti.has(ic)) continue; fatti.add(ic);
        for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
          if (!di && !dj) continue; const n = [c[0] + di, c[1] + dj]; if (!libero(...n) || (di && dj && (!libero(c[0] + di, c[1]) || !libero(c[0], c[1] + dj)))) continue;
          const g = costo.get(ic) + Math.hypot(di, dj), k = id(n); if (g < (costo.get(k) ?? 1e9)) { costo.set(k, g); da.set(k, c); aperti.push([g + Math.hypot(b[0] - n[0], b[1] - n[1]), n]); }
        }
      }
      const via = [b]; let c = b; while (da.has(id(c)) && id(c) !== id(a)) { c = da.get(id(c)); via.unshift(c); }
      const dritta = [via[0]]; for (let i = 0; i < via.length - 1;) { let j = via.length - 1; while (j > i + 1 && !vista(via[i], via[j])) j--; dritta.push(via[j]); i = j; }
      return [...dritta.slice(1).map(q => punto(...q)), [bx, bz]];
    }
  };
}
