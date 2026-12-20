# Despacho | Guía de pitch para Alberto y Alonso

Equipo Dinamita · Hack CChC 2026 · Track 3, agentes para la cadena de valor · Corte del 19 de diciembre de 2026

## Para Alberto

Este archivo sirve por sí solo. Puedes adjuntarlo a una sesión de Codex y usar el encargo siguiente. Con acceso al repositorio, abre la rama [dev](https://github.com/hack-cchc-2026/equipo-dinamita/tree/dev). La referencia para este ensayo es [b3497df](https://github.com/hack-cchc-2026/equipo-dinamita/commit/b3497dfbc47718bd71fba39da05f0920af69a763). Si ya hay una versión más reciente, comprueba con Carlos y Clau qué se puede enseñar en vivo.

### Encargo para pegar en Codex

```text
Soy Alberto, de Equipo Dinamita. Alonso y yo preparamos el pitch, la demo y la presentación de Despacho en el Track 3 de Hack CChC 2026. Carlos y Clau llevan la parte técnica. Usa este archivo como contexto y mantén la decisión de producto.

Ayúdanos a preparar una presentación en español de Chile para un jurado de construcción y tecnología. El caso comienza con un cambio de fecha en terreno que descalza la entrega del proveedor. El protagonista es el jefe de bodega. No hace falta una solicitud de un subcontratista para empezar.

Entrega una propuesta de tres láminas con título, texto en pantalla, indicación visual y notas del presentador. Prepara también el guion a dos voces, un recorrido de la demo con una respuesta parcial, un plan de respaldo sin conexión y una ronda de preguntas difíciles. Usa cinco minutos como referencia para la final y conserva la versión corta de 90 segundos. Si te doy otro tiempo oficial, ajusta el guion.

Si tienes el repositorio, revisa README.md, docs/despacho.md, docs/pitch-demo.md y demo/README.md de dev. Ejecuta node demo/ensayo.mjs si está disponible. Si no tienes acceso, sigue con las cifras y los mensajes de este archivo. Indica qué parte pudiste verificar.

Distingue resultados ejecutables, mensajes ficticios e integraciones previstas. No inventes ahorros, clientes, precios, respuestas de proveedores ni funciones en producción. Presenta el 67% con su base y fuente. Mantén la diferencia entre una oferta, la autorización de bodega, el acuerdo del proveedor y el ingreso físico. Si algo cambió en el producto, marca la diferencia antes de rehacer el guion.
```

### Reparto sugerido

- **Alonso** abre con el problema, da la cifra, presenta al usuario y cierra con el piloto.
- **Alberto** muestra el cambio de fecha, explica el cálculo, representa las respuestas y prueba el parcial.
- **Carlos y Clau** confirman antes de presentar qué partes están operativas y qué se simula.

Las nueve secciones siguientes corresponden a las nueve páginas de la guía. Si tienen poco tiempo, ensayen primero las secciones 2, 3 y 7.


## 1. Despacho

La obra adelanta una partida. ¿Cómo se entera bodega de que los materiales llegarán tarde, mientras todavía se puede mover el despacho?

### El problema de la constructora

El programa de obra cambia con el avance real. Las órdenes y las fechas de entrega pueden seguir el calendario anterior. El jefe de bodega tiene que revisar partida por partida qué materiales faltarán o llegarán demasiado pronto. Detectarlo tarde puede frenar la obra o encarecer el flete.

**Programa de obra · ¿Qué se va a ejecutar y cuándo?** Terreno actualiza fechas, frentes y cantidades de trabajo. La lista de materiales de cada partida permite calcular cuánto se necesita.

**Plan de abastecimiento · ¿Qué habrá disponible para esa fecha?** Bodega registra existencias, reservas, pedidos y entregas confirmadas. Cada proveedor exige un plazo para pedir o mover una entrega.

### La propuesta en una frase

**Despacho cruza el programa de obra con el plan de abastecimiento, anticipa qué va a faltar y gestiona con el proveedor una alternativa que bodega puede aprobar a tiempo.**

**Cruzar los planes.** El agente vincularía cada partida con sus materiales, cantidades y fechas de uso. Si falta esa relación, le pediría a terreno que la aclare.

**Priorizar riesgos.** Descontaría las reservas de otros frentes y sumaría las entregas confirmadas a tiempo. El plazo de aviso del proveedor determina la urgencia.

**Coordinar el cambio.** Consultaría al proveedor y verificaría la capacidad de bodega en paralelo. Tras la aprobación y la confirmación, avisaría a terreno y seguiría la entrega.

### QUÉ PODEMOS MOSTRAR HOY · 19 DIC 2026

> El cálculo del faltante y del plazo se puede ejecutar con datos ficticios. Las conversaciones, la aprobación y el aviso a terreno se representan en el ensayo. Carlos y Clau confirmarán qué pasos mostrar en vivo cuando los hayan probado.

## 2. La obra se adelanta. ¿Y los materiales?

Martes 12 de enero, 09:00. Camila cambia una fecha en el programa. El pedido de la constructora sigue agendado para el lunes 18.

**Programa de obra · Tabiques del piso 4** El trabajo pasa del martes 19 al viernes 15 a las 08:00. Se necesitan 120 planchas de yeso-cartón. Camila aún no ha pedido nada por chat.

**Plan de bodega · Compra aprobada, entrega pendiente** La orden OC-421 cubre 140 planchas. De las 80 recibidas, 20 se reservaron para el piso 3. El proveedor debe entregar otras 60 el lunes 18.

### Qué alcanza para el piso 4

| Inicio de la partida | Libres | Llegan a tiempo | Total útil | Faltan |
| --- | ---: | ---: | ---: | ---: |
| Antes, martes 19 | 60 | 60 | 120 | 0 |
| Ahora, viernes 15 | 60 | 0 | 60 | 60 |
| Viernes si se adelantan las 60 | 60 | 60 | 120 | 0 |

### La última hora para actuar

- **Martes 12, 09:00.** Se adelanta la partida. Quedan seis horas para actuar.
- **Martes 12, 15:00.** Vence el plazo de aviso de 48 horas corridas que pide el proveedor.
- **Jueves 14, 15:00.** Último turno viable de descarga.
- **Viernes 15, 08:00.** Se necesitan 120 planchas para iniciar el montaje.

El lunes 18 queda después del viernes 15. La compra ya existe. La decisión consiste en mover el despacho pendiente, sin duplicar el pedido.

### PROPUESTA AL JEFE DE BODEGA · MENSAJE SIMULADO

> “Luis, para el viernes faltan 60 planchas en el piso 4. Andrea puede adelantar la entrega del lunes al jueves a las 15:00 sin recargo. Hay espacio para recibirlas. Necesitamos responder hoy antes de las 15:00. ¿Apruebas el cambio?”

### Tres momentos distintos

**Luis aprueba.** Autoriza pedir el cambio. La entrega del lunes sigue vigente hasta que el proveedor lo confirme.

**Andrea confirma.** Las 60 pasan del lunes al jueves. El piso 4 queda cubierto en el plan y Camila recibe el nuevo compromiso. Siguen existiendo 80 planchas físicas.

**Bodega recibe.** Solo las unidades verificadas en buen estado entran al inventario. Se descuenta la misma cantidad del saldo pendiente de la orden.

Escenario ficticio de enero de 2027. Constructora Cumbre de Alerces, Macul. Cifras de `demo/obra.json`.

## 3. Un guion para dos voces

Alonso cuenta lo que le pasa a la obra. Alberto muestra qué cambia en el plan. Los tiempos y el reparto son sugerencias para ensayar.

### 0:00 - 0:14 · Alonso

> “Ya compramos las planchas para el piso cuatro. Hoy adelantaron la instalación al viernes. El camión sigue agendado para el lunes siguiente. ¿Quién se da cuenta a tiempo?”

**En pantalla** · Cambio de fecha del piso 4. Dejar visible el lunes del proveedor.

### 0:14 - 0:29 · Alonso

> “Luis, el jefe de bodega, tiene que revisar lo que queda, descontar las reservas y llamar al proveedor. En una encuesta de la CChC, el 67% de 43 mandantes mencionó este desafío de coordinación.”

**En pantalla** · Una cifra, su base y la fuente. Ver página 5.

### 0:29 - 0:46 · Alberto

> “Probemos Despacho con una obra ficticia. Cruzamos el programa con el plan de abastecimiento. Necesitamos 120 planchas. Hay 80, pero 20 son para otro piso. Nos quedan 60 libres y nos faltan 60.”

**En pantalla** · Comparar las dos primeras filas de la página 2.

### 0:46 - 1:00 · Alberto

> “Bodega puede recibir hasta el jueves a las tres. El proveedor exige 48 horas de aviso. Son las nueve del martes. Tenemos seis horas para decidir.”

**En pantalla** · Señalar el plazo del martes antes de mostrar el chat.

### 1:00 - 1:17 · Alberto

> “Ahora simulamos la coordinación. El agente consultaría al proveedor y revisaría la descarga. Andrea ofrece el jueves sin recargo. Luis aprueba y Andrea confirma. Recién ahí cambia el compromiso de entrega.”

**En pantalla** · Representar la oferta, el OK y la confirmación de la página 7.

### 1:17 - 1:30 · Alonso

> “Si Andrea solo puede adelantar 40, todavía faltan 20. Luis lo sabe el martes y puede resolverlo antes de que el viernes se detenga el trabajo.”

**En pantalla** · Mostrar el saldo de 20 y cerrar con la decisión pendiente.

### SI SOLO HAY 25 SEGUNDOS · ALONSO

> “La obra adelantó los tabiques al viernes y el camión sigue agendado para el lunes. Despacho cruza el programa con el plan de bodega. En este ejemplo descubre que faltan 60 planchas y quedan seis horas para actuar. La propuesta es conseguir una alternativa con el proveedor y dejársela lista a bodega para aprobar.”

## 4. Tres láminas y un cambio de fecha

Una forma de preparar la final en cinco minutos. Reserven el tramo central para comprobar el caso y dejen unos tres minutos para preguntas si el formato lo permite.

### 0:00 - 0:40 · LÁMINA 1 · ALONSO

**Una compra aprobada puede llegar tarde**

**Mostrar** · Una línea del programa que cambió y una del proveedor que sigue igual. Al pie, el 67% de 43 mandantes y la fuente.

> “El problema lo vive Luis. Para saber si puede abastecer el viernes tiene que juntar información de terreno, bodega y una empresa externa. Si se entera el jueves, perdió la opción de mover el camión.”

### 0:40 - 1:20 · LÁMINA 2 · ALONSO ENTREGA A ALBERTO

**¿Cuánto falta y hasta cuándo podemos actuar?**

**Mostrar** · El cruce de los dos planes de la página 1 y una sola salida. “Piso 4 · Faltan 60 · Decidir hoy antes de las 15:00”.

> “El programa dice cuándo se trabaja. La cubicación dice cuánto material consume la tarea. Bodega y el proveedor dicen cuándo estará disponible. Alberto, muéstranos qué pasa si solo cambia la fecha.”

### 1:20 - 3:50 · DEMO · ALBERTO

**Cambiar la fecha, comprobar el faltante y probar un parcial**

**Mostrar** · Ejecutar el ensayo local. Comparar las filas “Antes” y “Partida adelantada”. Representar la conversación de la página 7. Volver al cálculo con 40 confirmadas.

> “Este cálculo sí corre. Para mostrar cómo se tomaría la decisión, vamos a representar las respuestas. Si el proveedor ofrece una cantidad distinta, Luis necesita revisar la nueva propuesta. ¿Qué pasa con las otras 20?”

### 3:50 - 5:00 · LÁMINA 3 · ALONSO

**Una obra, una familia de materiales y un resultado medible**

**Mostrar** · La decisión antes del corte, quién la aprueba y cómo medir el tiempo de gestión. Mantener el caso del piso 4 visible hasta el cierre.

> “Queremos probarlo en una obra en curso. Compararemos cuánto tarda hoy bodega en conseguir un compromiso y cuántos casos resuelve antes del límite. ¿Podemos revisar con ustedes tres entregas recientes?”

**Referencia de ensayo.** La guía de recomendaciones de la organización orienta sobre la duración de la final. Ajusten estos bloques al turno anunciado. Para una intervención corta, usen la página 3.

## 5. Cómo defender el problema

Si solo muestran una cifra, usen el 67%. La encuesta respalda la dificultad de coordinación. El beneficio económico se tendrá que medir en obra.

**67% de 43 mandantes** mencionó la coordinación de los despachos con el avance de la obra entre sus principales desafíos logísticos. El 65% mencionó el cumplimiento de horarios. Gemines y CChC, Informe de resultados 2026, p. 23, respuesta múltiple.

La muestra tiene mayoría de empresas grandes. El porcentaje se refiere a mandantes encuestados. No permite concluir que el 67% de los camiones llegó tarde ni calcular el ahorro en una pyme.

### Qué aportó cada conversación

**Leonardo Caamaño · Dos planes**

Cada proveedor necesita un aviso distinto. Comparar fechas de uso y abastecimiento permite priorizar la decisión más urgente para bodega.

**Cristóbal · Orden y compromiso**

La orden puede cubrir toda la compra y el proveedor despachar por partes. Importa la última cantidad acordada para esa fecha.

**Alfredo · Ambas direcciones**

La obra también se atrasa. Si el proveedor mantiene su fecha, conviene revisar el espacio y acordar otra ventana antes de enviar el camión.

### Cómo pasar de una hipótesis a un piloto

**Cliente y usuario.** La constructora sería el cliente. El jefe de bodega opera y revisa las decisiones. Validar con el administrador de obra o Abastecimiento quién autoriza el piloto y paga por él.

**Prueba con una obra.** Reconstruir una entrega normal, una adelantada y una fallida. Medir minutos activos de bodega, decisiones antes del corte y falsas alertas frente al proceso habitual.

**Valor por comprobar.** Una hipótesis comercial es cobrar por obra activa. Para fundamentarla, estimar con el cliente el valor de las horas recuperadas y de los fletes extraordinarios evitables. Descontar el costo del servicio y evitar contar dos veces el mismo incidente.

Fuentes del equipo · Gemines y CChC, Informe de resultados 2026, pp. 8-11 y 23-24. Mentoría con Leonardo del 19 de diciembre, segunda sesión con Cristóbal y conversación con Alfredo. Las propuestas de piloto son del equipo.

## 6. Qué trabajo haría el agente

La coordinación cruza dos empresas. Terreno cambia una necesidad, bodega valida la recepción y el proveedor decide si puede cambiar el despacho.

### Las cinco preguntas de las bases

**¿Quién responde?**

El jefe de bodega supervisa la disponibilidad. Terreno decide si alcanza para iniciar el trabajo. Compras tiene la última palabra ante recargos o una nueva orden.

**¿Cuándo actúa?**

Al cambiar una partida, una reserva, una entrega o una recepción, y en una revisión diaria. El subcontratista puede avisar o retirar material. El cruce se inicia aunque nadie escriba.

**¿Qué hace solo?**

El diseño contempla calcular faltantes, consultar disponibilidad, pedir respuestas y preparar alternativas. Bodega autoriza un cambio de turno y el proveedor confirma el acuerdo.

**¿Cómo se corrige?**

Luis podría corregir, rechazar o detener la gestión. Si cambian cantidad, precio o fecha, se pide otra aprobación. Se conserva quién decidió, con qué datos y en qué momento.

**¿Qué se conecta?**

Programa vigente, consumo por partida, stock útil, reservas, órdenes abiertas, plazos y contactos autorizados. Empezar con planillas y una casilla de obra acotada. Validar la integración con el ERP.

### Qué es propio y qué hay que integrar

**Ejecutable hoy.** El equipo preparó datos ficticios, eventos y un cálculo en JavaScript. Node.js ejecuta siete comparaciones de referencia. Las cantidades y el plazo se pueden revisar en el código.

**Diseño en desarrollo.** El agente interpretaría mensajes y consultaría herramientas. Twilio es el canal previsto. Las llamadas, la interacción por WhatsApp y la escritura en un ERP requieren pruebas.

### SI PREGUNTAN POR QUÉ USAR IA

> “La resta de planchas la hace el código. Lo difícil es entender que «el jueves solo te mando 40» cambia el acuerdo, averiguar si sirve y pedir la decisión correcta. Esa es la coordinación que queremos delegar.”

## 7. ¿Y si solo llegan 40?

Pueden leer los mensajes por turnos. Alonso representa a Luis, jefe de bodega. Alberto interpreta a Andrea, la proveedora, y lee los mensajes del agente.

### Ruta a

**AGENTE A ANDREA · CONSULTA**

> ¿Puedes adelantar las 60 planchas pendientes de la OC-421 al jueves 14 a las 15:00? Necesitamos confirmar cantidad y costo.

**ANDREA · OFERTA**

> Puedo adelantar las 60 al jueves 14 a las 15:00, sin recargo. Necesito el OK hoy antes de las 15:00.

**AGENTE A LUIS · DECISIÓN**

> Luis, hay espacio para descargar. Andrea ofrece las 60 para el jueves sin recargo. Con eso cubrimos el piso 4. ¿Apruebas el cambio?

**LUIS · APROBACIÓN INTERNA**

> Apruebo adelantar las 60 al jueves a las 15:00 sin recargo.

**AGENTE A ANDREA · SOLICITUD DE CONFIRMACIÓN**

> Aprobado. ¿Confirmas que las 60 del lunes pasan al jueves a las 15:00?

**ANDREA · COMPROMISO**

> Confirmado. Las 60 de la OC-421 pasan del lunes al jueves 14 a las 15:00.

**Aviso a Camila.** “El proveedor confirmó el jueves. El plan cubre las 120 del viernes. Bodega verificará la recepción”. La fecha cambia y el stock físico sigue en 80.

### Ruta b

> Andrea responde en lugar de confirmar las 60. “Solo puedo adelantar 40 al jueves. Las otras 20 quedan para el lunes”.

El OK para 60 ya no basta. Pedir una nueva aprobación y confirmación. Si ambas llegan, el viernes habrá **60 libres + 40 comprometidas = 100 de 120**. Siguen faltando **20**. Preguntar a terreno si puede empezar y buscar un traslado autorizado.

**Si hay silencio**, el ensayo propone escalar a las 14:30. Se conserva la fecha del lunes. Si Camila revierte el cambio antes de un acuerdo, recalcular y retirar la solicitud pendiente.

## 8. Cómo defender la propuesta

Empiecen con la decisión de bodega. Si el jurado pide más detalle, vuelvan al ejemplo del piso 4 o expliquen qué falta validar en terreno.

### ¿Por qué corresponde al Track 3 si el problema empieza en bodega?

La fecha cambia dentro de la obra, pero la decisión exige un nuevo compromiso de otra empresa. El proveedor debe confirmar cantidad, fecha y condiciones. Bodega y terreno necesitan conocer la misma versión del acuerdo.

### ¿En qué se diferencia de un ERP o una planilla con alertas?

El ERP puede registrar órdenes, stock y recepciones. Queremos comprobar cuánto trabajo queda entre detectar el desfase y conseguir una entrega viable. Compararemos el proceso real de la constructora con el caso asistido.

### ¿Tienen que leer todo el inventario y el correo del bodeguero?

Partiríamos con lectura de los materiales del piloto, sus reservas y órdenes pendientes. Una casilla de obra o un hilo autorizado aporta los compromisos. Si el saldo está desactualizado, pedimos verificación antes de darlo por disponible.

### ¿Qué harían si el programa solo dice “instalar tabiques”?

Pedir la lista de materiales o cubicación de esa partida, validada por terreno. Sin la relación entre trabajo y cantidad, el caso queda pendiente. Una fecha por sí sola no permite deducir 120 planchas.

### ¿Qué pasa si falla el proveedor o se rompe material en tránsito?

Bodega verifica lo utilizable. Si de 40 cajas llegan 8 dañadas y no hay saldo libre, faltan 8. Se solicita reposición compatible y se revisa un traslado en paralelo. Compras decide cualquier gasto y mantiene el reclamo por separado.

### ¿Cómo empezarían el lunes en una obra que ya va atrasada?

Partiríamos del avance real, el stock revisado y las órdenes abiertas de una familia de materiales. Revisaríamos con el bodeguero qué puede resolverse aún y qué conviene postergar para evitar saturar la bodega.

### ¿Quién pagaría y cuánto se ahorraría?

La constructora es el cliente propuesto. Validaríamos con Administración o Abastecimiento un cobro por obra activa. Para estimar el retorno necesitamos minutos de gestión y costos comprobables de esperas o fletes evitados.

### ¿Qué construyeron y qué queda pendiente?

El ensayo ejecuta siete proyecciones con datos del equipo. Las conversaciones muestran el flujo diseñado. Antes de afirmar que el agente opera de punta a punta, probaremos el canal, la aprobación, la confirmación y el registro del resultado.

## 9. Qué tiene que poder ver el jurado

La preselección evalúa el avance del equipo. En la final, la demostración funcional tiene el mayor peso. Preparen una prueba visible para cada afirmación.

### Rúbrica

| Peso | Preselección | Final | Evidencia que conviene mostrar |
| --- | --- | --- | --- |
| 30% | Avance construido | Demostración funcional | Ejecutar el cálculo y distinguir qué se construyó durante el encuentro. |
| 25% | Pertinencia frente al desafío | Pertinencia y potencial de impacto | Mostrar una decisión entre constructora y proveedor. |
| 25% | Calidad y adecuación de las decisiones técnicas | El mismo criterio técnico | Explicar qué calcula el código, qué interpreta el agente y quién aprueba. |
| 20% | Valor de uso y experiencia | Claridad del pitch y del uso previsto | Identificar usuario, responsable y condiciones de un piloto. |

### Ensayo sin depender del canal

Desde la raíz de `dev`, con Node.js 20 o posterior, sin cuentas externas ni instalación de paquetes.

```sh
node demo/ensayo.mjs
```

Alberto ejecuta el comando desde la raíz del repositorio. El ensayo recorre casos predefinidos. Señalar las filas de adelanto, confirmación completa y parcial. Si falla el equipo, usar las páginas 2 y 7 como simulación explicada.

- [ ] Alonso explica la cifra y cierra con una propuesta de piloto.
- [ ] Alberto demuestra el faltante de 60, el plazo de seis horas y la alternativa parcial.
- [ ] Carlos y Clau confirman qué funciona, qué servicios se usaron y qué pasos se representan.
- [ ] Los cuatro ensayan el respaldo sin conexión y ocultan teléfonos, claves y notificaciones personales.

**Fuentes de la pauta** · Bases Hack CChC 2026, versión 4 del 17 de diciembre, pp. 9-10 y 16-17. Lanzamiento del encuentro, lámina 11. Recomendaciones para la demo, equipo organizador. Los tiempos y la distribución de voces de esta guía son sugerencias.

## Para verificar el caso en la rama dev

- [Repositorio de trabajo](https://github.com/hack-cchc-2026/equipo-dinamita/tree/dev)
- [Guion de ensayo](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/docs/pitch-demo.md) y [reglas de producto](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/docs/despacho.md)
- [Estado inicial de Parque Alerce](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/demo/obra.json) y [eventos](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/demo/eventos.json)
- [Resultados esperados](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/demo/README.md) y [cálculo ejecutable](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/demo/ensayo.mjs)
- [Base de conocimiento](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/docs/README.md) y [ficha de Gemines 2026](https://github.com/hack-cchc-2026/equipo-dinamita/blob/dev/docs/evidencia/gemines-2026.md)

### Comprobación sin el repositorio

La obra es ALC-01, Edificio Parque Alerce, constructora ficticia Cumbre de Alerces SpA en Macul. La partida TAB-04 consume 120 planchas YC-10. Las 20 reservadas corresponden a TAB-03. El despacho D-421 corresponde al saldo de la OC-421. La revisión 2 adelanta la partida y la 3 revierte el adelanto antes del nuevo acuerdo.

| Caso independiente | Libres | Confirmadas a tiempo | Faltan |
| --- | ---: | ---: | ---: |
| Inicio original del martes 19 | 60 | 60 | 0 |
| Adelanto al viernes 15 | 60 | 0 | 60 |
| Luis aprueba y Andrea aún no confirma | 60 | 0 | 60 |
| Andrea confirma el adelanto completo | 60 | 60 | 0 |
| Se aprueba y se confirma el parcial | 60 | 40 | 20 |
| Andrea guarda silencio | 60 | 0 | 60 |
| Terreno revierte antes de cerrar el cambio | 60 | 60 | 0 |

Estas filas comparan proyecciones independientes. Ninguna demuestra por sí sola que se haya enviado un mensaje, interpretado una respuesta o ejecutado una compra.
