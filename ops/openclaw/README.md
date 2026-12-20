# Dani por WhatsApp

OpenClaw 2026.12.16 usa el acceso de [Codex con ChatGPT](https://docs.openclaw.ai/providers/openai/setup) para una demo privada. Esta configuración deja WhatsApp apagado, bloquea grupos y deshabilita las herramientas del modelo. El gateway solo escucha dentro del contenedor. El volumen `home/` guarda credenciales y sesiones. Evita subirlo a Git o copiarlo a otra máquina.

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

## Recrear en una VM nueva

Usa una carpeta privada con Docker Compose, UID 1000 y Python 3. Copia allí `compose.yaml`, `inicializar.py` y el [prompt de WhatsApp v001](../../agents/dani/whatsapp/v001/system-prompt.txt) como `system-prompt.txt`. Ejecuta desde esa carpeta una sola vez.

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

Para revisar el prompt crea una versión nueva en Git y sincroniza su contenido con `home/.openclaw/workspace/AGENTS.md`. Compara la suma SHA-256 antes de probarlo en una sesión nueva. El saludo de este canal se genera como respuesta al primer mensaje.
