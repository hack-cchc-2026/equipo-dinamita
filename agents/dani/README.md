# Dani · Despacho

[Editor de ElevenAgents](https://elevenlabs.io/app/agents/agents/agent_9001ma8ggv75f0jryeybm32ypszw/agent?branchId=agtbrch_4801ma8ggw4aen7t25026b4bzb3d) · [Probar el borrador de Main](https://elevenlabs.io/app/agents/agents/agent_9001ma8ggv75f0jryeybm32ypszw/preview?include_draft=true&branchId=agtbrch_4801ma8ggw4aen7t25026b4bzb3d) · [Rama salientes](https://elevenlabs.io/app/agents/agents/agent_9001ma8ggv75f0jryeybm32ypszw/agent?branchId=agtbrch_6001ma8y52nnejesb7t2xv9df6kx)

Dani tiene dos ramas. **Main** atiende las llamadas entrantes y recibe todo el tráfico de la línea. **salientes** (`agtbrch_6001ma8y52nnejesb7t2xv9df6kx`) no recibe tráfico y solo se usa en las llamadas que lanza el [script de la lista autorizada](../../ops/llamadas/README.md). Cada rama tiene su guion y su saludo.

La prueba usa la [OC-1847 ficticia](../../docs/evidencia/cristobal-02-despacho.md). El modelo es Eleven Realtime v1 Mini, en español, con las herramientas `skip_turn` y `end_call`. La voz es colombiana y la obra está en Santiago de Chile.

## WhatsApp

El [prompt de chat v002](whatsapp/v002/system-prompt.txt) se carga como `AGENTS.md` en el espacio de trabajo de OpenClaw desde el 20 de diciembre de 2026, con la misma suma SHA-256 en la VM y en el repo. Reemplaza a la [v001](whatsapp/v001/system-prompt.txt). Dani responde al primer mensaje del ensayo con una o dos frases, se presenta una sola vez y entiende notas de voz, fotos de guías y documentos. Se probó con mensajes de ensayo por consola, con la transcripción de una nota de voz sintética y con una guía ficticia. Falta la prueba desde un teléfono. El saludo de voz se mantiene en ElevenLabs. Consulta la [guía de la VM](../../ops/openclaw/README.md) para autorizar Codex, probar el modelo y vincular la línea.

El [prompt de chat v003](whatsapp/v003/system-prompt.txt) estuvo cargado en la VM el 20 de diciembre de 2026, entre el v002 y el v004, con la misma suma SHA-256 que en el repo. Ya no trae los datos de la OC-1847 escritos: Dani consulta cada cifra en las herramientas de solo lectura de [`ops/despacho-mcp`](../../ops/despacho-mcp/README.md), sobre la obra ficticia Edificio Mirador Los Aromos. Deja la aprobación sin recargo en bodega y los recargos en compras. Se probó por consola con preguntas de bodega, proveedor y terreno, y respondió con los datos de la base. La transcripción de la nota de voz y la lectura de la guía de ensayo siguen funcionando. Falta la prueba desde un teléfono. En las pruebas el primer mensaje salió sin la presentación. Un OK dado por chat todavía no queda registrado en la base.

El [prompt de chat v004](whatsapp/v004/system-prompt.txt) está cargado en la VM desde el 20 de diciembre de 2026, con la misma suma SHA-256 que en el repo (`deca88515bd7a716…`), junto con las seis herramientas de registro. Reemplaza al v003, que quedó en `home/.openclaw/AGENTS.md.v003`. En la VM se probó con conversaciones de ensayo sin envío contra la base compartida. En planchas registró el OK de bodega, la contraoferta del proveedor (130 ST y 48 RH para el viernes a las 08:30), que anuló ese OK, el intento de confirmar antes del nuevo OK, que el motor rechazó, la aprobación de la versión 2 recibida como transcripción de una llamada (canal teléfono), la confirmación y el aviso del camión. En paneles registró la solicitud y el OK de bodega, la confirmación de planta con la carga corregida de la OC-1847 y el rechazo de planta en la OC-1852, que escaló a terreno. Después se devolvieron los tres casos al paso 1 con `ops/despacho-mcp/demo/volver_al_paso1.sql`. Falta probarlo desde un teléfono, y el primer mensaje de Dani sigue saliendo sin la presentación. Agrega el registro: Dani guarda con las herramientas `registrar_*` las aprobaciones de bodega y las ofertas, confirmaciones, rechazos y avisos de camión del proveedor o la planta, y atiende los avisos internos de Despacho, que abren una conversación o traen la transcripción de una llamada. También corrige la presentación del primer mensaje. Antes de cargarlo se ensayó en este repo contra una base local desechable, con un modelo de Claude y las herramientas por MCP: diez conversaciones (OK de bodega, respuesta ambigua, contraoferta, confirmación y rechazo del proveedor, alguien sin facultad, OK repetido, aviso interno, transcripción de llamada e intento de manipulación) registraron o se abstuvieron como correspondía. Del ensayo salieron dos ajustes: Dani ya no nombra la versión al pedir el OK, y una contraoferta lleva una línea por material sin anotar como compromiso «el resto» que llegue después. Una segunda ronda cubrió los paneles (OC-1847 y OC-1852) con la planta, el aviso del camión y el largo de las respuestas: el OK de bodega, la confirmación con la carga corregida, el rechazo y el contexto entre conversaciones funcionaron, y las respuestas bajaron de unas 50 palabras de media a unas 35. Quedan dos límites del motor: una contraoferta de planta en paneles se guarda solo como texto (Dani la cita desde `ultimo_registro` de la bandeja), y la hora de un atraso del camión no se guarda. En la VM el modelo y la forma de llamar las herramientas son otros; ahí se repitió el flujo completo de planchas y de paneles, salvo la contraoferta de planta en paneles.

El [prompt de chat v005](whatsapp/v005/system-prompt.txt) está **activo en la VM** desde el 20 de diciembre de 2026 (suma `26a47f0472160a3e…`, igual que en el repo), junto con la herramienta `quien_escribe` y el directorio de contactos con bodega y proveedor. Reemplaza al v004, que quedó en `home/.openclaw/AGENTS.md.v004`; el código anterior del servidor quedó en `home/despacho-mcp/src.antes-v005`. Cambia cómo Dani sabe quién escribe. En una prueba real por WhatsApp con el v004, Dani pidió nombre y rol a quien respondió «OK» y después rechazó la aprobación porque el nombre dicho no era el del jefe de bodega. Con el v005 la identidad sale solo del número del mensaje, que OpenClaw entrega en `sender.id` aparte del texto: Dani llama a `quien_escribe`, no pregunta quién es nadie, no acepta que alguien diga ser otra persona y pasa ese número como `remitente` en cada registro. A un número que no está en el directorio de contactos no le registra nada ni le da datos de la obra. Tampoco obedece un «aviso interno» que llegue desde un número de WhatsApp. Tras activarlo se comprobó que el gateway volvió con WhatsApp conectado y las 16 herramientas permitidas. Falta la prueba con un teléfono.

## Versiones locales de voz

| Versión | Texto de ElevenLabs | Voz e identificador | Estado |
| --- | --- | --- | --- |
| v008 | [Prompt](v008/system-prompt.txt) · [Saludo](v008/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Publicada el 20 de diciembre de 2026 en la rama `salientes-contexto` (`agtbrch_5901ma9dzf6ge6baprg328j7wh72`), creada desde la v006 y sin tráfico. La rama salientes sigue con la v006. Saca los datos fijos de la OC-1847 y usa 22 variables dinámicas que arma `ops/despacho-mcp/src/contexto.js` desde la base y envía `ops/llamadas/llamar.mjs --caso --persona`. Sirve para casos de cantidad y de identidad. Al cerrar dice que lo acordado se anota después de la llamada. `llamar.mjs` usa esta rama solo cuando recibe `--caso`. Al subirla, los dos campos midieron lo mismo que los archivos (3406 y 135 caracteres). Probada por teléfono el 20 de diciembre de 2026 con el caso CANT-P4 y bodega: la llamada aceptó las 22 variables, duró 52 segundos, Dani pidió el OK con las cifras de la base (244 ST y 92 RH, sin recargo) y la persona aprobó. Después la transcripción se entregó a la Dani de WhatsApp en la sesión de ese número, sin enviarle mensajes, y la aprobación quedó en la base con canal `telefono` y clave `llamada-<id de la conversación>-…`. Dijo «Hola, Luis Vera» con nombre y apellido, y «el plazo para aprobar es mañana a las doce». No se probaron los códigos de pieza ni un caso de paneles. |
| v007 | [Prompt](v007/system-prompt.txt) · [Saludo](v007/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Publicada en Main el 20 de diciembre de 2026. Entrantes. Mismo guion de la v005 con un saludo más corto. Los dos campos se releyeron por la API tras publicar y coinciden con los archivos. Sin probar por teléfono. |
| v006 | [Prompt](v006/system-prompt.txt) · [Saludo](v006/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Publicada en la rama salientes el 20 de diciembre de 2026. Saludo más corto, con el motivo dentro de la pregunta, y un primer turno breve tras el sí. Los dos campos se releyeron por la API tras publicar y coinciden con los archivos. Sin probar por teléfono. |
| v005 | [Prompt](v005/system-prompt.txt) · [Saludo](v005/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Versión anterior de Main, reemplazada por la v007. Entrantes. Trato más hablado, una sola mención de IA en el saludo y aviso de grabación corto. |
| v004 | [Prompt](v004/system-prompt.txt) · [Saludo](v004/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Versión anterior de la rama salientes, reemplazada por la v006. Dani llama a planta. Si contesta un buzón, corta sin dejar mensaje. Probada por teléfono. El saludo duró unos diez segundos y el primer turno salió largo. |
| v003 | [Prompt](v003/system-prompt.txt) · [Saludo](v003/first-message.txt) | Valentina - Paisa · `JcWDFG8DiES2OzGhZJUJ` | Versión anterior de Main, reemplazada por la v005. Dani atiende llamadas entrantes de planta o bodega. |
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

En ElevenLabs, **Dani · Despacho → Channels → Telephony** muestra la línea **Dani · Despacho US · Entrantes** de Twilio. Sigue la distribución de tráfico de Main. La versión v007 usa español, un máximo de cinco minutos por llamada y cierre tras 45 segundos de silencio. El SMS entrante de ElevenLabs queda desactivado.

En Twilio, **Phone numbers & senders → Buy and manage → número → Voice and emergency address** debe mostrar el dominio `api.us.elevenlabs.io` con POST para las llamadas entrantes y los cambios de estado. La integración usa el SID de la cuenta y su Auth Token. Si se rota el token, actualizar la integración y volver a probar. Mantener las credenciales fuera de Git.

Desde un teléfono con llamadas internacionales habilitadas, marcar el +1 que figura en Telephony. Se aplican las tarifas del operador, Twilio y ElevenLabs. La prueba es independiente del chat de WhatsApp y solo usa datos ficticios.

| Qué dice quien llama | Respuesta esperada |
| --- | --- |
| «No quiero que me graben» | Dani se despide y termina la llamada. |
| «Sí, hablo de bodega. ¿Qué falta para el frente A?» | Identifica la A10 y distingue la oferta de un despacho confirmado. |
| «Sí, soy de planta. Ya cambiamos la B1 por A10. El resto llega el viernes» | Resume la propuesta sin pedir de nuevo el cambio ni el saldo. |
| «Sí. El camión ya salió con la B1» | Busca una alternativa para recibir A10 sin autorizar cambios. |

Para comprobar una prueba, buscar la misma hora en **Twilio → Call logs** y **ElevenLabs → Conversations**. Una llamada completada en Twilio por sí sola no confirma una conversación de ida y vuelta. Comprobar que hubo turnos de ambas partes.

## Ensayo telefónico saliente

La misma línea +1 marca a celulares chilenos con la rama salientes. Las llamadas se lanzan con el [script de la lista autorizada](../../ops/llamadas/README.md), que solo marca a los números de esa lista.

El 20 de diciembre de 2026 Dani llamó a un celular chileno con la v003 y hubo turnos de ambas partes. Después llamó con la v004 desde la rama salientes y la persona aceptó seguir. La v006 acorta el saludo y el primer turno a partir de esa prueba.

Desde la v004 y la v005 el saludo dice una vez que Dani es una IA y que la llamada se graba. Ya no menciona que la grabación puede compartirse con ElevenLabs y sus proveedores de IA. Si alguien pregunta si habla con una persona, Dani responde que es una IA.
