(function () {
  "use strict";

  // Contador de visitas (GoatCounter), sin cookies. Solo envía tres cosas: qué página se
  // abrió, desde qué sitio se llegó y si se tocó un botón de WhatsApp. Nunca envía los
  // estudios que la persona busca o agrega, ni el texto del mensaje de WhatsApp.
  var CODIGO = (window.NEGOCIO || {}).contadorVisitas;
  var SITIO = "www.laboratoriostamargarita.com";

  if (!CODIGO || location.hostname !== SITIO || window.top !== window.self || !navigator.sendBeacon) return;

  function enviar(datos) {
    datos.rnd = Math.random().toString(36).slice(2, 7);
    if (navigator.webdriver) datos.b = 153; // Navegador automático: GoatCounter no lo cuenta.
    try {
      navigator.sendBeacon("https://" + CODIGO + ".goatcounter.com/count?" + new URLSearchParams(datos));
    } catch (err) { /* sin contador, la página sigue igual */ }
  }

  // Solo el sitio de origen (por ejemplo, https://www.facebook.com), sin la dirección completa.
  function origen() {
    var m = /^([a-z-]+:\/\/)([^\/?#]+)/i.exec(document.referrer);
    return m && m[2] !== SITIO ? m[1] + m[2] : "";
  }

  function contarVisita() {
    var esAviso = location.pathname.indexOf("aviso-de-privacidad") !== -1;
    enviar({
      p: esAviso ? "/aviso-de-privacidad" : "/",
      t: esAviso ? "Aviso de privacidad" : "Página principal",
      r: origen(),
      s: screen.width
    });
  }

  // Una lista abierta desde un código QR es el laboratorio atendiendo, no una visita.
  // Este archivo se carga antes que app.js, que quita la lista de la dirección.
  if (location.hash.indexOf("#lista=") !== 0) {
    if (document.visibilityState === "visible") contarVisita();
    else document.addEventListener("visibilitychange", function alVerse() {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", alVerse);
      contarVisita();
    });
  }

  function alTocar(ev) {
    if (ev.type === "auxclick" && ev.button !== 1) return; // Botón derecho: no abre el enlace.
    var enlace = ev.target.closest && ev.target.closest('a[href^="https://wa.me/"]');
    if (enlace) enviar({ p: "clic-whatsapp", t: "Clic a WhatsApp", e: true });
  }
  document.addEventListener("click", alTocar);
  document.addEventListener("auxclick", alTocar);
})();
