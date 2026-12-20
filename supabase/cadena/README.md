# Cadena de valor ficticia · Edificio Mirador Los Aromos

Datos para que Despacho calcule, sobre una obra con documentos reales de formato, qué falta cuando se mueve el programa y quién debe actuar. Se apoya en la documentación tipo que entregaron los organizadores (proyecto A, 14 pisos, Ñuñoa) y le agrega lo que ese paquete no trae. Todo es ficticio. El reloj de la simulación parte el **miércoles 15-dic-2027 a las 09:00 de Santiago**, la fecha de corte del paquete.

## Qué viene del paquete y qué agregamos

| Capa | Archivos de `entrada/` | Contenido |
|---|---|---|
| `tipo` (paquete) | `tipo_*.csv`, generados por `extraer_tipo.py` | Programa (IDs 15 a 65 del Gantt, mismas columnas y fechas), feriados, parámetros, partida 4.1, APU TB. Cada fila indica archivo, hoja y fila de origen. Mandante, constructora y dirección se transcribieron de la ficha PDF. |
| `dinamita` (inventado) | el resto | Empresas con RUT ficticio, contactos con teléfonos `+56 9 0000 NNNN`, materiales, OC y entregas programadas, guías previas, inventario, reservas, piezas por frente, carga ofrecida por planta y casos. |
| `escenario` | `sql/escenarios/*.sql` (a mano) y `sql/pruebas/*.sql` (con el motor) | Revisión 2 del programa, eventos (solicitud, aprobación, contraoferta, confirmación, aviso de camión, reloj), cargas corregidas y guías nuevas. |

No usamos el «% real» del paquete, que parece ruido. Nuestro avance: pisos 1 y 2 de tabiquería terminados y piso 3 parte hoy. El adelanto del piso 4 es **hipótesis nuestra**. Los paneles no existen en el paquete porque la estructura es de hormigón in situ. Agregamos **paneles GRC de revestimiento de fachada** con despiece por frente y revisión de plano (FAC-03 a FAC-05).

Formato de los CSV: UTF-8, separador `;`, coma decimal, fechas `AAAA-MM-DD` y horas `AAAA-MM-DD HH:MM` en hora de Santiago.

## Modelo de datos (esquema `nexo`, prefijo `cad_`, 19 tablas y 7 vistas)

| Objeto | Qué guarda o calcula |
|---|---|
| `cad_obra`, `cad_feriado` | Obra, reloj, horario de recepción (08:00 a 17:00), traslado a piso (3 h) y calendario del paquete |
| `cad_actividad`, `cad_programa` | Gantt del paquete y revisiones (rev 1 = línea base; rev 2 = escenario) |
| `cad_cubicacion`, `cad_material` | m² de partida 4.1 por piso (`tab*2.35*pis_eq`) y rendimiento del APU TB (2,1 m² de placa por m²) |
| `cad_empresa`, `cad_persona` | Actores con rol, facultad y tope de recargo |
| `cad_oc`, `cad_oc_linea`, `cad_entrega` | OC con hora de corte, regla de aviso y plazo de fabricación; entregas por piso o por camión |
| `cad_stock`, `cad_reserva`, `cad_recepcion` | Conteo de bodega, reservas por actividad y guías (la clave proveedor + folio + entrega impide contar dos veces) |
| `cad_pieza`, `cad_carga_pieza` | Lista de piezas por frente (código + revisión) y carga ofrecida por versión |
| `cad_caso`, `cad_evento`, `cad_evento_linea` | Casos en seguimiento y libro de eventos; la aprobación apunta a una versión de la propuesta |
| vista `cad_entrega_vigente` | Compromiso vigente: una propuesta confirmada divide la entrega en adelanto y saldo |
| vista `cad_stock_estado` | Físico, reservado, libre, comprometido y recibido por material, por separado |
| vista `cad_faltante` | Requerido − reserva propia − entradas antes de la última descarga viable − libre asignado por orden de inicio, por revisión; primer día sin material |
| vista `cad_viabilidad` | Último momento para cambiar el despacho, llegada límite y hora de uso, separados |
| vista `cad_piezas_diff` | Piezas que faltan y sobran por frente, comparando código y revisión |
| vista `cad_estado_caso` | Quién debe actuar ahora y qué |

## Cómo correrlo

```sh
cd supabase/cadena
python3 extraer_tipo.py /ruta/A_Edificio_Mirador_Los_Aromos_14p   # capa tipo; requiere openpyxl
python3 cargar.py                                                  # valida entrada/ y escribe sql/
python3 -m unittest -v                                             # 35 pruebas (17 de la carga y 18 del onboarding)
python3 cargar.py --ensayo /ruta/fuera/del/repo/ensayo.sql         # cambio + 8 escenarios + reversión
cd ~/.config/nexo-handoff && .venv/bin/python nexo.py ensayar /ruta/fuera/del/repo/ensayo.sql
```

El ensayo corre como `nexo_owner` y termina en `ROLLBACK`. Ejecuta el cambio, `verificar_cadena.sql` después de cada escenario, la semilla como reinicio y `revertir_cadena.sql`, y cuenta los objetos `cad_` restantes (0).

- **Cambio**: `sql/20261220120000_cadena_mirador.sql` = `sql/esquema.sql` + `sql/semilla.sql`. Es idempotente y lo genera `cargar.py`. No editarlo a mano.
- **Reinicio**: `sql/semilla.sql` recarga todo. `sql/escenarios/limpiar.sql` borra solo la capa de escenarios.
- **Verificación**: `sql/verificar_cadena.sql` lanza una excepción si se rompe una identidad de stock, el saldo de una OC, una referencia, una fecha hábil, una guía, la relación entre aprobación y versión, o los hechos de la OC-1847.
- **Reversión**: `sql/revertir_cadena.sql` elimina solo los objetos `cad_`. Nexo, `state` y `verificar_nexo.sql` no se tocan.

## Escenarios (cifras obtenidas en el ensayo contra Supabase del 20-dic-2026)

Los escenarios C1 a C4 son acumulativos. C5, I1 e I2 parten de `limpiar.sql`. Las consultas están en `sql/escenarios/consultas.sql`.

| Escenario y perturbación | Resultado medido | Consulta |
|---|---|---|
| Base, sin cambios | Piso 4 (rev 1) usa el 28-dic 08:00; las 262 ST y 96 RH llegan el 21-dic, antes del límite del 27-dic 14:00. Faltante 0. Piso 3 cubierto por su reserva (262 ST, 96 RH). ST: físico 280, reservado 262, libre 18, comprometido 1.048. Caso CANT-P4 sin acción | `cad_faltante`, `cad_stock_estado` |
| C1 · rev 2: piso 4 parte el lun 20-dic 08:00 | Faltan **244 ST** (262 − 18 libres) y **92 RH** (96 − 4). Primer día sin material: 20-dic. Llegada límite: vie 17-dic 14:00. Último momento para cambiar el despacho: **jue 16-dic 12:00**. El piso 3 sigue con faltante 0 porque su reserva no se toca. Siguiente: Dani propone | `cad_faltante where revision = 2`, `cad_viabilidad` |
| C2 · bodega aprueba la v1 (244 + 92 al vie 17); la distribuidora ofrece 130 ST + 48 RH (v2) | 1 aprobación caducada. Siguiente: Luis Vera aprueba la v2. Faltante sigue en 336 mientras no haya confirmación | `cad_estado_caso` |
| C3 · bodega aprueba la v2, la distribuidora confirma y repite la confirmación | Repetición: `INSERT 0 0`. Faltante al inicio **114 ST + 44 RH**, pero sin día sin material: el saldo (132 ST, 48 RH) llega el mar 21 08:30, a tiempo para el tercer día. El físico sigue en 280: confirmar no suma stock. Siguiente: bodega recibe 178 | `cad_faltante`, `cad_entrega_vigente` |
| C4 · guía 58397: 130 ST despachadas, 128 aceptadas, 2 con cantos quebrados; 48 RH; la misma guía llega otra vez como foto | Foto repetida: `INSERT 0 0`. ST: físico **408** (280 + 128), recibido 128, libre 146, comprometido 920. Quedan 2 por reponer. Siguiente: Andrea Rojas (proveedor) y Felipe Ríos (compras) | `cad_stock_estado`, `cad_estado_caso` |
| C5 · bodega aprueba la v1 y la distribuidora no contesta; reloj jue 16-dic 12:30 | Viable = no. Faltante 336, primer día sin material el 20-dic. Siguiente: Luis Vera y Felipe Ríos escalan | `cad_estado_caso`, `cad_viabilidad` |
| OC-1847 base | 10 en carga de 20 acordadas. Frente A: falta **A10 Rev. B** y sobra **B1 Rev. B**. Corte 15:00, camión en planta, viable | `cad_piezas_diff`, `cad_viabilidad` |
| I1 · OK de bodega a las 09:22 y planta confirma el canje a las 11:40 (carga v2) | Faltan {} y sobran {}. Siguiente: bodega recibe y pide fecha para las otras 10 | `cad_piezas_diff`, `cad_estado_caso` |
| I2 · OK de bodega, pero el camión sale a las 15:05 con la carga original | Viable = no («El camión ya salió de planta»). Siguiente: Camila Soto (terreno) y Luis Vera acuerdan otro turno para la A10 | `cad_estado_caso` |
| OC-1852, manifiesto ciego | Llegan 8 de 8, pero falta **C6 Rev. B** y sobra **C6 Rev. A**: coincide el código y no la revisión | `cad_piezas_diff` |

El reloj es único. Cuando un escenario lo adelanta, los otros casos también envejecen. Por ejemplo, en C4 la OC-1847 aparece vencida.

## Motor de desfases

Las vistas responden cuando alguien pregunta. El motor detecta solo, abre el caso, deja la acción siguiente en una bandeja y hace avanzar el estado con reglas. La interfaz completa está en [CONTRATO.md](CONTRATO.md); es lo que consume el servidor MCP de Dani.

| Objeto | Qué hace |
|---|---|
| `cad_detectar()` | Recalcula y deja en `cad_desfase` los desfases vigentes: `faltante_cantidad`, `pieza_equivocada`, `revision_equivocada`, `entrega_tardia`, `corte_vencido` y `aprobacion_caducada`. Abre casos que no estaban en la semilla y cierra los que ya no tienen desfase. Ejecutarla dos veces no cambia nada |
| vista `cad_bandeja` | Una fila por acción pendiente: caso, tipo de desfase, a quién contactar (persona, rol, canal), quién aprueba, hasta cuándo sirve, `cifras` exactas y `hechos` en una frase. Dani redacta; los números salen de aquí |
| `cad_registrar_programa`, `cad_registrar_carga` | Entrada de una revisión del programa o de una carga informada por planta. Disparan la detección |
| `cad_registrar_solicitud`, `_aprobacion`, `_contraoferta`, `_confirmacion`, `_rechazo`, `_aviso_transporte`, `_recepcion` | Transiciones. Cada una valida facultad, versión, vigencia de la aprobación y clave de idempotencia. Un rechazo es una respuesta con `ok = false` y un código, no una excepción |
| `cad_avanzar_reloj`, `cad_reiniciar` | Reloj de la simulación y reinicio de escenarios (solo operador) |
| tablas `cad_desfase`, `cad_propuesta`, `cad_registro`; vista `cad_caso_motor` | Desfases con su historia, datos de cada propuesta, bitácora de llamadas (aceptadas y rechazadas) y estado de cada caso |

Qué calcula el código y qué requiere una persona: el código calcula el faltante, la llegada límite, el corte, el canje de piezas y las cifras de cada propuesta. Bodega aprueba sin recargo. Con recargo decide compras hasta su tope de 1.500.000 $. El proveedor confirma. Solo lo que bodega acepta en la guía entra al stock físico.

### Cómo correrlo

```sh
cd supabase/cadena
python3 onboarding.py programa entrada/programa_rev2.csv --emitida-por OTE-01 \
    --motivo "Segunda cuadrilla de tabiquería" --clave prog-rev2 --salida /ruta/fuera/del/repo/rev2.sql
python3 armar_ensayo_motor.py --con-nexo /ruta/fuera/del/repo/ensayo_motor.sql
cd ~/.config/nexo-handoff && .venv/bin/python nexo.py ensayar /ruta/fuera/del/repo/ensayo_motor.sql
```

`onboarding.py` lee un archivo con el formato de `entrada/tipo_programa.csv` y escribe la llamada a `cad_registrar_programa`. El motor compara con el programa vigente y crea una revisión solo con las actividades que cambiaron. `armar_ensayo_motor.py` arma el ensayo completo: cambio, cambio otra vez, `verificar_cadena.sql`, `verificar_motor.sql`, los 16 escenarios de `sql/pruebas/` con las dos verificaciones después de cada uno, reinicio, `verificar_nexo.sql`, reversión y conteo final.

- **Cambio**: `sql/20261220150000_motor_desfases.sql`. Idempotente. Agrega 3 tablas, 2 vistas, 12 funciones públicas y 43 internas (`cad_i_*`), y 7 columnas a `cad_caso`. Cambia el cuerpo de `cad_piezas_diff`, que ahora compara contra la última carga informada por planta; sus columnas no cambian.
- **Reversión**: `sql/revertir_motor.sql`. Va antes de `revertir_cadena.sql`. Ensayada con rollback; no se ha ejecutado contra la base ya aplicada.
- **Verificación**: `sql/verificar_motor.sql` (invariantes del motor) y `sql/verificar_cadena.sql`, que ahora espera 22 tablas y 9 vistas cuando el motor está instalado y acepta que bodega o compras registren un rechazo.
- **Reinicio**: `select nexo.cad_reiniciar();`. Úsalo también después de recargar `semilla.sql`.

### Escenarios del motor (cifras medidas en el ensayo contra Supabase del 20-dic-2026, con rollback)

Todos se reproducen con funciones del motor. Ninguno inserta eventos a mano. C1, la vuelta atrás y el piso 5 entran por `onboarding.py` desde un archivo de programa. Total: 348 comprobaciones, 0 fallidas.

| Escenario (`sql/pruebas/`) | Resultado medido | Comprobaciones |
|---|---|---|
| 01 · Base | Piso 4 sin faltante (uso 28-dic 08:00, límite 27-dic 14:00). ST: físico 280, reservado 262, libre 18, comprometido 1.048. CANT-P4 queda `sin_desfase` y no aparece en la bandeja | 18 |
| 02 · C1, rev 2 desde `programa_rev2.csv` | Faltan **244 ST** y **92 RH**. Primer día sin material: 20-dic. Llegada límite: 17-dic 14:00. Bandeja: `proponer` a Luis Vera, 244 + 92 para el 17-dic 08:30, vence el **jue 16-dic 12:00**. El mismo archivo otra vez no crea revisión | 41 |
| 03 · C2, contraoferta | La v2 (130 ST + 48 RH) deja la aprobación de la v1 como `aprobacion_caducada`. Bandeja: `aprobar` v2. Confirmar la v2 sin aprobar: `sin_aprobacion_vigente`. Aprobar o confirmar la v1: `version_superada`. Faltante sigue en 336 | 29 |
| 04 · C3, confirmación (y perturbación 2) | Confirmación repetida con otra clave: `repetido`, un solo evento. Faltante al inicio 114 ST + 44 RH, sin día sin material. Saldo 132 + 48 el 21-dic 08:30. Físico 280. Bandeja: `recibir` 178 | 28 |
| 05 · C4, recepción | Guía 58397: 128 aceptadas y 2 rechazadas. Guía repetida: `repetido`. ST: físico **408**, recibido 128, libre 146, comprometido 920. Bandeja: `reponer` 2 a Andrea Rojas con copia a Felipe Ríos. Recibe terreno: `sin_facultad`. Aceptar 200: `excede_pendiente` | 23 |
| 06 · C5, silencio (y perturbación 1) | Antes del corte: `pedir_confirmacion` a Andrea Rojas, vence 16-dic 12:00. A las 12:30: `corte_vencido`, viable = no, faltante 336. Bandeja: `escalar` a Felipe Ríos con copia a Luis Vera | 20 |
| 07 · OC-1847 base | 10 en carga de 20. Falta **A10 Rev. B** y sobra **B1 Rev. B**. Bandeja: `proponer` el canje, vence 15-dic 15:00, saldo sin fecha 10 | 16 |
| 08 · I1, canje (perturbación 5) | Confirmar sin lista de carga: `falta_dato`. Con la carga A1 a A10: faltan {} y sobran {}, carga v2. Bandeja: `recibir` | 18 |
| 09 · I2, el camión salió (perturbación 5) | Viable = no («El camión ya salió de planta»). Bandeja: `escalar` a Camila Soto con copia a Luis Vera | 12 |
| 10 · OC-1852 | Falta C6 Rev. B y sobra **C6 Rev. A**: `revision_equivocada` (plano FAC-05) | 11 |
| 11 · Perturbación 3, el proveedor confirma todo | Faltante 0 + 0, sin día sin material. Adelanto 244 + 92 y saldo 18 + 4. Físico 280. Bandeja: `recibir` 336 con copia a terreno; guía pendiente | 13 |
| 12 · Perturbación 4, el programa vuelve atrás | Rev 3: CANT-P4 `cerrado`, `revision_cierre` 3. Confirmación y aprobación tardías: `caso_cerrado`. El caso no se reabre, la entrega sigue en un solo tramo de 262 y el intento queda en `cad_registro` | 22 |
| 13 · Perturbación 6, caso nuevo con lista externa | OC-1860 nueva (datos maestros insertados en la prueba). Carga sin revisión: `falta_dato`. Pieza Z9: `pieza_desconocida`. Carga válida: el motor abre el caso, deduce el frente D y calcula falta D4 Rev. C, sobra E2 Rev. A. Carga nueva de planta para la OC-1852: pasa a faltar C8 Rev. B | 28 |
| 14 · Caso que el motor no conocía | Programa con el piso 5 adelantado al 22-dic. El motor abre `CANT-ACT51`. La prueba calcula el esperado con SQL propio sobre las tablas base: piso 4 244/92, piso 5 262/96. Coincide. Vence el 20-dic 12:00 | 18 |
| 15 · Recargo | Con 180.000 $: bodega `sin_facultad`, compras aprueba. Con 2.000.000 $: `recargo_excede_tope`, bandeja `escalar` sin aprobador | 20 |
| 16 · Idempotencia y rechazos | Misma clave: `repetido`. `falta_clave`, `clave_reutilizada`, `propuesta_vigente`, `fecha_no_habil`, `cantidad_invalida`, `momento_invalido`, `actividad_desconocida`. 14 rechazos anotados en `cad_registro` | 31 |

Las seis perturbaciones de la revisión competitiva están traducidas a esta obra: 1 en 06, 2 en 04, 3 en 11, 4 en 12, 5 en 08 y 09, 6 en 13.

## Supuestos que un profesional podría discutir

- Plancha de 1,20 × 2,40 m (2,88 m²). El rendimiento de 2,1 m² por m² del APU ya incluye merma, así que no se aplica otra. Se redondea hacia arriba por piso: 262 ST y 96 RH por piso tipo, y 131 y 48 en el piso 1.
- Reparto ST/RH según la superficie húmeda y seca de la planta (26,7 % RH). Es un proxy: el real sale del plano de tabiques. El APU da el mismo precio para ST y RH: 3.600 $/m², es decir 10.368 $ por plancha.
- Una OC por los pisos 1 a 7, con una entrega por piso 5 días hábiles antes del inicio. La distribuidora acepta cambios hasta las 12:00 del día hábil anterior. Plazo de fabricación: 5 días hábiles (informativo).
- Consumo lineal en los 10 días hábiles. Descarga y alza a piso en 3 h. El material de uso a las 08:00 debe llegar a las 14:00 del día hábil anterior. Jornada desde las 08:00.
- La rev 2 supone una segunda cuadrilla y descimbre a 2 pisos, con 3 días de movilización. No se modelan salidas de bodega durante el piso 3.
- Paneles GRC: dimensiones, pesos, frentes y planos inventados. Planta cierra cambios a las 15:00 del día de despacho, el camión llega a las 16:30 y el montaje es al día hábil siguiente.

## Qué quedó fuera

Recepción por pieza de los paneles; evento de plano revisado; visibilidad interna o compartible de cifras; lana mineral, perfilería y tornillería como materiales; salidas de bodega; cerámica dañada; puente con `nexo.state`. Del motor: una entrega del plan que no llega no abre caso si la actividad no tenía uno; una actividad con faltante y sin ninguna entrega en una OC tampoco; onboarding desde archivo solo para el programa (no para OC, entregas ni despiece).

## Decisiones pendientes

1. El cambio `sql/20261220120000_cadena_mirador.sql` se aplicó en la base compartida el 20-dic-2026 con `nexo.py aplicar`, por PostgreSQL directo y sin la CLI de Supabase. Después de aplicarlo pasaron `verificar_cadena.sql` y `verificar_nexo.sql`, y quedaron 19 tablas y 7 vistas `cad_`. Los escenarios no están cargados: la base quedó en el estado base. Falta decidir si se cargan para la demo o se muestran con `ensayar`.
2. Los nombres de las personas repiten los del ensayo Parque Alerce (Luis Vera, Camila Soto, Andrea Rojas, Felipe Ríos) para dar continuidad al pitch. Confirmar.
3. Compras. Los datos dicen que bodega aprueba sin recargo y que Compras decide recargos y escalamientos. Los prompts de Dani piden «validación de bodega y compras». Hay que alinearlos.
4. Validar con alguien de obra los paneles GRC como elemento con identidad. Validar también el reparto ST/RH.
5. En la demo, mostrar el faltante al inicio (244) o el primer día sin material. Hoy se muestran los dos.
6. El servidor MCP de `ops/despacho-mcp/` lee `cad_bandeja` y llama a las funciones del motor según [CONTRATO.md](CONTRATO.md).
7. El motor (`sql/20261220150000_motor_desfases.sql`) se aplicó en la base compartida el 20-dic-2026 con `nexo.py aplicar`, después del ensayo con rollback. Tras aplicarlo pasaron `verificar_cadena.sql`, `verificar_motor.sql` y `verificar_nexo.sql`, y quedaron 22 tablas y 9 vistas `cad_`. La base quedó en estado base, sin escenarios cargados.
8. `cad_estado_caso` no conoce el cierre de un caso ni una propuesta obsoleta. Quien necesite «qué hacer ahora» debe leer `cad_bandeja`.
9. La pantalla de bodega de Clau (`demo/bodega/`) usa otra obra (OC-4812) y un contrato HTTP propio. La correspondencia con el motor está en [CONTRATO.md](CONTRATO.md); falta decidir qué datos muestra y quién escribe el traductor.
