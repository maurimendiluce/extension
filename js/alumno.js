(function () {
  const CX = window.CX;
  const $ = (s) => document.querySelector(s);
  const peliculas = window.CATALOGO;
  const LS = "cx1d_alumno";
  const MIN_VISTAS = 3;
  const est = { sala: null, id: null, apodo: null, puntajes: {}, visibles: false, abierta: true, pestana: "puntuar", k: 3, filas: null, timer: null };

  // ---------- Entrar ----------
  function mostrar(vista) {
    $("#v-unirse").classList.toggle("oculto", vista !== "unirse");
    $("#v-sala").classList.toggle("oculto", vista !== "sala");
  }

  async function entrar(e) {
    e.preventDefault();
    const err = $("#error-unirse");
    err.textContent = "";
    const sala = $("#sala").value.trim().toUpperCase();
    const apodo = $("#apodo").value.trim();
    const boton = e.target.querySelector("button");
    boton.disabled = true;
    try {
      const id = await CX.api.unirse(sala, apodo);
      est.sala = sala; est.id = id; est.apodo = apodo; est.puntajes = {};
      CX.ls.set(LS, { sala, id, apodo });
      await abrirSala();
    } catch (ex) {
      err.textContent = CX.mensajeError(ex);
    } finally {
      boton.disabled = false;
    }
  }

  async function abrirSala() {
    mostrar("sala");
    $("#quien").textContent = `${est.apodo} · sala ${est.sala}`;
    dibujarLista();
    await refrescar();
    clearInterval(est.timer);
    est.timer = setInterval(refrescar, 4000);
  }

  async function refrescar() {
    try {
      const s = await CX.api.estado(est.id);
      est.abierta = s.abierta;
      est.puntajes = Object.assign({}, s.puntajes || {}, est.puntajes);
      const cambio = est.visibles !== s.visibles;
      est.visibles = s.visibles;
      actualizarProgreso();
      $("#t-resultados").disabled = !est.visibles;
      if (cambio && est.visibles) { $("#t-resultados").textContent = "Resultados ✓"; }
      if (est.pestana === "resultados") await dibujarResultados();
    } catch (ex) {
      if (String(ex.message || "").includes("participante_inexistente")) {
        CX.ls.del(LS); clearInterval(est.timer); location.reload();
      }
    }
  }

  // ---------- Puntuar ----------
  function dibujarLista() {
    const cont = $("#lista-pelis");
    cont.innerHTML = "";
    peliculas.forEach((p) => {
      const art = document.createElement("article");
      art.className = "peli";
      art.dataset.id = p.id;
      art.innerHTML = `<h3>${CX.esc(p.titulo)}</h3>
        <p class="meta">${p.tipo} · ${p.anio} · ${p.genero}</p>
        <div class="escala" role="radiogroup" aria-label="Puntaje para ${CX.esc(p.titulo)}">
          <div class="nums">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-v="${n}" role="radio" aria-label="${n} de 5">${n}</button>`).join("")}</div>
          <button type="button" class="nov" data-v="0" role="radio">No la vi</button>
        </div>`;
      art.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => puntuar(p.id, Number(b.dataset.v))));
      cont.appendChild(art);
      pintar(p.id);
    });
  }

  function pintar(id) {
    const art = document.querySelector(`.peli[data-id="${id}"]`);
    if (!art) return;
    const v = est.puntajes[id] || 0;
    art.classList.toggle("puntuada", v > 0);
    art.querySelectorAll(".nums button").forEach((b) => {
      b.classList.toggle("lleno", Number(b.dataset.v) <= v);
      b.setAttribute("aria-checked", Number(b.dataset.v) === v ? "true" : "false");
    });
    const nov = art.querySelector(".nov");
    nov.classList.toggle("activo", v === 0);
    nov.setAttribute("aria-checked", v === 0 ? "true" : "false");
  }

  async function puntuar(id, valor) {
    const anterior = est.puntajes[id] || 0;
    if (anterior === valor) return;
    est.puntajes[id] = valor;
    pintar(id); actualizarProgreso();
    try {
      await CX.api.puntuar(est.id, id, valor);
    } catch (ex) {
      est.puntajes[id] = anterior;
      pintar(id); actualizarProgreso();
      alert(CX.mensajeError(ex));
    }
  }

  function actualizarProgreso() {
    const vistas = peliculas.filter((p) => (est.puntajes[p.id] || 0) > 0).length;
    $("#contador").textContent = `Viste ${vistas} de ${peliculas.length}`;
    $("#barra-prog").style.width = (vistas / peliculas.length) * 100 + "%";
    peliculas.forEach((p) => pintar(p.id));
  }

  // ---------- Resultados ----------
  function pestana(nombre) {
    est.pestana = nombre;
    $("#t-puntuar").setAttribute("aria-selected", nombre === "puntuar");
    $("#t-resultados").setAttribute("aria-selected", nombre === "resultados");
    $("#p-puntuar").classList.toggle("oculto", nombre !== "puntuar");
    $("#p-resultados").classList.toggle("oculto", nombre !== "resultados");
    if (nombre === "resultados") dibujarResultados();
  }

  async function dibujarResultados() {
    const vacio = $("#res-vacio"), cont = $("#res-contenido");
    try {
      est.filas = await CX.api.matriz(est.id);
    } catch (ex) {
      vacio.textContent = CX.mensajeError(ex); vacio.classList.remove("oculto"); cont.classList.add("oculto"); return;
    }
    const { usuarios, M } = CX.desdeFilas(est.filas, peliculas);
    const yo = usuarios.indexOf(est.apodo);
    // Solo participan quienes puntuaron algo; yo tengo que tener un mínimo
    const activos = usuarios.map((_, i) => i).filter((i) => i === yo || CX.cantVistas(M[i]) >= MIN_VISTAS);
    if (yo < 0 || CX.cantVistas(M[yo]) < MIN_VISTAS || activos.length < 3) {
      vacio.textContent = `Para ver resultados puntuá al menos ${MIN_VISTAS} películas que hayas visto, y que haya 3 personas con puntajes en la sala.`;
      vacio.classList.remove("oculto"); cont.classList.add("oculto"); return;
    }
    vacio.classList.add("oculto"); cont.classList.remove("oculto");
    const us = activos.map((i) => usuarios[i]);
    const Ma = activos.map((i) => M[i]);
    const yoA = activos.indexOf(yo);
    const r = CX.rango(Ma);
    const slider = $("#k");
    slider.max = Math.max(2, Math.min(5, r));
    est.k = Math.max(2, Math.min(est.k, Number(slider.max)));
    slider.value = est.k; $("#k-valor").textContent = est.k;

    const mod = CX.ajustar(Ma, est.k, "centrado");
    const recs = CX.recomendar(Ma, mod.pred, yoA, 3);
    $("#recs").innerHTML = recs.map((x) => {
      const p = peliculas[x.j];
      return `<li><span><strong>${CX.esc(p.titulo)}</strong> <span class="chip">${p.genero}</span></span><span class="puntaje">≈ ${x.valor.toFixed(1)} ★</span></li>`;
    }).join("") || '<li class="suave">Ya puntuaste todo el catálogo.</li>';
    const g = CX.gemelo(mod.pred, yoA);
    if (g) {
      $("#gemelo-nombre").textContent = us[g.u];
      $("#gemelo-detalle").textContent = `Parecido: ${Math.round(Math.max(0, g.sim) * 100)} %. Sus gustos se mueven en la misma dirección que los tuyos.`;
    }
    CX.mapa($("#mapa"), { usuarios: us, catalogo: peliculas, Uk: mod.Uk, Vk: mod.Vk, ejes: [0, 1], yo: yoA, gemelo: g ? g.u : -1 });
  }

  // ---------- Inicio ----------
  async function iniciar() {
    const params = new URLSearchParams(location.search);
    if (params.get("sala")) $("#sala").value = params.get("sala").toUpperCase();
    $("#form-unirse").addEventListener("submit", entrar);
    $("#t-puntuar").addEventListener("click", () => pestana("puntuar"));
    $("#t-resultados").addEventListener("click", () => pestana("resultados"));
    $("#k").addEventListener("input", (e) => { est.k = Number(e.target.value); $("#k-valor").textContent = est.k; dibujarResultados(); });
    window.addEventListener("resize", () => { if (est.pestana === "resultados" && est.filas) dibujarResultados(); });
    if (!CX.configurado) { $("#sin-config").classList.remove("oculto"); $("#form-unirse button").disabled = true; return; }
    const guardado = CX.ls.get(LS);
    const pedida = (params.get("sala") || "").toUpperCase();
    if (guardado && guardado.id && (!pedida || pedida === guardado.sala)) {
      est.sala = guardado.sala; est.id = guardado.id; est.apodo = guardado.apodo;
      try { await CX.api.estado(est.id); await abrirSala(); return; } catch (ex) { CX.ls.del(LS); }
    }
  }
  iniciar();
})();
