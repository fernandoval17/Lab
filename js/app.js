(function () {
  "use strict";

  // Protección contra "clickjacking": si otra página incrusta este sitio en un
  // marco, se oculta el contenido y se intenta abrir el sitio directamente.
  if (window.top !== window.self) {
    document.documentElement.style.display = "none";
    try { window.top.location = window.self.location.href; } catch (err) { /* marco aislado: queda oculto */ }
    return;
  }

  var N = window.NEGOCIO || {};
  var ESTUDIOS = (window.ESTUDIOS || []).filter(function (e) { return e && e.nombre; });
  var GRUPOS = window.GRUPOS_ESTUDIOS || {};
  var SUBCATEGORIAS = window.SUBCATEGORIAS_ESTUDIOS || {};
  var CLAVE_LISTA = "staMargarita.lista";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var norm = function (s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  };

  // Identificador único y texto de búsqueda por estudio.
  // Sin prototipo, para que claves como "constructor" o "__proto__" no cuenten como estudios.
  var porId = Object.create(null);
  ESTUDIOS.forEach(function (e, i) {
    var id = String(e.id || e.clave || "").trim();
    if (!id || porId[id]) id = "e" + i;
    e.id = id;
    e.categorias = categoriasDe(e);
    e._busqueda = norm([e.nombre, e.clave, e.categorias.join(" "), e.subcategoria, GRUPOS[e.grupo], e.variante, e.sinonimos, e.incluye].join(" "));
    porId[id] = e;
  });

  // Categorías de un estudio: la lista "categorias" o, en datos antiguos, el campo "categoria".
  function categoriasDe(e) {
    if (Array.isArray(e.categorias) && e.categorias.length) return e.categorias.map(String);
    return [e.categoria || "Otros"];
  }

  // Renglones del catálogo: uno por estudio, salvo las variantes de un mismo grupo,
  // que comparten renglón y se eligen con un selector.
  var TARJETAS = [], tarjetaDeGrupo = Object.create(null);
  ESTUDIOS.forEach(function (e) {
    if (e.grupo && tarjetaDeGrupo[e.grupo]) { tarjetaDeGrupo[e.grupo].estudios.push(e); return; }
    var t = {
      clave: e.grupo ? "g:" + e.grupo : e.id,
      titulo: e.grupo ? (GRUPOS[e.grupo] || e.nombre) : e.nombre,
      grupo: e.grupo || "",
      categorias: e.categorias,
      subcategoria: e.subcategoria || "",
      estudios: [e],
      orden: TARJETAS.length
    };
    if (e.grupo) tarjetaDeGrupo[e.grupo] = t;
    TARJETAS.push(t);
  });

  // Orden de las categorías: el de datos/estudios.js y, al final, cualquier otra que aparezca.
  var ORDEN_CATEGORIAS = (window.CATEGORIAS_ESTUDIOS || []).map(String);
  TARJETAS.forEach(function (t) {
    t.categorias.forEach(function (c) { if (ORDEN_CATEGORIAS.indexOf(c) === -1) ORDEN_CATEGORIAS.push(c); });
  });

  // Lugar de cada renglón entre los estudios frecuentes (-1 si no es uno de ellos).
  var FRECUENTES = window.ESTUDIOS_FRECUENTES || [];
  TARJETAS.forEach(function (t) {
    t.frecuente = -1;
    FRECUENTES.forEach(function (id, i) {
      if (t.frecuente === -1 && t.estudios.some(function (e) { return e.id === id; })) t.frecuente = i;
    });
  });

  // Se muestran pocos al abrir (los frecuentes) y más en cada "Ver más".
  var AL_ABRIR = 8, POR_PAGINA = 24;
  var estado = {
    texto: "", categoria: "", subcategoria: "", orden: "recomendado",
    variante: Object.create(null), lista: leerLista(), qrVisible: false, limite: AL_ABRIR
  };

  function leerLista() {
    try {
      var ids = JSON.parse(localStorage.getItem(CLAVE_LISTA) || "[]");
      return Array.isArray(ids) ? ids.filter(function (id) { return porId[id]; }) : [];
    } catch (err) { return []; }
  }
  function guardarLista() {
    try { localStorage.setItem(CLAVE_LISTA, JSON.stringify(estado.lista)); } catch (err) { /* sin almacenamiento */ }
  }

  // ───────── Información del negocio ─────────
  function pintarNegocio() {
    document.querySelectorAll("[data-negocio]").forEach(function (el) {
      var v = N[el.getAttribute("data-negocio")];
      if (v) el.textContent = v;
    });
    if (N.nombre) document.title = N.nombre + " · Análisis clínicos en " + (N.ubicacionCorta || "Jalisco");
    $("#aviso").hidden = !N.catalogoPreliminar;

    var pendiente = '<span class="pendiente">Por confirmar</span>';
    var horarios = N.horarios || [];
    var telefonos = [N.telefono, N.telefono2].filter(Boolean);
    var mapa = urlSegura(N.mapaUrl);

    // Franja bajo la portada: horario, teléfono y cómo llegar.
    var dato = function (titulo, valor) { return "<div><span>" + titulo + "</span><strong>" + valor + "</strong></div>"; };
    var calle = String(N.direccion || N.ubicacionCorta || "").split(",").slice(0, 2).join(",");
    $("#franja").innerHTML =
      (horarios.length ? horarios : [{ dias: "Horario" }]).map(function (h) {
        return dato(esc(h.dias) + '<i data-estado-horario hidden></i>', h.horas ? esc(h.horas) : pendiente);
      }).join("") +
      dato("Teléfono y urgencias", (N.urgencias || N.telefono) ? enlaceTel(N.urgencias || N.telefono) : pendiente) +
      (mapa ? dato(esc(calle), '<a target="_blank" rel="noopener" href="' + esc(mapa) + '">Cómo llegar</a>') : "");

    // Dónde estamos
    $("#datoDireccion").innerHTML = N.direccion ? esc(N.direccion) : esc(N.ubicacionCorta || "") + " · " + pendiente;
    $("#datoHorario").innerHTML = horarios.length
      ? horarios.map(function (h) { return esc(h.dias) + ", " + esc(h.horas); }).join("<br>") : pendiente;
    $("#datoTelefono").innerHTML = telefonos.length ? telefonos.map(enlaceTel).join(" · ") : pendiente;
    $("#datoCorreo").innerHTML = N.correo
      ? '<a href="mailto:' + esc(N.correo) + '">' + esc(N.correo) + "</a>" : pendiente;
    $("#datoPagos").textContent = N.pagos || "";
    $("#filaPagos").hidden = !N.pagos;
    if (mapa) { $("#mapa").href = mapa; $("#mapa").hidden = false; }

    $("#redes").innerHTML = [["facebook", "Facebook"], ["instagram", "Instagram"]].filter(function (r) { return urlSegura(N[r[0]]); }).map(function (r) {
      return '<a target="_blank" rel="noopener" href="' + esc(urlSegura(N[r[0]])) + '">' + r[1] + "</a>";
    }).join("");

    // Las indicaciones y los servicios llevan título y texto; también se acepta solo un texto.
    var bloque = function (b) {
      return typeof b === "string" ? "<div><p>" + esc(b) + "</p></div>" : "<div><h3>" + esc(b.titulo) + "</h3><p>" + esc(b.texto) + "</p></div>";
    };
    $("#servicios").innerHTML = (N.servicios || []).map(bloque).join("");
    $("#serviciosSeccion").hidden = !(N.servicios || []).length;
    $("#listaIndicaciones").innerHTML = (N.indicaciones || []).map(bloque).join("");

    pintarEstadoHorario();
    setInterval(pintarEstadoHorario, 60000);
  }

  function hrefTel(n) { return "tel:" + String(n).replace(/[^\d+]/g, ""); }
  function enlaceTel(n) { return '<a href="' + esc(hrefTel(n)) + '">' + esc(n) + "</a>"; }

  function pintarEstadoHorario() {
    var abierto = estaAbierto();
    document.querySelectorAll("[data-estado-horario]").forEach(function (el) {
      el.hidden = abierto === null;
      // En celular solo cabe "Abierto" o "Cerrado"; css/estilos.css oculta "ahora".
      el.innerHTML = (abierto ? " · Abierto" : " · Cerrado") + "<span> ahora</span>";
    });
  }

  // true / false según el horario; null si no hay horario estructurado.
  function estaAbierto() {
    var hs = (N.horarios || []).filter(function (h) { return h.abre && h.cierra && Array.isArray(h.diasSemana); });
    if (!hs.length) return null;
    var p = {};
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: N.zonaHoraria || "America/Mexico_City", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    } catch (err) { return null; }
    var dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
    var ahora = Number(p.hour) * 60 + Number(p.minute);
    var minutos = function (s) { var a = String(s).split(":"); return Number(a[0]) * 60 + Number(a[1] || 0); };
    return hs.some(function (h) { return h.diasSemana.indexOf(dia) !== -1 && ahora >= minutos(h.abre) && ahora < minutos(h.cierra); });
  }

  // Solo se aceptan enlaces https desde datos/negocio.js; cualquier otro (por ejemplo,
  // "javascript:") se descarta para que un error al editar no ejecute código.
  function urlSegura(u) {
    try { var x = new URL(String(u)); return x.protocol === "https:" ? x.href : ""; }
    catch (err) { return ""; }
  }

  function enlaceWhatsApp(texto) {
    return "https://wa.me/" + String(N.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent(texto);
  }

  // ───────── Catálogo ─────────
  function ficha(atributo, valor, texto, activa, total) {
    return '<button type="button" ' + atributo + '="' + esc(valor) + '" aria-pressed="' + activa + '">' +
      esc(texto) + (total == null ? "" : "<small>" + total + "</small>") + "</button>";
  }

  // Subgrupos de una categoría: solo los definidos para ella en SUBCATEGORIAS_ESTUDIOS
  // (un estudio de Riñón que también es infección no lleva los subgrupos a Riñón).
  function subcategoriasDe(c) {
    return (SUBCATEGORIAS[c] || []).filter(function (sc) {
      return TARJETAS.some(function (t) { return t.subcategoria === sc && t.categorias.indexOf(c) !== -1; });
    });
  }

  function pintarFiltros() {
    var html = ficha("data-cat", "", "Todos los estudios", estado.categoria === "", TARJETAS.length);
    html += ORDEN_CATEGORIAS.map(function (c) {
      var total = TARJETAS.filter(function (t) { return t.categorias.indexOf(c) !== -1; }).length;
      return total ? ficha("data-cat", c, c, estado.categoria === c, total) : "";
    }).join("");
    $("#filtros").innerHTML = html;

    $("#totalEstudios").textContent = TARJETAS.length ? TARJETAS.length + " estudios" : "Estudios";

    // En celular, las categorías se eligen con un selector, para que se vean todas.
    $("#categoriaSelect").innerHTML = '<option value="">Todos los estudios (' + TARJETAS.length + ")</option>" +
      ORDEN_CATEGORIAS.map(function (c) {
        var total = TARJETAS.filter(function (t) { return t.categorias.indexOf(c) !== -1; }).length;
        return total ? '<option value="' + esc(c) + '">' + esc(c) + " (" + total + ")</option>" : "";
      }).join("");
    $("#categoriaSelect").value = estado.categoria;

    // Subgrupos (por ejemplo, tipos de infección) cuando la categoría elegida los tiene.
    var subs = estado.categoria ? subcategoriasDe(estado.categoria) : [];
    if (subs.indexOf(estado.subcategoria) === -1) estado.subcategoria = "";
    $("#subfiltros").hidden = !subs.length;
    $("#subfiltros").innerHTML = subs.length ? ficha("data-subcat", "", "Todas", estado.subcategoria === "", null) + subs.map(function (sc) {
      var total = TARJETAS.filter(function (t) { return t.subcategoria === sc && t.categorias.indexOf(estado.categoria) !== -1; }).length;
      return ficha("data-subcat", sc, sc, estado.subcategoria === sc, total);
    }).join("") : "";

    $("#orden").value = estado.orden;
  }

  function pasaFiltros(e, palabras) {
    return palabras.every(function (p) { return e._busqueda.indexOf(p) !== -1; });
  }

  // Tarjetas de la categoría elegida que coinciden con la búsqueda, cada una con sus variantes visibles, ya ordenadas.
  function filtrados() {
    var palabras = norm(estado.texto).split(/\s+/).filter(Boolean);
    var lista = [];
    TARJETAS.forEach(function (t) {
      if (estado.categoria && t.categorias.indexOf(estado.categoria) === -1) return;
      if (estado.subcategoria && t.subcategoria !== estado.subcategoria) return;
      var visibles = t.estudios.filter(function (e) { return pasaFiltros(e, palabras); });
      if (visibles.length) lista.push({ t: t, estudios: visibles });
    });
    if (estado.orden === "az" || estado.orden === "za") {
      var signo = estado.orden === "az" ? 1 : -1;
      lista.sort(function (a, b) { return signo * a.t.titulo.localeCompare(b.t.titulo, "es", { sensitivity: "base" }); });
    } else {
      // Recomendado: primero los frecuentes y luego por categoría principal. Con una categoría elegida, primero su subgrupo
      // (si tiene) y luego los estudios que la tienen como principal antes que los que la comparten.
      var cat = estado.categoria, subs = cat ? subcategoriasDe(cat) : [];
      var clave = function (t) {
        if (!cat && !palabras.length && t.frecuente !== -1) return [-1, t.frecuente];
        if (!cat) return [ORDEN_CATEGORIAS.indexOf(t.categorias[0]), 0];
        var sub = subs.indexOf(t.subcategoria);
        return [sub === -1 ? subs.length : sub, t.categorias[0] === cat ? 0 : 1];
      };
      lista.sort(function (a, b) {
        var ka = clave(a.t), kb = clave(b.t);
        return ka[0] - kb[0] || ka[1] - kb[1] || a.t.orden - b.t.orden;
      });
    }
    return lista;
  }

  function botonAgregar(e) {
    var esta = estado.lista.indexOf(e.id) !== -1;
    return '<button class="boton agregar' + (esta ? " boton-primario" : "") + '" type="button" data-alternar="' + esc(e.id) + '" aria-label="' + (esta ? "Quitar de mi lista: " : "Agregar a mi lista: ") + esc(e.nombre) + '">' + (esta ? "En tu lista" : "Agregar") + "</button>";
  }

  // Variante elegida de una tarjeta (la primera visible si no se ha elegido otra).
  function estudioElegido(item) {
    var elegido = estado.variante[item.t.clave];
    return item.estudios.filter(function (e) { return e.id === elegido; })[0] || item.estudios[0];
  }

  function htmlTarjeta(item) {
    var t = item.t, e = estudioElegido(item);
    var selector = "";
    if (t.grupo && item.estudios.length > 1) {
      selector = '<label class="variante"><span>Opción</span><select data-variante="' + esc(t.clave) + '" aria-label="Opción de ' + esc(t.titulo) + '">' +
        item.estudios.map(function (v) {
          return '<option value="' + esc(v.id) + '"' + (v.id === e.id ? " selected" : "") + ">" + esc(v.variante || v.nombre) + "</option>";
        }).join("") + "</select></label>";
    } else if (t.grupo && e.variante) {
      selector = "<p>Opción: " + esc(e.variante) + "</p>";
    }
    return '<article class="estudio" data-tarjeta="' + esc(t.clave) + '">' +
      '<div class="estudio-texto"><h4>' + esc(t.titulo) + "</h4>" + selector +
        (e.descripcion ? "<p>" + esc(e.descripcion) + "</p>" : "") +
        (e.incluye ? "<p>Incluye: " + esc(e.incluye) + "</p>" : "") + "</div>" +
      '<div class="estudio-prep">' + (e.muestra ? "<b>Muestra: " + esc(e.muestra) + (e.paquete ? " (paquete)" : "") + ".</b> " : "") + "<p>" + htmlPreparacion(e) + "</p></div>" +
      botonAgregar(e) +
      "</article>";
  }

  function htmlPreparacion(e) {
    if (e.preparacion) return esc(e.preparacion);
    if (!N.whatsapp) return "Pregúntanos cómo prepararte.";
    return '<a target="_blank" rel="noopener" href="' + esc(enlaceWhatsApp("Hola, ¿qué preparación necesito para el estudio " + e.nombre + "?")) + '">Pregúntanos por WhatsApp</a> cómo prepararte.';
  }

  var ultimaLista = [];
  function pintarCatalogo() {
    var lista = filtrados();
    ultimaLista = lista;
    var visibles = lista.slice(0, estado.limite);
    $("#rejilla").innerHTML = visibles.map(htmlTarjeta).join("");
    var restantes = lista.length - visibles.length;
    $("#verMas").hidden = restantes <= 0;
    $("#verMas").textContent = "Ver más estudios (" + restantes + ")";
    $("#vacio").hidden = lista.length > 0;
    // Si el catálogo no cargó, se dice así en lugar de "no encontramos ese estudio".
    var sinCatalogo = !TARJETAS.length;
    $("#vacioTexto").textContent = sinCatalogo
      ? "No pudimos cargar el catálogo. Recarga la página o escríbenos por WhatsApp y te decimos si realizamos tu estudio."
      : "No encontramos ese estudio en la lista. Prueba con otro nombre o pregúntanos: es posible que sí lo realicemos.";
    $("#limpiar").hidden = sinCatalogo;
    if (!lista.length && N.whatsapp) {
      $("#preguntar").href = enlaceWhatsApp(sinCatalogo ? "Hola, quisiera información sobre sus estudios." : "Hola, ¿realizan este estudio? " + estado.texto.trim());
      $("#preguntar").hidden = false;
    }
    var frecuentes = FRECUENTES.length && estado.orden === "recomendado" && estado.limite === AL_ABRIR;
    $("#resumen").textContent = sinCatalogo ? "Catálogo no disponible"
      : estado.texto.trim() ? (lista.length === 1 ? "1 resultado" : lista.length + " resultados") + (estado.categoria ? " en " + estado.categoria : "")
      : estado.subcategoria || estado.categoria || (frecuentes ? "Estudios frecuentes" : "Todos los estudios");
  }

  function pintarSugerencias() {
    var populares = ["Biometría", "Glucosa", "Orina", "Tiroides", "Embarazo"].filter(function (t) {
      return ESTUDIOS.some(function (e) { return e._busqueda.indexOf(norm(t)) !== -1; });
    });
    $("#sugerencias").innerHTML = (populares.length ? "<span>Frecuentes:</span>" : "") + populares.map(function (t) {
      return '<button class="enlace" type="button" data-sugerencia="' + esc(t) + '">' + esc(t) + "</button>";
    }).join("");
  }

  // ───────── Mi lista ─────────
  function estudiosEnLista() { return estado.lista.map(function (id) { return porId[id]; }).filter(Boolean); }

  function textoLista() {
    var sel = estudiosEnLista();
    var lineas = ["Hola, quisiera cotizar estos estudios en " + (N.nombre || "el laboratorio") + ":"];
    sel.forEach(function (e) { lineas.push("• " + e.nombre); });
    lineas.push("¿Me pueden dar el precio y confirmar la preparación? Gracias.");
    return lineas.join("\n");
  }

  // Contenido del código QR: si la página está publicada, un enlace que abre
  // esta misma lista; si no, la lista en texto.
  function contenidoQR() {
    var sel = estudiosEnLista();
    if (/^https?:$/.test(location.protocol)) {
      return location.origin + location.pathname + "#lista=" + sel.map(function (e) { return encodeURIComponent(e.id); }).join(",");
    }
    return [(N.nombre || "Laboratorio") + " - Lista de estudios (" + sel.length + ")"]
      .concat(sel.map(function (e, i) { return (i + 1) + ". " + e.nombre; })).join("\n");
  }

  function svgQR(texto) {
    if (typeof qrcode !== "function") return "";
    try {
      qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
      var q = qrcode(0, "M");
      q.addData(texto, "Byte");
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
    } catch (err) { return ""; }
  }

  function pintarLista() {
    var sel = estudiosEnLista();
    $("#contador").textContent = sel.length;
    $("#listaDeQR").hidden = !(estado.deQR && sel.length);
    $("#listaCuerpo").innerHTML = sel.length ? sel.map(function (e) {
      return "<li><div><b>" + esc(e.nombre) + "</b><small>" + htmlPreparacion(e) + "</small></div>" +
        '<button class="enlace" type="button" data-alternar="' + esc(e.id) + '" aria-label="Quitar ' + esc(e.nombre) + '">Quitar</button></li>';
    }).join("") : "<li>Todavía no agregas estudios. Búscalos arriba y toca Agregar.</li>";

    // WhatsApp lleva la lista si ya hay estudios; si no, abre una conversación general.
    var wa = function (texto) {
      return N.whatsapp ? '<a class="boton boton-primario" target="_blank" rel="noopener" href="' +
        esc(enlaceWhatsApp(sel.length ? textoLista() : "Hola, quisiera información sobre sus estudios.")) + '">' + texto + "</a>" : "";
    };
    var llamar = N.telefono ? '<a class="boton" href="' + esc(hrefTel(N.telefono)) + '">Llamar</a>' : "";
    $("#listaAcciones").innerHTML = wa(sel.length ? "Pedir precio por WhatsApp" : "Escribir por WhatsApp") + llamar;
    var barra = wa(sel.length ? "Pedir precio (" + sel.length + ")" : "WhatsApp") + llamar;
    $("#barra").innerHTML = barra;
    $("#barra").hidden = !barra;
    document.body.classList.toggle("con-barra", !!barra);

    if (!sel.length) { $("#listaPie").innerHTML = ""; return; }
    var qr = svgQR(contenidoQR()), pie = "";
    if (qr) pie += '<button class="enlace" type="button" id="alternarQR" aria-expanded="' + estado.qrVisible + '">' + (estado.qrVisible ? "Ocultar código QR" : "Mostrar código QR") + "</button>";
    pie += '<button class="enlace" type="button" id="copiarLista">Copiar lista</button>' +
      '<button class="enlace" type="button" id="vaciarLista">Vaciar lista</button>';
    if (qr && estado.qrVisible) pie += '<div class="qr"><div role="img" aria-label="Código QR con tu lista de estudios">' + qr + "</div><p>Muestra este código al llegar al laboratorio para que escaneen tu lista.</p></div>";
    $("#listaPie").innerHTML = pie;
  }

  function alternar(id) {
    var e = porId[id];
    if (!e) return;
    // Al repintar se recrean los botones: se recuerda dónde estaba el foco del teclado.
    var activo = document.activeElement;
    var zona = activo && activo.hasAttribute("data-alternar") ? activo.closest("#rejilla, #lista") : null;
    var i = estado.lista.indexOf(id);
    if (i === -1) { estado.lista.push(id); avisar("Agregado: " + e.nombre); }
    else { estado.lista.splice(i, 1); avisar("Se quitó de tu lista"); }
    guardarLista();
    pintarCatalogo();
    pintarLista();
    if (zona) {
      var destino = Array.prototype.filter.call(zona.querySelectorAll("[data-alternar]"), function (b) { return b.getAttribute("data-alternar") === id; })[0]
        || $("#listaTitulo");
      if (destino) destino.focus({ preventScroll: true });
    }
  }

  function buscar(texto, desplazar) {
    estado.texto = texto;
    estado.limite = AL_ABRIR;
    ["#buscar", "#buscarPortada"].forEach(function (c) { if ($(c).value !== texto) $(c).value = texto; });
    // Si la categoría elegida no tiene coincidencias, se busca en todo el catálogo.
    if ((estado.categoria || estado.subcategoria) && !filtrados().length) { estado.categoria = ""; estado.subcategoria = ""; pintarFiltros(); }
    pintarCatalogo();
    if (desplazar) $("#estudios").scrollIntoView();
  }

  var temporizador;
  function avisar(texto) {
    var t = $("#tostada");
    t.textContent = texto;
    t.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { t.classList.remove("visible"); }, 2200);
  }

  function copiar(texto) {
    var hecho = function () { avisar("Lista copiada"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(hecho, function () { avisar("No se pudo copiar"); });
    } else {
      var a = document.createElement("textarea");
      a.value = texto; document.body.appendChild(a); a.select();
      try { document.execCommand("copy"); hecho(); } catch (err) { avisar("No se pudo copiar"); }
      a.remove();
    }
  }

  // ───────── Eventos ─────────
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-alternar],[data-cat],[data-subcat],[data-sugerencia],#copiarLista,#vaciarLista,#alternarQR,#limpiar,#verMas");
    if (!t) return;
    if (t.hasAttribute("data-alternar")) alternar(t.getAttribute("data-alternar"));
    else if (t.hasAttribute("data-cat")) { estado.categoria = t.getAttribute("data-cat"); estado.subcategoria = ""; estado.limite = AL_ABRIR; pintarFiltros(); pintarCatalogo(); }
    else if (t.hasAttribute("data-subcat")) { estado.subcategoria = t.getAttribute("data-subcat"); estado.limite = AL_ABRIR; pintarFiltros(); pintarCatalogo(); }
    else if (t.id === "verMas") {
      var antes = estado.limite;
      estado.limite += POR_PAGINA;
      pintarCatalogo();
      // El foco pasa al primer estudio nuevo para seguir navegando con teclado.
      var nuevo = $("#rejilla").children[antes];
      if (nuevo) nuevo.querySelector("[data-alternar]").focus({ preventScroll: true });
    }
    else if (t.hasAttribute("data-sugerencia")) {
      estado.categoria = "";
      estado.subcategoria = "";
      pintarFiltros();
      buscar(t.getAttribute("data-sugerencia"), true);
    }
    else if (t.id === "limpiar") {
      estado.categoria = ""; estado.subcategoria = "";
      pintarFiltros();
      buscar("", false);
    }
    else if (t.id === "copiarLista") copiar(textoLista());
    else if (t.id === "alternarQR") { estado.qrVisible = !estado.qrVisible; pintarLista(); $("#alternarQR").focus({ preventScroll: true }); }
    else if (t.id === "vaciarLista") { estado.lista = []; guardarLista(); pintarCatalogo(); pintarLista(); $("#listaTitulo").focus({ preventScroll: true }); }
  });

  $("#buscar").addEventListener("input", function (ev) { buscar(ev.target.value, false); });

  // ───────── Fotos de la fachada ─────────
  // Cambian solas cada 10 segundos. Se detienen cuando la persona elige una foto o las
  // desliza, y no se mueven solas si pidió menos movimiento en su dispositivo.
  var pista = $("#galeriaPista"), botonesFoto = document.querySelectorAll("[data-foto]"), relojFotos = null;
  function fotoActual() { return Math.round(pista.scrollLeft / (pista.clientWidth || 1)); }
  function irAFoto(i, suave) {
    pista.scrollTo({ left: i * pista.clientWidth, behavior: suave ? "smooth" : "auto" });
  }
  function marcarFoto() {
    var actual = fotoActual();
    botonesFoto.forEach(function (b) { b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-foto")) === actual)); });
  }
  function detenerFotos() { clearInterval(relojFotos); relojFotos = null; }
  if (pista && botonesFoto.length > 1) {
    var sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)");
    pista.addEventListener("scroll", marcarFoto, { passive: true });
    window.addEventListener("resize", function () { irAFoto(fotoActual(), false); });
    botonesFoto.forEach(function (b) {
      b.addEventListener("click", function () { detenerFotos(); irAFoto(Number(b.getAttribute("data-foto")), !sinMovimiento.matches); });
    });
    ["pointerdown", "wheel", "keydown"].forEach(function (tipo) { pista.addEventListener(tipo, detenerFotos, { passive: true }); });
    if (!sinMovimiento.matches) {
      relojFotos = setInterval(function () {
        // Con la pestaña oculta no avanza, para que al volver no haya saltado varias fotos.
        if (!document.hidden) irAFoto((fotoActual() + 1) % botonesFoto.length, true);
      }, 10000);
      sinMovimiento.addEventListener("change", function () { if (sinMovimiento.matches) detenerFotos(); });
    }
  }

  // ───────── Menú en celular ─────────
  var botonMenu = $("#botonMenu"), menu = $("#menu");
  function alternarMenu(abrir) {
    menu.classList.toggle("abierto", abrir);
    botonMenu.setAttribute("aria-expanded", String(abrir));
    botonMenu.setAttribute("aria-label", abrir ? "Cerrar menú" : "Abrir menú");
  }
  botonMenu.addEventListener("click", function () {
    var abrir = botonMenu.getAttribute("aria-expanded") !== "true";
    alternarMenu(abrir);
    if (abrir) menu.querySelector("a").focus();
  });
  // Se cierra al elegir una sección, al tocar fuera, con Escape o al pasar a pantalla grande.
  menu.addEventListener("click", function (ev) { if (ev.target.closest("a")) alternarMenu(false); });
  document.addEventListener("click", function (ev) {
    if (menu.classList.contains("abierto") && !ev.target.closest("#menu, #botonMenu")) alternarMenu(false);
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && menu.classList.contains("abierto")) { alternarMenu(false); botonMenu.focus(); }
  });
  window.addEventListener("resize", function () { if (innerWidth > 820 && menu.classList.contains("abierto")) alternarMenu(false); });

  // Buscador de la portada: lleva la búsqueda al catálogo y baja hasta los resultados.
  $("#buscarPortadaForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var campo = $("#buscarPortada");
    estado.categoria = "";
    estado.subcategoria = "";
    pintarFiltros();
    buscar(campo.value.trim(), true);
    campo.blur();
  });

  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t.id === "categoriaSelect") { estado.categoria = t.value; estado.subcategoria = ""; estado.limite = AL_ABRIR; pintarFiltros(); pintarCatalogo(); }
    else if (t.id === "orden") { estado.orden = t.value; estado.limite = AL_ABRIR; pintarCatalogo(); }
    else if (t.hasAttribute("data-variante")) {
      // Cambia la variante de un renglón y lo repinta sin perder el foco del selector.
      var clave = t.getAttribute("data-variante");
      estado.variante[clave] = t.value;
      var item = ultimaLista.filter(function (i) { return i.t.clave === clave; })[0];
      var tarjeta = t.closest(".estudio");
      if (!item || !tarjeta) return;
      tarjeta.insertAdjacentHTML("afterend", htmlTarjeta(item));
      var nueva = tarjeta.nextElementSibling;
      tarjeta.remove();
      nueva.querySelector("[data-variante]").focus({ preventScroll: true });
    }
  });

  // Enlace del código QR: #lista=BH,GLU abre la página con esa lista. Va después
  // de "#" para que los estudios del paciente nunca se envíen al servidor.
  // Un enlace dañado o manipulado (por ejemplo, "%E0%A4%A") no debe romper la página.
  var conLista = location.hash.indexOf("#lista=") === 0, recibida = "";
  if (conLista) {
    try { recibida = decodeURIComponent(location.hash.slice(7)); } catch (err) { recibida = ""; }
  }
  window.addEventListener("hashchange", function () { if (location.hash.indexOf("#lista=") === 0) location.reload(); });
  if (conLista) {
    var ids = recibida.split(",").filter(function (id, i, a) { return porId[id] && a.indexOf(id) === i; });
    if (ids.length) {
      estado.lista = ids;
      estado.deQR = true;
      guardarLista();
    }
    // Se quita la lista de la dirección para que no quede en el historial.
    try { history.replaceState(null, "", location.pathname); } catch (err) { /* sin historial */ }
  }

  pintarNegocio();
  pintarSugerencias();
  pintarFiltros();
  pintarCatalogo();
  pintarLista();
  if (estado.deQR) $("#lista").scrollIntoView({ behavior: "auto" });
})();
