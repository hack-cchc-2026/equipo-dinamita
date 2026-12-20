# despacho-mcp · Dani lee la cadena de valor en vivo

Servidor MCP (Node ≥ 20, `@modelcontextprotocol/sdk` 1.32.3, `pg`) que deja a Dani consultar el esquema `nexo` de Supabase (vistas `cad_`, obra ficticia Edificio Mirador Los Aromos) en vez de usar cifras fijas en el prompt. Por defecto solo lee. Con `DESPACHO_ESCRITURA=1` agrega 6 herramientas de escritura que envuelven las funciones del motor (ver «Escritura para Dani»). No hay SQL libre: cada herramienta es una consulta o llamada fija con parámetros enlazados ([`src/herramientas.js`](src/herramientas.js), [`src/escritura.js`](src/escritura.js)). El mismo paquete sirve la pantalla de bodega de Clau contra la base (ver «Pantalla de bodega»).

| Herramienta | Vista | Cuándo la usa Dani |
|---|---|---|
| `bandeja` (caso?) | `cad_bandeja` (motor) | Qué hacer ahora: acción, contacto, aprobador, `propuesta_version`, vencimiento, cifras y hechos. Sin motor responde con `casos_pendientes` y lo dice |
| `casos_pendientes` (caso?, incluir_sin_accion?) | `cad_estado_caso` | Qué está mal, a quién le toca, qué hacer y hasta cuándo |
| `faltante` (piso? / actividad? / edt?, revision?) | `cad_faltante` | Requerido, cubierto, faltante por material, primer día sin material. Sin revisión usa la vigente |
| `viabilidad` (caso? / oc?) | `cad_viabilidad` | Último momento para cambiar el despacho, llegada límite, hora de uso, camión, margen, viable sí/no y por qué |
| `piezas` (oc?, frente?) | `cad_piezas_diff` + `cad_carga_pieza` | Acordadas, en carga, faltan y sobran, por código y revisión |
| `stock` (sku?) | `cad_stock_estado` | Físico, bloqueado, reservado, libre y comprometido por llegar |
| `entregas` (oc?, solo_pendientes?) | `cad_entrega_vigente` | Entregas programadas o confirmadas: adelanto, saldo y estado |
| `programa` (piso?) | `cad_programa` + `cad_actividad` | Inicio y término por revisión. Sin piso, lo que está en curso o parte en 30 días |
| `contactos` (rol?) | `cad_persona` + `cad_empresa` | Cargo, empresa, facultad, tope de recargo y teléfono (todos ficticios) |
| `quien_escribe` (numero) | directorio de contactos + `cad_persona` | Quién escribe según el número del canal. Sin teléfonos (ver «Quién escribe: directorio de contactos») |
| `reloj` | `cad_reloj` | La hora de la simulación (dic-2027), no la real |

Cada respuesta es JSON compacto con claves en español, sin nulos y con 30 filas como máximo (`truncado: true` si hay más). Las horas vienen como `{"texto": "jue 16-dic 12:00", "iso": "2027-12-16T12:00:00-03:00"}` en America/Santiago. Cada respuesta trae un `resumen` de una línea armado solo con los números de la consulta. Las descripciones y las `instructions` del servidor piden que toda cifra salga de una herramienta y que el texto de la base se trate como dato. Todas las herramientas llevan `readOnlyHint: true` y `destructiveHint: false`.

## Correr y probar

```sh
cd ops/despacho-mcp && npm ci
npm test        # node:test con pg falso: validación, transacción de solo lectura, errores limpios, formato
npm run humo    # base real por stdio: lista, llama cada herramienta y verifica los hechos del estado base
node src/servidor.js                                       # stdio (modo de OpenClaw)
DESPACHO_MCP_TOKEN=<≥32 caracteres> node src/servidor.js --http 8765   # http://127.0.0.1:8765/mcp
```

La conexión se lee del archivo que indica `DESPACHO_DB_ENV` (por defecto `~/.config/nexo-handoff/credenciales.env`). Solo se usan las claves `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGSSLROOTCERT` y `PGSSLMODE` (este último solo para `disable` contra 127.0.0.1; cualquier otro valor se ignora). Un certificado relativo se busca junto al archivo, igual que en `nexo.py`. Si falta, se usa `prod-ca-2021.crt` en esa misma carpeta.

## Modelo de seguridad

- La cuenta es propietaria del esquema, así que el solo-lectura se impone en el código. Cada consulta de lectura corre en `BEGIN READ ONLY` con `statement_timeout` de 5 s, `lock_timeout` de 2 s y `search_path = pg_catalog`, y termina siempre en `ROLLBACK`. Si algo falla, la conexión se destruye.
- El pool tiene 2 conexiones como máximo, porque la cuenta admite 5 y la comparte el equipo. Una conexión ociosa se cierra a los 3 s. Listar herramientas no conecta.
- La escritura (herramientas `registrar_*` con `DESPACHO_ESCRITURA=1` y `POST /api/eventos` de la pantalla) va por otro camino: `transaccionMotor` en `src/db.js`, con lista cerrada de sentencias `nexo.cad_registrar_*` y el candado del motor.
- Usa TLS verify-full: CA propia, `rejectUnauthorized` y verificación del nombre del servidor.
- Las entradas se validan con zod (patrones, largos, rangos enteros, sin claves extra). Los valores van siempre como parámetros enlazados.
- Los errores llegan al cliente como un mensaje fijo según su clase: conexión, tiempo, acceso, etc. Por stderr solo sale la clase y el SQLSTATE. Nunca se muestran el host, el usuario, el SQL ni el mensaje de pg.
- El modo HTTP escucha solo en `127.0.0.1` y exige `Authorization: Bearer`, que se compara en tiempo constante. Rechaza un `Host` ajeno y cualquier `Origin`, y no arranca sin `DESPACHO_MCP_TOKEN`. No hay sesiones: se crea un servidor por petición sobre el mismo pool.

## Registrar en OpenClaw (documentado, no ejecutado)

En la VM, `~/despacho-openclaw/home/` se monta como `/home/node` en el contenedor (`HOME=/home/node`, UID 1000). El contenedor usa Node v24.24.0 y llega por TCP al pooler en el puerto 5432.

1. Copiar esta carpeta, sin `node_modules`, a `home/despacho-mcp/` y ejecutar `docker compose exec gateway sh -c 'cd /home/node/despacho-mcp && npm ci --omit=dev'`.
2. Dejar `credenciales.env` y `prod-ca-2021.crt` en `home/.config/nexo-handoff/` con permisos 600. Es la ruta por defecto, así que no hace falta `env`. Lo ideal es una cuenta de solo lectura en vez de la de propietario.
3. Registrar y probar:
   `openclaw mcp add despacho --command node --arg /home/node/despacho-mcp/src/servidor.js --cwd /home/node/despacho-mcp`,
   luego `openclaw mcp tools despacho --include 'casos_pendientes,faltante,viabilidad,piezas,stock,entregas,programa,contactos,reloj'`
   y al final `openclaw mcp doctor despacho --probe`.
4. Política. Hoy `tools.deny: ["*"]` también bloquea estas herramientas, porque «deny wins» y `"*"` es un comodín. Hay que quitar ese deny y usar `tools.profile: "messaging"`, que habilita `bundle-mcp`. Encima va `tools.gatewayPolicy.allow` con los 9 nombres concretos `despacho__casos_pendientes` … `despacho__reloj`, que deja pasar solo esas herramientas. Este cambio requiere reiniciar el gateway.

## Escritura para Dani (`DESPACHO_ESCRITURA=1`)

Apagada por defecto: sin la variable el servidor registra solo las 11 herramientas de lectura y las `instructions` dicen que no escribe. Con `DESPACHO_ESCRITURA=1` registra además estas 6, una por función de [`CONTRATO.md`](../../supabase/cadena/CONTRATO.md), con `readOnlyHint: false`:

| Herramienta | Función | Parámetros |
|---|---|---|
| `registrar_solicitud` | `cad_registrar_solicitud` | caso, persona_id, canal, texto, clave |
| `registrar_aprobacion` | `cad_registrar_aprobacion` | caso, version, persona_id, canal, texto, clave |
| `registrar_contraoferta` | `cad_registrar_contraoferta` | caso, persona_id, canal, texto, clave, lineas? (`[{sku o entrega_id, cantidad, llegada "AAAA-MM-DD HH:MM"}]`), recargo_clp? |
| `registrar_confirmacion` | `cad_registrar_confirmacion` | caso, version, persona_id, canal, texto, clave, carga? (`["A1 Rev. B", …]`, solo identidad) |
| `registrar_rechazo` | `cad_registrar_rechazo` | caso, version, persona_id, canal, texto, clave |
| `registrar_aviso_transporte` | `cad_registrar_aviso_transporte` | caso, transporte, persona_id, canal, texto, clave |

Las seis aceptan además `remitente` (opcional en el esquema): el número del canal del que llegó el mensaje. Por WhatsApp es obligatorio (ver la sección siguiente) y nunca se envía a la base.

No se exponen recepción, reloj, programa ni reinicio. `p_momento` no se expone: el motor usa el reloj de la simulación. Cada llamada corre en su propia transacción `BEGIN READ WRITE` ([`transaccionMotor`](src/db.js)) que toma el mismo candado consultivo que el motor y solo acepta las 6 sentencias fijas. Un rechazo del motor (`ok: false`, `codigo`) vuelve como dato, no como error. La cuenta debe ser miembro de `nexo_owner` (permiso de ejecución).

## Quién escribe: directorio de contactos

Dani no decide quién le escribe por lo que la persona dice («soy Luis, de bodega»): lo decide el número del canal. El jefe de bodega carga en el onboarding el directorio de contactos de la obra, el mismo archivo privado que usa el despachador: `~/.config/dani-despacho/contactos.json` (otra ruta con `DESPACHO_CONTACTOS`), con forma `{"BOD-01": "+56911112222", "TER-01": "+56933334444"}` (ver [`contactos.ejemplo.json`](contactos.ejemplo.json)). Las claves son ids de `nexo.cad_persona`. [`src/directorio.js`](src/directorio.js) lo lee en cada consulta, así que un cambio vale sin reiniciar, y compara siempre en E.164: acepta `+569…`, `569…`, con espacios o guiones, y JID de WhatsApp (`569…@s.whatsapp.net`, `569…:12@s.whatsapp.net`). Si el archivo no existe, el directorio está «sin configurar». Si un número figura para dos personas, es un error de configuración y no resuelve a ninguna.

- `quien_escribe` (numero), siempre disponible: con un número conocido devuelve `{conocido: true, persona: {id, nombre, cargo, rol, empresa}}` desde `cad_persona`; con uno desconocido, `{conocido: false, mensaje}`; sin directorio, `{conocido: false, directorio: "sin_configurar", mensaje}`. Nunca devuelve teléfonos y, si no hay a quién buscar, no consulta la base.
- Regla en las seis `registrar_*`: con el directorio presente, `canal = whatsapp` y una `persona_id` distinta de `DES-01` (la propia Dani), el servidor exige `remitente` y que el directorio lo resuelva exactamente a esa `persona_id`. Si no, responde un rechazo con la forma de los del motor (`ok: false`, `codigo`, `mensaje`), sin llamar al motor: `falta_remitente`, `remitente_desconocido` (número fuera del directorio o repetido) o `remitente_no_autorizado` (dice de quién es ese número, por nombre y rol, leyendo `cad_persona`). Si el archivo existe pero no se puede leer, `directorio_invalido`. Por otros canales (`telefono`, `correo`, `sistema`) o sin directorio, nada cambia.
- En OpenClaw hay que permitir también `despacho__quien_escribe`.

## Pantalla de bodega (`npm run pantalla`)

Sirve la pantalla de Clau ([`demo/bodega/`](../../demo/bodega/)) en modo servidor y la API que ella espera ([INTEGRACION.md](../../demo/bodega/INTEGRACION.md)) desde el mismo origen:

```sh
cd ops/despacho-mcp && npm run pantalla     # abre http://127.0.0.1:4180/ensayo.html?modo=servidor
npm run pantalla -- 4190                    # otro puerto
DESPACHO_DB_ENV=<archivo> npm run pantalla  # otra base (por defecto la compartida)
```

`/` y `/ensayo.html` sin `?modo=servidor` redirigen al modo servidor. Se sirven solo `ensayo.html`, `estilos.css`, `app.mjs`, `adaptador.mjs` y `modelo.mjs`, leídos de `demo/bodega/`. `caso.json` se responde en memoria con `{"simulado": true, "caso": "OC-1795/CANT-P4"}` (el caso se cambia con `DESPACHO_PANTALLA_CASO`). `simulacion.json` y el resto devuelven 404.

| Ruta | Qué hace |
|---|---|
| `GET /api/caso?caso=OC-1795%2FCANT-P4` | Estado completo leído en `BEGIN READ ONLY`. Si el motor está aplicado usa `cad_caso_motor` y `cad_bandeja`; si no, las 7 vistas y `cad_estado_caso` |
| `POST /api/eventos` | `aprobacion` → `cad_registrar_aprobacion`; `correccion` → `cad_registrar_rechazo` (bodega no aprueba la versión vigente y el caso pasa a Compras: el motor no tiene otra transición para «corregir»). Siempre `BOD-01` por `sistema`, `p_clave = pantalla-bodega-<id del evento>` |

Respuestas del POST: 200 con el estado nuevo; el mismo `id` otra vez devuelve 200 con el estado actual sin llamar al motor; revisión distinta a la vigente, acción no disponible o condiciones cambiadas → 409 (la pantalla pide actualizar); rechazo del motor → 409 si es de estado (`version_superada`, `propuesta_obsoleta`, `caso_cerrado`…) o 422; motor ausente → 503 `motor_no_aplicado`, sin abrir transacción de escritura. La comprobación de revisión y la llamada al motor ocurren en la misma transacción, bajo el candado del motor.

Seguridad: escucha solo en 127.0.0.1; exige `Host` local (contra DNS rebinding); rechaza `Origin` ajeno y `Sec-Fetch-Site: cross-site`; el POST exige `Content-Type: application/json` y 8 KB como máximo; esquema zod estricto (`rol` solo `bodega`, `tipo` solo `aprobacion` o `correccion`); sin cookies ni cabeceras CORS; errores con mensaje fijo. No devuelve teléfonos ni datos de conexión.

### Correspondencia con el caso de Clau

Su modelo tiene un solo material en «placas». Nuestro caso tiene dos (ST y RH) bajo una propuesta. **Una cifra = ST + RH, sumada en SQL**; el reparto por material va en `contexto.materiales`, `contexto.propuesta.lineas`, `contexto.compromiso_lineas` y en los textos (`siguiente`, `historial[].detalle`). JavaScript no calcula ninguna cifra de negocio: solo elige filas y arma frases.

| Campo de Clau | Fuente (actividad del caso, revisión vigente del programa) |
|---|---|
| `caso` | `<oc>/<caso>` → `OC-1795/CANT-P4` |
| `obra`, `frente`, `proveedor`, `material` | `cad_obra.nombre · comuna`; «Piso 4» del nombre de la actividad; razón social del proveedor de la OC; descripción del caso + SKU cortos |
| `necesarias` | Σ `cad_faltante.requerido` (262 + 96 = 358) |
| `aceptadas` | Σ `cad_stock_estado.fisico` (280 + 100 = 380): stock físico en bodega |
| `reservadas_otro_frente` / `_este_frente` | Σ (`reservado` − `reservado_propio`) / Σ `reservado_propio` (358 del piso 3 / 0) |
| `cobertura.saldo` | Σ `cad_entrega_vigente.pendiente` de la OC para esos SKU (1.432) |
| `orden` | `aceptadas + saldo` (1.812). **No es el total de la OC** (2.327): las 515 ya usadas en los pisos 1 y 2 no están en bodega. Así se cumplen sus identidades `aceptadas + saldo = orden` y `aceptadas − otro frente = útiles` |
| `cobertura.utiles` | Σ (`reservado_propio` + `libre_asignado` si falta material; si no, todo el `libre`) = 22 |
| `cobertura.a_tiempo` / `faltan` | Σ `entradas_a_tiempo` / Σ `faltante` de `cad_faltante` (faltante **al inicio**) |
| `inicio` | `cad_faltante.hora_uso` |
| `oferta` | Propuesta vigente del motor (Σ `cad_evento_linea`); sin propuesta, el compromiso vigente |
| `compromiso` | Tramo pendiente de `cad_entrega_vigente`: adelanto confirmado si existe; si no, la entrega del plan |
| `plazo_aviso_horas` | `null`: la regla de la OC es «hasta las 12:00 del día hábil anterior», no un número de horas. El corte va en `siguiente` y en `contexto.motor.ultimo_momento_cambio` |
| `fase` | `cad_caso_motor.fase`: `por_aprobar` → `oferta`; `por_confirmar` → `aprobada`; `escalado` → `escalada`; `sin_desfase`, `por_proponer`, `por_recibir`, `por_reponer`, `cerrado` → `confirmada` (con `por_proponer` el plan sigue comprometido pero llega tarde) |
| `acciones` | `aprobacion` solo si la bandeja pide `aprobar` a `BOD-01`, sin recargo y sin vencer; `correccion` si además hay otra versión del ciclo que pedir |
| `siguiente` | `hechos` de la fila principal de `cad_bandeja` (+ quién propone; + «no hay día sin material» cuando corresponde) |
| `recepcion` | Siempre `null` (la recepción no está en el alcance de la pantalla) |
| `historial` | Entrega del plan, revisiones del programa, eventos `cad_evento` y guías, en orden. `ok_caducado` en la contraoferta que deja sin efecto un OK. Trae `titulo` y `detalle` con día y reparto |
| `revision` | Eventos del caso + eventos de reloj + guías del caso + revisión máxima del programa. Solo crece (salvo `cad_reiniciar`) |
| `contexto` | `partida`, `contratista` (subcontrato), `responsable` (bodega), `otro_frente`, `guia` (= conteo de bodega), `rechazadas`, `zona`, `minutos_hasta_uso` (traslado a piso, 180), `ofertas` (versiones del ciclo) y, además, `materiales`, `propuesta`, `motor` |

Cambio en la pantalla de Clau: `demo/bodega/app.mjs`, en `historial()`, usa `titulo` y `detalle` del servidor cuando vienen (solo en modo servidor). Su renderizado dice «N placas a las HH:MM» sin día y no tiene un tipo para la propuesta de Dani; nuestro caso abarca del 17 al 21-dic. El modo local queda igual y sus 12 pruebas pasan.

### Pruebas

```sh
npm test               # unitarias con pg falso (incluye mapeo, 409, duplicados, motor ausente, seguridad HTTP)
npm run humo:pantalla  # base de DESPACHO_DB_ENV: GET + validadores de Clau; POST solo si el motor NO está (espera 503)
DESPACHO_E2E_DB_ENV=… DESPACHO_E2E_DB_ENV_2=… DESPACHO_E2E_DB_ENV_3=… npm run e2e   # Postgres local desechable
```

La prueba e2e escribe y se niega a correr si la conexión no es 127.0.0.1 sin TLS. Para eso, y solo para eso, el archivo de conexión admite `PGSSLMODE=disable` cuando `PGHOST` es 127.0.0.1, ::1 o localhost; con cualquier otro host es un error de configuración y el servidor siempre usa verify-full.

## Escritura pendiente

Lo que falta exponer, con el mismo patrón:

| Herramienta futura | Función del contrato |
|---|---|
| `registrar_carga` | `cad_registrar_carga` |
| `registrar_recepcion` | `cad_registrar_recepcion` |
| `registrar_programa` (onboarding) | `cad_registrar_programa` |
| No se exponen a Dani | `cad_detectar`, `cad_avanzar_reloj`, `cad_reiniciar` (solo operador) |

## Pasos de la demo

Los archivos de `demo/` mueven el caso `CANT-P4` con las funciones del motor. Se ensayan o aplican con `nexo.py` desde la carpeta privada del handoff. El paso 1 está aplicado en la base compartida desde el 20 de diciembre de 2026.

| Archivo | Qué hace |
| --- | --- |
| `01_adelanto_piso4.sql` | Oficina técnica adelanta la tabiquería del piso 4 al lunes 20-dic y Dani registra la propuesta v1 (244 ST y 92 RH para el viernes 17) |
| `02_contraoferta.sql` | La distribuidora ofrece 130 ST y 48 RH. El OK anterior de bodega caduca |
| `03_confirmacion.sql` | La distribuidora confirma la v2. Se rechaza si bodega no la aprobó |
| `reiniciar.sql` | Vuelve la base al estado inicial. Borra los eventos, las propuestas y el registro de **todos** los casos, también los de seguimiento semanal (`ART-SEM-…`) que cargó el panel de Arteria. No usarlo en la base compartida sin avisar a quien los cargó |
| `volver_al_paso1.sql` | Devuelve solo CANT-P4, IDEN-1847 e IDEN-1852 al estado que deja el paso 1, sin tocar otros casos ni el programa. Es el que se usa en la base compartida |

Las aprobaciones de bodega se dan en la pantalla (`npm run pantalla`).

## Dani escribe primero por WhatsApp (`npm run despachador`)

[`src/despachador.js`](src/despachador.js) lee `cad_bandeja` en solo lectura y, por cada acción que le toca a una persona por WhatsApp, le pide a Dani que abra la conversación con un aviso interno sin cifras: `[Despacho · aviso interno] Avisa la acción pendiente del caso CANT-P4 a Luis Vera (BOD-01, bodega): …`. Dani redacta el mensaje con las cifras de sus herramientas. El turno lo corre [`src/turno.js`](src/turno.js) (`turnoDani`), el único camino hacia OpenClaw: `ssh` a la VM, `docker compose exec -T gateway openclaw agent … --message-file -`, con el aviso por stdin.

| Fila de la bandeja | Resultado |
|---|---|
| `vencida` o `vence` ≤ `ahora` (reloj de la simulación) | Omite: ya venció |
| `contacto_canal` distinto de `whatsapp` (planta va por `telefono`) | Omite: otro canal |
| `contacto_id` = `DES-01` (Dani) o sin contacto | Omite |
| Persona sin número válido en `contactos.json` | Omite |
| Misma clave ya avisada (o con un envío sin confirmar) | Omite |
| `proponer`, `aprobar`, `pedir_confirmacion`, `recibir`, `reponer`, `escalar` para una persona por WhatsApp | Aviso al `contacto` (la `copia` no se avisa) |

Clave de un aviso: `accion_id | contacto_id | propuesta_version | vence`. Una versión nueva, otra acción o un plazo nuevo es otro aviso. Máximo 3 avisos por corrida (`--max`).

Archivos privados (fuera de Git, permisos 600):

- `~/.config/dani-despacho/contactos.json`: `{"BOD-01": "+569…"}` con los números reales en E.164 (formato en [`contactos.ejemplo.json`](contactos.ejemplo.json); otra ruta con `DESPACHO_CONTACTOS`).
- `~/.config/dani-despacho/vm.json`: `{"vm": "usuario@host", "dir": "~/carpeta-del-compose"}`, o las variables `DESPACHO_VM` y `DESPACHO_VM_DIR`.
- Estado de avisos: `~/.local/state/dani-despacho/avisos.json` (otra carpeta con `DESPACHO_ESTADO_DIR`).

```sh
npm run despachador                                   # ensayo en seco: imprime el plan, no toca la VM
npm run despachador -- --ensayar --caso CANT-P4       # Dani redacta en una sesión prueba-despachador-…, sin enviar
npm run despachador -- --enviar --caso CANT-P4 --max 1   # envía de verdad un aviso
node src/turno.js --persona BOD-01 --mensaje-archivo aviso.txt [--entregar]
```

Con `--entregar`/`--enviar` el turno corre en la sesión real de la persona, `agent:main:whatsapp:direct:<E.164>` (la de `session.dmScope: per-channel-peer`), con `--deliver --reply-channel whatsapp --reply-to <E.164>`, así que su respuesta cae en la misma sesión. Reglas de seguridad: sin `--enviar` no se ejecuta nada en la VM; antes de enviar se lee `channels.whatsapp.allowFrom` y se rechaza un número que no esté; el aviso se anota antes de enviarse y un envío ambiguo queda «sin confirmar» y no se repite solo; los números se muestran enmascarados; nunca se escribe en la base.
