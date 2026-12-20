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
