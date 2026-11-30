// Visualizaciones sin librerías: tabla-heatmap (HTML) y gráficos en <canvas>.
(function () {
  const CX = (window.CX = window.CX || {});
  const COLOR = { tinta: "#14242B", verde: "#17907F", verdeOsc: "#0F6B5E", naranja: "#E8590C", linea: "#CBD6D3", suave: "#6B7F85" };

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  CX.esc = esc;

  // Heatmap como tabla. valores: matriz a pintar; M: puntajes reales (para marcar lo que no se vio)
  CX.tablaMatriz = function (el, usuarios, catalogo, M, valores, opciones = {}) {
    const mostrandoPred = !!opciones.pred;
    let h = '<div class="scroll-x"><table class="heat"><thead><tr><th></th>';
    catalogo.forEach((p) => { h += `<th class="rot"><span>${esc(p.corto)}</span></th>`; });
    h += "</tr></thead><tbody>";
    usuarios.forEach((u, i) => {
      h += `<tr${opciones.yo === i ? ' class="yo"' : ""}><th scope="row">${esc(u)}</th>`;
      catalogo.forEach((p, j) => {
        const v = valores[i][j];
        const visto = M[i][j] > 0;
        if (!mostrandoPred && !visto) { h += '<td class="nv" title="No la vio"></td>'; return; }
        // Escala divergente centrada en 3: naranja = no gustó, verde = gustó
        const d = Math.max(-1, Math.min(1, (v - 3) / 2));
        const fondo = d >= 0 ? `hsl(172, ${28 + 47 * d}%, ${94 - 52 * d}%)` : `hsl(22, ${45 + 40 * -d}%, ${92 + 32 * d * 0.9}%)`;
        const claro = d > 0.55;
        const cls = mostrandoPred && !visto ? "pr" : "";
        h += `<td class="${cls}" style="background:${fondo};color:${claro ? "#fff" : COLOR.tinta}" title="${esc(u)} · ${esc(p.titulo)}">${v.toFixed(mostrandoPred ? 1 : 0)}</td>`;
      });
      h += "</tr>";
    });
    h += "</tbody></table></div>";
    el.innerHTML = h;
  };

  function preparar(canvas) {
    const ancho = canvas.clientWidth || 600;
    const alto = Number(canvas.dataset.h) || 360;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(ancho * dpr);
    canvas.height = Math.round(alto * dpr);
    canvas.style.height = alto + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, ancho, alto);
    ctx.font = '12px "Instrument Sans", system-ui, sans-serif';
    return { ctx, w: ancho, h: alto };
  }

  // Mapa 2D: usuarios (círculos) y películas (rombos) en el espacio de gustos
  CX.mapa = function (canvas, datos) {
    const { usuarios, catalogo, Uk, Vk, ejes, yo, gemelo } = datos;
    const { ctx, w, h } = preparar(canvas);
    const [a, b] = ejes;
    const pu = Uk.map((f) => [f[a] || 0, f[b] || 0]);
    const pv = Vk.map((f) => [f[a] || 0, f[b] || 0]);
    const todos = pu.concat(pv);
    const max = Math.max(1e-9, ...todos.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
    const pad = 54;
    const X = (x) => w / 2 + (x / max) * (w / 2 - pad);
    const Y = (y) => h / 2 - (y / max) * (h / 2 - pad / 1.5);

    ctx.strokeStyle = COLOR.linea; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(8, h / 2); ctx.lineTo(w - 8, h / 2); ctx.moveTo(w / 2, 8); ctx.lineTo(w / 2, h - 8); ctx.stroke();
    ctx.fillStyle = COLOR.suave;
    ctx.textAlign = "right"; ctx.fillText(`factor ${a + 1} →`, w - 10, h / 2 - 6);
    ctx.textAlign = "left"; ctx.fillText(`factor ${b + 1} ↑`, w / 2 + 8, 18);

    const ocupados = [];
    const choca = (r) => ocupados.some((o) => r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y) || r.x < 2 || r.x + r.w > w - 2 || r.y < 2 || r.y + r.h > h - 2;
    function etiqueta(texto, x, y, color, negrita, radio) {
      ctx.font = `${negrita ? "700 " : ""}12px "Instrument Sans", system-ui, sans-serif`;
      const tw = ctx.measureText(texto).width, th = 14;
      const r0 = radio + 3;
      const cand = [[r0, -th / 2], [-tw - r0, -th / 2], [-tw / 2, -th - r0 + 2], [-tw / 2, r0], [r0, -th - 2], [-tw - r0, r0 - 4], [r0, r0 - 4], [-tw - r0, -th - 2]];
      let elegido = cand[0];
      for (const c of cand) { if (!choca({ x: x + c[0], y: y + c[1], w: tw, h: th })) { elegido = c; break; } }
      ocupados.push({ x: x + elegido[0], y: y + elegido[1], w: tw, h: th });
      ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(texto, x + elegido[0], y + elegido[1] + 1);
      ctx.textBaseline = "alphabetic";
    }

    // Películas primero (quedan debajo), después usuarios
    pv.forEach((p, j) => {
      const x = X(p[0]), y = Y(p[1]);
      ctx.fillStyle = COLOR.naranja;
      ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill();
      ocupados.push({ x: x - 6, y: y - 6, w: 12, h: 12 });
    });
    pu.forEach((p, i) => {
      const x = X(p[0]), y = Y(p[1]);
      const esYo = i === yo, esGem = i === gemelo;
      ctx.fillStyle = esYo ? COLOR.tinta : COLOR.verde;
      ctx.beginPath(); ctx.arc(x, y, esYo ? 8 : 6, 0, Math.PI * 2); ctx.fill();
      if (esGem) { ctx.strokeStyle = COLOR.tinta; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.stroke(); }
      ocupados.push({ x: x - 8, y: y - 8, w: 16, h: 16 });
    });
    pu.forEach((p, i) => etiqueta(usuarios[i], X(p[0]), Y(p[1]), i === yo ? COLOR.tinta : COLOR.verdeOsc, true, 8));
    pv.forEach((p, j) => etiqueta(catalogo[j].corto, X(p[0]), Y(p[1]), "#B34508", false, 6));
  };

  // Barras (valores singulares) o línea (error vs k)
  CX.grafico = function (canvas, datos) {
    const { x, y, tipo, destacar, base, etiquetaY } = datos;
    const { ctx, w, h } = preparar(canvas);
    const izq = 44, der = 14, arr = 18, aba = 34;
    const ymax = Math.max(...y, base || 0) * 1.12 || 1;
    const ymin = tipo === "linea" ? Math.max(0, Math.min(...y, base ?? Infinity) * 0.85) : 0;
    const X = (i) => izq + ((i + 0.5) / x.length) * (w - izq - der);
    const Y = (v) => h - aba - ((v - ymin) / (ymax - ymin)) * (h - aba - arr);

    ctx.strokeStyle = COLOR.linea; ctx.lineWidth = 1; ctx.fillStyle = COLOR.suave; ctx.textAlign = "right";
    for (let t = 0; t <= 4; t++) {
      const v = ymin + ((ymax - ymin) * t) / 4;
      ctx.beginPath(); ctx.moveTo(izq, Y(v)); ctx.lineTo(w - der, Y(v)); ctx.stroke();
      ctx.fillText(v.toFixed(ymax - ymin < 3 ? 2 : v < 10 ? 1 : 0), izq - 6, Y(v) + 4);
    }
    ctx.textAlign = "center";
    x.forEach((xi, i) => ctx.fillText(xi, X(i), h - aba + 16));
    ctx.fillText(etiquetaY || "", w / 2, h - 4);

    if (tipo === "barras") {
      const bw = Math.min(40, ((w - izq - der) / x.length) * 0.6);
      y.forEach((v, i) => {
        ctx.fillStyle = destacar && i < destacar ? COLOR.verde : "#B9CFCB";
        ctx.fillRect(X(i) - bw / 2, Y(v), bw, Y(0) - Y(v));
      });
    } else {
      if (base != null && isFinite(base)) {
        ctx.setLineDash([6, 4]); ctx.strokeStyle = COLOR.naranja; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(izq, Y(base)); ctx.lineTo(w - der, Y(base)); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#B34508"; ctx.textAlign = "left";
        ctx.fillText("adivinar con el promedio", izq + 6, Y(base) - 6);
      }
      ctx.strokeStyle = COLOR.verde; ctx.lineWidth = 2.5; ctx.beginPath();
      y.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.stroke();
      const mejor = y.indexOf(Math.min(...y));
      y.forEach((v, i) => {
        ctx.fillStyle = i === mejor ? COLOR.tinta : COLOR.verde;
        ctx.beginPath(); ctx.arc(X(i), Y(v), i === mejor ? 6 : 4, 0, Math.PI * 2); ctx.fill();
      });
    }
  };
})();
