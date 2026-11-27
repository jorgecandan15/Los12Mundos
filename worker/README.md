# Chat con IA gratis de Los 12 Mundos (Cloudflare Worker)

El chat de la web usa la **IA gratuita de Cloudflare (Workers AI)**.
No necesitas clave de API ni tarjeta de crédito: solo una cuenta gratuita de Cloudflare.

Mientras no lo actives, el chat de la web funciona igualmente en **modo básico**
(respuestas automáticas a partir del catálogo, sin IA).

## Cómo es gratis

- El plan gratuito de Cloudflare incluye cada día una cantidad gratis de uso de IA.
  Para un chat de dudas como este suele dar para bastantes preguntas al día.
- Si un día se acaba, la IA deja de responder hasta el día siguiente y el chat de la web
  pasa solo al **modo básico**. **No se cobra nada.**
- ⚠️ Para que siga siendo gratis: **no añadas una tarjeta ni contrates el plan de pago
  ("Workers Paid")** en Cloudflare. Con el plan gratuito no hay forma de que te cobren.

Comprueba las condiciones actuales en la página de precios de Workers AI de Cloudflare,
por si cambian.

## Qué necesitas

1. Una **cuenta gratuita de Cloudflare**: <https://dash.cloudflare.com/sign-up>.
2. **Node.js** instalado en tu ordenador (<https://nodejs.org>, versión LTS).

## Puesta en marcha (5 minutos)

Abre una terminal en esta carpeta (`worker/`) y ejecuta:

```bash
npm install
npx wrangler login     # abre el navegador para entrar en Cloudflare
npx wrangler deploy
```

Al terminar, Wrangler muestra una dirección como:

```
https://los12mundos-chat.TU-USUARIO.workers.dev
```

Cópiala en `js/products.js` de la web:

```js
chatEndpoint: "https://los12mundos-chat.TU-USUARIO.workers.dev",
```

Sube el cambio a GitHub y, en un par de minutos, el chat de la web ya responderá con IA
(en la cabecera del chat pondrá «Asistente con IA · en línea»).

## Comprobar que funciona

- Abre la dirección del Worker en el navegador: debe mostrar `{"ok":true,...}`.
- Para ver errores en directo: `npx wrangler tail`.
- Cuánta cuota gratis llevas gastada hoy: panel de Cloudflare → *AI* → *Workers AI*.

## Ajustes (archivo `wrangler.toml`)

- `AI_MODEL`: el modelo de IA. Por defecto Mistral Small 3.1, que responde bien en español.
  Puedes probar otro de la lista del panel de Cloudflare (*AI → Models*).
- `SITE_URL`: la web de la que el asistente lee el catálogo (`js/products.js`).
  Si cambias un precio o una caja en la web, el asistente lo sabe en unos 10 minutos.
- `ALLOWED_ORIGINS`: webs que pueden usar el chat. Si usas un dominio propio
  (por ejemplo `https://los12mundos.es`), añádelo aquí y vuelve a ejecutar `npx wrangler deploy`.

El comportamiento del asistente (tono, qué puede y no puede prometer…) está escrito en
`src/index.js`, en la función `systemPrompt`.

## Protección

El Worker solo acepta peticiones desde tu web, limita la longitud de los mensajes,
el historial que se envía y el número de mensajes por persona, para que la cuota
gratuita dure más.
