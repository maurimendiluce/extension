// Acceso a Supabase. Los alumnos usan solo funciones RPC (sin login); el docente usa su sesión.
(function () {
  const CX = (window.CX = window.CX || {});
  const cfg = window.CX_CONFIG || {};
  const sinCompletar = /TU-/.test(String(cfg.SUPABASE_URL) + String(cfg.SUPABASE_ANON_KEY));
  CX.configurado = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !sinCompletar && window.supabase);
  CX.sb = CX.configurado ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

  const MENSAJES = {
    sala_inexistente: "No encontramos esa sala. Revisá el código.",
    sala_cerrada: "Esa sala ya está cerrada.",
    sala_llena: "La sala está llena.",
    apodo_en_uso: "Ese apodo ya lo usa alguien de la sala. Elegí otro.",
    apodo_invalido: "El apodo tiene que tener entre 2 y 20 caracteres.",
    participante_inexistente: "Tu sesión ya no existe en esta sala. Entrá de nuevo.",
    resultados_ocultos: "Todavía no se habilitaron los resultados.",
    puntaje_invalido: "Ese puntaje no es válido.",
    "Failed to fetch": "No hay conexión. Revisá internet y probá de nuevo."
  };
  CX.mensajeError = function (e) {
    const t = (e && (e.message || e.details)) || String(e || "");
    for (const k of Object.keys(MENSAJES)) if (t.includes(k)) return MENSAJES[k];
    return "Algo salió mal. Probá de nuevo.";
  };

  const rpc = async (nombre, args) => {
    const { data, error } = await CX.sb.rpc(nombre, args);
    if (error) throw error;
    return data;
  };
  CX.api = {
    unirse: (sala, apodo) => rpc("cx1d_unirse", { p_sala: sala, p_apodo: apodo }),
    puntuar: (id, pelicula, puntaje) => rpc("cx1d_puntuar", { p_participante: id, p_pelicula: pelicula, p_puntaje: puntaje }),
    estado: (id) => rpc("cx1d_estado", { p_participante: id }),
    matriz: (id) => rpc("cx1d_matriz", { p_participante: id })
  };

  // Guardado local (si el navegador lo bloquea, la app sigue andando sin recordar la sesión)
  CX.ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* nada */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }
  };
})();
