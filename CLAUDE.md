# Los 12 Mundos · contexto del proyecto

Web de **Los 12 Mundos**, empresa que vende cajas temáticas con material listo para usar en
guarderías y escuelas infantiles (0–3 años). Público: educadoras y directoras de escuelas infantiles en España.

- **Web publicada:** https://jorgecandan15.github.io/Los12Mundos/ (GitHub Pages)
- **Rama de trabajo y de publicación:** `claude/daycare-products-website-0cje4a`. Pages publica esta rama
  (carpeta raíz). Cada push se publica en 1–2 minutos.
- **Dueño:** Jorge. No es programador: explícale las cosas en español, sin jerga, y con pasos concretos.

## Cómo está hecha

Web estática sin build ni dependencias: HTML + CSS + JS.

| Archivo | Qué es |
|---|---|
| `index.html` | Página única: loader, hero, beneficios, cómo funciona, calendario, catálogo, pedido personalizado, FAQ, contacto, modal de producto, cajón "Mi pedido" |
| `css/styles.css` | Estilos. La paleta sale del logo (variables en `:root`). Fuentes: Baloo 2 y Nunito |
| `js/products.js` | **Fuente única de datos**: `L12M_CONFIG` (contacto, descuento, envío gratis, `chatEndpoint`), categorías y las 26 cajas con precio, meses, descripción y contenido. Jorge edita aquí los precios |
| `js/main.js` | Catálogo, filtros, calendario, modal, carrito y envío del pedido por WhatsApp/email. Expone `window.L12M` (addToCart, openProduct…) para el chat |
| `js/globe.js` | Globo 3D del logo en el hero (Three.js 0.160 desde jsdelivr). Si no hay WebGL, se muestra el logo normal |
| `js/chat.js` | Chat de soporte "Mundi" (abajo a la derecha). Con `chatEndpoint` usa la IA; si falla, usa el "modo básico" (respuestas automáticas) |
| `worker/` | Cloudflare Worker del chat (`worker/src/index.js`). Usa **Workers AI gratis** (Mistral Small 3.1, binding `AI`). Lee el catálogo de la web y lo resume en el prompt |
| `assets/img/` | Logo (`logo.webp`, `logo-mark.webp`, `logo-letras.webp` para el globo 3D), texturas del globo y fotos de las cajas en `productos/<id>.webp` |

## Decisiones tomadas (no cambiar sin preguntar)

- **El chat tiene que ser GRATIS.** Se descartó la API de Claude por ser de pago. Workers AI en el plan gratuito
  de Cloudflare, sin tarjeta. Si se agota la cuota diaria, la web pasa sola al modo básico.
  El Worker está desplegado en `https://los12mundos-chat.jormiti22.workers.dev` (cuenta de Cloudflare de Jorge).
- No hay pago online: los pedidos se envían por WhatsApp/email y el equipo los confirma.
- Los precios son provisionales (Jorge los cambiará en `js/products.js`).
- El **email, el WhatsApp y el Instagram de `L12M_CONFIG` son de ejemplo**. Jorge dijo que de momento le da igual.
- Los nombres y contenidos de las cajas se dedujeron de las fotos. Revisar si Jorge corrige alguno.

## Al hacer cambios

- Comprueba en un navegador (escritorio ~1366 px y móvil ~390 px) que no hay errores de consola ni scroll
  horizontal, y que las tarjetas del catálogo siguen alineadas en móvil.
- Si tocas `worker/`, vuelve a desplegar con `npx wrangler deploy` desde `worker/`.
- Haz commit y push a la rama de arriba con mensajes claros en español.

## Historial resumido

1. Web completa con catálogo, precios, calendario del curso, carrito y pedido personalizado.
2. Publicada en GitHub Pages.
3. Arreglo: tarjetas del catálogo descuadradas en móvil.
4. Globo 3D animado y arrastrable en el logo del hero.
5. Chat de soporte "Mundi": primero con Claude (de pago); cambiado a Workers AI (gratis) a petición de Jorge.
6. Worker desplegado desde el ordenador de Jorge y conectado a la web (commit `9d4f4f3`).
