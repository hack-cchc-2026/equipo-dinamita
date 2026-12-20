# Despacho · Cómo se cruza la obra con el abastecimiento

[Base de conocimiento](README.md) · [Ensayo reproducible](../demo/README.md) · [Guion para presentar](pitch-demo.md)

## El trabajo del jefe de bodega

Una partida cambia de fecha. La orden de compra puede seguir abierta, el camión tener hora para la próxima semana y parte del stock estar comprometido para otro piso. El jefe de bodega debe detectar la diferencia, averiguar qué se puede mover y alinear a terreno, proveedor y Compras mientras todavía hay tiempo.

El agente propuesto revisa los planes a diario y cuando cambia una fecha, cantidad, reserva, entrega o recepción. Para cada riesgo devuelve **partida, frente, material, faltante, última hora para actuar, alternativa y responsable**. Si faltan datos, identifica quién puede aclararlos. Una solicitud por WhatsApp también puede iniciar una revisión.

## Datos mínimos para empezar el lunes

| Fuente y responsable | Qué necesitamos | Entrada inicial propuesta |
| --- | --- | --- |
| Programa vigente de terreno u oficina técnica | Obra, revisión, partida, frente, avance, cantidad pendiente y fecha de uso | Planilla o exportación de MS Project. Verificar las filas extraídas de un PDF. |
| Cubicación o lista de materiales de oficina técnica | Relación entre partida, material, especificación, rendimiento, unidad y merma prevista | Planilla validada por terreno. Si falta una relación, preguntar antes de calcular. |
| Bodega | Existencias útiles, ubicación, reservas, fecha del conteo, horarios, espacio y recursos de descarga | Lectura acotada al material y sus compromisos en esa obra. Exportación del ERP o conteo validado. |
| Abastecimiento y Compras | Orden de compra (OC), línea, saldo, proveedor, plazo de aviso, entregas, recepción previa y condiciones económicas | Plan de abastecimiento y órdenes abiertas. Las integraciones con ICONSTRUYE quedan por comprobar con cada cliente. |
| Proveedor y responsables | Últimos compromisos, cambios, contactos autorizados y facultades para aprobar | Hilo reenviado o casilla de obra autorizada. Una factura no acredita disponibilidad física. |

**Piloto propuesto.** Elegir una obra en curso, una familia de materiales y las próximas tres semanas. Ampliar el horizonte para insumos con plazos mayores. Conciliar las existencias y acuerdos actuales, resolver equivalencias de códigos y definir quién aprueba cada excepción. Revisar con bodega el primer listado de riesgos antes de activar contactos externos. Si el stock está desactualizado, pedir verificación y mostrar la cobertura como pendiente.

En una **obra nueva**, generar un borrador de abastecimiento hacia atrás desde cada fecha de uso, con tiempos de traslado, recepción, suministro y aprobación. Lo validan terreno, bodega y Compras. En una **obra atrasada**, partir del avance real y el trabajo pendiente. Priorizar lo que aún se puede recuperar y reprogramar también las entregas que llegarán demasiado temprano.

## Qué cuenta para cubrir la partida

1. **Necesidad restante.** Usar la cantidad pendiente y su cubicación. Por ejemplo, 80 m² a 2 m² por caja requieren 40 cajas antes de la merma prevista. Aplicar la merma aprobada una sola vez y redondear al envase de compra.
2. **Stock aplicable.** Descontar lo dañado o bloqueado si aún figura en el conteo físico. Restar las reservas de otros frentes. Incluir las propias una sola vez. Si dos partidas compiten por el mismo saldo, solicitar una prioridad y evitar prometerlo dos veces.
3. **Entradas a tiempo.** Contar solo saldos compatibles con compromiso vigente, recepción viable y tiempo para quedar disponibles en el frente. Una oferta, una OC y una guía en tránsito son evidencias distintas. Si hay dos versiones en conflicto, confirmar la vigente.
4. **Faltante.** Restar stock aplicable y entradas a tiempo a la necesidad restante. Un saldo positivo indica cuántas unidades faltan. Si el stock es bajo pero la cobertura alcanza, omitir la solicitud de compra.
5. **Límite.** Desde la última ventana viable de recepción, descontar el plazo real de aviso y las aprobaciones que correspondan. Usar el calendario acordado con el proveedor. Si el límite venció, escalar de inmediato con alternativas.

Solo la recepción física conforme incrementa las existencias. Al registrar una recepción hay que reducir el saldo pendiente de la misma línea. Una reserva protege material para un uso y la salida se registra al entregarlo.

## Casos de uso y atribuciones

| Señal | Trabajo del agente | Decisión o comprobante |
| --- | --- | --- |
| **Se adelanta la partida** | Recalcular, verificar capacidad y consultar en paralelo un adelanto o un despacho parcial. | Bodega aprueba el cambio dentro de sus atribuciones. Proveedor reconfirma y terreno recibe el nuevo acuerdo. |
| **Se atrasa o se revierte** | Revisar entregas prematuras, costo de ocupar espacio y vigencia de gestiones abiertas. | Retirar propuestas obsoletas. Renegociar con las partes cualquier compromiso ya aceptado. |
| **Habrá un faltante** | Revisar saldo libre, órdenes abiertas, adelanto o división, traspaso compatible y, como último recurso, preparar una solicitud de reposición. | Compras decide sobre gasto, recargo o nueva OC. Terreno valida sustituciones con el responsable técnico. |
| **Viene un camión** | Confirmar carga, horario, acceso, guía, espacio, descarga, equipo y receptor. Avisar cambios a transporte y bodega. | Bodega confirma la ventana y luego la cantidad y condición recibidas. Un turno reservado no incrementa stock. |
| **Alguien retira material** | Interpretar texto o audio, confirmar frente y cantidad, verificar reservas y preparar el vale y la hora de retiro. | Bodega autoriza. Quien entrega confirma la salida efectiva y el destinatario. |
| **Falta respuesta o llega un parcial** | Mantener el último acuerdo, mostrar el saldo y la hora de escalamiento. Consultar si el mínimo permite empezar. | Terreno decide si puede ejecutar. Bodega y Compras reciben la alerta antes del límite. |
| **Hay daño o rechazo** | Vincular foto, guía, lote y OC. Separar el material observado y coordinar reposición o traslado. | Bodega verifica lo utilizable. Compras mantiene el reclamo comercial hasta resolverlo. |
| **Termina la obra** | Conciliar remanentes y pedidos abiertos. Proponer devolución, transferencia o resguardo de material útil. | Validar propiedad, especificación y costo de traslado. El responsable aprueba y registra el destino. |

El piloto se centra en adelantar una partida, resolver un parcial y escalar el silencio. Los otros flujos describen extensiones que el equipo puede validar después.

## Segundo caso para validar en terreno · Cerámica dañada

El viernes se necesitan 40 cajas. De las 40 recibidas el miércoles, bodega verifica 32 útiles y aparta 8 dañadas. Si no hay saldo libre, faltan 8. Si se dañaron las 40, faltan 40 en las mismas condiciones. El agente usa el conteo que confirma bodega.

En paralelo pide reposición compatible en modelo, tono y calibre, verifica posibles traspasos y pregunta a terreno si puede empezar con una cantidad menor. Si el proveedor ofrece el viernes al mediodía y el último turno viable era el jueves, la respuesta llega tarde para esa partida. Escalar con cantidad, costo conocido, responsables y plazo, sin comprar de nuevo por defecto.

Bodega cierra la disponibilidad al verificar el reemplazo. Compras sigue el reclamo por separado. La pérdida efectiva, la merma contemplada en la cubicación y el excedente reutilizable se registran por separado para evitar duplicar pérdidas o reposiciones.
