# Despacho parcial · ¿Con estas diez piezas podemos empezar mañana?

> Antecedente de la decisión. El [alcance vigente](../despacho.md) y el [guion de planchas](../pitch-demo.md) reemplazan esta primera demo.

**19 de diciembre de 2026 · Hipótesis para el hackathon.** Usuario principal propuesto: jefe de bodega. Terreno confirma qué trabajo puede ejecutar. Quien tenga atribuciones de compra decide si acepta un cambio de condiciones.

[Abrir la demo](https://mapa-dinamita-cchc.vercel.app/#propuesta/despacho) · [Comparación de competencia](competencia-despacho.md)

## Qué aportó la segunda conversación

Síntesis del equipo. Los tiempos aproximados corresponden a una entrevista privada de 30 minutos y 5 segundos.

- 01:15 y 08:34 · La compra puede cerrarse con anticipación. La obra y el proveedor ajustan la entrega según el avance. La cantidad total de la orden por sí sola no indica cuánto debe llegar hoy.
- 10:01 a 12:55 · Bodega se ocupa del suministro. Terreno planifica el trabajo y conoce sus requisitos. La información de bodega suele estar más documentada.
- 20:25 a 21:26 · El equipo plantea una entrega de 10 sobre 20 o una bodega sin espacio. Cristóbal reconoce el problema. La selección de este caso para la demo es nuestra. Esta segunda entrevista al mismo mentor aporta detalle, sin constituir una segunda opinión independiente.
- 25:45 y 29:35 · El mentor pide definir el producto concreto y comparar las alternativas. La transcripción tiene tiempos y voces aproximados.

## Tres pasos para el prototipo

1. **Reconstruir el acuerdo.** Usar una línea de orden de compra exportada del ERP, recepciones previas y el último correo o mensaje aceptado por ambas partes para esa obra, material, revisión y horario. Si hay dos versiones en conflicto, pedir confirmación. Un aviso unilateral no reemplaza el acuerdo.
2. **Identificar qué se puede hacer.** Consultar al proveedor qué piezas enviará y cuándo completará el saldo. Pedir a bodega que confirme espacio y a terreno que identifique el conjunto mínimo para la partida, el frente y la hora. Para la demo basta un hilo simulado en un canal autorizado.
3. **Entregar una decisión pendiente o un acuerdo confirmado.** Mostrar al jefe de bodega la cantidad acordada, las piezas disponibles, el trabajo afectado, las alternativas y quién debe actuar antes del límite. Solicitar aprobación y confirmar el nuevo turno con las partes. Mantener el saldo pendiente hasta su recepción. Terreno decide si moviliza a la cuadrilla.

## Prueba para el jurado

Datos simulados de la OC-1847 en V7. El ejemplo anterior de 12 paneles se conserva como archivo histórico. La orden total siempre es de 20 paneles, sin recepciones previas. El proveedor ofrece cargar 10. Todavía no ha salido el camión.

| Cambio en los datos | Resultado esperado |
|---|---|
| Se acordaron 10 hoy y 10 el viernes. El frente A requiere las 10 de hoy y está listo. | Mantener la cita y el seguimiento del viernes. Cero faltantes para hoy. |
| Se acordaron 20 hoy. Las 10 ofrecidas completan el frente A. | Proponer aceptar el parcial, sujeto a autorización y recepción viable. Pedir fecha para las otras 10 y registrar quién la aceptó. |
| Se acordaron 20 hoy. Una de las 10 piezas necesarias para el frente A no está en la carga. | Identificar la pieza. Preguntar si se puede sustituir una de las cargadas por la faltante antes de salir. Si no se puede, proponer otro turno y avisar a terreno. |
| Terreno no responde o no está claro qué entrega se acordó. | Mostrar qué falta, asignar responsable y escalar antes del corte. No confirmar montaje ni modificar la orden. |

**Ejemplo de salida para bodega.** “Hoy se acordaron 20. Planta ofrece 10. Para el frente A se necesitan A1 a A10. La carga incluye A1 a A9 y B1. Falta A10. ¿Solicito a planta cambiar B1 por A10 antes de las 15:00 y confirmar la fecha de las otras 10? Pendiente de autorización y respuesta de planta.”

| Se pactaron 10 y las piezas coinciden, pero no hay espacio protegido. | Acordar otro horario con bodega, transporte y planta. Volver a consultar a terreno. |

Si planta rechaza el cambio, el agente mantiene el caso abierto. La aprobación de una solicitud no acredita una carga corregida. La ficha de decisión se puede descargar en la demo.

## Qué puede invalidar la apuesta

[ICONSTRUYE](https://www.iconstruye.com/abastecimiento-y-logistica/gestion-de-compras/) registra recepciones parciales. [Dario de BAU AI](https://bauai.co/agents/dario) vincula faltantes con actividades y prepara solicitudes de fecha para el saldo. [Brody de Buildalytic](https://www.buildalytic.com/procurement-equipment) sigue cambios de cantidad con proveedores y [verifica restricciones con terreno](https://www.buildalytic.com/ai-construction-scheduling). Son capacidades declaradas por los fabricantes.

Pedir una demostración con las mismas diez unidades y cambiar solo una pieza. ¿La herramienta reconoce la restricción antes de la salida, propone corregir la carga y registra la respuesta? Si ya lo hace, o si nadie puede identificar a tiempo el conjunto necesario, replantear la propuesta.

**Piloto.** Reconstruir una entrega parcial programada y una imprevista de la misma obra con bodega y terreno. Comparar minutos hasta la decisión, cambios acordados antes del corte y falsas alarmas. Registrar por separado esperas y fletes adicionales comprobados. El 67% de Gemines describe el desafío general de coordinación y no mide la frecuencia de este caso.
