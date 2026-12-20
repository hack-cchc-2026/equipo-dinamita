# Dani · Despacho

[Editor de ElevenAgents](https://elevenlabs.io/app/agents/agents/agent_9001ma8ggv75f0jryeybm32ypszw/agent?branchId=agtbrch_4801ma8ggw4aen7t25026b4bzb3d) · [Probar el borrador de Main](https://elevenlabs.io/app/agents/agents/agent_9001ma8ggv75f0jryeybm32ypszw/preview?include_draft=true&branchId=agtbrch_4801ma8ggw4aen7t25026b4bzb3d)

La prueba usa la [OC-1847 ficticia](../../docs/evidencia/cristobal-02-despacho.md). El modelo es Eleven Realtime v1 Mini, en español, con las herramientas `skip_turn` y `end_call`. La voz es colombiana y la obra está en Santiago de Chile.

## WhatsApp

El [prompt de chat v001](whatsapp/v001/system-prompt.txt) se carga como `AGENTS.md` en el espacio de trabajo de OpenClaw. Dani responde al primer mensaje del ensayo. El saludo de voz se mantiene en ElevenLabs. Consulta la [guía de la VM](../../ops/openclaw/README.md) para autorizar Codex, probar el modelo y vincular la línea.

## Versiones locales de voz

| Versión | Texto de ElevenLabs | Voz e identificador | Estado |
| --- | --- | --- | --- |
| v002 | [Prompt](v002/system-prompt.txt) · [Saludo](v002/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Borrador actual de Main. Solo cambió la voz. |
| v002 | [Prompt](v002/system-prompt.txt) · [Saludo](v002/first-message.txt) | Lina - Colombian Warm & Confident · `yfUfwZTRubVrsUZWqzwp` | Voz anterior del mismo guion. Turnos cortos y sin doble confirmación. |
| v001 | [Prompt](v001/system-prompt.txt) · [Saludo](v001/first-message.txt) | Katty - Warm, Natural · `rydssQ600JSAmdsCmuQu` | Borrador anterior, archivado antes del cambio de voz. |

## Mantener los textos sincronizados

1. Copiar la última carpeta a la siguiente versión. Editar el prompt o el saludo en UTF-8, dejando el otro campo completo. Cada archivo contiene solo el texto de su campo.
2. Pegar ambos textos en **System prompt** y **First message**. Reabrir el editor de la misma rama y cuenta. [ElevenLabs guarda borradores por usuario y rama](https://elevenlabs.io/docs/eleven-agents/operate/versioning).
3. Comparar cada campo reabierto con su archivo. En macOS, copiar el texto de un campo y ejecutar desde la raíz el comando correspondiente. Cambiar `v002` por la versión que se comprueba.

```sh
pbpaste | node scripts/comparar-dani.mjs v002 system-prompt
pbpaste | node scripts/comparar-dani.mjs v002 first-message
```

4. Añadir la versión, la voz y el estado en esta tabla. Guardar los archivos en Git. La comprobación es local y manual. Publicar es una acción separada.

## Prueba breve

Después de aceptar la llamada, responde «Ya cambiamos la be uno por la a diez. El resto llega el viernes». Dani debe pasar al cierre sin volver a pedir el cambio ni preguntar por el saldo. En otra prueba, interrúmpela con «Espera, el camión ya salió». Debe preguntar por una alternativa viable sin autorizar nada.
