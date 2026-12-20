# Clau · Continuar la cadena de valor ficticia

[Inicio](../README.md) · [Caso de referencia](../demo/README.md) · [Flujos](despacho.md) · [Guion del equipo](pitch-demo.md)

Clau, la prioridad es que podamos cambiar una fecha de terreno y ver cómo afecta el abastecimiento de una obra creíble. Carlos trabaja en el agente y los canales. Tú tienes la base de datos ficticia y los escenarios reproducibles. Alonso y Alberto usarán los mismos datos para ensayar y presentar.

## Para iniciar en tu Codex

Abre el repositorio `hack-cchc-2026/equipo-dinamita` desde la rama `dev`. La rama predeterminada de GitHub es `main`. Si tu copia aún no tiene los archivos, actualiza las referencias desde el remoto y parte de `origin/dev`. Puedes pegar este encargo completo en una sesión nueva.

```text
Trabaja en equipo-dinamita desde origin/dev. Revisa primero el estado de Git y respeta los cambios locales. Abre una rama propia codex/cadena-ficticia desde la base actualizada de dev si aún no tienes una rama para esta tarea.

Lee README.md, docs/handoff-clau.md, docs/despacho.md, demo/README.md y docs/pitch-demo.md. Ejecuta node demo/ensayo.mjs y conserva los siete resultados originales.

Implementa la primera entrega de docs/handoff-clau.md en demo/ usando la obra y los identificadores existentes. Mantén el escenario original reproducible. Agrega validaciones, pruebas y un comando de reinicio o recarga limpia. Documenta los campos y los resultados que Carlos consumirá. Si queda tiempo, añade el caso secundario de cerámica por separado.

Usa exclusivamente datos ficticios. Trabaja sin enviar mensajes, sin credenciales y sin modificar _legacy/ ni el despliegue. Al final ejecuta las pruebas y deja un resumen de cambios, comandos, resultados y decisiones pendientes para integrar con Carlos en dev.
```

## Primera entrega

- [ ] Conservar [Parque Alerce](../demo/obra.json), las personas, las fechas y la OC-421. Hacer explícitos los vínculos entre actividad, requerimiento, proveedor, OC, despacho, recepción y reserva.
- [ ] Modelar el hilo de respaldo mínimo de una operación. Incluir la revisión del programa, el compromiso original, la oferta, la aprobación, la confirmación y una guía de recepción ficticia. Cada evento debe tener identidad y fecha simulada.
- [ ] Preparar ramas reproducibles de [los eventos](../demo/eventos.json) para confirmación total, oferta reducida, silencio y reversión. La contraoferta de 40 requiere una nueva aprobación y confirmación antes de contar esas 40.
- [ ] Mantener una partida sin riesgo como control. Verificar que un material reservado para otro frente queda protegido y que mover una entrega conserva el saldo de la OC.
- [ ] Entregar a Carlos ejemplos de entrada y salida, cómo reiniciar y qué identificadores usar. A Alonso y Alberto, indicar qué dato deben cambiar durante la demo y qué deberían ver.

**Criterio de aceptación.** Desde una copia limpia, alguien del equipo puede ejecutar el caso sin cuentas externas. Adelantar la partida deja 60 planchas faltantes y seis horas de margen. Confirmar 40 deja 20 pendientes. Confirmar 60 deja cero faltantes previstos. El inventario físico solo cambia al recibir. Repetir una confirmación o una guía no duplica cantidades.

**Segunda entrega, si hay tiempo.** Como escenario independiente, usar PAV-02 y CER-60. La base contiene 42 cajas útiles. Crear otra situación inicial explícita para el camión de 40 cajas con 8 dañadas y sin stock libre previo. El faltante esperado es 8. Probar también que una reserva de otro frente no se pueda usar sin autorización. Ver [el flujo de cerámica](despacho.md).

El objetivo es conseguir una cadena pequeña, trazable y comprobable. Podemos ampliar el catálogo y sumar otro proveedor una vez que la primera corrida funcione.
