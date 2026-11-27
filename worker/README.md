# Chat con IA de Los 12 Mundos (Cloudflare Worker)

La web está en GitHub Pages, que solo sirve archivos: no puede guardar una clave secreta.
Este pequeño servidor (un *Worker* de Cloudflare, gratis) guarda tu clave de la API de Claude
y es el que habla con la IA. La web le envía la conversación y él responde.

Mientras no lo actives, el chat de la web funciona igualmente en **modo básico**
(respuestas automáticas a partir del catálogo, sin IA).

## Qué necesitas

1. Una **clave de la API de Claude**: créala en <https://platform.claude.com> → *API Keys*.
   Hay que añadir saldo (se paga por uso).
2. Una **cuenta gratuita de Cloudflare**: <https://dash.cloudflare.com/sign-up>.
3. **Node.js** instalado en tu ordenador (<https://nodejs.org>, versión LTS).

## Puesta en marcha (5 minutos)

Abre una terminal en esta carpeta (`worker/`) y ejecuta:

```bash
npm install
npx wrangler login                         # abre el navegador para entrar en Cloudflare
npx wrangler secret put ANTHROPIC_API_KEY  # pega tu clave cuando te la pida (no se ve al escribir)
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

## Ajustes (archivo `wrangler.toml`)

- `SITE_URL`: la web de la que el asistente lee el catálogo (`js/products.js`).
  Si cambias un precio o una caja en la web, el asistente lo sabe en unos 10 minutos.
- `ALLOWED_ORIGINS`: webs que pueden usar el chat. Si usas un dominio propio
  (por ejemplo `https://los12mundos.es`), añádelo aquí y vuelve a ejecutar `npx wrangler deploy`.

El comportamiento del asistente (tono, qué puede y no puede prometer…) está escrito en
`src/index.js`, en la función `systemPrompt`.

## Coste y protección

- Modelo: **Claude Opus 5.5**, con esfuerzo bajo, que es el adecuado para un chat.
  El catálogo se guarda en caché entre preguntas, lo que abarata cada respuesta.
  Puedes ver el gasto en <https://platform.claude.com> → *Usage*.
- Recomendado: pon un **límite de gasto mensual** en la consola de Claude (*Limits*).
- El Worker solo acepta peticiones desde tu web, limita la longitud de los mensajes y el
  número de mensajes por persona. Para más protección, en Cloudflare puedes añadir una
  regla de *Rate limiting* sobre la ruta `/chat`.
- Si la IA falla o no responde, el chat de la web pasa solo al modo básico.
