# Integración de Clau y Carlos

## Panel conectado

La presentación consulta directamente las vistas de Nexo en Supabase. [lectura.mjs](lectura.mjs) usa una conexión con TLS verificado y una consulta parametrizada en una transacción de solo lectura. [panel.sql](panel.sql) obtiene una instantánea por petición. [directo.mjs](directo.mjs) solo acepta GET en la interfaz local. El navegador consume `/api/panel`, sin contactos ni texto de mensajes.

| Resultado | Fuente |
| --- | --- |
| Obra, zona y hora | `cad_obra`, `cad_reloj` |
| Actividad, inicio y faltante de las dos últimas revisiones | `cad_faltante` por actividad y revisión |
| Existencias y útiles | `cad_stock_estado`, reserva propia y asignación de `cad_faltante` con la regla del puente |
| Tramos pendientes | `cad_entrega_vigente` por OC, actividad y material |
| Fase y propuesta vigente | `cad_caso_motor.propuesta_evento`, `cad_evento` y `cad_evento_linea` |
| Acciones, roles y plazos de la obra | `cad_bandeja` |

Para el caso de cantidad se usa por defecto el identificador del [puente de Carlos](https://github.com/hack-cchc-2026/equipo-dinamita/blob/fe8fbe1/ops/despacho-mcp/src/bodega.js). La presentación identifica como Arteria al actor con rol `agente` en una solicitud. El nombre operativo en los canales depende de Carlos. El rótulo de escenario respeta `cad_evento.capa`. Una tarea pendiente y una propuesta son registros distintos. El [despachador proactivo](https://github.com/hack-cchc-2026/equipo-dinamita/blob/fe8fbe1/ops/despacho-mcp/src/despachador.js) controla por separado si ya avisó a la persona. El panel no consulta ese archivo privado ni ejecuta el despachador.

La primera lectura establece una referencia. Las siguientes notifican una solicitud nueva de Dani o una acción nueva en bandeja, una sola vez mientras se mantenga. Si varios cambios suceden entre dos lecturas se muestra el estado vigente y se prioriza el aviso de la propuesta. El panel no acredita el envío ni la recepción de un mensaje. Las acciones de WhatsApp que no cambien las vistas de la base no se reflejarán aquí.

## Contrato para Arteria

La carga inicial de [antecedentes](antecedentes.sql) añade exclusivamente filas ficticias. Comprueba el reloj de obra, aborta ante colisiones y deja la bandeja operativa intacta. No se ejecuta desde la aplicación. Las aprobaciones y confirmaciones históricas corresponden a órdenes de otros materiales del día 14. No se cargó ningún pedido, propuesta ni aprobación de cemento.

- **Cemento**. La consulta de inventario usa `CEM-25`. El canal debe publicar la solicitud real para que aparezca. El panel admite en `nexo.drafts.data` los campos `sku`, `cantidad_solicitada`, `cantidad_compra`, `fecha_necesaria` (ISO con zona) y `estado` (`solicitada`, `propuesta`, `aprobada` o `rechazada`). Se lee el registro de mayor posición. La OC emitida se toma de `cad_oc` y `cad_oc_linea` junto a `cad_entrega`. El alta desde voz y la escritura de este formato aún necesitan validación con Carlos. El motor de cambios de entrega que se revisó opera sobre órdenes existentes.
- **Semana**. La vista incluye los casos de seguimiento `ART-SEM-*` cuya entrega original y actividad corresponden a la próxima semana de Santiago. La carga tiene una orden y un tramo por proveedor. El gráfico distingue una fecha confirmada igual a la original, una modificada, una solicitud sin respuesta y una respuesta aún no confirmada. Compara `cad_entrega.llegada` con `cad_entrega_vigente.llegada` y verifica `propuesta_id`. El resto de órdenes de la obra sigue fuera de esta ronda. Para obtener las mismas cifras por voz, se necesita esa misma selección y comparación en las herramientas del agente.
- **Prioridad**. El panel cruza la revisión más reciente de `cad_programa` con `cad_actividad.critica` y `holgura_dh`. Ordena primero las consultas sin respuesta críticas o con holgura cero, después las de menor holgura y por último la fecha de entrega original. Las empresas semanales son ficticias y carecen de teléfonos. El tablero no llama ni envía mensajes.
- **Proveedor**. Se muestra una contraoferta con la fecha registrada en `cad_evento_linea`. Se mantiene separada de la fecha confirmada. No se infieren fechas de frases de voz ni se atribuye un envío a la bandeja. La confirmación de una llamada pendiente y las acciones reales en los canales deben coordinarse con Carlos. El reinicio global del motor puede retirar el historial de escenario de la ronda. Para reiniciar la vista basta recargar.

## Adaptador de bodega y simulación separados

El código de operación del issue 1 sigue disponible para la integración con el servicio HTTP de Carlos. Su prueba usa respuestas simuladas. Las rutas de ese servicio son independientes del panel de presentación.

- La obra local sigue en `OC-4812/IWP-062`. El puente entrega su propio `caso.json` con `OC-1795/CANT-P4` por defecto. Se deben usar el mismo origen y el identificador que entregue el puente. No mezclar los dos recorridos.
- Ejecuta `node demo/bodega/empaquetar.mjs` con las dependencias de desarrollo instaladas. Para probar la interfaz en el puente, Carlos puede indicar la ruta absoluta de `demo/bodega/output/puente/` con separador final como opción `raiz` de `crearPuente`. Esta carpeta contiene HTML, CSS y un único `app.mjs` con los módulos unidos, sin los JSON locales. La lista de archivos de la versión revisada omite `presentacion.mjs`, por lo que servir el código fuente directamente requiere que Carlos habilite ese archivo.
- El adaptador conserva el reparto de `contexto.materiales`, las fechas y los campos `titulo` y `detalle` del historial. Los tres turnos hipotéticos y la recepción manual del guion solo pertenecen al ensayo.
- En el puente revisado, `aprobacion` registra el OK de bodega y `correccion` equivale a rechazar la propuesta y derivarla a Compras. Con `contexto.motor.aplicado` activo, la pantalla indica esa consecuencia antes de decidir.

## Cómo reproducir el intercambio

Ejecuta `node demo/bodega/contrato.mjs` desde la raíz. Imprime la lectura del caso a las 12:00, la petición de aprobación y la respuesta esperada. Usa `caso.json` y `simulacion.json` locales, sin solicitudes de red. El comando `node --test demo/bodega/bodega.test.mjs` prueba el intercambio HTTP en memoria.

La pantalla usa `leer()` y `enviar(evento)` de [adaptador.mjs](adaptador.mjs). Ambas funciones devuelven el estado completo. En el modo de servidor, la vista usa la cobertura, la fase, el siguiente paso, el historial y las acciones de la respuesta. La entrega de la propuesta a un canal y la identidad del actor corresponden al servidor.

1. Arrancar `node demo/bodega/abrir.mjs`. El modo predeterminado funciona localmente. El servidor estático no expone una API de negocio.
2. En el ensayo de dos ventanas usar el puerto 4174 y las [instrucciones del equipo](README.md#ensayar-en-dos-ventanas). Con el puente de Carlos, usar su propio origen con `?modo=servidor`. La base predeterminada es `/api`. La opción `api` para otro puerto local solo sirve con una API de pruebas que permita ese origen y comparta el identificador de caso.
3. Comprobar el distintivo **Servidor de prueba**. La pantalla consulta el caso cada dos segundos tras la última respuesta mientras está visible. **Actualizar** fuerza una lectura. Las lecturas idénticas conservan una corrección en curso. Un cambio de estado obliga a revisar de nuevo la propuesta. El envío de una decisión cancela una lectura en curso.
4. El cliente omite cookies y no requiere secretos. Rechaza un caso distinto, una revisión anterior o datos sin `simulado: true`. Ante un fallo o un conflicto 409 conserva la última lectura, bloquea las decisiones y vuelve a consultar el caso. Nunca reenvía el POST automáticamente. Para volver a la simulación local, abrir la URL sin parámetros.
5. El control de terreno y proveedor se limita al servidor de prueba del equipo, en las rutas locales `/simulacion/`. El adaptador de Carlos solo necesita las dos operaciones de la tabla. Los controles para fingir una respuesta o reiniciar quedan fuera del modo servidor de bodega.

## Contrato HTTP propuesto

| Operación | Petición | Respuesta de éxito |
| --- | --- | --- |
| Leer | `GET /api/caso?caso=OC-4812%2FIWP-062` | Estado JSON completo de la revisión vigente |
| Decidir | `POST /api/eventos` con `Content-Type: application/json` | Estado JSON completo tras aplicar o reconocer un evento ya procesado |

Ejemplo de solicitud tras elegir las 12:00, antes de cualquier confirmación

```json
{
  "id": "ejemplo-bodega",
  "caso": "OC-4812/IWP-062",
  "revision": 2,
  "rol": "bodega",
  "tipo": "aprobacion",
  "datos": { "cantidad": 15, "llegada": "2026-12-15T10:00:00-03:00" }
}
```

La interfaz genera un UUID por acción. La revisión de la petición identifica el estado visto por la persona que decide. El simulador incrementa la revisión con cada evento aceptado. Un identificador duplicado se procesa una sola vez. Una revisión pasada se registra con `ignorado: true` y no toca la decisión. Al cambiar las condiciones antes de confirmar queda `ok_caducado: true` en el evento correspondiente.

| Rol | Tipo | Datos y efecto |
| --- | --- | --- |
| terreno | `programa` | `inicio` con zona horaria. Cambia la fecha de uso, conserva el compromiso y retira un OK pendiente. |
| proveedor | `oferta` | `cantidad` y `llegada`. Una contraoferta reemplaza la oferta y requiere un nuevo OK. |
| bodega | `aprobacion` | Cantidad y llegada de la oferta vigente. Aún no altera la cobertura. |
| bodega | `correccion` | Cantidad y llegada solicitadas. Se debe esperar una nueva oferta. |
| proveedor | `confirmacion` | Cantidad y llegada idénticas a las aprobadas. Reemplaza el compromiso anterior. |
| bodega | `recepcion` | Cantidad, llegada y `guia` nueva. El simulador registra una recepción conforme por el tramo completo. |
| reloj | `silencio` | Objeto vacío. Escala a Compras y conserva el acuerdo previo. Se activa manualmente. |

Solo `aprobacion` y `correccion` se pueden enviar desde la pantalla en modo servidor. Las demás filas describen las transiciones que simula la prueba y que debe reflejar el historial devuelto por el servicio.

## Lectura para la interfaz

Conservar en el primer nivel los campos de [caso.json](caso.json), con valores vigentes. Las cantidades corresponden a placas enteras. Las fechas usan ISO 8601 con desplazamiento horario. `compromiso` es nulo o tiene la misma forma que `oferta`. El plazo desconocido permanece en `null`.

| Campo adicional | Contenido esperado |
| --- | --- |
| `contexto` | `partida`, `contratista`, `responsable`, `otro_frente`, `guia`, `rechazadas`, `zona`, `minutos_hasta_uso` y `ofertas` con las alternativas para pedir corrección. El ensayo añade `inicios`. |
| `fase` | `oferta`, `aprobada`, `confirmada`, `recibida`, `corregir` o `escalada`. |
| `cobertura` | Enteros `utiles`, `a_tiempo`, `faltan` y `saldo`. Tras el OK del ejemplo son 15, 0, 25 y 25. |
| `recepcion` | Nulo hasta recibir. Después incluye `cantidad`, `llegada` y `guia`. |
| `siguiente` y `acciones` | Texto de la próxima gestión y lista de tipos de evento disponibles. |
| `historial` | Eventos en orden cronológico. La vista invierte el orden y muestra `rol`, `revision` y los campos opcionales `momento` (ISO con zona) y `canal` (WhatsApp, Voz, Web o ERP) cuando están disponibles. |
| `antes` | Opcional. Última lectura anterior al cambio de inicio o al nuevo compromiso, con `revision`, `inicio`, `cobertura`, `aceptadas`, `necesarias` y `compromiso`. Un valor nulo borra la referencia. Si el servicio omite el campo, la pantalla compara revisiones consecutivas que haya observado y descarta la comparación si se saltó alguna. |

En el cálculo local, las 15 reservadas para el piso 6 ya están incluidas al restar 60 de 75. La entrega comprometida se cuenta si queda utilizable a más tardar al inicio. Cuando se recibe pasa a stock y se descuenta del saldo de la OC. Las 10 placas sin resolver después del parcial conservan su saldo pendiente y no tienen otro horario confirmado en el JSON.

## Pendiente para integrar en dev

- Carlos y Clau deben verificar juntos el caso de prueba, las revisiones y el reinicio del puente. Si el reinicio hace retroceder la revisión, recargar la pestaña para iniciar otra sesión.
- Contrastar con datos la única orden y partida, el reloj, los turnos, el plazo de aviso y la hora supuesta de recepción y traslado. Evitar extrapolar estos supuestos a la obra real.
- Ejecutar juntos el [recorrido](RECORRIDO.md) con el estado devuelto por el servidor y verificar la misma orden en todos los canales autorizados. Registrar qué pasos se hicieron manualmente. Aquí no se enviaron mensajes ni se ejecutaron llamadas.
