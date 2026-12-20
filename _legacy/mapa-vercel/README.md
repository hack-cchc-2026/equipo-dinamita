# Mapa de investigación · Archivo V1–V12

> Este mapa y sus rankings documentan la exploración previa. El equipo eligió [Despacho](../../README.md). Los comandos de esta página se ejecutan dentro de `_legacy/mapa-vercel/`. El ensayo actual es independiente de Vercel.

Track 3 · Agentes para la cadena de valor · Chile

**V12 · [Cuatro decisiones para contrastar con mentores](https://mapa-dinamita-cchc.vercel.app/#top-4/mentoria)**

[Compras para pymes](https://mapa-dinamita-cchc.vercel.app/#propuesta/procurement) · [Despacho](https://mapa-dinamita-cchc.vercel.app/#top-4/carga) · [Recepción en obra](https://mapa-dinamita-cchc.vercel.app/#top-4/descarga) · [Cuadrillas](https://mapa-dinamita-cchc.vercel.app/#top-4/turno)

La [guía de decisión](docs/evidencia/top-4-mentoria.md) recoge las últimas conversaciones del proyecto, identifica a los responsables y separa el alcance propuesto de los casos simulados. Los puntajes describen los casos de V11. La vista de mentoría permite evaluar cada flujo y exportar las respuestas de la sesión. En la portada de compras, cambiar la fecha modifica la oferta recomendada y deja la nueva orden pendiente de aprobación.

**V11 · [Procurement para pymes](https://mapa-dinamita-cchc.vercel.app/#propuesta/procurement)** El administrador necesita saber si tendrá el mínimo para empezar antes de comprometer la cuadrilla. [Simular las 120 planchas](https://mapa-dinamita-cchc.vercel.app/#propuesta/procurement/demo) · [Cruce de informes](https://mapa-dinamita-cchc.vercel.app/#propuesta/procurement/evidencia) · [Top 4 de doce casos](https://mapa-dinamita-cchc.vercel.app/#top-4) · [Comparar ventajas](https://mapa-dinamita-cchc.vercel.app/#top-4/procurement/seleccion/moat).

El puntaje combinado de preselección estima el potencial de demo con la pauta del evento, dolor y brecha. Descarga obtiene 73, procurement 72, carga y cuadrilla 70. La nota de carga se revisó por la dependencia de una lista oportuna y una corrección todavía sin comprobar. El segmento pyme y el retorno son hipótesis. Las referencias internas reutilizan evidencia anterior.

Las matrices de ventaja toman tres pasos de `matrix10` y tres comprobaciones específicas de `moatDetails`. Cada ficha distingue cobertura publicada, relacionada, sin verificar, simulada y propuesta. Los enlaces anteriores de Top 3 siguen disponibles como alias.

**V10 · [¿Podemos montar mañana?](https://mapa-dinamita-cchc.vercel.app/#despacho)** La pizarra reúne entrega, disponibilidad y movilización en un solo flujo. El [comparador](https://mapa-dinamita-cchc.vercel.app/#comparador/carga) contiene 11 matrices y permite exportar la cobertura y sus fuentes. La vista [Canales y voz](https://mapa-dinamita-cchc.vercel.app/#canales) usa mensajes ficticios. [Encargo de segunda revisión](docs/evidencia/revision-fable.md).

**V9 · [Top 3 del Track 3](https://mapa-dinamita-cchc.vercel.app/#top-3).** Once casos en cinco grupos. La vista separa preselección y final según las bases v4 del 17 de diciembre, págs. 9–10 y 16. El modo combinado usa 60% pauta estimada, 20% dolor y 20% brecha. Las notas son estimaciones internas. El análisis y los datos de entrada por responsable se encuentran en `flowData`.

**V8 · Decisión abierta.** [Comparar once problemas en la web local](docs/problemas.html) o [leer la guía de investigación](docs/evidencia/decision-problemas.md). La vista Problemas permite contrastar dos flujos, revisar su cobertura comercial y descargar la guía de validación con las respuestas de la sesión.

**¿Qué puede montar mañana la obra con los diez paneles que ofrece el proveedor?** La simulación contrasta una orden de 20, el último acuerdo de entrega y las piezas que requiere terreno. El jefe de bodega puede solicitar un cambio y revisar qué respondió planta.

[Abrir el mapa](https://mapa-dinamita-cchc.vercel.app/) · [Probar Despacho](https://mapa-dinamita-cchc.vercel.app/#propuesta/despacho) · [Comparar productos](https://mapa-dinamita-cchc.vercel.app/#competencia) · [Consultar el historial](https://mapa-dinamita-cchc.vercel.app/#historial)

![Mapa de dolores de la cadena de valor](docs/mapa-cadena-preview.png)

## Base de conocimiento

- [Caso de despacho parcial y prueba para el jurado](../../docs/evidencia/cristobal-02-despacho.md)
- [Competencia y cálculo de prioridad](../../docs/evidencia/competencia-despacho.md)
- [Diagnóstico inicial](../../docs/dolores-y-agentes.md) y [nueve informes](../../docs/informes-cadena-de-valor.md)
- [Catálogo de fuentes con exportación CSV](https://mapa-dinamita-cchc.vercel.app/#data-sources)

La web usa escenarios y respuestas simulados. No se conecta a un ERP, no envía mensajes y no ejecuta cambios externos. Las fuentes comerciales documentan funciones anunciadas. Las tres conversaciones corresponden a dos mentores. Los indicadores de la encuesta no son tasas de fallas por viaje.

## Desarrollo

El despliegue en Vercel usa el HTML y la función de acceso del directorio desde el que se publica. Para probar sin instalar dependencias, abrir [el HTML autónomo](docs/mapa-cadena-de-valor.html) o ejecutar `python3 -m http.server 8000 --directory docs` y visitar [el mapa local](http://localhost:8000/mapa-cadena-de-valor.html).

El HTML incluye estilos, datos, componentes y rutas con fragmentos para que una copia funcione sin conexión. Las fuentes externas requieren internet. Para incorporar evidencia, agregar la ficha y sus vinculaciones en `fieldAndMarket`, registrar su identificador una sola vez al final de `releases` y documentar la decisión y la prueba pendiente. Mantener los cortes anteriores. Si cambia la priorización, revisar `review`, el guion, el ejemplo de cálculo y las pruebas.

## Pruebas y publicación

Con Node.js 20 o superior y Google Chrome instalado, ejecutar `npm ci` y `npm test`. Las pruebas cubren vínculos de fuentes, historial, versiones del CSV, filtros, pantallas de 320 a 1536 píxeles y escenarios de bodega y cuadrilla.

Con Vercel CLI autenticada en el proyecto, ejecutar `sh scripts/deploy-map.sh` desde la versión verificada. El script empaqueta el HTML dentro de la función de acceso y reutiliza las variables de producción `MAPA_ACCESS_PASS` y `MAPA_SESSION_KEY`. Para probar la URL con la clave configurada en el entorno local, ejecutar `MAPA_URL=https://mapa-dinamita-cchc.vercel.app/ npm test`. Mantener credenciales, grabaciones, transcripciones y notas privadas fuera del repositorio.
