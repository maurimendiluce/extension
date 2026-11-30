(function () {
  const CX = window.CX;
  const $ = (s) => document.querySelector(s);
  const cat = window.CATALOGO;
  const MIN_VISTAS = 3;
  const est = {
    demo: false, salas: [], sala: null, partIds: [], usuarios: [], M: [],
    tab: "participantes", modo: "centrado", k: 3, ejes: [0, 1], firma: "", timer: null,
    curva: null, curvaFirma: "", ocultado: null, rng: CX.rng(Date.now() % 100000)
  };

  const mostrarVista = (v) => {
    $("#v-login").classList.toggle("oculto", v !== "login");
    $("#v-panel").classList.toggle("oculto", v !== "panel");
    $("#btn-salir").classList.toggle("oculto", v !== "panel");
  };
  const errorPanel = (t) => { $("#error-panel").textContent = t || ""; };

  // ---------- Ingreso ----------
  async function iniciar() {
    $("#btn-demo").addEventListener("click", entrarDemo);
    $("#form-login").addEventListener("submit", login);
    $("#btn-salir").addEventListener("click", salir);
    $("#form-nueva").addEventListener("submit", nuevaSala);
    $("#sel-sala").addEventListener("change", (e) => elegirSala(e.target.value));
    $("#btn-visibles").addEventListener("click", () => cambiarSala({ resultados_visibles: !est.sala.resultados_visibles }));
    $("#btn-abierta").addEventListener("click", () => cambiarSala({ abierta: !est.sala.abierta }));
    $("#btn-csv").addEventListener("click", descargarCSV);
    $("#btn-borrar").addEventListener("click", borrarSala);
    $("#pestanas").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pestana(b.dataset.t); });
    $("#sel-modo").addEventListener("change", (e) => { est.modo = e.target.value; est.ejes = est.modo === "ceros" ? [1, 2] : [0, 1]; est.ocultado = null; render(); });
    $("#rango-k").addEventListener("input", (e) => { est.k = Number(e.target.value); est.ocultado = null; render(); });
    window.addEventListener("resize", () => render());

    if (!CX.configurado) { $("#sin-config").classList.remove("oculto"); $("#form-login button").disabled = true; return; }
    const { data } = await CX.sb.auth.getSession();
    if (data && data.session) await abrirPanel();
  }

  async function login(e) {
    e.preventDefault();
    $("#error-login").textContent = "";
    const { error } = await CX.sb.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#clave").value });
    if (error) { $("#error-login").textContent = "No pudimos ingresar. Revisá el email y la contraseña."; return; }
    $("#clave").value = "";
    await abrirPanel();
  }

  async function salir() {
    clearInterval(est.timer);
    if (!est.demo && CX.sb) await CX.sb.auth.signOut();
    est.demo = false; est.sala = null;
    $("#modo-demo").classList.add("oculto");
    mostrarVista("login");
  }

  function entrarDemo() {
    clearInterval(est.timer);
    est.demo = true;
    const d = CX.demo(10);
    est.usuarios = d.usuarios; est.M = d.M; est.sala = null; est.firma = "";
    $("#modo-demo").classList.remove("oculto");
    mostrarVista("panel");
    $("#barra-sala").classList.add("oculto");
    $("#info-sala").classList.add("oculto");
    $("#analisis").classList.remove("oculto");
    pestana("matriz");
  }

  // ---------- Salas ----------
  async function abrirPanel() {
    est.demo = false;
    $("#modo-demo").classList.add("oculto");
    mostrarVista("panel");
    $("#barra-sala").classList.remove("oculto");
    await cargarSalas();
    const ultima = CX.ls.get("cx1d_ultima_sala");
    const inicial = est.salas.find((s) => s.codigo === ultima) || est.salas[0];
    if (inicial) await elegirSala(inicial.codigo);
    else { $("#info-sala").classList.add("oculto"); $("#analisis").classList.add("oculto"); }
  }

  async function cargarSalas() {
    const { data, error } = await CX.sb.from("cx1d_salas").select("*").order("creada_en", { ascending: false });
    if (error) { errorPanel("No se pudieron cargar las salas. ¿Ya corriste el SQL de supabase/cx1d_schema.sql?"); return; }
    est.salas = data;
    const sel = $("#sel-sala");
    sel.innerHTML = data.length ? data.map((s) => `<option value="${s.codigo}">${s.codigo}${s.nombre ? " · " + CX.esc(s.nombre) : ""}</option>`).join("") : '<option value="">Sin salas todavía</option>';
    if (est.sala) sel.value = est.sala.codigo;
  }

  async function nuevaSala(e) {
    e.preventDefault();
    errorPanel("");
    const letras = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    for (let intento = 0; intento < 5; intento++) {
      const codigo = Array.from({ length: 5 }, () => letras[Math.floor(Math.random() * letras.length)]).join("");
      const { error } = await CX.sb.from("cx1d_salas").insert({ codigo, nombre: $("#nombre-sala").value.trim() });
      if (!error) { $("#nombre-sala").value = ""; await cargarSalas(); $("#sel-sala").value = codigo; await elegirSala(codigo); return; }
      if (error.code !== "23505") { errorPanel("No se pudo crear la sala."); return; }
    }
    errorPanel("No se pudo generar un código libre. Probá de nuevo.");
  }

  async function elegirSala(codigo) {
    clearInterval(est.timer);
    est.sala = est.salas.find((s) => s.codigo === codigo) || null;
    if (!est.sala) return;
    CX.ls.set("cx1d_ultima_sala", codigo);
    est.firma = ""; est.ocultado = null;
    $("#info-sala").classList.remove("oculto");
    $("#analisis").classList.remove("oculto");
    pintarSala();
    await cargarDatos();
    est.timer = setInterval(cargarDatos, 4000);
  }

  function pintarSala() {
    const s = est.sala;
    $("#codigo").textContent = s.codigo;
    $("#link").textContent = location.href.replace(/docente\.html.*$/, "").replace(/#.*$/, "") + "?sala=" + s.codigo;
    $("#btn-visibles").textContent = s.resultados_visibles ? "Ocultar resultados" : "Mostrar resultados a los chicos";
    $("#btn-visibles").classList.toggle("verde", !s.resultados_visibles);
    $("#btn-abierta").textContent = s.abierta ? "Cerrar sala" : "Reabrir sala";
    $("#estado-visibles").textContent = (s.abierta ? "La sala está abierta: pueden entrar y puntuar." : "La sala está cerrada: nadie nuevo puede entrar ni puntuar.") +
      (s.resultados_visibles ? " Los chicos ya ven sus resultados." : " Los chicos todavía no ven resultados.");
  }

  async function cambiarSala(cambios) {
    errorPanel("");
    const { error } = await CX.sb.from("cx1d_salas").update(cambios).eq("codigo", est.sala.codigo);
    if (error) { errorPanel("No se pudo guardar el cambio."); return; }
    Object.assign(est.sala, cambios);
    pintarSala();
  }

  async function borrarSala() {
    if (!confirm(`Se borra la sala ${est.sala.codigo} con todos sus puntajes. No se puede deshacer. ¿Seguimos?`)) return;
    const { error } = await CX.sb.from("cx1d_salas").delete().eq("codigo", est.sala.codigo);
    if (error) { errorPanel("No se pudo borrar la sala."); return; }
    clearInterval(est.timer); est.sala = null;
    await abrirPanel();
  }

  // ---------- Datos ----------
  async function cargarDatos() {
    if (!est.sala || est.demo) return;
    const { data: parts, error } = await CX.sb.from("cx1d_participantes").select("id,apodo,creado_en").eq("sala", est.sala.codigo).order("creado_en");
    if (error) return;
    const ids = parts.map((p) => p.id);
    let pun = [];
    if (ids.length) {
      const r = await CX.sb.from("cx1d_puntajes").select("participante,pelicula,puntaje").in("participante", ids).limit(5000);
      if (r.error) return;
      pun = r.data;
    }
    const col = Object.fromEntries(cat.map((p, j) => [p.id, j]));
    const fila = Object.fromEntries(ids.map((id, i) => [id, i]));
    const M = ids.map(() => new Array(cat.length).fill(0));
    pun.forEach((x) => { if (x.pelicula in col) M[fila[x.participante]][col[x.pelicula]] = x.puntaje; });
    const firma = JSON.stringify([parts.map((p) => p.apodo), M]);
    if (firma === est.firma) return;
    est.firma = firma; est.partIds = ids; est.usuarios = parts.map((p) => p.apodo); est.M = M;
    render();
  }

  async function borrarParticipante(i) {
    if (!confirm(`¿Sacar a ${est.usuarios[i]} de la sala?`)) return;
    const { error } = await CX.sb.from("cx1d_participantes").delete().eq("id", est.partIds[i]);
    if (error) { errorPanel("No se pudo borrar."); return; }
    est.firma = ""; await cargarDatos();
  }

  function descargarCSV() {
    const blob = new Blob([CX.csv(est.usuarios, cat, est.M)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cx1d_${est.sala ? est.sala.codigo : "demo"}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- Pestañas ----------
  function pestana(t) {
    est.tab = t;
    document.querySelectorAll("#pestanas button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === t));
    ["participantes", "matriz", "mapa", "recs", "k"].forEach((n) => $("#t-" + n).classList.toggle("oculto", n !== t));
    $("#controles").classList.toggle("oculto", t === "participantes");
    render();
  }

  // Solo participan quienes puntuaron un mínimo de películas
  function activos() {
    const idx = est.usuarios.map((_, i) => i).filter((i) => CX.cantVistas(est.M[i]) >= MIN_VISTAS);
    return { idx, us: idx.map((i) => est.usuarios[i]), Ma: idx.map((i) => est.M[i]) };
  }

  function render() {
    if (!est.usuarios.length && !est.demo && est.tab !== "participantes") { /* sigue para mostrar mensaje */ }
    if (est.tab === "participantes") return rParticipantes();
    const { us, Ma } = activos();
    const cont = $("#t-" + est.tab);
    if (us.length < 3) {
      cont.innerHTML = `<div class="aviso">Todavía no alcanza: hacen falta al menos 3 personas con ${MIN_VISTAS} o más puntajes. Ahora hay ${us.length}.</div>`;
      return;
    }
    const r = CX.rango(Ma);
    const slider = $("#rango-k");
    slider.max = r; est.k = Math.max(1, Math.min(est.k, r)); slider.value = est.k; $("#k-valor").textContent = est.k;
    est.ejes = est.ejes.map((e) => Math.min(e, r - 1));
    $("#sel-modo").value = est.modo;
    const mod = CX.ajustar(Ma, est.k, est.modo);
    if (est.tab === "matriz") rMatriz(cont, us, Ma, mod);
    else if (est.tab === "mapa") rMapa(cont, us, Ma, mod, r);
    else if (est.tab === "recs") rRecs(cont, us, Ma, mod);
    else if (est.tab === "k") rK(cont, Ma, mod);
  }

  function rParticipantes() {
    const cont = $("#t-participantes");
    if (!est.usuarios.length) { cont.innerHTML = '<div class="aviso">Todavía no entró nadie. Mostrá el código de sala o pasales el link.</div>'; return; }
    cont.innerHTML = `<table class="lista"><thead><tr><th>Apodo</th><th>Vistas</th>${est.demo ? "" : "<th></th>"}</tr></thead><tbody>` +
      est.usuarios.map((u, i) => {
        const v = CX.cantVistas(est.M[i]);
        return `<tr><td>${CX.esc(u)}</td><td><span class="mini-prog"><i style="width:${(v / cat.length) * 100}%"></i></span>${v} de ${cat.length}</td>` +
          (est.demo ? "" : `<td><button class="btn liso chico" data-borrar="${i}" type="button">Sacar</button></td>`) + "</tr>";
      }).join("") + "</tbody></table>";
    cont.querySelectorAll("[data-borrar]").forEach((b) => b.addEventListener("click", () => borrarParticipante(Number(b.dataset.borrar))));
  }

  function rMatriz(cont, us, Ma, mod) {
    cont.innerHTML = `<div class="control"><div class="pestanas" style="margin:0" id="sub-matriz">
        <button data-v="real" aria-selected="${est.vistaMatriz !== "pred"}">Puntajes reales</button>
        <button data-v="pred" aria-selected="${est.vistaMatriz === "pred"}">Predicción del modelo</button></div></div>
      <p class="suave chico">${est.vistaMatriz === "pred" ? "Con borde naranja: lo que el modelo predice donde nadie puntuó (no la vieron)." : "Las celdas rayadas son películas que esa persona no vio (un 0 en la matriz)."}</p>
      <div id="heat"></div>`;
    CX.tablaMatriz($("#heat"), us, cat, Ma, est.vistaMatriz === "pred" ? mod.pred : Ma, { pred: est.vistaMatriz === "pred" });
    $("#sub-matriz").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { est.vistaMatriz = b.dataset.v; render(); } });
  }

  function rMapa(cont, us, Ma, mod, r) {
    const opts = (sel) => Array.from({ length: Math.min(r, 6) }, (_, t) => `<option value="${t}"${t === sel ? " selected" : ""}>Factor ${t + 1}</option>`).join("");
    cont.innerHTML = `<div class="control"><label style="margin:0" for="ex">Horizontal</label><select id="ex" style="width:auto">${opts(est.ejes[0])}</select>
        <label style="margin:0" for="ey">Vertical</label><select id="ey" style="width:auto">${opts(est.ejes[1])}</select></div>
      <p class="suave chico">Círculos: personas. Rombos: películas. Cerca = gustos parecidos. ${est.modo === "ceros" ? "En este modelo el factor 1 casi solo mide «cuánto puntuó cada uno», por eso arrancamos con los factores 2 y 3." : ""}</p>
      <canvas id="mapa" data-h="560" aria-label="Mapa 2D de personas y películas"></canvas>`;
    $("#ex").addEventListener("change", (e) => { est.ejes[0] = Number(e.target.value); render(); });
    $("#ey").addEventListener("change", (e) => { est.ejes[1] = Number(e.target.value); render(); });
    CX.mapa($("#mapa"), { usuarios: us, catalogo: cat, Uk: mod.Uk, Vk: mod.Vk, ejes: est.ejes, yo: -1, gemelo: -1 });
  }

  function rRecs(cont, us, Ma, mod) {
    const filas = us.map((u, i) => {
      const recs = CX.recomendar(Ma, mod.pred, i, 3).map((x) => `${CX.esc(cat[x.j].corto)} <span class="suave">(${x.valor.toFixed(1)})</span>`).join(" · ");
      const g = CX.gemelo(mod.pred, i);
      return `<tr><td><strong>${CX.esc(u)}</strong></td><td>${recs || "—"}</td><td>${g ? CX.esc(us[g.u]) + ` <span class="suave">(${Math.round(Math.max(0, g.sim) * 100)} %)</span>` : "—"}</td></tr>`;
    }).join("");
    cont.innerHTML = `<table class="lista"><thead><tr><th>Persona</th><th>Le recomendamos</th><th>Su gemelo de gustos</th></tr></thead><tbody>${filas}</tbody></table>`;
  }

  function rK(cont, Ma, mod) {
    cont.innerHTML = `<div class="cols dos">
        <div><h2>Valores singulares</h2><p class="suave chico">Cuánto «pesa» cada categoría oculta. En verde, las que usa el modelo con este k.</p>
          <canvas id="g-sv" data-h="300" aria-label="Valores singulares"></canvas></div>
        <div><h2>Error al esconder puntajes</h2><p class="suave chico" id="txt-error">Calculando…</p>
          <canvas id="g-err" data-h="300" aria-label="Error según k"></canvas></div>
      </div>
      <div class="panel"><h2>Esconder un puntaje y adivinarlo</h2>
        <div class="acciones"><button id="btn-ocultar" class="btn verde" type="button">Esconder uno al azar</button></div>
        <p id="res-ocultar" class="resultado-oculto${est.ocultado ? "" : " oculto"}"></p></div>`;
    CX.grafico($("#g-sv"), { x: mod.S.map((_, i) => i + 1), y: mod.S, tipo: "barras", destacar: est.k, etiquetaY: "categoría oculta" });
    const firma = JSON.stringify([Ma, est.modo]);
    if (est.curvaFirma !== firma) { est.curva = CX.curvaError(Ma, est.modo); est.curvaFirma = firma; }
    const c = est.curva;
    const mejor = c.rmse.indexOf(Math.min(...c.rmse));
    CX.grafico($("#g-err"), { x: c.ks, y: c.rmse, tipo: "linea", base: c.base, etiquetaY: "k (categorías ocultas)" });
    $("#txt-error").textContent = `Escondemos 20 % de los puntajes y los predecimos (promedio de 20 repeticiones). El menor error está en k = ${c.ks[mejor]} (${c.rmse[mejor].toFixed(2)}); adivinar con el promedio de cada persona da ${c.base.toFixed(2)}.`;
    $("#btn-ocultar").addEventListener("click", () => {
      const o = CX.ocultarUno(Ma, est.k, est.modo, est.rng);
      if (!o) return;
      est.ocultado = { ...o, us: activos().us };
      pintarOcultado();
    });
    pintarOcultado();
  }

  function pintarOcultado() {
    const o = est.ocultado, el = $("#res-ocultar");
    if (!el) return;
    if (!o) { el.classList.add("oculto"); return; }
    el.classList.remove("oculto");
    el.innerHTML = `Escondimos el puntaje de <strong>${CX.esc(o.us[o.i])}</strong> a <strong>${CX.esc(cat[o.j].titulo)}</strong>. Puntuó <strong>${o.real}</strong>; el modelo (k = ${est.k}) predice <strong>${o.pred.toFixed(1)}</strong>.`;
  }

  iniciar();
})();
