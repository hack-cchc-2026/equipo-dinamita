# Llamadas salientes de Dani

Dani marca a un celular chileno desde la línea de Twilio **Dani · Despacho US · Entrantes**. Quien recibe ve un número +1 de Estados Unidos. Pedirle antes que lo guarde como contacto, para que la llamada aparezca con nombre. La voz del agente viaja por la llamada con la integración nativa de ElevenLabs y Twilio, sin servidor propio.

Cada llamada es real. Suena el teléfono de una persona y consume saldo de Twilio y créditos de ElevenLabs. Usa la rama **salientes** de Dani, según el [registro de versiones](../../agents/dani/README.md). Main sigue atendiendo las entrantes.

## Preparar

1. Copiar `lista.ejemplo.txt` como `lista.txt` y dejar un número por línea, con +56 y nueve dígitos. El nombre es opcional. El archivo queda fuera de Git. El script solo llama a números de esa lista.
2. Guardar una clave de ElevenLabs con permiso de escritura para ElevenAgents en `~/.config/dani-llamadas/elevenlabs.key` con permisos 0600, o pasarla en `ELEVENLABS_API_KEY`. Mantenerla fuera de Git.
3. En Twilio, **Voice → Settings → Geo permissions** debe tener Chile activado en bajo riesgo.

## Llamar

Desde esta carpeta con Node 22 o posterior.

```sh
node llamar.mjs                        # muestra la lista
node llamar.mjs --ensayo +569XXXXXXXX  # comprueba el número sin llamar
node llamar.mjs +569XXXXXXXX           # llama
```

El script hace una llamada por ejecución y muestra los identificadores de ElevenLabs y Twilio. Si ElevenLabs no responde a tiempo, revisar **Conversations** antes de reintentar, porque la llamada pudo salir. Para comprobar una prueba, buscar la misma hora en **Twilio → Call logs** y **ElevenLabs → Conversations** y confirmar que hubo turnos de ambas partes.

`node --test test.mjs` usa respuestas simuladas, sin llamadas ni consumo.

## Llamar con el contexto de la base y cerrar la llamada

Con `--caso` y `--persona`, `llamar.mjs` lee en la base, en solo lectura, la acción pendiente de esa persona en la bandeja, quién es y lo último registrado en el caso por cualquier canal. Lo envía como `dynamic_variables` a la rama **salientes-contexto**, que tiene el guion v008. Sin `--caso`, la llamada va a la rama salientes con el guion fijo de siempre. Si la bandeja no tiene una acción para esa persona en ese caso, no llama y dice a quién le toca. Requiere `npm ci` en `ops/despacho-mcp` y la conexión de `DESPACHO_DB_ENV`. El [guion v008](../../agents/dani/v008/system-prompt.txt) usa las 22 variables. Se probó por teléfono el 20 de diciembre de 2026 con el caso CANT-P4; el resultado está en el [registro de versiones](../../agents/dani/README.md).

```sh
node llamar.mjs --ensayo --caso CANT-P4 --persona BOD-01 +569XXXXXXXX   # muestra el cuerpo, con el número enmascarado
node llamar.mjs --caso CANT-P4 --persona BOD-01 +569XXXXXXXX            # llama
node cerrar.mjs <conversation_id> --caso CANT-P4 --persona BOD-01 --ensayo  # muestra el aviso
node cerrar.mjs <conversation_id> --caso CANT-P4 --persona BOD-01           # se lo pasa a la Dani de WhatsApp
```

`cerrar.mjs` lee la conversación en ElevenLabs con la misma clave, que necesita permiso de lectura de ElevenAgents. Solo cierra una llamada saliente de Dani en la rama salientes o salientes-contexto, en estado `done`, a un número de `lista.txt` y lanzada con el mismo caso y la misma persona. Arma una transcripción de 6.000 caracteres como máximo, una línea por turno y 500 caracteres por turno, y omite los turnos más antiguos si no cabe. Se la pasa a la Dani de WhatsApp como aviso interno con `turnoDani` de `ops/despacho-mcp/src/turno.js`, en la sesión de WhatsApp de esa persona y sin enviarle mensajes. Así el chat de esa persona queda con lo conversado por teléfono. Su número tiene que estar en el mapeo privado de contactos y en la lista de permitidos de WhatsApp. El texto de la llamada va citado y no puede imitar la cabecera del aviso.

Durante la llamada no se registra nada en la base. Lo que la persona decide por teléfono queda registrado después, cuando la Dani de WhatsApp lee el aviso y llama a las herramientas `registrar_*` con canal `telefono` y claves `llamada-<id>`. Hasta entonces, la pantalla de bodega y el chat no ven la llamada. Dani lo dice al cerrar la llamada.

Límites: una llamada por ejecución y ningún cierre automático. Las cifras de la voz son las de la base al momento de marcar y no se actualizan durante la llamada.

Pendiente: con `entregar: false`, el `turno.js` actual corre el turno en una sesión de prueba desechable y le pide a Dani que no registre nada. Así el cierre todavía no deja nada en la base. Falta un modo de `turno.js` que use la sesión real de la persona sin entregar la respuesta por WhatsApp.
