# Dani · Panel conectado de Clau

[Issue 1](https://github.com/hack-cchc-2026/equipo-dinamita/issues/1) · [Guion para Alberto](RECORRIDO.md) · [Integración con Carlos](INTEGRACION.md)

## Proyectar en vivo

Usar Node.js 20.10 o posterior en el equipo autorizado. Desde la raíz del repositorio, instalar las dependencias una vez y arrancar el panel.

```sh
npm ci --prefix demo/bodega --ignore-scripts --no-audit --no-fund
npm --prefix demo/bodega start
```

Abrir [el panel conectado](http://127.0.0.1:4173/) y WhatsApp en otra ventana. En el puerto 4173 los enlaces anteriores a `ensayo.html` también abren el panel en vivo. La hora de la barra es la de lectura. El reloj de obra pertenece a la simulación de logística que corre en la base compartida. La marca **Escenario** proviene de la capa del evento guardado en Supabase.

El comando equivale a `node --env-file=.env demo/bodega/directo.mjs`. El archivo privado en la raíz debe definir `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGSSLMODE=verify-full` y `PGSSLROOTCERT` con la ruta del certificado desde esa carpeta. Mantener estos archivos fuera de Git y del navegador. El caso de cantidad por defecto es `CANT-P4`. Se puede seleccionar otro caso de cantidad mediante `DESPACHO_CASO` al iniciar el proceso.

## Escenas de la demo

Usa las teclas **1 a 4** (y **0** para el resumen), las flechas o las pestañas para elegir qué proyectar. Cambiar de escena solo cambia la vista.

- [Resumen](http://127.0.0.1:4173/#resumen), la portada. A la izquierda, el inventario de cada material desde `cad_stock_estado`: físico dividido en reservado y útiles, la próxima entrega de `cad_entrega_vigente` y, en naranjo, lo que falta para el programa vigente según `cad_faltante`. A la derecha, el registro de Dani (`cad_registro`, los últimos 12) y las acciones pendientes de `cad_bandeja`.

1. [Compra](http://127.0.0.1:4173/#compra). El inventario de cemento sale de `cad_stock_estado`. La propuesta depende del canal que registra la llamada y la OC depende de Compras.
2. [Semana](http://127.0.0.1:4173/#semana). El gráfico cruza la ronda semanal con el programa vigente. Los casos sin respuesta se ordenan por criticidad y holgura. Pulsa un proveedor para ver su orden.
3. [Proveedor](http://127.0.0.1:4173/#proveedor). Cambia de OC para contrastar una entrega sin respuesta con una reagendada.
4. [Alerta](http://127.0.0.1:4173/#alerta). La propuesta de adelanto de planchas y las tareas de la bandeja provienen del motor. **Ver cifras** abre el detalle.

La carga de [antecedentes ficticios](antecedentes.sql) ya se ejecutó en Nexo. Es independiente del arranque. Incluye el inventario y el historial de las diez órdenes anteriores. El pedido de cemento y su respuesta deben generarse durante la llamada. Ver [límites de integración](INTEGRACION.md).

Se consulta Supabase al abrir, un segundo después de cada lectura visible y al regresar a la pestaña. Un fallo oculta los datos y activa reintentos. Para recuperar la vista, usar **Actualizar** o recargar. Ctrl+C detiene el proceso. Reiniciarlo vuelve a consultar la base sin modificar su reloj ni sus casos.

Cada acción que el agente deja en el motor se lee de `cad_registro` y se muestra sola, sin recargar: un aviso de siete segundos en cualquier escena, la línea **Último registro** en la bandeja y el historial en **Ver cifras**. Indica la orden, el canal (WhatsApp o teléfono) y el resumen que escribe el motor. Un intento que el motor rechaza aparece como «No registrado», en naranjo. No se muestran las palabras de la conversación.

## Publicar el panel en Vercel

`npm --prefix demo/bodega run publicar` arma `demo/bodega/output/vercel/` con el panel, su hoja de estilos y [una función de solo lectura](vercel/panel.js) que usa la misma consulta que el servidor local. Necesita `PGSSLROOTCERT` con la ruta del certificado raíz, que es público y viaja dentro de la función. No copia el ensayo ni el `.env`.

El proyecto de Vercel debe definir `PGHOST`, `PGPORT=6543`, `PGUSER`, `PGPASSWORD` y `PGDATABASE` idealmente con un **rol que solo lee**. El puerto 6543 es el modo transacción del pooler, que reparte pocas conexiones entre muchas visitas. La respuesta se guarda un segundo en la red de Vercel, así todas las pantallas abiertas comparten una lectura por segundo. La dirección publicada es pública y muestra los datos ficticios de la obra.

Publicado el 20 de diciembre de 2026 en [despacho-panel-seven.vercel.app](https://despacho-panel-seven.vercel.app/), proyecto `despacho-panel`. Por decisión del equipo usa por ahora el rol de trabajo, que también puede escribir: la función solo ejecuta la lectura dentro de una transacción de solo lectura, pero la credencial está en Vercel. Crear un rol de solo lectura exige el usuario `postgres` de Supabase y sigue pendiente. Para republicar: `npm --prefix demo/bodega run publicar`, y en `demo/bodega/output/vercel/` ejecutar `vercel link --yes --project despacho-panel` y `vercel deploy --prod --yes`.

## Ensayo aislado del issue 1

En el puerto 4175 se conserva el caso ficticio `OC-4812/IWP-062` del piso 6 para probar decisiones manuales. Este ensayo está separado del panel en vivo. Ejecutar `node demo/bodega/abrir.mjs` y abrir [la simulación](http://127.0.0.1:4175/ensayo.html). **Reiniciar** restaura los dos archivos JSON locales. **Comparar** permite revisar el antes y después. El guion de ocho pasos solo se ofrece en la simulación.

## Ensayar en dos ventanas

Para demostrar la actualización automática con un servidor de prueba local, ejecuta en otra terminal

```sh
node demo/bodega/equipo.mjs
```

1. Abre [bodega de prueba](http://127.0.0.1:4174/ensayo.html?modo=servidor&presentar=1) y [el control de ensayo](http://127.0.0.1:4174/ensayo.html?modo=control) en dos ventanas visibles del mismo equipo. En la segunda, pulsa **Simular terreno y proveedor**.
2. En control, selecciona las 12:00. En bodega, aprueba. Confirma en control y adelanta el inicio a las 08:00. La pantalla compara 10 y 25 sin recargar.
3. Ofrece 25 a las 07:00, aprueba en bodega y reduce la oferta a 15 en control. Verifica que caduca el OK. Aprueba otra vez, confirma en control y simula la recepción. **Reiniciar** en control limpia las dos ventanas.
4. **Actualizar** fuerza una lectura en bodega. La pantalla consulta el caso cada dos segundos mientras está visible y vuelve a consultarlo al regresar. Si se pierde la conexión, conserva la última lectura y suspende las decisiones hasta recuperarla.

La API de ensayo solo escucha en 127.0.0.1. Su estado vive en memoria hasta detener el proceso con Ctrl+C. Si reinicias el proceso, recarga ambas ventanas para comenzar una sesión nueva. Para conectar un servicio de Carlos, consulta [INTEGRACION.md](INTEGRACION.md).

## Qué comprobar en el ensayo

| Paso | Útiles del frente | Confirmadas a tiempo | Faltan | Aceptadas de la OC |
| --- | ---: | ---: | ---: | ---: |
| Oferta de 15 a las 10:00, inicio 08:00 o 12:00 | 15 | 0 | 25 | 75 |
| Inicio 12:00, solo aprobación de bodega | 15 | 0 | 25 | 75 |
| Proveedor confirma las 15 de las 10:00 | 15 | 15 | 10 | 75 |
| Solo se mueve el inicio a las 08:00 | 15 | 0 | 25 | 75 |
| OK de 25 a las 07:00, contraoferta de 15 y respuesta antigua | 15 | 0 | 25 | 75 |
| Otro OK y confirmación de 15 a las 07:00 | 15 | 15 | 10 | 75 |
| Recepción conforme de esas 15 | 30 | 0 | 10 | 90 |

En otra corrida, confirma las 25 a las 07:00 para cubrir las 40. Las reservas del piso 5 se mantienen. **Corregir** permite pedir una cantidad u hora distinta. Un pedido de corrección requiere una oferta posterior. **Más escenarios** prueba silencio y respuestas de revisiones vencidas. Compras recibe la responsabilidad de resolver el saldo en la simulación.

## Pruebas

Después de instalar las dependencias, ejecutar desde la raíz.

```sh
node demo/ensayo.mjs
npm --prefix demo/bodega test
npm --prefix demo/bodega run test:ui
npm --prefix demo/bodega run test:directo
```

Las dos últimas pruebas usan Chrome. Para Edge, definir `NAVEGADOR=msedge`. Solo `test:directo` requiere el panel conectado en 4173. Comprueba la lectura, siete tamaños de pantalla y la recuperación al interrumpir la red solo en la pestaña de prueba. Guarda capturas locales en `output/`. Ninguna prueba escribe en Supabase ni envía mensajes.

El comando `npm --prefix demo/bodega run portatil` genera el acceso local `output/Despacho.html`, el ensayo aislado `output/Ensayo.html` y los archivos del adaptador de bodega en `output/puente/`. El acceso a la presentación requiere el servidor conectado.
