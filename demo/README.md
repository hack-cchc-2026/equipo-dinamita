# Escenario compartido · Parque Alerce

[Guion de 90 segundos](../docs/pitch-demo.md) · [Trabajo de Clau](../docs/handoff-clau.md) · [Reglas de producto](../docs/despacho.md)

Constructora Cumbre de Alerces SpA, Edificio Parque Alerce, Macul. Todo es ficticio. El reloj comienza el martes 12 de enero de 2027 a las 09:00, hora de Santiago. La hora real del computador no afecta el resultado.

```sh
node demo/ensayo.mjs
```

El comando se ejecuta desde la raíz y vuelve a leer los JSON en cada corrida. Node.js 20 o posterior es suficiente. Es una referencia para contrastar los números. Todavía no interpreta texto, implementa aprobaciones ni envía mensajes.

## Datos que compartimos

- [obra.json](obra.json) aporta el estado inicial. La clave de la obra es `ALC-01`. Cruzar `programa` con `requerimientos` por `partida`, y luego con inventario, reservas y entregas por `sku`. Una misma partida puede necesitar varios materiales.
- [eventos.json](eventos.json) contiene el cambio de programa, el identificador del caso, la secuencia de mensajes y las alternativas. El texto permite representar un personaje y los campos estructurados permiten ensayar sin un modelo. Las alternativas se prueban en corridas independientes.
- [ensayo.mjs](ensayo.mjs) comprueba el faltante de `YC-10` para `TAB-04`, el saldo de la OC y el límite de aviso. En el escenario parcial, el cálculo muestra el resultado **después** de obtener una nueva aprobación y confirmación.

| Actor ficticio | Atribución propuesta |
| --- | --- |
| Camila Soto · terreno | Actualiza fechas y determina si el mínimo disponible permite empezar. |
| Luis Vera · bodega | Confirma ventanas, aprueba cambios sin recargo y verifica la recepción. |
| Andrea Rojas · Paneles Ladera Sur | Ofrece alternativas y confirma el nuevo compromiso del proveedor. |
| Felipe Ríos · Compras | Resuelve recargos, compras nuevas y faltantes escalados. |

## Resultados de referencia

La OC-421 cubre 140 planchas. Las 80 ya recibidas forman parte del inventario. Hay 20 reservadas para TAB-03 y 60 libres. TAB-04 necesita 120. El saldo pendiente D-421 es de 60 para el lunes 18 a las 15:00. La bodega también puede recibir el jueves 14 a las 15:00. El aviso se pactó en 48 horas corridas, así que hay que actuar antes del martes 12 a las 15:00.

| Escenario independiente | Libres | Confirmadas a tiempo | Faltan | Próxima acción propuesta |
| --- | ---: | ---: | ---: | --- |
| Inicio el martes 19 | 60 | 60 | 0 | Mantener el plan. |
| Adelanto al viernes 15 | 60 | 0 | 60 | Consultar a Andrea y verificar capacidad. |
| Luis aprueba, sin confirmación de Andrea | 60 | 0 | 60 | Solicitar confirmación. Conservar el compromiso del lunes. |
| Andrea confirma las 60 | 60 | 60 | 0 | Mover el despacho al jueves y avisar a Camila. |
| Se acuerdan solo 40 el jueves | 60 | 40 | 20 | Mantener 20 el lunes y escalar el déficit del viernes. |
| Andrea guarda silencio | 60 | 0 | 60 | Escalar a las 14:30 del martes, horario ilustrativo del ensayo. |
| Terreno revierte el adelanto antes del acuerdo | 60 | 60 | 0 | Retirar la gestión obsoleta y mantener el lunes. |

La confirmación modifica la cobertura prevista. Solo una recepción conforme cambia el inventario. Al dividir la entrega hay que conservar la suma de las cantidades pendientes.

## Acuerdo de integración propuesto para Carlos y Clau

1. Cargar la obra y aplicar una revisión nueva del programa. La revisión 2 de TAB-04 inicia el caso `ALC-01/TAB-04/YC-10/R2`. La revisión 3 lo reemplaza si terreno revierte el cambio.
2. Intercambiar `id`, `caso`, `rol`, `tipo` y `texto` para los mensajes. El contenedor de eventos ya aporta `caso`. Identificar el rol por el participante autorizado del canal. Para el ensayo local, usar el rol de la ficha ficticia.
3. Mostrar al equipo `partida`, `sku`, `libre`, `confirmado_a_tiempo`, `faltan`, `limite`, `estado` y `siguiente_responsable`. El cálculo debe poder reproducirse sin depender de la redacción de un mensaje.
4. Distinguir oferta, aprobación, confirmación y recepción. Si cambia cantidad, costo o fecha después del OK, pedir una nueva decisión. Evitar procesar dos veces un mismo evento. Separar las corridas para que una respuesta antigua no modifique el nuevo ensayo.
