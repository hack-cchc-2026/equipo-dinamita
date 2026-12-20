# Despacho · Equipo Dinamita

Hack CChC 2026 · Track 3 · Agentes para la cadena de valor · Rama de trabajo `dev`

**¿Qué partida se va a quedar sin material, cuánto faltará y hasta cuándo podemos actuar?**

Cuando terreno cambia una fecha, el proveedor puede seguir despachando según el plan anterior. El jefe de bodega tiene que cruzar el programa de obra con reservas, órdenes y promesas de entrega, y llamar a varias personas antes de perder la ventana de recepción.

Proponemos un agente que haga ese cruce cada vez que cambie un plan. Consulta al proveedor, verifica si bodega puede recibir, pide aprobación y avisa a terreno cuando hay un acuerdo. Puede detectar el problema aunque nadie haya enviado una solicitud.

## Prueba el caso en un minuto

En la rama `dev`, ejecuta el ensayo desde la raíz con Node.js 20 o posterior.

```sh
node demo/ensayo.mjs
```

Al adelantar tabiques del piso 4, pasan a faltar **60 planchas**. Quedan **seis horas** para mover un despacho. Si solo se logra adelantar 40, siguen faltando 20. El ensayo verifica siete resultados con datos ficticios y sin dependencias externas.

**Estado del proyecto** · Disponemos de datos, eventos, cálculo de referencia y guion. El agente conectado, los mensajes reales, la integración con un ERP y la interfaz operativa quedan por implementar y validar. El ensayo funciona sin cuentas, credenciales ni red.

## Quién toma qué

Cada integrante puede marcar sus tareas y dejar el enlace a su entrega en el [issue asignado](https://github.com/hack-cchc-2026/equipo-dinamita/issues).

| Frente | Responsable | Primera entrega | Seguimiento |
| --- | --- | --- | --- |
| Tecnología | Carlos | Conectar el agente y Twilio. Integrar el cambio de programa, la aprobación y el compromiso del proveedor. | [#2 · Agente y canales](https://github.com/hack-cchc-2026/equipo-dinamita/issues/2) |
| Tecnología | Clau | Continuar la [cadena ficticia](docs/handoff-clau.md) y entregar escenarios reproducibles sin WhatsApp. | [#1 · Datos y casos](https://github.com/hack-cchc-2026/equipo-dinamita/issues/1) |
| Pitch y presentación | Alonso | Preparar la apertura, la evidencia y el cierre. Ensayar el [guion](docs/pitch-demo.md) con Alberto. | [#3 · Pitch](https://github.com/hack-cchc-2026/equipo-dinamita/issues/3) |
| Demo y presentación | Alberto | Preparar las láminas, la demo con una respuesta parcial y el respaldo sin conexión. | [#4 · Demo](https://github.com/hack-cchc-2026/equipo-dinamita/issues/4) |

## Por dónde empezar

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
