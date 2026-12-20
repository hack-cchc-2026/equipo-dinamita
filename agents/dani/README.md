# Dani · Despacho

[Editor de ElevenAgents](https://elevenlabs.io/app/agents/agents/agent_9001ma8ggv75f0jryeybm32ypszw/agent?branchId=agtbrch_4801ma8ggw4aen7t25026b4bzb3d) · [Probar el borrador de Main](https://elevenlabs.io/app/agents/agents/agent_9001ma8ggv75f0jryeybm32ypszw/preview?include_draft=true&branchId=agtbrch_4801ma8ggw4aen7t25026b4bzb3d)

La prueba usa la [OC-1847 ficticia](../../docs/evidencia/cristobal-02-despacho.md). El modelo es Eleven Realtime v1 Mini, en español, con las herramientas `skip_turn` y `end_call`. La voz es colombiana y la obra está en Santiago de Chile.

## WhatsApp

El [prompt de chat v001](whatsapp/v001/system-prompt.txt) se carga como `AGENTS.md` en el espacio de trabajo de OpenClaw. Dani responde al primer mensaje del ensayo. El saludo de voz se mantiene en ElevenLabs. Consulta la [guía de la VM](../../ops/openclaw/README.md) para autorizar Codex, probar el modelo y vincular la línea.

## Versiones locales de voz

| Versión | Texto de ElevenLabs | Voz e identificador | Estado |
| --- | --- | --- | --- |
| v003 | [Prompt](v003/system-prompt.txt) · [Saludo](v003/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Publicada en Main. Dani atiende llamadas entrantes de planta o bodega. Texto y voz comprobados al reabrir el editor. |
| v002 | [Prompt](v002/system-prompt.txt) · [Saludo](v002/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Borrador anterior de llamadas salientes. Solo cambió la voz. |
| v002 | [Prompt](v002/system-prompt.txt) · [Saludo](v002/first-message.txt) | Lina - Colombian Warm & Confident · `yfUfwZTRubVrsUZWqzwp` | Voz anterior del mismo guion. Turnos cortos y sin doble confirmación. |
| v001 | [Prompt](v001/system-prompt.txt) · [Saludo](v001/first-message.txt) | Katty - Warm, Natural · `rydssQ600JSAmdsCmuQu` | Borrador anterior, archivado antes del cambio de voz. |

## Mantener los textos sincronizados

1. Copiar la última carpeta a la siguiente versión. Editar el prompt o el saludo en UTF-8, dejando el otro campo completo. Cada archivo contiene solo el texto de su campo.
2. Pegar ambos textos en **System prompt** y **First message**. Reabrir el editor de la misma rama y cuenta. [ElevenLabs guarda borradores por usuario y rama](https://elevenlabs.io/docs/eleven-agents/operate/versioning).
3. Comparar cada campo reabierto con su archivo. En macOS, copiar el texto de un campo y ejecutar desde la raíz el comando correspondiente. Cambiar `v003` por la versión que se comprueba.

```sh
pbpaste | node scripts/comparar-dani.mjs v003 system-prompt
pbpaste | node scripts/comparar-dani.mjs v003 first-message
```

4. Añadir la versión, la voz y el estado en esta tabla. Guardar los archivos en Git. La comprobación es local y manual. Publicar es una acción separada.

## Ensayo telefónico entrante

En ElevenLabs, **Dani · Despacho → Channels → Telephony** muestra la línea **Dani · Despacho US · Entrantes** de Twilio. Sigue la distribución de tráfico de Main. La versión v003 usa español, un máximo de cinco minutos por llamada y cierre tras 45 segundos de silencio. El SMS entrante de ElevenLabs queda desactivado.

En Twilio, **Phone numbers & senders → Buy and manage → número → Voice and emergency address** debe mostrar el dominio `api.us.elevenlabs.io` con POST para las llamadas entrantes y los cambios de estado. La integración usa el SID de la cuenta y su Auth Token. Si se rota el token, actualizar la integración y volver a probar. Mantener las credenciales fuera de Git.

Desde un teléfono con llamadas internacionales habilitadas, marcar el +1 que figura en Telephony. Se aplican las tarifas del operador, Twilio y ElevenLabs. La prueba es independiente del chat de WhatsApp y solo usa datos ficticios.

| Qué dice quien llama | Respuesta esperada |
| --- | --- |
| «No quiero que me graben» | Dani se despide y termina la llamada. |
| «Sí, hablo de bodega. ¿Qué falta para el frente A?» | Identifica la A10 y distingue la oferta de un despacho confirmado. |
| «Sí, soy de planta. Ya cambiamos la B1 por A10. El resto llega el viernes» | Resume la propuesta sin pedir de nuevo el cambio ni el saldo. |
| «Sí. El camión ya salió con la B1» | Busca una alternativa para recibir A10 sin autorizar cambios. |

Para comprobar una prueba, buscar la misma hora en **Twilio → Call logs** y **ElevenLabs → Conversations**. Una llamada completada en Twilio por sí sola no confirma una conversación de ida y vuelta. Comprobar que hubo turnos de ambas partes.
