# ¿En qué momento se podía evitar la espera?

19 de diciembre de 2026 · Equipo Dinamita · Investigación exploratoria V8

[Abrir la matriz local](../problemas.html) · [Revisar Gemines 2026](../../../../docs/evidencia/gemines-2026.md) · [Revisar el caso de la mentoría](../../../../docs/evidencia/cristobal-02-despacho.md)

**Decisión abierta.** Empezaría por reconstruir una sola partida que se detuvo porque faltaba una pieza. Pediría a planta, bodega y terreno que reconstruyan esa entrega por separado. Saber dónde se rompió el flujo permite elegir entre tres problemas que se ven iguales desde la cuadrilla.

| Pregunta en orden de investigación | Rastro para comprobarlo | Qué cambiaría la decisión |
| --- | --- | --- |
| ¿Se podía corregir la carga? | Acuerdo aceptado, lista mínima por frente, lista preliminar de planta y hora de cierre. | Si la lista aparece al salir, sacar de carrera la prevención en planta para ese cliente. Si llega antes, comparar una regla de faltantes con una solicitud de cambio confirmada. |
| ¿El juego entró completo y luego se desarmó? | Recepción, último traslado, custodio y verificación física en el frente. | Si la pieza se movió dentro de la obra, investigar asignación y búsqueda. Si una zona fija y etiquetas bastan, probarlas primero. |
| ¿El proveedor dio por cerrado un problema que la obra aún tenía? | Reclamo, promesa de reposición, nueva guía, aceptación técnica y momento en que se pudo instalar. | Si casi todo el tiempo se fue en fabricación sin alternativa, coordinar mejor tendrá poco efecto. Si hubo días sin responsable o versiones contradictorias, probar el seguimiento hasta aceptación. |

La [CChC documentó en 2021](https://catalogo.extension.cchc.cl/documentos/documentos/45466-2.pdf#page=18) dos mecanismos distintos en moldajes, la entrega incompleta y el desarme durante el trabajo (pp. 32–35). Esa distinción es el motivo para estudiar los tres caminos juntos. La segunda conversación con Cristóbal respalda que un parcial puede ser problemático. La prioridad de investigación es una propuesta del equipo.

## Por qué revisamos la hipótesis de despacho

Según Gemines 2026, entre 43 mandantes, el 67% mencionó coordinación con el avance, el 65% las ventanas horarias y el 30% las discrepancias de producto o cantidad (p. 23, respuesta múltiple). El 84% informó problemas por desconocer el estado de un envío, con 70% ocasional y 14% frecuente (p. 24). La encuesta no cuenta viajes ni atribuye horas perdidas a piezas equivocadas. Tampoco identifica cuántas empresas ya resuelven el problema mediante su software actual.

| Función que conviene exigir en una demostración | Referencia pública | Prueba que falta |
| --- | --- | --- |
| Capturar una nueva promesa y dividir entregas | [SourceDay](https://sourceday.com/supplier-portal/) y [condiciones para dividir líneas](https://support.sourceday.com/hc/en-us/articles/4418820872084-Propose-split-lines-in-the-dashboard) | Entregar dos mensajes, uno propone un cambio y el otro lo rechaza. Ver si mantiene el último acuerdo válido. |
| Preparar la carga según el montaje | [StruSoft IMPACT](https://strusoft.com/software/impact-precast/precast-production-planning/transport-planning/) y [Tekla PowerFab](https://help.trimble.com/doc/tekla-powerfab/2026i/pdc_manage_loads) | Cambiar el frente cuando planta ya preparó la carga. Pedir el registro de aceptación o rechazo, el saldo y la hora límite. |
| Coordinar una demora de viaje | [Drivin](https://driv.in/software/torre-de-control), [UNICON Chile](https://www.uniconchile.cl/app-si-unicon/) y [project44](https://www.project44.com/ai-agent-orchestration/) | Simular que la nueva hora deja libre una grúa y luego que la señal ya está obsoleta. Comprobar quién puede reasignarla. |
| Asignar piezas y gestionar restricciones | [O3](https://help.o3solution.com/en/articles/15925146-release-notes-26-15), [IMPERA](https://www.impera.cl/) y [Brody](https://www.buildalytic.com/ai-construction-scheduling) | Presentar una tarea declarada lista por un oficio y rechazada por el siguiente. Observar cómo se verifica y resuelve el desacuerdo. |
| Registrar daños, solicitar reemplazo y cerrar | [Field Materials](https://www.fieldmaterials.com/platform/construction-material-tracking-software) y [Matrak](https://matrak.com/quality-tracking/) | Presentar una entrega de reemplazo con una revisión distinta y pedir confirmación del responsable técnico de obra. |

Son capacidades declaradas y documentación pública. V8 añadió 16 referencias de proveedores y un [estudio empírico de seguimiento de kits](https://www.frontiersin.org/journals/built-environment/articles/10.3389/fbuil.2021.713976/full). Ese estudio ilustra un problema de medición en una remodelación de baños, donde la pérdida de un sensor afectó la interpretación de los tiempos. No establece el impacto de un agente en Chile. Las referencias del mismo proveedor no son observaciones independientes. Las pruebas sugeridas siguen pendientes.

## Cómo usar las 20 horas de exploración

| Tiempo propuesto | Actividad | Resultado mínimo |
| --- | --- | --- |
| 0–3 h | Elegir una partida repetitiva y pedir registros anonimizados de las últimas diez entregas consecutivas, incluidas las correctas. | Saber si existen identificadores comunes, horas y responsables. Si no se consiguen registros, declarar la incertidumbre. |
| 3–8 h | Hablar por separado con despacho de planta, bodega, capataz y quien administra el costo. | Una cronología conciliada y al menos un contraejemplo en que el parcial pactado funcionó. |
| 8–12 h | Reconstruir el último instante en que cada actor podía tomar otra decisión. | Casos observables a tiempo, alternativas reales y otras causas simultáneas de bloqueo. |
| 12–16 h | Repetir la decisión con la herramienta vigente, una regla sencilla y una persona que simule el agente. Darles los mismos datos disponibles entonces. | Diferencia de tiempo, errores y trabajo de coordinación adicional. Explicar qué se logra con una regla y qué exige negociar o verificar. |
| 16–20 h | Contrastar los resultados con las dos partes y con quien financiaría el cambio. | Elegir piloto, reformular o descartar. Es válido terminar sin piloto si faltan señales o permisos. |

**Una cuenta para evitar sobreestimar el valor.** Ejemplo ficticio. La pieza faltó de 8 a 10 y la grúa estaba bloqueada hasta las 9. Corregir la pieza a las 8 permite recuperar como máximo una hora del frente. Si la grúa estuvo ocupada hasta las 11, el beneficio sobre el inicio del trabajo fue cero. Registrar aparte el tiempo de búsqueda y el de coordinación. Si varias personas esperaron juntas, distinguir horas de reloj y horas-persona.

**Condición para avanzar.** Buscar repetición, señal disponible antes del límite, responsable capaz de actuar y una mejora observable sobre la herramienta actual y una regla sencilla. Para comparar casos, usar minutos netos recuperables por entrega elegible dentro de cada flujo y consignar efectos adversos. En cobros, medir días de tramitación por expediente. No sumar esas unidades. Diez entregas ayudan a descubrir mecanismos y no bastan para estimar el mercado.

La matriz conserva las otras opciones, incluidos traspasos entre obras, cambios de especificación, crédito y cobro. En “Cómo probarlo” se puede descargar una guía con las respuestas de evaluación. Guardarlas antes de recargar. Los puntajes anteriores de 85 y 75 pertenecen a la selección exploratoria de demos.
