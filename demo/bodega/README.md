# Decisión de bodega · Despacho

Entrega de Clau para el [issue 1](https://github.com/hack-cchc-2026/equipo-dinamita/issues/1). La obra ficticia es Edificio Horizonte, Torre A, piso 6. La única orden mostrada es `OC-4812`, partida `IWP-062`. [Recorrido de 80 segundos para Alberto](RECORRIDO.md) · [Contrato propuesto para Carlos](INTEGRACION.md).

## Abrir y reiniciar

Desde la raíz del repositorio con Node.js 20 o posterior, sin instalar paquetes ni configurar credenciales, ejecuta

```sh
node demo/bodega/abrir.mjs
```

Abre [ensayo.html en el servidor local](http://127.0.0.1:4173/ensayo.html) y pulsa **Usar obra de ejemplo**. Para cambiar el puerto, agrega un número al comando. Presiona Ctrl+C para detenerlo. Sirve únicamente los siete archivos públicos del ensayo en la interfaz local.

**Reiniciar** vuelve a leer los dos JSON y limpia el historial. Recargar vuelve al ingreso. Cada pestaña conserva los cambios en memoria. No hay acceso a Supabase, a los agentes de voz ni a canales de mensajería.

El archivo [caso.json](caso.json) conserva el ejemplo del reparto. [simulacion.json](simulacion.json) separa los datos adicionales del prototipo, los turnos ficticios y los 60 minutos supuestos para recepción y traslado. Se usa la hora de Santiago. No se estima una hora límite con `plazo_aviso_horas: null`.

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

Abre `demo/bodega/output/Despacho.html` con doble clic, incluso sin internet. Integra una instantánea de ambos JSON. Vuelve a generarla si cambian los datos. La prueba de navegador también la regenera, recorre escritorio de 1440 × 900, móvil de 390 × 844 y copia autónoma de 360 × 800. Guarda capturas en `output/` y prueba las respuestas HTTP simuladas. Los archivos generados quedan fuera de Git.

Para la demostración usa el recorrido local. La conexión al servidor de Carlos todavía requiere acordar su URL y el formato de las respuestas. La prueba HTTP se ejecuta sin acceder a canales externos.
