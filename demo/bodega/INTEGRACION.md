# Integración de Clau y Carlos

El escenario local funciona en `codex/cadena-ficticia`, con base en `origin/dev` a partir de `343996e`. Se probó el adaptador contra respuestas simuladas en Chrome y contra un servidor HTTP efímero en las pruebas de Node. Falta probarlo con el servicio de Carlos. Esta carpeta no modifica el servidor, los agentes, el esquema ni las migraciones.

## Cómo reproducir el intercambio

Ejecuta `node demo/bodega/contrato.mjs` desde la raíz. Imprime la lectura del caso a las 12:00, la petición de aprobación y la respuesta esperada. Usa `caso.json` y `simulacion.json` locales, sin solicitudes de red. El comando `node --test demo/bodega/bodega.test.mjs` prueba el intercambio HTTP en memoria.

La pantalla usa `leer()` y `enviar(evento)` de [adaptador.mjs](adaptador.mjs). Ambas funciones devuelven el estado completo. En el modo de servidor, la vista usa la cobertura, la fase, el siguiente paso, el historial y las acciones de la respuesta. La entrega de la propuesta a un canal y la identidad del actor corresponden al servidor.

1. Arrancar `node demo/bodega/abrir.mjs`. El modo predeterminado funciona localmente. El servidor estático no expone una API de negocio.
2. Cuando Carlos habilite una API de **pruebas sin envíos**, abrir `http://127.0.0.1:4173/ensayo.html?modo=servidor&api=http://127.0.0.1:3000/api`. El puerto 3000 es un ejemplo. Para otro puerto local ajustar la URL y permitir en el servicio el origen de la pantalla con GET, POST y Content-Type. Si se monta la interfaz en el mismo origen de la API, basta `?modo=servidor` y la base predeterminada es `/api`.
3. Comprobar el distintivo **Servidor de prueba**. Usar **Actualizar** después de que terreno o el proveedor cambien el caso. Solo bodega dispone de botones para aprobar o pedir corrección. Los controles de simulación desaparecen. No hay reinicio remoto.
4. El cliente omite cookies y no requiere secretos. Rechaza un caso distinto o sin `simulado: true`. Ante un fallo o conflicto 409 conserva la última lectura, bloquea la decisión y pide actualizar. No cambia de modo automáticamente ni reintenta una solicitud por sí solo. Para volver a la simulación local, abrir la URL sin parámetros.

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
| `historial` | Eventos en orden cronológico, del más antiguo al más reciente. La vista invierte el orden. |

En el cálculo local, las 15 reservadas para el piso 6 ya están incluidas al restar 60 de 75. La entrega comprometida se cuenta si queda utilizable a más tardar al inicio. Cuando se recibe pasa a stock y se descuenta del saldo de la OC. Las 10 placas sin resolver después del parcial conservan su saldo pendiente y no tienen otro horario confirmado en el JSON.

## Pendiente para integrar en dev

- Carlos y Clau deben confirmar las rutas, el esquema de respuesta, la semántica de revisión y el reinicio del entorno de prueba. Si cambian, adaptar la traducción en `adaptador.mjs`.
- Contrastar con datos la única orden y partida, el reloj, los turnos, el plazo de aviso y la hora supuesta de recepción y traslado. Evitar extrapolar estos supuestos a la obra real.
- Ejecutar juntos el [recorrido](RECORRIDO.md) con el estado devuelto por el servidor y verificar la misma orden en todos los canales autorizados. Registrar qué pasos se hicieron manualmente. Aquí no se enviaron mensajes ni se ejecutaron llamadas.
