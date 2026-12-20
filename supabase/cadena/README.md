# Cadena de valor ficticia · Edificio Mirador Los Aromos

Datos para que Despacho calcule, sobre una obra con documentos reales de formato, qué falta cuando se mueve el programa y quién debe actuar. Se apoya en la documentación tipo que entregaron los organizadores (proyecto A, 14 pisos, Ñuñoa) y le agrega lo que ese paquete no trae. Todo es ficticio. El reloj de la simulación parte el **miércoles 15-dic-2027 a las 09:00 de Santiago**, la fecha de corte del paquete.

## Qué viene del paquete y qué agregamos

| Capa | Archivos de `entrada/` | Contenido |
|---|---|---|
| `tipo` (paquete) | `tipo_*.csv`, generados por `extraer_tipo.py` | Programa (IDs 15 a 65 del Gantt, mismas columnas y fechas), feriados, parámetros, partida 4.1, APU TB. Cada fila indica archivo, hoja y fila de origen. Mandante, constructora y dirección se transcribieron de la ficha PDF. |
| `dinamita` (inventado) | el resto | Empresas con RUT ficticio, contactos con teléfonos `+56 9 0000 NNNN`, materiales, OC y entregas programadas, guías previas, inventario, reservas, piezas por frente, carga ofrecida por planta y casos. |
| `escenario` | `sql/escenarios/*.sql` | Revisión 2 del programa, eventos (solicitud, aprobación, contraoferta, confirmación, aviso de camión, reloj), cargas corregidas y guías nuevas. |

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
python3 -m unittest -v                                             # 17 pruebas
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

## Supuestos que un profesional podría discutir

- Plancha de 1,20 × 2,40 m (2,88 m²). El rendimiento de 2,1 m² por m² del APU ya incluye merma, así que no se aplica otra. Se redondea hacia arriba por piso: 262 ST y 96 RH por piso tipo, y 131 y 48 en el piso 1.
- Reparto ST/RH según la superficie húmeda y seca de la planta (26,7 % RH). Es un proxy: el real sale del plano de tabiques. El APU da el mismo precio para ST y RH: 3.600 $/m², es decir 10.368 $ por plancha.
- Una OC por los pisos 1 a 7, con una entrega por piso 5 días hábiles antes del inicio. La distribuidora acepta cambios hasta las 12:00 del día hábil anterior. Plazo de fabricación: 5 días hábiles (informativo).
- Consumo lineal en los 10 días hábiles. Descarga y alza a piso en 3 h. El material de uso a las 08:00 debe llegar a las 14:00 del día hábil anterior. Jornada desde las 08:00.
- La rev 2 supone una segunda cuadrilla y descimbre a 2 pisos, con 3 días de movilización. No se modelan salidas de bodega durante el piso 3.
- Paneles GRC: dimensiones, pesos, frentes y planos inventados. Planta cierra cambios a las 15:00 del día de despacho, el camión llega a las 16:30 y el montaje es al día hábil siguiente.

## Qué quedó fuera

Recepción por pieza de los paneles; evento de plano revisado; visibilidad interna o compartible de cifras; escenario con recargo (la columna y la regla existen, pero no hay escenario); lana mineral, perfilería y tornillería como materiales; salidas de bodega; cerámica dañada; puente con `nexo.state`.

## Decisiones pendientes

1. El cambio `sql/20261220120000_cadena_mirador.sql` se aplicó en la base compartida el 20-dic-2026 con `nexo.py aplicar`, por PostgreSQL directo y sin la CLI de Supabase. Después de aplicarlo pasaron `verificar_cadena.sql` y `verificar_nexo.sql`, y quedaron 19 tablas y 7 vistas `cad_`. Los escenarios no están cargados: la base quedó en el estado base. Falta decidir si se cargan para la demo o se muestran con `ensayar`.
2. Los nombres de las personas repiten los del ensayo Parque Alerce (Luis Vera, Camila Soto, Andrea Rojas, Felipe Ríos) para dar continuidad al pitch. Confirmar.
3. Compras. Los datos dicen que bodega aprueba sin recargo y que Compras decide recargos y escalamientos. Los prompts de Dani piden «validación de bodega y compras». Hay que alinearlos.
4. Validar con alguien de obra los paneles GRC como elemento con identidad. Validar también el reparto ST/RH.
5. En la demo, mostrar el faltante al inicio (244) o el primer día sin material. Hoy se muestran los dos.
6. Ningún código lee todavía estas vistas. Falta decidir si Dani o Nexo las consultan.
