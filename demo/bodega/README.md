# Decisión de bodega · Despacho

Entrega de Clau para el [issue 1](https://github.com/hack-cchc-2026/equipo-dinamita/issues/1). La obra ficticia es Edificio Horizonte, Torre A, piso 6. La única orden mostrada es `OC-4812`, partida `IWP-062`. [Recorrido de 80 segundos para Alberto](RECORRIDO.md) · [Contrato propuesto para Carlos](INTEGRACION.md).

## Abrir y reiniciar

Desde la raíz del repositorio con Node.js 20 o posterior, sin instalar paquetes ni configurar credenciales, ejecuta

```sh
node demo/bodega/abrir.mjs
```

Abre [ensayo.html en el servidor local](http://127.0.0.1:4173/ensayo.html) y pulsa **Usar obra de ejemplo**. Para cambiar el puerto, agrega un número al comando. Presiona Ctrl+C para detenerlo. El servidor solo expone los archivos públicos de la pantalla en la interfaz local.

**Reiniciar** vuelve a leer los dos JSON y limpia el historial. Recargar vuelve al ingreso. Cada pestaña conserva los cambios en memoria. No hay acceso a Supabase, a los agentes de voz ni a canales de mensajería.

El archivo [caso.json](caso.json) conserva el ejemplo del reparto. [simulacion.json](simulacion.json) separa los datos adicionales del prototipo, los turnos ficticios y los 60 minutos supuestos para recepción y traslado. Se usa la hora de Santiago. No se estima una hora límite con `plazo_aviso_horas: null`.

## Presentar ante el jurado

- Abre el [guion de ocho pasos](http://127.0.0.1:4173/ensayo.html?guion=1) o pulsa **Ver a Dani en acción** en la copia autónoma. **▶ Auto** avanza cada diez segundos y se detiene al final. Usa ← y → para controlar el ritmo. **Salir del guion** conserva el caso manual previo.
- La ilustración reúne programa, bodega y camión. El chat de WhatsApp recrea una respuesta breve para bodega. Tras aprobar en pantalla aparece un borrador para envío manual. **Ver datos** pausa el guion y muestra las fuentes equivalentes de Nexo, el último cambio y el resultado de cada turno hipotético. Estas alternativas se calculan solo en la simulación.
- [Presentación interactiva](http://127.0.0.1:4173/ensayo.html?presentar=1). El botón **Presentar** conserva los controles y muestra la comparación. Puedes ampliar a pantalla completa y usar **Salir** para volver a bodega. Al cambiar el inicio o confirmar un acuerdo se conserva la lectura anterior. Antes del primer cambio se muestra un solo valor.
- En la vista de bodega se pueden desplegar **Actividad de Dani** e **Historial de la decisión**. Se distinguen oferta, OK, confirmación y recepción. Las frases del chat se generan a partir del estado, sin llamar al agente ni a WhatsApp.

![El mismo camión deja 10 o 25 placas faltantes según la hora de uso](02-inicio-08.png)

## Ensayar en dos ventanas

Para demostrar la actualización automática con un servidor de prueba local, ejecuta en otra terminal

```sh
node demo/bodega/equipo.mjs
```

1. Abre [bodega en el proyector](http://127.0.0.1:4174/ensayo.html?modo=servidor&presentar=1) y [el control de ensayo](http://127.0.0.1:4174/ensayo.html?modo=control) en dos ventanas visibles del mismo equipo. En la segunda, pulsa **Simular terreno y proveedor**.
2. En control, selecciona las 12:00. En bodega, aprueba. Confirma en control y adelanta el inicio a las 08:00. La pantalla compara 10 y 25 sin recargar.
3. Ofrece 25 a las 07:00, aprueba en bodega y reduce la oferta a 15 en control. Verifica que caduca el OK. Aprueba otra vez, confirma en control y simula la recepción. **Reiniciar** en control limpia las dos ventanas.
4. **Actualizar** fuerza una lectura en bodega. La pantalla consulta el caso cada dos segundos mientras está visible y vuelve a consultarlo al regresar. Si se pierde la conexión, conserva la última lectura y suspende las decisiones hasta recuperarla.

La API de ensayo solo escucha en 127.0.0.1. Su estado vive en memoria hasta detener el proceso con Ctrl+C. Si reinicias el proceso, recarga ambas ventanas para comenzar una sesión nueva. Para conectar un servicio de Carlos, consulta [INTEGRACION.md](INTEGRACION.md).

## Qué comprobar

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

## Pruebas y copia autónoma

Los dos primeros comandos funcionan sin dependencias de desarrollo. El primero mantiene el escenario de Parque Alerce separado, con sus siete resultados originales. El segundo comprueba el modelo, el reinicio y el adaptador mediante servidores locales efímeros.

```sh
node demo/ensayo.mjs
node --test demo/bodega/bodega.test.mjs
```

Para generar la copia autónoma y probar el navegador, instala solo las dependencias de esta carpeta. Playwright utiliza Chrome instalado en el equipo. Para Edge, usa `NAVEGADOR=msedge` en el entorno.

```sh
npm ci --prefix demo/bodega --ignore-scripts --no-audit --no-fund
npm --prefix demo/bodega run portatil
npm --prefix demo/bodega run test:ui
```

Abre `demo/bodega/output/Despacho.html` con doble clic, incluso sin internet. Integra una instantánea de ambos JSON. Vuelve a generarla si cambian los datos. La prueba de navegador también la regenera, recorre escritorio de 1440 × 900, móvil de 390 × 844 y copia autónoma de 360 × 800. Verifica los ocho pasos a 1440 × 810, 1280 × 720 y 1024 × 768 sin desplazamiento vertical, la pantalla completa, la versión móvil, la recuperación HTTP y las dos ventanas. Guarda las capturas en `output/`.

El comando también genera `output/puente/` para Carlos. La [guía de integración](INTEGRACION.md) explica las diferencias entre la obra local y el caso del puente. Las pruebas del servidor usan respuestas simuladas y no acceden a canales externos.
