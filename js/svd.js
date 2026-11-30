// SVD por rotaciones de Jacobi de un lado (Hestenes). Alcanza de sobra para matrices chicas (curso de ~10 chicos).
// svd(A) devuelve {U, S, V} con A ≈ U · diag(S) · Vᵀ, S en orden decreciente.
(function () {
  const CX = (window.CX = window.CX || {});

  function transpose(A) {
    const m = A.length, n = A[0].length;
    const T = Array.from({ length: n }, () => new Array(m));
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) T[j][i] = A[i][j];
    return T;
  }

  function svd(A) {
    const m = A.length, n = A[0].length;
    if (m < n) {
      const r = svd(transpose(A));
      return { U: r.V, S: r.S, V: r.U };
    }
    const W = A.map((r) => r.slice());
    const V = Array.from({ length: n }, (_, i) => {
      const r = new Array(n).fill(0);
      r[i] = 1;
      return r;
    });
    const eps = 1e-12;
    for (let sweep = 0; sweep < 60; sweep++) {
      let rotado = false;
      for (let p = 0; p < n - 1; p++) {
        for (let q = p + 1; q < n; q++) {
          let a = 0, b = 0, g = 0;
          for (let i = 0; i < m; i++) {
            a += W[i][p] * W[i][p];
            b += W[i][q] * W[i][q];
            g += W[i][p] * W[i][q];
          }
          if (g === 0 || Math.abs(g) <= eps * Math.sqrt(a * b)) continue;
          rotado = true;
          const z = (b - a) / (2 * g);
          const t = (z >= 0 ? 1 : -1) / (Math.abs(z) + Math.sqrt(1 + z * z));
          const c = 1 / Math.sqrt(1 + t * t);
          const s = c * t;
          for (let i = 0; i < m; i++) {
            const up = W[i][p], uq = W[i][q];
            W[i][p] = c * up - s * uq;
            W[i][q] = s * up + c * uq;
          }
          for (let i = 0; i < n; i++) {
            const vp = V[i][p], vq = V[i][q];
            V[i][p] = c * vp - s * vq;
            V[i][q] = s * vp + c * vq;
          }
        }
      }
      if (!rotado) break;
    }
    const norma = new Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = 0; i < m; i++) s += W[i][j] * W[i][j];
      norma[j] = Math.sqrt(s);
    }
    const orden = norma.map((_, j) => j).sort((x, y) => norma[y] - norma[x]);
    const S = orden.map((j) => norma[j]);
    const U = Array.from({ length: m }, () => new Array(n).fill(0));
    const Vo = Array.from({ length: n }, () => new Array(n).fill(0));
    orden.forEach((j, t) => {
      for (let i = 0; i < m; i++) U[i][t] = norma[j] > 1e-12 ? W[i][j] / norma[j] : 0;
      for (let i = 0; i < n; i++) Vo[i][t] = V[i][j];
    });
    return { U, S, V: Vo };
  }

  CX.svd = svd;
})();
