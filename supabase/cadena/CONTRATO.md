# Contrato del motor de desfases · `nexo.cad_*`

Interfaz entre el motor de detección (esta carpeta) y el servidor MCP de Dani (`ops/despacho-mcp/`). **Nombres, parámetros, columnas y códigos de rechazo de este documento están congelados.** Si algo tiene que cambiar, se cambia primero aquí.

**Estado (20-dic-2026, 06:05 de Santiago):** **aplicado en Supabase** con `nexo.py aplicar sql/20261220150000_motor_desfases.sql`, después de ensayarlo con rollback (348 comprobaciones en 16 escenarios, 0 fallidas). Tras aplicar pasaron `verificar_cadena.sql`, `verificar_motor.sql` y `verificar_nexo.sql`. La base quedó en estado base: IDEN-1847 e IDEN-1852 abiertos con una acción `proponer` cada uno, CANT-P4 `sin_desfase`, 0 eventos. Las 7 vistas existentes conservan todas sus columnas.

**Conexión.** Las funciones y las dos vistas nuevas solo las puede usar un rol miembro de `nexo_owner`. El permiso de ejecución está revocado para `public`. Comprobado en Supabase: `nexo_fable` lee `cad_bandeja` y `cad_caso_motor` en una transacción de solo lectura, sin `set role`.

## Reglas generales

- Todo vive en el esquema `nexo`. Llama a las funciones con parámetros nombrados: `select nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, ...)`.
- **Todas las funciones devuelven `jsonb` y no lanzan excepción por una regla de negocio.** Un rechazo es una respuesta normal con `ok = false`. Solo hay excepción ante un error de programación (tipo de dato imposible, objeto inexistente).
- **Los números salen del código.** Dani pasa el texto que dijo o escuchó (`p_texto`) y quién lo dijo. Nunca pasa cantidades, fechas ni piezas de una propuesta propia: el motor las calcula. Solo se pasan cifras cuando vienen de afuera: lo que ofrece el proveedor (`p_lineas`), la carga que informa planta (`p_piezas`, `p_carga`) y lo que dice la guía (`cad_registrar_recepcion`).
- **Clave de idempotencia (`p_clave`, obligatoria).** Identifica el mensaje, la llamada o la guía de origen (por ejemplo el id del mensaje de WhatsApp, o `llamada-<id>-<turno>`). Repetir una clave ya aceptada devuelve el resultado original con `repetido = true` y no escribe nada. Además el motor reconoce repeticiones por contenido aunque llegue otra clave: una segunda confirmación de la misma propuesta, la misma aprobación de la misma persona o la misma guía (proveedor + folio + entrega) devuelven `ok = true, repetido = true`.
- **Reloj.** La simulación vive en diciembre de 2027. `p_momento` es `timestamptz` y es opcional: si va `null`, el motor usa el reloj de la simulación (`nexo.cad_reloj.ahora`) más un segundo. Si lo pasas, **incluye el desfase horario** (`'2027-12-16 12:30-03'`); sin desfase PostgreSQL lo leería en la zona de la sesión. Un `p_momento` posterior al reloj lo adelanta.
- **Horas dentro de los JSON** (`cifras`, respuestas, `p_lineas`): texto `AAAA-MM-DD HH:MM` en hora de Santiago; fechas `AAAA-MM-DD`. Es el mismo formato de `entrada/*.csv`.
- **Personas** son ids de `nexo.cad_persona` (`BOD-01`, `COM-01`, `PRV-01`, `PLA-01`, `DES-01`…). **Canal** es `whatsapp`, `telefono`, `correo` o `sistema`.
- Cada función que cambia algo vuelve a ejecutar la detección y devuelve en `siguiente` las filas de la bandeja del caso, ya recalculadas. No hace falta una segunda consulta para saber qué hacer después.

### Respuesta común

Aceptada:

```json
{"ok": true, "repetido": false, "funcion": "cad_registrar_aprobacion", "caso": "CANT-P4",
 "evento": "CANT-P4#02", "version": 1, "momento": "2027-12-15 09:25",
 "mensaje": "Luis Vera (bodega) aprobó la propuesta v1.",
 "siguiente": [ { ...fila de cad_bandeja como objeto... } ],
 "deteccion": {"cambios": 0, "vigentes": 4}}
```

Rechazada (queda anotada en `nexo.cad_registro` con `aceptado = false` y no cambia ningún estado):

```json
{"ok": false, "funcion": "cad_registrar_confirmacion", "caso": "CANT-P4",
 "codigo": "caso_cerrado",
 "mensaje": "El caso CANT-P4 está cerrado desde el miércoles 15-dic 10:00: el programa rev 3 dejó sin efecto el desfase. La respuesta queda anotada y no lo reabre.",
 "detalle": {"cerrado_en": "2027-12-15 10:00", "revision_cierre": 3}}
```

`mensaje` es una frase en español que Dani puede adaptar a su tono. `codigo` es estable y es lo que debe mirar el código del MCP.

## Lectura

### Vista `nexo.cad_bandeja` · una fila por acción pendiente

Se calcula en vivo; no se escribe en ella. Solo muestra casos con `estado = 'abierto'`.

| Columna | Tipo | Contenido |
|---|---|---|
| `accion_id` | text | Estable mientras la acción no cambie: `CANT-P4:aprobar:v2`, `CANT-P4:reponer:E-1795-P4-ST` |
| `caso`, `caso_tipo`, `oc`, `descripcion` | text | `caso_tipo` es `cantidad` o `identidad` |
| `desfase` | text | Tipo de desfase que motiva la acción (ver tabla de tipos) |
| `accion` | text | `proponer`, `aprobar`, `pedir_confirmacion`, `recibir`, `reponer`, `escalar` |
| `contacto_id`, `contacto_nombre`, `contacto_rol`, `contacto_canal`, `contacto_telefono` | text | A quién le habla Dani. El canal es el último que usó esa persona en el caso; si no hay, `telefono` para planta y `whatsapp` para el resto |
| `copia_id`, `copia_nombre`, `copia_rol` | text, null | Segunda persona que debe enterarse (compras en una reposición, bodega en un escalamiento) |
| `aprobador_id`, `aprobador_nombre`, `aprobador_rol` | text, null | Quién debe aprobar la propuesta vigente (o quién la aprobó, si `aprobada`). `null` cuando el recargo supera todos los topes |
| `aprobada` | boolean | La versión vigente tiene aprobación válida |
| `propuesta_version` | integer, null | Versión vigente de la propuesta. Es el `p_version` que hay que pasar al aprobar, confirmar o rechazar |
| `recargo_clp` | integer | Recargo de la propuesta vigente (0 si no hay) |
| `vence` | timestamptz, null | Hasta cuándo sirve la acción |
| `vence_texto` | text, null | `jueves 16-dic 12:00` (hora de Santiago) |
| `vencida` | boolean | `vence < ahora` |
| `cifras` | jsonb | Números exactos de la acción (formas abajo) |
| `hechos` | text | Las mismas cifras en una o dos frases planas. Dani las reescribe en su tono, pero no cambia ningún número |
| `ahora` | timestamptz | Reloj de la simulación |

Qué significa cada `accion` y a quién apunta `contacto`:

| `accion` | Cuándo aparece | `contacto` | `vence` |
|---|---|---|---|
| `proponer` | Hay desfase y no hay propuesta vigente. Dani redacta y llama a `cad_registrar_solicitud` | Quien debe aprobar (bodega) | Último momento para cambiar el despacho |
| `aprobar` | Hay propuesta vigente sin aprobación válida | Bodega si no hay recargo; compras si lo hay | Último momento para cambiar el despacho |
| `pedir_confirmacion` | Propuesta aprobada, el proveedor aún no confirma | Proveedor o planta de la OC | Último momento para cambiar el despacho |
| `recibir` | Confirmada; falta la guía del adelanto o de la carga corregida | Bodega (copia a terreno) | Llegada comprometida |
| `reponer` | La guía trajo unidades rechazadas | Proveedor (copia a compras) | Primer día sin material, si lo hay |
| `escalar` | Corte vencido, camión ya salió, el proveedor rechazó, bodega no aprobó, recargo sobre el tope, o no hay entrega que adelantar | Compras (copia a bodega) en casos de cantidad; terreno (copia a bodega) en casos de identidad | Hora de uso del material |

Formas de `cifras`:

```json
// caso de cantidad (proponer, aprobar, pedir_confirmacion, escalar)
{"actividad_id": 46, "actividad": "Tabiquería y shafts piso 4", "revision_programa": 2,
 "hora_uso": "2027-12-20 08:00", "primer_dia_sin_material": "2027-12-20",
 "llegada_limite": "2027-12-17 14:00", "ultimo_momento_cambio": "2027-12-16 12:00",
 "lineas": [
   {"sku": "YC-ST15", "unidad": "plancha", "entrega_id": "E-1795-P4-ST", "llegada_plan": "2027-12-21 08:30",
    "requerido": 262, "reservado": 0, "libre": 18, "a_tiempo": 0, "faltante": 244,
    "cantidad": 244, "llegada": "2027-12-17 08:30"},
   {"sku": "YC-RH15", "unidad": "plancha", "entrega_id": "E-1795-P4-RH", "llegada_plan": "2027-12-21 08:30",
    "requerido": 96, "reservado": 0, "libre": 4, "a_tiempo": 0, "faltante": 92,
    "cantidad": 92, "llegada": "2027-12-17 08:30"}],
 "total_faltante": 336, "total_cantidad": 336}

// caso de identidad
{"entrega_id": "E-1847-1", "frente": "A", "frente_descripcion": "Fachada norte del piso 3, …",
 "acordadas": 20, "en_carga": 10, "saldo_sin_fecha": 10, "carga_version": 1,
 "faltan": ["A10 Rev. B"], "sobran": ["B1 Rev. B"],
 "canje": [{"quitar": "B1 Rev. B", "poner": "A10 Rev. B"}],
 "revision_equivocada": [],
 "corte": "2027-12-15 15:00", "transporte": "en_planta", "hora_uso": "2027-12-16 08:00"}

// recibir
{"lineas": [{"entrega_id": "E-1795-P4-ST", "tramo": "adelanto", "sku": "YC-ST15", "cantidad": 130, "llegada": "2027-12-17 08:30"}],
 "total": 178}

// reponer
{"lineas": [{"entrega_id": "E-1795-P4-ST", "tramo": "adelanto", "sku": "YC-ST15", "por_reponer": 2, "folio": 58397,
             "motivo": "Cantos quebrados en 2 planchas"}], "total": 2}
```

En `lineas`, `faltante` es lo que falta hoy según el cálculo y `cantidad`/`llegada` es lo que pide la propuesta vigente (o lo que Dani debe proponer si aún no hay propuesta). En una contraoferta difieren: faltan 244 y el proveedor ofrece 130. En `revision_equivocada` cada elemento es `{"pieza": "C6", "cargada": "A", "requerida": "B", "plano": "FAC-05"}`.

Ejemplo de `hechos` (C1): «Faltan 244 planchas ST y 92 RH para partir Tabiquería y shafts piso 4 el lunes 20-dic 08:00 (programa rev 2). La entrega del plan llega el martes 21-dic 08:30. Hay que adelantarlas al viernes 17-dic 08:30; el proveedor acepta cambios hasta el jueves 16-dic 12:00.»

### Tabla `nexo.cad_desfase` · desfases detectados

La escribe solo `cad_detectar`. Para los vigentes: `where estado = 'vigente'`.

| Columna | Tipo | Contenido |
|---|---|---|
| `id` | bigint | Identidad |
| `caso` | text | `cad_caso.id` |
| `ciclo` | integer | Ciclo del caso en que se detectó |
| `tipo` | text | Ver tipos |
| `clave` | text | Distingue desfases del mismo tipo dentro del caso (actividad, entrega y tramo, id de la aprobación) |
| `estado` | text | `vigente` o `resuelto` |
| `detectado_en`, `actualizado_en`, `resuelto_en` | timestamptz | Hora del reloj de la simulación |
| `motivo_resolucion` | text, null | Por qué dejó de estar vigente |
| `revision_programa` | integer, null | Revisión del programa con que se calculó |
| `cifras` | jsonb | Números del desfase |
| `resumen` | text | Una frase con las cifras |

Tipos de desfase:

| `tipo` | Significa | Vigente mientras |
|---|---|---|
| `faltante_cantidad` | Con el programa vigente hay un día sin material | `cad_faltante.primer_dia_sin_material` no es nulo en la última revisión |
| `pieza_equivocada` | A la carga le falta una pieza del frente o trae una que no es del frente | `cad_piezas_diff.faltan` o `sobran` tienen piezas de código distinto |
| `revision_equivocada` | La pieza viene, pero con otra revisión de plano | El mismo código aparece en `faltan` y `sobran` con distinta revisión |
| `entrega_tardia` | Una entrega comprometida ya no alcanza: llega después del límite del día en que se queda sin material, o pasó el horario de recepción de su día y no hay guía | Persiste el día sin material o sigue sin guía |
| `corte_vencido` | Ya no se puede cambiar el despacho: pasó el corte o el camión salió | Hay un desfase de cantidad o pieza sin confirmar y `cad_viabilidad.viable` es falso |
| `aprobacion_caducada` | Hay una aprobación que apunta a una versión que ya no es la vigente (contraoferta posterior, o el programa o la carga cambiaron después) | La versión vigente sigue sin aprobación propia |

### Vista `nexo.cad_caso_motor` · estado de cada caso

`caso`, `tipo`, `oc`, `estado` (`sin_desfase`, `abierto`, `cerrado`), `ciclo`, `abierto_en`, `cerrado_en`, `motivo_cierre`, `revision_cierre`, `fase` (`sin_desfase`, `por_proponer`, `por_aprobar`, `por_confirmar`, `por_recibir`, `por_reponer`, `escalado`, `cerrado`), `propuesta_evento`, `propuesta_version`, `recargo_clp`, `aprobada`, `aprobador_id`, `confirmada`, `rechazada_por` (rol o null), `viable`, `ultimo_momento_cambio`, `desfases_vigentes` (text[]).

Las mismas columnas `estado`, `ciclo`, `abierto_en`, `cerrado_en`, `motivo_cierre` y `revision_cierre` se agregan a la tabla `nexo.cad_caso`, junto con `creado_por` (`semilla` o `motor`).

### Vistas existentes

`cad_faltante`, `cad_viabilidad`, `cad_piezas_diff`, `cad_stock_estado`, `cad_estado_caso`, `cad_entrega_vigente` y `cad_reloj` conservan sus columnas. Un cambio de comportamiento: `cad_piezas_diff` compara contra la **última carga informada por planta** (antes: la carga de la última confirmación, o la v1). En los escenarios existentes da lo mismo. `cad_estado_caso` no conoce el cierre de un caso ni una propuesta obsoleta: para saber qué hacer ahora, lee `cad_bandeja`.

## Escritura

Orden de los parámetros tal como se declaran. Los que tienen valor por defecto van al final.

### Detección y reloj

```sql
nexo.cad_detectar(p_origen text default 'manual') returns jsonb
nexo.cad_avanzar_reloj(p_momento timestamptz, p_texto text default null) returns jsonb
```

`cad_detectar` recalcula, abre los casos que falten (también de actividades o entregas que no estaban en la semilla), actualiza `cad_desfase` y cierra los casos que ya no tienen desfase. Ejecutarla dos veces seguidas deja `cambios = 0`. Devuelve `{"ok": true, "origen", "reloj", "casos_abiertos": [], "casos_cerrados": [], "desfases_nuevos": [{"caso","tipo","clave"}], "desfases_resueltos": [...], "vigentes": n, "cambios": n}`. Todas las demás funciones la llaman; el MCP no necesita llamarla.

`cad_avanzar_reloj` solo avanza. Rechaza con `momento_invalido` si `p_momento` no es posterior al reloj.

### Programa (onboarding)

```sql
nexo.cad_registrar_programa(p_filas jsonb, p_emitida_por text, p_motivo text, p_clave text,
                            p_momento timestamptz default null) returns jsonb
```

`p_filas` es un arreglo con las filas del archivo en el formato de `entrada/tipo_programa.csv`. Solo se leen `ID`, `Inicio` y `Fin` (`AAAA-MM-DD`); el resto de las columnas se ignora. Puede traer el programa completo: el motor compara con el vigente y crea una revisión nueva solo con las actividades que cambiaron. Si nada cambió devuelve `ok = true, sin_cambios = true` y no crea revisión. Emite oficina técnica o administración. Devuelve además `revision` y `actividades` (`[{"actividad_id", "inicio_antes", "inicio", "fin_antes", "fin"}]`).

Desde un archivo: `python3 onboarding.py programa <archivo.csv> --emitida-por OTE-01 --motivo "…" --clave "…" --salida <ruta.sql>` escribe el SQL con esa llamada, listo para `nexo.py ensayar` o `aplicar`.

### Carga informada por planta

```sql
nexo.cad_registrar_carga(p_entrega_id text, p_piezas jsonb, p_persona_id text, p_canal text,
                         p_texto text, p_clave text,
                         p_frente text default null, p_momento timestamptz default null) returns jsonb
```

`p_piezas`: `[{"pieza": "A1", "revision": "B"}, …]` o `["A1 Rev. B", …]`. Guarda una versión nueva de la carga, abre el caso de identidad de esa entrega si no existía (frente = `p_frente` o, si es `null`, el frente con más piezas en la carga) y detecta. Una propuesta que se hizo sobre la carga anterior queda obsoleta. Devuelve `carga_version`, `caso`, `faltan`, `sobran`.

### Transiciones de un caso

```sql
nexo.cad_registrar_solicitud(p_caso text, p_persona_id text, p_canal text, p_texto text, p_clave text,
                             p_momento timestamptz default null) returns jsonb

nexo.cad_registrar_aprobacion(p_caso text, p_version integer, p_persona_id text, p_canal text,
                              p_texto text, p_clave text,
                              p_momento timestamptz default null) returns jsonb

nexo.cad_registrar_contraoferta(p_caso text, p_persona_id text, p_canal text, p_texto text, p_clave text,
                                p_lineas jsonb default null, p_recargo_clp integer default 0,
                                p_momento timestamptz default null) returns jsonb

nexo.cad_registrar_confirmacion(p_caso text, p_version integer, p_persona_id text, p_canal text,
                                p_texto text, p_clave text,
                                p_carga jsonb default null,
                                p_momento timestamptz default null) returns jsonb

nexo.cad_registrar_rechazo(p_caso text, p_version integer, p_persona_id text, p_canal text,
                           p_texto text, p_clave text,
                           p_momento timestamptz default null) returns jsonb

nexo.cad_registrar_aviso_transporte(p_caso text, p_transporte text, p_persona_id text, p_canal text,
                                    p_texto text, p_clave text,
                                    p_momento timestamptz default null) returns jsonb
```

- **Solicitud.** La propuesta de Dani a bodega. No recibe cifras: el motor copia las de la fila `proponer` de la bandeja (en cantidad: por cada material con faltante, la entrega pendiente de esa actividad, la cantidad que falta y la llegada el día de la llegada límite a la hora habitual de la entrega; en identidad: el canje `quitar`/`poner`). Crea la versión siguiente. Devuelve `version` y `cifras`.
- **Aprobación.** `p_version` es obligatoria: la aprobación vale para esa versión y para ninguna otra. Sin recargo aprueba bodega (compras también puede). Con recargo aprueba solo compras y hasta su `tope_recargo_clp`.
- **Contraoferta.** La hace alguien de la empresa proveedora de la OC. Crea la versión siguiente y **caduca la aprobación de la versión anterior**. En cantidad, `p_lineas` es obligatorio: `[{"entrega_id": "E-1795-P4-ST", "cantidad": 130, "llegada": "2027-12-17 08:30"}]` (se puede dar `sku` en vez de `entrega_id`). En identidad, `p_lineas` va `null` y la oferta queda en `p_texto`.
- **Confirmación.** Solo el proveedor de la OC, solo de la versión vigente y solo si esa versión tiene aprobación válida. En identidad `p_carga` es obligatorio (mismo formato que `p_piezas`): es la lista de la carga corregida, y el motor recalcula qué falta y qué sobra con esa lista, no con lo que diga el texto. Confirmar no suma stock físico.
- **Rechazo.** Del proveedor («no puedo») o de quien debía aprobar («no lo pidas»). `p_version` obligatoria. El caso pasa a `escalar`.
- **Aviso de transporte.** `p_transporte`: `en_planta`, `en_ruta` o `entregado`. Lo da el proveedor o la planta. Con `en_ruta` el cambio de carga deja de ser viable.

### Recepción

```sql
nexo.cad_registrar_recepcion(p_entrega_id text, p_folio integer, p_despachado integer, p_aceptado integer,
                             p_rechazado integer, p_motivo text, p_recibe_id text, p_evidencia text,
                             p_clave text, p_momento timestamptz default null) returns jsonb
```

Una llamada por línea de la guía (una guía con ST y RH son dos llamadas con el mismo folio y claves distintas). Recibe bodega. El motor elige el tramo pendiente de la entrega (adelanto, saldo o base). **Solo `p_aceptado` entra al stock físico.** `p_motivo` es obligatorio si `p_rechazado > 0`. La misma guía (proveedor + folio + entrega) otra vez devuelve `repetido = true` con las cifras ya registradas y `difiere = true` si las nuevas no coinciden; nunca se cuenta dos veces. Devuelve `tramo`, `stock` (`{"sku", "fisico", "libre", "comprometido"}`) y `por_reponer`.

### Reinicio (solo operador; no exponer a Dani)

```sql
nexo.cad_reiniciar() returns jsonb
```

Borra la capa de escenarios (lo mismo que `escenarios/limpiar.sql`), el estado del motor y los casos que abrió el motor, y vuelve a detectar. Deja la base como recién instalada. Úsala también después de recargar `semilla.sql`.

## Códigos de rechazo

| `codigo` | Cuándo | Qué hace Dani |
|---|---|---|
| `falta_clave` | `p_clave` nula o vacía | Error del integrador |
| `clave_reutilizada` | La clave ya se aceptó en otra función u otro caso | Error del integrador |
| `entrada_invalida` | JSON mal formado, cantidad no positiva, canal o transporte desconocido. `detalle.campo` dice cuál | Corregir y repetir |
| `falta_dato` | A la entrada le falta algo que solo puede dar la contraparte: revisión de plano de una pieza, `p_carga` en una confirmación de identidad, `p_lineas` en una contraoferta de cantidad, motivo de un rechazo en la guía. `detalle.falta` lo lista | Pedir ese dato a quien corresponde |
| `caso_inexistente`, `persona_inexistente`, `entrega_inexistente`, `actividad_desconocida` | El id no existe | Error del integrador |
| `pieza_desconocida` | La carga trae códigos que no están en el despiece de la OC. `detalle.piezas` | Pedir aclaración a planta u oficina técnica |
| `caso_cerrado` | El caso se cerró (el programa volvió atrás o se resolvió). Una respuesta tardía no lo reabre | Avisar que el cambio ya no hace falta |
| `caso_sin_desfase` | El caso nunca tuvo desfase en este ciclo | Nada que pedir |
| `sin_facultad` | La persona no puede hacer eso: aprobar sin ser bodega o compras, bodega aprobando con recargo, confirmar sin ser del proveedor de la OC, recibir sin ser bodega, emitir programa sin ser oficina técnica o administración | Decir quién sí puede (`detalle.corresponde_a`) |
| `recargo_excede_tope` | El recargo supera el tope de quien aprueba (`detalle.tope_clp`, `detalle.recargo_clp`) | Escalar o renegociar |
| `sin_propuesta` | No hay propuesta vigente que aprobar, confirmar o rechazar | Proponer primero |
| `propuesta_vigente` | Ya hay una propuesta en curso; no se abre otra solicitud | Seguir con la vigente |
| `version_inexistente` | `p_version` no existe en el caso | Error del integrador |
| `version_superada` | `p_version` no es la vigente: hubo una contraoferta posterior (`detalle.version_vigente`) | Pedir aprobación o confirmación de la vigente |
| `propuesta_obsoleta` | El programa o la carga cambiaron después de esa propuesta | Proponer de nuevo con las cifras actuales |
| `propuesta_rechazada` | Esa versión ya fue rechazada | Escalar |
| `sin_aprobacion_vigente` | Se quiere confirmar una versión sin aprobación válida (`detalle.corresponde_a`) | Pedir la aprobación antes de dar nada por confirmado |
| `sin_entrega_pendiente` | No hay entrega del plan que adelantar para ese material | Escalar a compras: es una compra nueva |
| `entrega_ajena` | La línea apunta a una entrega que no es de la OC o de la actividad del caso | Corregir |
| `cantidad_invalida` | La oferta supera lo pendiente de la entrega, o aceptado + rechazado supera lo despachado | Corregir |
| `excede_pendiente` | La guía acepta más de lo que queda pendiente en la entrega | Revisar la guía |
| `fecha_no_habil` | Una llegada o una fecha de programa cae en fin de semana o feriado | Pedir otra fecha |
| `momento_invalido` | `p_momento` es anterior a lo que responde (propuesta, aprobación) o el reloj retrocede | Error del integrador |

## Precisiones de la implementación

Conductas que el contrato no fijaba y que el motor resuelve así:

- **Orden de los momentos.** Un `p_momento` explícito no puede ser anterior al último evento del mismo caso, y la confirmación debe ser estrictamente posterior a la aprobación. Si no, `momento_invalido`. Con `p_momento = null` siempre se cumple.
- **El reloj también avanza** si `cad_registrar_carga`, `cad_registrar_programa` o `cad_registrar_recepcion` traen un `p_momento` posterior al reloj. `cad_avanzar_reloj` no recibe clave.
- **Ids de evento:** `CANT-P4#01`, `CANT-P4#02`… por caso; `RELOJ#01`… para el reloj.
- **Casos que abre el motor:** `CANT-ACT<actividad>` (por ejemplo `CANT-ACT51`) e `IDEN-<entrega sin el prefijo E->` (por ejemplo `IDEN-1860-1`).
- **`detalle.corresponde_a`** es un objeto `{"id", "nombre", "rol"}`.
- **`cifras` de una fila `escalar`** agrega `motivo`. En cantidad agrega `sin_entrega_pendiente` cuando no hay entrega del plan que adelantar.
- **Propuesta ya confirmada.** Una contraoferta o un rechazo sobre una propuesta confirmada se rechazan con `propuesta_vigente`. Si el desfase reaparece con la propuesta confirmada, la bandeja pasa a `escalar`.
- **Carga idéntica a la vigente:** `repetido = true`, sin versión nueva.
- **Confirmación después de un aviso `en_ruta`.** El motor la acepta si la versión tiene aprobación válida; en identidad recalcula con `p_carga`. No decide por su cuenta que planta se contradice.
- **Cierre «resuelto» de un caso de cantidad:** cuando el adelanto confirmado está recibido completo y no queda nada por reponer. El saldo que sigue en su fecha original no lo mantiene abierto.
- **Sin entrega en ninguna OC.** Si una actividad tiene faltante pero ninguna entrega en ninguna orden de compra, el motor no abre caso (un caso exige OC).
- **Repetición de una aprobación de una versión superada:** devuelve `version_superada`, no `repetido`.

## Correspondencia con la pantalla de bodega de Clau

La pantalla de `demo/bodega/` (rama `codex/cadena-ficticia`) propone en su `INTEGRACION.md` un contrato HTTP: `GET /api/caso` devuelve el estado completo y `POST /api/eventos` recibe `{id, caso, revision, rol, tipo, datos}`. Es la misma máquina de estados del motor con otro vocabulario. Nadie ha escrito todavía el traductor HTTP; esta tabla es lo que tendría que hacer.

| Pantalla de Clau | Motor | Diferencia |
|---|---|---|
| `id` (UUID por acción) | `p_clave` | Ninguna |
| `revision` (sube con cada evento) | `p_version` (sube con cada propuesta) | El motor liga la aprobación a la versión de la propuesta. Una revisión vencida equivale a `version_superada` → HTTP 409 |
| bodega · `aprobacion` | `cad_registrar_aprobacion` | El motor ignora `datos.cantidad` y `datos.llegada`: vale la versión. El traductor puede compararlos con las líneas vigentes |
| bodega · `correccion` | `cad_registrar_rechazo` de bodega | La cantidad y la hora pedidas quedan solo en `p_texto`. La fase `corregir` es `escalado` con `rechazada_por = 'bodega'`; una contraoferta posterior del proveedor vuelve a `aprobar` (probado en local) |
| proveedor · `oferta` | `cad_registrar_contraoferta` | En el motor la v1 siempre es la solicitud de Dani con cifras calculadas; la oferta del proveedor es v2 en adelante |
| proveedor · `confirmacion` | `cad_registrar_confirmacion` | Ninguna |
| bodega · `recepcion` | `cad_registrar_recepcion` | El motor pide despachado, aceptado y rechazado, y un folio entero (`GD-2041` → 2041) |
| reloj · `silencio` | `cad_avanzar_reloj` más allá del corte | Mismo efecto: `corte_vencido` y `escalar` a compras |
| terreno · `programa` | `cad_registrar_programa` | El motor exige oficina técnica o administración; terreno recibe `sin_facultad` |
| `fase` | `cad_caso_motor.fase` | `oferta` = `por_proponer` o `por_aprobar`; `aprobada` = `por_confirmar`; `confirmada` = `por_recibir`; `recibida` = `cerrado` o `por_reponer`; `escalada` = `escalado` |
| `cobertura` | `cad_faltante`, por material | `utiles` = `reservado_propio + libre_asignado`; `a_tiempo` = `entradas_a_tiempo`; `faltan` = `faltante`; `saldo` = `pendiente` de `cad_entrega_vigente` |
| `ok_caducado`, `ignorado` | Desfase `aprobacion_caducada`; filas no aceptadas de `cad_registro` | Ninguna |
| `siguiente`, `acciones` | `hechos` y `accion` de `cad_bandeja` | Ninguna |
| `historial` | `cad_evento` del caso | Ninguna |

Dos diferencias no son de vocabulario y hay que decidirlas:

1. **Los datos son de otra obra.** La pantalla muestra `OC-4812/IWP-062` del Edificio Horizonte (40 placas, un material, horas dentro del mismo día, 60 minutos de traslado). El motor corre sobre Mirador Los Aromos (`CANT-P4`: 262 ST y 96 RH, corte a las 12:00 del día hábil anterior, 3 horas de traslado). Para conectarlas hay que cargar la OC-4812 en las tablas `cad_` o hacer que la pantalla muestre un caso de Mirador.
2. **Un material o varios.** La pantalla maneja una sola cantidad por oferta. Un caso de Mirador tiene una línea por material.

## Tablas nuevas

`nexo.cad_desfase` (arriba), `nexo.cad_propuesta` (datos de cada propuesta que no caben en `cad_evento`: ciclo, revisión del programa, versión de carga y canje) y `nexo.cad_registro` (una fila por llamada: `clave`, `funcion`, `caso`, `aceptado`, `codigo`, `resultado`, `momento`). Las tres con RLS. El MCP no escribe en ninguna.

## Recorrido mínimo (C1 a C3)

```sql
-- Oficina técnica emite la rev 2 → el motor abre el desfase y deja la acción «proponer».
select nexo.cad_registrar_programa(p_filas => '[{"ID": 46, "Inicio": "2027-12-20", "Fin": "2027-12-31"}]',
       p_emitida_por => 'OTE-01', p_motivo => 'Segunda cuadrilla de tabiquería', p_clave => 'prog-rev2');
select accion, contacto_nombre, vence_texto, hechos, cifras from nexo.cad_bandeja where caso = 'CANT-P4';
-- Dani redacta con esas cifras y registra su propuesta (v1).
select nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
       p_texto => 'Luis, con el piso 4 partiendo el lunes 20…', p_clave => 'wa-0001');
select nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
       p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'wa-0002');
-- La distribuidora ofrece menos (v2): la aprobación de la v1 caduca.
select nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
       p_texto => 'El viernes te puedo mandar 130 ST y 48 RH…', p_clave => 'wa-0003',
       p_lineas => '[{"sku": "YC-ST15", "cantidad": 130, "llegada": "2027-12-17 08:30"},
                     {"sku": "YC-RH15", "cantidad": 48, "llegada": "2027-12-17 08:30"}]');
-- Confirmar ahora se rechaza con sin_aprobacion_vigente. Primero bodega aprueba la v2.
select nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'BOD-01',
       p_canal => 'whatsapp', p_texto => 'Ok, con eso parten el lunes.', p_clave => 'wa-0004');
select nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01',
       p_canal => 'whatsapp', p_texto => 'Confirmado: viernes 17 a las 8:30.', p_clave => 'wa-0005');
```
