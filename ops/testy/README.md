# Testy en el Mac

Prueba de audio por WebRTC con el [agente privado Testy](../../agents/testy/README.md). El timbre lo genera el navegador en el Mac. No marca teléfonos ni envía mensajes. Solo al contestar se abre una conversación de voz con ElevenLabs.

Desde esta carpeta con Node 22 o posterior, ejecutar `npm ci` y `npm start`. Abrir [la prueba local](http://127.0.0.1:41783/). En el primer uso se solicita una clave restringida con permiso de escritura para ElevenAgents. La aplicación verifica que pueda generar un token temporal para Testy y guarda la clave en `~/.config/testy-local/elevenlabs.key` con permisos 0600. Esta clave permite operar ElevenAgents en la cuenta, no está restringida a un único agente por el proveedor. El servidor solo solicita tokens para el ID de Testy.

1. Elegir **Recibir llamada de prueba** y luego **Contestar** o **Rechazar**. El timbre se detiene en 30 segundos.
2. Al contestar, permitir el micrófono. ElevenLabs procesa y puede guardar la conversación según la configuración del agente y consume créditos del plan.
3. Los textos se muestran en la página hasta la llamada siguiente o hasta recargar. El servidor local no guarda audio ni transcripciones.

Detener con Ctrl+C. Para renovar una clave vencida, revocarla en ElevenLabs y retirar el archivo local antes de reiniciar. Conservar todas las credenciales fuera de Git. Usar solo en un Mac de confianza. `npm test` usa un cliente simulado sin micrófono ni consumo de créditos.
