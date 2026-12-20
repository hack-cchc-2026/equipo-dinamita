# Guion de 90 segundos · Alonso y Alberto

[Problema y casos de uso](despacho.md) · [Guía de pitch](despacho-propuesta-y-demo.pdf) · [Para el Codex de Alberto](despacho-guia-pitch.md) · [Ficha para mentores](despacho-ficha-mentores.pdf) · [Datos y pruebas](../demo/README.md)

## Apertura

> En la constructora ya compraron las planchas para el piso 4. Hoy adelantaron el trabajo al viernes, pero el proveedor sigue agendado para el lunes. ¿Quién se da cuenta antes de que sea demasiado tarde para mover el camión?

Despacho compara el programa de obra con el plan de abastecimiento. Cuando una partida queda en riesgo, busca una alternativa con el proveedor, pide la decisión a bodega y mantiene a terreno al tanto.

## Ensayo

| Tiempo | Qué mostrar | Qué debe quedar claro |
| --- | --- | --- |
| 0–15 s | Camila adelanta los tabiques del martes 19 al viernes 15 a las 08:00. | Solo cambió el programa. Nadie hizo un pedido por WhatsApp. |
| 15–30 s | De 80 planchas, 20 están reservadas y 60 quedan libres. Las otras 60 llegarían el lunes 18. | Se necesitan 120. Si el camión sigue agendado para el lunes, faltan 60 para el viernes. |
| 30–45 s | Bodega puede recibir el jueves a las 15:00. El proveedor pide 48 horas de aviso. Hoy es martes a las 09:00. | Quedan seis horas para acordar el cambio. |
| 45–65 s | Andrea ofrece adelantar las 60 sin recargo. Luis aprueba. | El agente consulta capacidad y proveedor, presenta cantidad, costo y plazo. La aprobación aún requiere confirmación de Andrea. |
| 65–80 s | Andrea confirma. La entrega pasa del lunes al jueves y Camila recibe el nuevo compromiso. | El faltante previsto baja a cero. El stock físico sigue en 80 hasta la recepción. |
| 80–90 s | Alterar la respuesta del proveedor o mostrar una segunda corrida. | Si solo acuerdan 40 para el jueves, quedan 20 pendientes para el lunes y la alerta sigue abierta. |

**Pregunta de cierre.** ¿Cuánto tiempo tarda hoy el jefe de bodega en descubrir este cambio, llamar a las partes y conseguir un compromiso que permita seguir trabajando?

## Antes de presentar

- Acordar quién narra y quién opera el cambio de fecha. Ensayar una oferta parcial y un proveedor que guarda silencio. Reiniciar los datos antes de cada corrida.
- Para sustentar el dolor, usar la [lectura de Gemines](README.md). El 67% corresponde a mandantes que mencionan la dificultad. No es una tasa de despachos fallidos.
- Separar lo observado, lo simulado y lo implementado. Hoy se pueden mostrar el cálculo local y los eventos de ejemplo. Presentar conversaciones como reales solo cuando se hayan ejecutado y probado.
- Conservar una grabación de respaldo al integrar los canales y ocultar números y notificaciones personales. Si el canal falla, usar los eventos locales y contar qué parte se está simulando.
- Contrastar el valor con el proceso habitual de la obra. Las horas ahorradas y el costo evitado quedan por medir.
