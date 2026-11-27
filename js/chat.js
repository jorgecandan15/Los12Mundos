/* =========================================================
   LOS 12 MUNDOS · chat de soporte "Mundi"
   ---------------------------------------------------------
   - Con L12M_CONFIG.chatEndpoint configurado, responde una IA
     (gratuita de Cloudflare Workers AI) a través del Worker (carpeta worker/).
   - Sin endpoint, o si la IA no responde, usa un "modo básico"
     con respuestas automáticas a partir del catálogo.
   ========================================================= */
(() => {
  "use strict";

  const CONFIG = window.L12M_CONFIG;
  const PRODUCTS = window.L12M_PRODUCTS;
  const CATS = window.L12M_CATEGORIES;
  const API = window.L12M;
  if (!CONFIG || !PRODUCTS || !API) return;

  const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
  const catById = Object.fromEntries(CATS.map((c) => [c.id, c]));
  const ENDPOINT = (CONFIG.chatEndpoint || "").replace(/\/+$/, "");
  const STORE_KEY = "l12m-chat";
  const TEASER_KEY = "l12m-chat-teaser";
  const MAX_HISTORY = 20;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const session = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* nada */ } },
  };

  const GREETING =
    "¡Hola! 👋 Soy **Mundi**, el asistente de Los 12 Mundos. Te ayudo a elegir cajas para tu aula, resolver dudas de precios o explicarte cómo hacer un pedido. ¿Qué necesitas?";
  const QUICK = [
    { label: "📅 ¿Qué caja para este mes?", text: "¿Qué caja me recomiendas para este mes?" },
    { label: "💶 Precios y descuentos", text: "¿Cuánto cuestan las cajas? ¿Hay descuentos?" },
    { label: "📦 ¿Cómo hago un pedido?", text: "¿Cómo hago un pedido?" },
    { label: "✨ Caja personalizada", text: "Quiero una caja personalizada para mi escuela" },
  ];

  /* ---------------- DOM ---------------- */
  const root = document.createElement("div");
  root.className = "chat";
  root.innerHTML = `
    <div class="chat__teaser" id="chatTeaser" hidden>
      <button class="chat__teaser-close" type="button" aria-label="Cerrar aviso">✕</button>
      <button class="chat__teaser-body" type="button">
        <strong>¡Hola! Soy Mundi 🚀</strong>
        <span>¿Te ayudo a elegir la caja perfecta para tu aula?</span>
      </button>
    </div>
    <button class="chat__launcher" id="chatLauncher" type="button" aria-expanded="false" aria-controls="chatPanel" aria-label="Abrir chat de ayuda">
      <span class="chat__orbit" aria-hidden="true"><span class="chat__moon"></span></span>
      <span class="chat__face" aria-hidden="true">
        <img src="assets/img/logo-mark.webp" alt="" width="44" height="36" />
      </span>
      <span class="chat__close-icon" aria-hidden="true">✕</span>
      <span class="chat__badge" aria-hidden="true">1</span>
    </button>
    <section class="chat__panel" id="chatPanel" role="dialog" aria-modal="false" aria-labelledby="chatTitle" hidden>
      <header class="chat__head">
        <span class="chat__avatar" aria-hidden="true"><img src="assets/img/logo-mark.webp" alt="" width="40" height="32" /></span>
        <div class="chat__who">
          <h2 id="chatTitle">Mundi</h2>
          <p><span class="chat__dot"></span><span id="chatMode">Asistente de Los 12 Mundos</span></p>
        </div>
        <button class="chat__icon" type="button" data-chat-reset title="Nueva conversación" aria-label="Empezar una conversación nueva">↺</button>
        <button class="chat__icon" type="button" data-chat-close aria-label="Cerrar chat">✕</button>
      </header>
      <div class="chat__log" id="chatLog" role="log" aria-live="polite" aria-relevant="additions"></div>
      <div class="chat__quick" id="chatQuick"></div>
      <form class="chat__form" id="chatForm" autocomplete="off">
        <label class="sr-only" for="chatInput">Escribe tu mensaje</label>
        <textarea id="chatInput" rows="1" maxlength="1500" placeholder="Escribe tu pregunta…"></textarea>
        <button class="chat__send" type="submit" aria-label="Enviar mensaje">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12 2-12 2z"/></svg>
        </button>
      </form>
      <p class="chat__legal" id="chatLegal"></p>
    </section>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const launcher = $("#chatLauncher");
  const panel = $("#chatPanel");
  const log = $("#chatLog");
  const quick = $("#chatQuick");
  const form = $("#chatForm");
  const input = $("#chatInput");
  const teaser = $("#chatTeaser");

  $("#chatMode").textContent = ENDPOINT ? "Asistente con IA · en línea" : "Asistente de Los 12 Mundos";
  $("#chatLegal").textContent = ENDPOINT
    ? "Respuestas generadas por IA: pueden contener errores. El equipo confirma cada pedido."
    : "Respuestas automáticas. Para cualquier duda, el equipo te atiende por WhatsApp o email.";

  /* ---------------- estado ---------------- */
  let history = session.get(STORE_KEY, []); // [{role, content}]
  let busy = false;

  /* ---------------- render ---------------- */
  function formatText(text) {
    const lines = esc(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").split(/\n/);
    let html = "";
    let inList = false;
    for (const raw of lines) {
      const line = raw.trim();
      const item = line.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/);
      if (item) {
        if (!inList) { html += "<ul>"; inList = true; }
        html += `<li>${item[1]}</li>`;
        continue;
      }
      if (inList) { html += "</ul>"; inList = false; }
      if (line) html += `<p>${line}</p>`;
    }
    if (inList) html += "</ul>";
    return html;
  }

  function splitTags(text) {
    const ids = [];
    const clean = text.replace(/\[\[caja:([a-z0-9-]+)\]\]/gi, (_, id) => {
      if (byId[id] && !ids.includes(id) && ids.length < 3) ids.push(id);
      return "";
    });
    return { clean: clean.trim(), ids };
  }

  function productCards(ids) {
    if (!ids.length) return "";
    return `<div class="chat__cards">${ids.map((id) => {
      const p = byId[id];
      const c = catById[p.category];
      return `<article class="chat__card" style="--c:${c.color}">
        <button type="button" class="chat__card-img" data-chat-open="${id}" aria-label="Ver ${esc(p.name)}"><img src="${API.img(id)}" alt="" loading="lazy" width="547" height="456" /></button>
        <div class="chat__card-body">
          <strong>${esc(p.name)}</strong>
          <span>${API.money(p.price)}</span>
          <div class="chat__card-actions">
            <button type="button" data-chat-open="${id}">Ver</button>
            <button type="button" class="is-primary" data-chat-add="${id}">＋ Añadir</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;
  }

  function bubble(role, content, { animate = true } = {}) {
    const el = document.createElement("div");
    el.className = `chat__msg chat__msg--${role === "user" ? "user" : "bot"}${animate && !reduceMotion ? " is-new" : ""}`;
    if (role === "user") {
      el.innerHTML = `<div class="chat__bubble">${formatText(content)}</div>`;
    } else {
      const { clean, ids } = splitTags(content);
      el.innerHTML = `<span class="chat__mini-avatar" aria-hidden="true"><img src="assets/img/logo-mark.webp" alt="" /></span>
        <div class="chat__stack"><div class="chat__bubble">${formatText(clean)}</div>${productCards(ids)}</div>`;
    }
    log.appendChild(el);
    scrollDown();
    return el;
  }

  function renderAll() {
    log.innerHTML = "";
    bubble("assistant", GREETING, { animate: false });
    history.forEach((m) => bubble(m.role, m.content, { animate: false }));
    renderQuick();
  }

  function renderQuick() {
    const show = history.length === 0;
    quick.hidden = !show;
    quick.innerHTML = show ? QUICK.map((q, i) => `<button type="button" class="chat__chip" data-chat-quick="${i}">${esc(q.label)}</button>`).join("") : "";
  }

  function scrollDown() {
    requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  }

  function showTyping() {
    const el = document.createElement("div");
    el.className = "chat__msg chat__msg--bot chat__typing";
    el.innerHTML = `<span class="chat__mini-avatar" aria-hidden="true"><img src="assets/img/logo-mark.webp" alt="" /></span>
      <div class="chat__bubble" aria-label="Mundi está escribiendo"><span></span><span></span><span></span></div>`;
    log.appendChild(el);
    scrollDown();
    return el;
  }

  /* ---------------- abrir / cerrar ---------------- */
  const isSmall = () => window.matchMedia("(max-width: 640px)").matches;

  function open() {
    hideTeaser(true);
    panel.hidden = false;
    void panel.offsetWidth; // fuerza el reflow para que se vea la animación de apertura
    root.classList.add("is-open");
    launcher.setAttribute("aria-expanded", "true");
    launcher.setAttribute("aria-label", "Cerrar chat de ayuda");
    root.classList.add("is-seen");
    if (isSmall()) document.body.classList.add("chat-lock");
    if (!log.childElementCount) renderAll();
    scrollDown();
    setTimeout(() => input.focus({ preventScroll: true }), reduceMotion ? 0 : 250);
  }

  function close() {
    root.classList.remove("is-open");
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-label", "Abrir chat de ayuda");
    document.body.classList.remove("chat-lock");
    setTimeout(() => { if (!root.classList.contains("is-open")) panel.hidden = true; }, reduceMotion ? 0 : 260);
  }

  function hideTeaser(remember) {
    teaser.classList.remove("is-show");
    setTimeout(() => { teaser.hidden = true; }, 300);
    if (remember) session.set(TEASER_KEY, 1);
  }

  /* ---------------- enviar ---------------- */
  async function send(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    form.classList.add("is-busy");
    history.push({ role: "user", content: text });
    session.set(STORE_KEY, history);
    bubble("user", text);
    renderQuick();
    input.value = "";
    autosize();

    const typing = showTyping();
    const started = Date.now();
    let reply;
    try {
      reply = ENDPOINT ? await askAI() : localAnswer(text);
    } catch {
      reply = `${localAnswer(text)}\n\n(Ahora mismo no puedo conectar con la IA, te respondo en modo básico.)`;
    }
    // pequeña pausa para que el "escribiendo…" se vea natural
    const wait = Math.max(0, (ENDPOINT ? 0 : 650) - (Date.now() - started));
    await new Promise((r) => setTimeout(r, reduceMotion ? 0 : wait));
    typing.remove();
    history.push({ role: "assistant", content: reply });
    history = history.slice(-MAX_HISTORY);
    session.set(STORE_KEY, history);
    bubble("assistant", reply);
    busy = false;
    form.classList.remove("is-busy");
    if (!isSmall()) input.focus({ preventScroll: true });
  }

  async function askAI() {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    try {
      const res = await fetch(`${ENDPOINT}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-MAX_HISTORY) }),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (data && typeof data.reply === "string" && data.reply.trim()) return data.reply;
      throw new Error(`chat ${res.status}`);
    } finally {
      clearTimeout(t);
    }
  }

  /* ---------------- modo básico (sin IA) ---------------- */
  const MONTH_WORDS = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
  const SYNONYMS = {
    otono: ["otono", "hojas", "castana"], invierno: ["invierno", "nieve", "frio", "pinguino"], primavera: ["primavera", "flores", "bichos"],
    verano: ["verano", "playa", "fin de curso"], halloween: ["halloween", "calabaza", "bruja"], navidad: ["navidad", "reyes", "papa noel", "belen"],
    carnaval: ["carnaval", "disfraz", "antifaz"], andalucia: ["andalucia", "28 de febrero", "28f"], fallas: ["fallas", "valencia", "fallera"],
    "semana-santa": ["semana santa", "pascua", "ramos"], feria: ["feria", "sevillana", "flamenca", "caseta"], "cruces-de-mayo": ["cruces de mayo", "cruz de mayo"],
    "san-fermin": ["san fermin", "sanfermin", "pamplona"], bienvenida: ["bienvenida", "adaptacion", "inicio de curso", "vuelta al cole"],
    "dia-de-la-paz": ["paz", "30 de enero"], "san-valentin": ["san valentin", "amor", "amistad", "corazon"], "dia-del-agua": ["agua", "22 de marzo"],
    convivencia: ["acoso", "bullying", "respeto", "inclusion"], granja: ["granja", "animales", "vaca"], mar: ["mar", "oceano", "peces", "marino"],
    espacio: ["espacio", "planetas", "astronauta", "cohete"], mercado: ["mercado", "compra", "tienda", "fruta"], transportes: ["transporte", "coche", "vehiculo", "trafico", "vial"],
    numeros: ["numero", "contar", "matematica"], espana: ["espana", "hispanidad", "constitucion", "bandera"], inmaculada: ["inmaculada", "virgen", "8 de diciembre"],
  };

  const contactLine = () => `Puedes escribir al equipo por **WhatsApp (${CONFIG.phoneLabel})** o a **${CONFIG.email}**.`;

  function localAnswer(text) {
    const q = ` ${norm(text)} `;
    const has = (...w) => w.some((x) => q.includes(x));
    const found = Object.entries(SYNONYMS).filter(([, words]) => words.some((w) => q.includes(w))).map(([id]) => id).filter((id) => byId[id]);
    const tags = (ids) => ids.slice(0, 3).map((id) => `[[caja:${id}]]`).join(" ");
    const { minBoxes, percent } = CONFIG.bulkDiscount || {};
    const discountTxt = percent ? `A partir de ${minBoxes} cajas en el mismo pedido se aplica un **${percent}% de descuento**.` : "";
    const shipTxt = CONFIG.freeShippingFrom ? `El envío es gratis desde **${API.money(CONFIG.freeShippingFrom)}**.` : "";

    if (has("persona", "humano", "hablar con", "telefono", "llamar", "whatsapp", "contacto", "reclam")) return `¡Claro! ${contactLine()} Te responderán encantadas 😊`;
    if (has("personaliz", "a medida", "graduacion", "propia idea", "logo")) {
      return "¡Nos encanta! ✨ En la sección **Pedido personalizado** de la web cuéntanos tu idea (fiesta local, graduación, proyecto de aula, nº de niños…) y te preparamos una propuesta con presupuesto sin compromiso. También podemos combinar materiales de varias cajas.";
    }
    if (has("pedido", "comprar", "pedir", "encargar", "como compro", "pago", "pagar")) {
      return `Es muy fácil 📦\n1. Pulsa **＋ Añadir** en las cajas que quieras.\n2. Abre **Mi pedido** (la cesta de arriba a la derecha) y rellena los datos de tu escuela.\n3. Envíanos la solicitud por WhatsApp o email.\nNo hay pago online: te confirmamos disponibilidad, plazo, envío y forma de pago.`;
    }
    if (has("envio", "entrega", "plazo", "cuando llega", "tarda")) return `${shipTxt} Los plazos de entrega te los confirma el equipo al recibir tu pedido. ${contactLine()}`.trim();
    if (has("edad", "anos", "bebe", "seguro", "seguridad", "toxico")) {
      return "Las cajas están pensadas para el primer ciclo de Educación Infantil (**0–3 años**). Algunas llevan piezas pequeñas, como cuentas, que deben usarse siempre con supervisión de un adulto. Para dudas sobre un material concreto, " + contactLine().charAt(0).toLowerCase() + contactLine().slice(1);
    }
    if (found.length && has("precio", "cuesta", "cuanto", "vale")) {
      return found.slice(0, 3).map((id) => `La **${byId[id].name}** cuesta **${API.money(byId[id].price)}** (IVA incluido).`).join("\n") + `\n${discountTxt}\n${tags(found)}`;
    }
    if (has("precio", "cuesta", "cuanto", "vale", "descuento", "oferta", "barat")) {
      const prices = PRODUCTS.map((p) => p.price);
      return `Nuestras cajas van de **${API.money(Math.min(...prices))}** a **${API.money(Math.max(...prices))}**, IVA incluido. ${discountTxt} ${shipTxt}`.trim();
    }
    // mes concreto o "este mes"
    let month = 0;
    for (const [w, m] of Object.entries(MONTH_WORDS)) if (q.includes(w)) month = m;
    if (!month && has("este mes", "ahora", "proximo mes", "que celebr")) month = API.currentSchoolMonth();
    if (month && !found.length) {
      const list = PRODUCTS.filter((p) => p.months.includes(month));
      if (!list.length) return `En ${API.monthName(month).toLowerCase()} no tenemos cajas especiales, pero nuestros proyectos temáticos sirven para cualquier momento 🚀 [[caja:espacio]] [[caja:granja]] [[caja:mar]]`;
      const extra = list.length < 2 ? " También te sirven nuestros proyectos para todo el curso, como El Espacio o La Granja 🚀" : "";
      const ids = list.length < 2 ? [...list.map((p) => p.id), "espacio", "granja"] : list.map((p) => p.id);
      return `Para **${API.monthName(month).toLowerCase()}** te encajan estas cajas: ${list.map((p) => p.name.replace(/^Caja /, "")).join(", ")}.${extra} ¡Toca una para ver todo lo que incluye! ${tags(ids)}`;
    }
    if (found.length) {
      return found.slice(0, 3).map((id) => `**${byId[id].name}** (${API.money(byId[id].price)}): ${byId[id].short}`).join("\n") + `\n${tags(found)}`;
    }
    if (has("hola", "buenas", "buenos dias", "hey")) return "¡Hola! 😊 Cuéntame qué celebráis o qué proyecto tenéis en mente y te recomiendo una caja.";
    if (has("gracias")) return "¡A ti! 💜 Si necesitas algo más, aquí estoy.";
    if (has("catalogo", "cajas", "tematica", "que teneis", "productos")) {
      return `Tenemos ${PRODUCTS.length} cajas en 4 categorías: ${CATS.map((c) => `${c.emoji} ${c.label}`).join(", ")}. Dime qué mes, fiesta o tema buscas y te recomiendo una.`;
    }
    return `Mmm, no estoy segura de haberte entendido 🤔. Puedo ayudarte a elegir cajas por mes, fiesta o tema, con precios y con cómo hacer un pedido. Si prefieres hablar con el equipo, ${contactLine().charAt(0).toLowerCase() + contactLine().slice(1)}`;
  }

  /* ---------------- eventos ---------------- */
  function autosize() {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }

  launcher.addEventListener("click", () => (root.classList.contains("is-open") ? close() : open()));
  form.addEventListener("submit", (e) => { e.preventDefault(); send(input.value); });
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
  });
  root.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-chat-close]")) return close();
    if (t.closest("[data-chat-reset]")) {
      history = [];
      session.del(STORE_KEY);
      renderAll();
      input.focus({ preventScroll: true });
      return;
    }
    const qb = t.closest("[data-chat-quick]");
    if (qb) return send(QUICK[+qb.dataset.chatQuick].text);
    const ob = t.closest("[data-chat-open]");
    if (ob) { if (isSmall()) close(); return API.openProduct(ob.dataset.chatOpen); }
    const ab = t.closest("[data-chat-add]");
    if (ab) {
      API.addToCart(ab.dataset.chatAdd, 1, ab);
      ab.textContent = "✓ Añadida";
      ab.classList.add("is-done");
      setTimeout(() => { ab.textContent = "＋ Añadir"; ab.classList.remove("is-done"); }, 1500);
    }
  });
  teaser.querySelector(".chat__teaser-close").addEventListener("click", () => hideTeaser(true));
  teaser.querySelector(".chat__teaser-body").addEventListener("click", open);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("is-open") && document.querySelector("#modal").hidden && !document.querySelector("#drawer.is-open")) close();
  });

  // aviso de bienvenida tras unos segundos (una vez por sesión)
  if (!session.get(TEASER_KEY, 0)) {
    setTimeout(() => {
      if (root.classList.contains("is-open") || session.get(TEASER_KEY, 0)) return;
      teaser.hidden = false;
      requestAnimationFrame(() => teaser.classList.add("is-show"));
    }, 6000);
  }
  if (history.length) root.classList.add("is-seen");
})();
