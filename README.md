# Despacho · Equipo Dinamita

Hack CChC 2026 · Track 3 · Agentes para la cadena de valor · Rama de trabajo `dev`

**¿Qué partida se va a quedar sin material, cuánto faltará y hasta cuándo podemos actuar?**

Cuando terreno cambia una fecha, el proveedor puede seguir despachando según el plan anterior. El jefe de bodega tiene que cruzar el programa de obra con reservas, órdenes y promesas de entrega, y llamar a varias personas antes de perder la ventana de recepción.

Construimos una agente que hace ese cruce cada vez que cambia un plan. Detecta el problema aunque nadie haya enviado una solicitud, pide la aprobación de bodega, consulta al proveedor y deja el nuevo compromiso guardado.

## Qué hace hoy

**Dani** es la agente. Mantiene el abastecimiento al ritmo de la obra: cruza el programa de obra con el plan de abastecimiento, calcula qué va a faltar cuando una fecha se mueve y coordina el nuevo acuerdo con bodega y proveedor.

- **Detecta el faltante antes de que alguien lo pida.** Un motor en la base compartida recalcula cada caso cuando cambia el programa y deja en una bandeja quién tiene que hacer qué y hasta cuándo.
- **Escribe primero.** Un despachador revisa la bandeja y Dani envía el pedido de aprobación por WhatsApp, con cifras de la base y plazo.
- **Negocia con el proveedor.** Lee su respuesta, reconoce una entrega parcial como contraoferta y la registra como una versión nueva. La aprobación anterior caduca sola.
- **Llama por teléfono** con el contexto del caso, y lo conversado en la llamada sigue disponible en WhatsApp.
- **Reconoce a cada persona por su número.** El jefe de bodega define los contactos en el onboarding. Dani no pregunta quién escribe ni acepta que alguien diga ser otra persona, y el servidor rechaza un registro que no venga del número de quien lo firma.
- **Deja cada aprobación y cada compromiso guardados**, también los intentos rechazados, y el panel los muestra en vivo.

## Verlo funcionando

- **Panel en vivo:** [despacho-panel-seven.vercel.app](https://despacho-panel-seven.vercel.app/). Lee la base compartida cada segundo y no escribe.
- **Flujo de la demo:** [siete pasos en cinco minutos](docs/despacho-flujo-demo.pdf), con guion, comandos y respaldo.
- **Ensayo sin red ni cuentas:** `node demo/ensayo.mjs` desde la raíz, con Node.js 20 o posterior. Verifica siete resultados del caso de referencia con datos ficticios.

## Estado

Comprobado el 20 de diciembre de 2026 con teléfonos reales, sobre la obra ficticia Edificio Mirador Los Aromos:

| Qué | Evidencia |
| --- | --- |
| Aviso proactivo por WhatsApp | Dani pidió a bodega el OK de la OC-1847 con la propuesta guardada en la base. |
| Llamada con contexto | Bodega aprobó la OC-1795 por teléfono y quedó registrado con canal teléfono. |
| Contexto entre llamada y WhatsApp | A la pregunta «¿en qué quedó el piso 4?», Dani respondió por WhatsApp con lo aprobado en la llamada. |
| Respuesta del proveedor | El proveedor ofreció 130 ST y 48 RH para el viernes a las 8:30. Dani lo reconoció por su número, registró la versión 2 y la aprobación anterior caducó. |
| Panel | El panel publicado mostró cada uno de estos registros. Se actualiza cada segundo. |

Queda fuera de esta versión, y así se presenta: Dani no lee correos, consulta a cada persona en su turno y no en paralelo, y al cerrar un acuerdo le escribe a quien le toca el paso siguiente en vez de avisar a todos. Los datos son ficticios y no hay un ERP conectado.

## Piezas

| Carpeta | Qué contiene |
| --- | --- |
| [`supabase/cadena/`](supabase/cadena/README.md) | La obra ficticia y el motor de desfases en Postgres. |
| [`ops/despacho-mcp/`](ops/despacho-mcp/README.md) | Las herramientas de Dani: lectura, registro, directorio de contactos y despachador. |
| [`ops/openclaw/`](ops/openclaw/README.md) | Dani en WhatsApp, sobre OpenClaw en una máquina virtual. |
| [`ops/llamadas/`](ops/llamadas/README.md) | Llamadas con ElevenLabs y Twilio, y el paso de la llamada a WhatsApp. |
| [`agents/dani/`](agents/dani/README.md) | Cada versión de los guiones de Dani y cuál está activa. |
| [`demo/bodega/`](demo/bodega/README.md) | El panel de solo lectura y su publicación en Vercel. |

## Quién toma qué

Cada integrante puede marcar sus tareas y dejar el enlace a su entrega en el [issue asignado](https://github.com/hack-cchc-2026/equipo-dinamita/issues).

| Frente | Responsable | Entrega | Seguimiento |
| --- | --- | --- | --- |
| Tecnología | Carlos | Dani conectada a WhatsApp y teléfono, el motor de desfases y el registro de aprobaciones y compromisos. | [#2 · Agente y canales](https://github.com/hack-cchc-2026/equipo-dinamita/issues/2) |
| Tecnología | Clau | La [cadena ficticia](docs/handoff-clau.md), sus escenarios reproducibles y el panel conectado a la base. | [#1 · Datos y casos](https://github.com/hack-cchc-2026/equipo-dinamita/issues/1) |
| Pitch y presentación | Alonso | Preparar la apertura, la evidencia y el cierre. Ensayar el [guion](docs/pitch-demo.md) con Alberto. | [#3 · Pitch](https://github.com/hack-cchc-2026/equipo-dinamita/issues/3) |
| Demo y presentación | Alberto | Preparar las láminas, la demo con una respuesta parcial y el respaldo sin conexión. | [#4 · Demo](https://github.com/hack-cchc-2026/equipo-dinamita/issues/4) |

## Por dónde empezar

- [Estado técnico para el relevo](docs/handoff-astra.md) · Piezas, pruebas, reglas y lo que queda abierto.
- [Base de conocimiento](docs/README.md) · Decisión, mentorías, evidencia y preguntas pendientes.
- [Problema, reglas y casos de uso](docs/despacho.md) · Qué delega cada persona y cuándo se escala.
- [Datos y contrato de la demo](demo/README.md) · Qué leer, qué cambiar y qué resultados esperar.
- [Encargo para el Codex de Clau](docs/handoff-clau.md) · Alcance, criterios de aceptación y texto para iniciar su sesión.
- [Guía de pitch para Alonso y Alberto](docs/despacho-propuesta-y-demo.pdf) · Guion, rúbrica, simulación y preguntas del jurado.
- [Markdown y encargo para Codex](docs/despacho-guia-pitch.md) · Alberto puede usarlo sin el historial del chat.
- [Ficha de dos páginas para mentores](docs/despacho-ficha-mentores.pdf) · Problema y demostración de 90 segundos.

## Cómo mantenernos sincronizados

Partimos de `origin/dev`. Si cambian cantidades, fechas o reglas, actualicemos el escenario, sus pruebas y el guion en el mismo cambio. Si cambia una decisión de producto, registremos la evidencia y la duda pendiente en [la base de conocimiento](docs/README.md). Mantengamos teléfonos, claves, conversaciones reales y archivos privados fuera de Git.

El [mapa de investigación de Vercel](https://mapa-dinamita-cchc.vercel.app/) conserva las alternativas que evaluamos. Su [código y guía de publicación](_legacy/mapa-vercel/README.md) están archivados. Las prioridades y decisiones actuales están aquí.
