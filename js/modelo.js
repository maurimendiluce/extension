// Modelo de recomendación con SVD. Convención: M[i][j] = puntaje de 1 a 5, o 0 si el usuario no vio la película.
(function () {
  const CX = (window.CX = window.CX || {});

  // Generador pseudoaleatorio con semilla (para que las pruebas se puedan repetir)
  CX.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  CX.rango = (M) => Math.min(M.length, M[0].length);
  CX.cantVistas = (fila) => fila.reduce((s, v) => s + (v > 0 ? 1 : 0), 0);

  // modo "ceros":    SVD directo sobre M (como en el notebook; el 0 cuenta como un puntaje bajo)
  // modo "centrado": a cada puntaje visto se le resta el promedio de ese usuario; lo no visto queda en 0
  CX.ajustar = function (M, k, modo) {
    const m = M.length, n = M[0].length;
    let tot = 0, cnt = 0;
    const mu = M.map((fila) => {
      let s = 0, c = 0;
      fila.forEach((v) => { if (v > 0) { s += v; c++; } });
      tot += s; cnt += c;
      return c ? s / c : null;
    });
    const global = cnt ? tot / cnt : 3;
    for (let i = 0; i < m; i++) if (mu[i] === null) mu[i] = global;

    const centrado = modo === "centrado";
    const A = M.map((fila, i) => fila.map((v) => (v > 0 ? (centrado ? v - mu[i] : v) : 0)));
    const { U, S, V } = CX.svd(A);
    const r = S.length;
    k = Math.max(1, Math.min(k, r));

    // Fijamos el signo de cada componente para que el gráfico no "salte" entre actualizaciones
    for (let t = 0; t < r; t++) {
      let suma = 0;
      for (let j = 0; j < n; j++) suma += V[j][t];
      if (suma < 0) {
        for (let j = 0; j < n; j++) V[j][t] = -V[j][t];
        for (let i = 0; i < m; i++) U[i][t] = -U[i][t];
      }
    }

    const pred = Array.from({ length: m }, () => new Array(n).fill(0));
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let t = 0; t < k; t++) s += U[i][t] * S[t] * V[j][t];
        if (centrado) s += mu[i];
        pred[i][j] = Math.max(centrado ? 1 : 0, Math.min(5, s));
      }
    }
    const Uk = U.map((fila) => fila.map((x, t) => x * Math.sqrt(S[t])));
    const Vk = V.map((fila) => fila.map((x, t) => x * Math.sqrt(S[t])));
    return { pred, U, S, V, Uk, Vk, mu, k, modo, rango: r };
  };

  // Las n películas que el usuario i no vio con mayor puntaje predicho
  CX.recomendar = function (M, pred, i, n = 3) {
    const out = [];
    for (let j = 0; j < M[i].length; j++) if (!(M[i][j] > 0)) out.push({ j, valor: pred[i][j] });
    return out.sort((a, b) => b.valor - a.valor).slice(0, n);
  };

  // Usuario más parecido: correlación entre filas de predicciones (le saca a cada uno su "promedio")
  CX.gemelo = function (pred, i) {
    const centrar = (v) => { const m = v.reduce((s, x) => s + x, 0) / v.length; return v.map((x) => x - m); };
    const a = centrar(pred[i]);
    const na = Math.sqrt(a.reduce((s, x) => s + x * x, 0));
    let mejor = null;
    for (let u = 0; u < pred.length; u++) {
      if (u === i) continue;
      const b = centrar(pred[u]);
      const nb = Math.sqrt(b.reduce((s, x) => s + x * x, 0));
      if (na < 1e-9 || nb < 1e-9) continue;
      const sim = a.reduce((s, x, j) => s + x * b[j], 0) / (na * nb);
      if (!mejor || sim > mejor.sim) mejor = { u, sim };
    }
    return mejor;
  };

  function rmseOculto(Mmasc, Mreal, ocultos, k, modo) {
    const { pred } = CX.ajustar(Mmasc, k, modo);
    let s = 0;
    ocultos.forEach(([i, j]) => { s += (pred[i][j] - Mreal[i][j]) ** 2; });
    return Math.sqrt(s / ocultos.length);
  }

  // Esconde ~frac de los puntajes conocidos, predice y mide el error (RMSE) para cada k.
  CX.curvaError = function (M, modo, reps = 20, frac = 0.2, seed = 11) {
    const rng = CX.rng(seed);
    const m = M.length, n = M[0].length;
    const r = CX.rango(M);
    const ks = Array.from({ length: r }, (_, t) => t + 1);
    const acum = new Array(r).fill(0);
    let base = 0;
    let usadas = 0;
    for (let rep = 0; rep < reps; rep++) {
      const vistos = [];
      for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) if (M[i][j] > 0) vistos.push([i, j]);
      for (let a = vistos.length - 1; a > 0; a--) {
        const b = Math.floor(rng() * (a + 1));
        [vistos[a], vistos[b]] = [vistos[b], vistos[a]];
      }
      const meta = Math.max(1, Math.floor(vistos.length * frac));
      const restantes = M.map((f) => CX.cantVistas(f));
      const ocultos = [];
      for (const [i, j] of vistos) {
        if (ocultos.length >= meta) break;
        if (restantes[i] > 2) { ocultos.push([i, j]); restantes[i]--; }
      }
      if (!ocultos.length) continue;
      const Mm = M.map((f) => f.slice());
      ocultos.forEach(([i, j]) => { Mm[i][j] = 0; });
      for (let t = 0; t < r; t++) acum[t] += rmseOculto(Mm, M, ocultos, t + 1, modo);
      // Referencia: "adivinar" con el promedio de lo que ese usuario sí puntuó
      let sb = 0;
      ocultos.forEach(([i, j]) => {
        const vs = Mm[i].filter((v) => v > 0);
        sb += (vs.reduce((a, b) => a + b, 0) / vs.length - M[i][j]) ** 2;
      });
      base += Math.sqrt(sb / ocultos.length);
      usadas++;
    }
    return { ks, rmse: acum.map((x) => (usadas ? x / usadas : NaN)), base: usadas ? base / usadas : NaN };
  };

  // Esconde un puntaje al azar y muestra cuánto se acerca la predicción
  CX.ocultarUno = function (M, k, modo, rng) {
    const cand = [];
    M.forEach((f, i) => { if (CX.cantVistas(f) >= 3) f.forEach((v, j) => { if (v > 0) cand.push([i, j]); }); });
    if (!cand.length) return null;
    const [i, j] = cand[Math.floor(rng() * cand.length)];
    const Mm = M.map((f) => f.slice());
    Mm[i][j] = 0;
    const { pred } = CX.ajustar(Mm, k, modo);
    return { i, j, real: M[i][j], pred: pred[i][j] };
  };

  // Arma la matriz a partir de filas {apodo, pelicula, puntaje} (pelicula puede ser null si todavía no puntuó nada)
  CX.desdeFilas = function (filas, catalogo) {
    const col = Object.fromEntries(catalogo.map((p, j) => [p.id, j]));
    const orden = [];
    const idx = {};
    filas.forEach((f) => { if (!(f.apodo in idx)) { idx[f.apodo] = orden.length; orden.push(f.apodo); } });
    const M = orden.map(() => new Array(catalogo.length).fill(0));
    filas.forEach((f) => {
      if (f.pelicula && f.pelicula in col) M[idx[f.apodo]][col[f.pelicula]] = Number(f.puntaje) || 0;
    });
    return { usuarios: orden, M };
  };

  // CSV listo para pandas: una fila por usuario, una columna por película, 0 = no la vio
  CX.csv = function (usuarios, catalogo, M) {
    const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const lineas = [["apodo", ...catalogo.map((p) => p.titulo)].map(esc).join(",")];
    usuarios.forEach((u, i) => lineas.push([esc(u), ...M[i]].join(",")));
    return lineas.join("\n") + "\n";
  };

  // Datos de ejemplo: cada chico tiene 2 géneros favoritos y 1 que no le gusta
  CX.demo = function (n = 10, seed = 7) {
    const rng = CX.rng(seed);
    const cat = window.CATALOGO;
    const generos = [...new Set(cat.map((p) => p.genero))];
    const nombres = ["Mica", "Tomi", "Lu", "Nacho", "Cande", "Fede", "Sofi", "Juan", "Valen", "Agus", "Rochi", "Beni"].slice(0, n);
    const gauss = () => { let s = 0; for (let a = 0; a < 6; a++) s += rng(); return (s - 3) / 0.7; };
    const popular = cat.map(() => gauss() * 0.3);
    const M = nombres.map((_, u) => {
      const pool = generos.slice();
      const pick = () => pool.splice(Math.floor(rng() * pool.length), 1)[0];
      const favs = [pick(), pick()];
      const malo = pick();
      let fila;
      do {
        fila = cat.map((p, j) => {
          const fav = favs.includes(p.genero);
          const vio = rng() < (fav ? 0.8 : 0.5);
          if (!vio) return 0;
          const v = 3 + (fav ? 1.8 : 0) - (p.genero === malo ? 1.8 : 0) + popular[j] + gauss() * 0.4;
          return Math.max(1, Math.min(5, Math.round(v)));
        });
      } while (CX.cantVistas(fila) < 6);
      return fila;
    });
    return { usuarios: nombres, M };
  };
})();
