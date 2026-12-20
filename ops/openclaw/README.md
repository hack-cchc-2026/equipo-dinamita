# Dani por WhatsApp

OpenClaw 2026.12.16 usa el acceso de [Codex con ChatGPT](https://docs.openclaw.ai/providers/openai/setup) para una demo privada. Esta configuración deja WhatsApp apagado, bloquea grupos y deshabilita las herramientas del modelo. Dani lee fotos y documentos con el modelo de OpenAI y recibe las notas de voz transcritas por ElevenLabs Scribe. El gateway solo escucha dentro del contenedor. El volumen `home/` guarda credenciales y sesiones. Evita subirlo a Git o copiarlo a otra máquina.

Las llamadas se configuran aparte en [ElevenLabs con Twilio](https://elevenlabs.io/docs/agents-platform/phone-numbers/twilio-integration). El chat no dispara llamadas.

## Operar la instalación existente

Entra por SSH a la VM y ve a `~/despacho-openclaw`. Comprueba el estado. Si falta el perfil de OpenAI o el código anterior caducó, inicia una nueva autorización desde una terminal interactiva.

```sh
docker compose ps
docker compose exec gateway openclaw models auth list --provider openai
docker compose exec gateway openclaw models auth login --provider openai --device-code
```

Ingresa el código únicamente en el sitio de OpenAI que muestra la terminal. Comprueba el modelo con una consulta de prueba sin entrega a WhatsApp. Consume cuota de la cuenta.

```sh
docker compose exec gateway openclaw agent --agent main --session-id prueba-despacho --message '¿Qué falta para completar el frente A de la OC-1847?'
```

El resultado esperado identifica A10 y propone el cambio por B1 sin darlo por hecho.

## Vincular la línea del ensayo

Prepara un número de prueba autorizado que pueda escribir a la línea de la empresa. En la VM configura la lista mientras el canal sigue apagado. Reemplaza el ejemplo por el número del remitente en formato E.164.

```sh
docker compose exec gateway openclaw config set channels.whatsapp.allowFrom '["+569XXXXXXXX"]' --json
docker compose exec gateway openclaw config set channels.whatsapp.selfChatMode false --json
docker compose exec gateway openclaw config set channels.whatsapp.dmPolicy allowlist
docker compose exec gateway openclaw config set channels.whatsapp.enabled true --json
docker compose exec gateway openclaw config validate
docker compose restart gateway
```

Cuando el gateway esté listo ejecuta `docker compose exec gateway openclaw channels login --channel whatsapp`. En WhatsApp Business abre **Configuración → Dispositivos vinculados → Vincular un dispositivo** y escanea el QR solo desde el teléfono de la demo. Verifica con `docker compose exec gateway openclaw channels status`. Envía solo datos ficticios desde el número autorizado. La integración usa [WhatsApp como dispositivo vinculado](https://docs.openclaw.ai/channels/whatsapp). Para detener el servicio ejecuta `docker compose stop gateway`. Para revocar el acceso desvincula el dispositivo en el teléfono.

## Notas de voz, fotos y forma de responder

Las fotos y los PDF llegan al modelo sin configuración adicional. Las notas de voz se transcriben con ElevenLabs Scribe (`scribe_v2`, en español). La cuenta de OpenAI vinculada por OAuth no tiene saldo para transcribir y responde con un error 429. La clave de ElevenLabs solo tiene permiso de Speech to Text y se guarda como perfil `elevenlabs:dani-stt`, fuera de Git. Para cargarla, pegar la clave por la entrada estándar sin escribirla en la línea de comandos.

```sh
docker compose exec -T gateway openclaw models auth paste-api-key --provider elevenlabs --profile-id elevenlabs:dani-stt
docker compose exec gateway openclaw capability audio providers
```

Dani junta los mensajes que llegan seguidos durante 2,5 segundos y contesta una vez. Marca los mensajes como leídos. Si un audio llega sin texto, pide que lo repitan o lo escriban.

La carpeta [`pruebas/`](pruebas/) trae una guía de despacho ficticia y una nota de voz sintética. Copiarlas a `home/pruebas/` en la VM y comprobar la lectura sin entregar nada a WhatsApp. Consume cuota de OpenAI y créditos de ElevenLabs.

```sh
docker compose exec gateway openclaw infer audio transcribe --file /home/node/pruebas/nota-planta.ogg
docker compose exec gateway openclaw infer image describe --file /home/node/pruebas/guia-ensayo.jpg --prompt 'Lista los códigos de panel, el total y la orden de compra.'
```

La transcripción esperada menciona el cambio de la B1 por «la diez» antes de las tres y el saldo para el viernes. La lectura esperada de la guía es A1 a A9 más B1, 10 paneles, OC-1847. La prueba completa se hace desde un teléfono autorizado, con una nota de voz y con la foto de la guía.

## Datos en vivo

Desde el 20 de diciembre de 2026 Dani consulta la base con el servidor [`ops/despacho-mcp`](../despacho-mcp/README.md), que OpenClaw lanza por stdio dentro del contenedor. Desde ese mismo día también registra: además de las nueve herramientas de lectura tiene las seis `registrar_*`, que el servidor solo ofrece con `DESPACHO_ESCRITURA=1`. Lo que una persona aprueba, ofrece, confirma o rechaza por WhatsApp queda en la base compartida, y el motor decide si lo acepta. `tools.allow` es una lista cerrada con `despacho__*`, así que no hay terminal ni archivos, y las llamadas corren en el ejecutor aislado `quickjs`. La copia anterior de la configuración quedó en `home/.openclaw/openclaw.json.antes-v003`.

Para instalarlo, copiar `src/`, `package.json` y `package-lock.json` a `home/despacho-mcp/` y dejar en `home/.config/nexo-handoff/` el archivo `credenciales.env` con permisos 600, solo con las claves `PG*`, junto a `prod-ca-2021.crt`. Ambos quedan fuera de Git. Registrar un servidor exige el gateway detenido.

```sh
docker compose exec -w /home/node/despacho-mcp gateway npm ci --omit=dev --ignore-scripts
docker compose stop gateway
docker compose run --rm -T --no-deps --entrypoint openclaw gateway mcp add despacho --command node --arg /home/node/despacho-mcp/src/servidor.js --cwd /home/node/despacho-mcp --timeout 20 --include 'bandeja,faltante,viabilidad,piezas,stock,entregas,programa,contactos,reloj'
# Para que además registre: la definición completa, con la variable y las quince herramientas
docker compose run --rm -T --no-deps --entrypoint openclaw gateway mcp set despacho "$(cat home/.openclaw/despacho-mcp.escritura.json)"
docker compose start gateway
docker compose exec gateway openclaw agent --agent main --session-id prueba-despacho --message '¿Cuántas planchas ST hay libres en bodega?'
```

Para que Dani reconozca a cada persona por su número hace falta además el directorio de contactos `home/.config/dani-despacho/contactos.json`, con permisos 600 y la forma `{"BOD-01": "+569…"}`. Lo define el jefe de bodega en el onboarding y se lee en cada consulta, así que agregar un contacto no exige reiniciar. La configuración `home/.openclaw/despacho-mcp.identidad.json` es la de escritura más la herramienta `quien_escribe` y se carga con el mismo `mcp set`. Va junto con el prompt de chat v005 y con la carpeta `src/` completa, incluidos `directorio.js` y `turno.js`. Un número permitido en `allowFrom` que no esté en el directorio recibe la respuesta de que no está registrado en la obra.

La cuenta de base que usa tiene permisos de dueño sobre el esquema. El servidor limita en su código lo que Dani puede hacer: las consultas corren en transacciones de solo lectura y la escritura pasa solo por las seis funciones del motor. Falta una cuenta con permisos mínimos, que debe crear quien administra el proyecto de Supabase. Para volver a solo lectura, registrar de nuevo el servidor sin la variable y con las nueve herramientas de consulta, y cargar el guion v003, que quedó en `home/.openclaw/AGENTS.md.v003`.

## Recrear en una VM nueva

Usa una carpeta privada con Docker Compose, UID 1000 y Python 3. Copia allí `compose.yaml`, `inicializar.py` y el [prompt de WhatsApp v004](../../agents/dani/whatsapp/v004/system-prompt.txt) como `system-prompt.txt`. Ejecuta desde esa carpeta una sola vez.

```sh
set -eu
umask 077
mkdir -p home/.openclaw/workspace
install -m 600 system-prompt.txt home/.openclaw/workspace/AGENTS.md
docker compose run --rm -T --no-deps --entrypoint openclaw gateway plugins install npm:@openclaw/whatsapp@2026.12.16 --pin
python3 inicializar.py
docker compose run --rm -T --no-deps --entrypoint openclaw gateway config validate
docker compose up -d gateway
```

Para revisar el prompt crea una versión nueva en Git y sincroniza su contenido con `home/.openclaw/workspace/AGENTS.md`. Compara la suma SHA-256 antes de probarlo en una sesión nueva. Después de `inicializar.py`, carga la clave de ElevenLabs como se indica arriba. El saludo de este canal se genera como respuesta al primer mensaje.
