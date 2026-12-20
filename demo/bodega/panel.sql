-- Lectura coherente del caso de cantidad del puente y de la bandeja que vigila Dani.
-- Sin textos de conversación, destinatarios, números de teléfono ni campos privados.
with caso as (
  select c.id, c.oc, c.actividad_id, m.fase, m.estado, m.propuesta_evento,
         m.propuesta_version, m.aprobada, m.confirmada, m.viable
  from nexo.cad_caso c join nexo.cad_caso_motor m on m.caso = c.id
  where c.id = $1 and c.tipo = 'cantidad'
), programa as (
  select f.revision, min(f.actividad) as actividad, min(f.hora_uso) as inicio,
         min(f.llegada_limite) as limite, sum(f.requerido)::int as requerido,
         sum(f.faltante)::int as faltan
  from nexo.cad_faltante f join caso c using (actividad_id)
  group by f.revision order by f.revision desc limit 2
), materiales as (
  select f.sku, f.requerido, f.faltante, f.entradas_a_tiempo, s.fisico, s.reservado,
         f.reservado_propio + case when f.faltante > 0 then f.libre_asignado
              else greatest(s.libre, f.libre_asignado) end as utiles
  from nexo.cad_faltante f join caso c using (actividad_id)
  join nexo.cad_stock_estado s using (sku)
  where f.revision = (select max(revision) from programa)
), entregas as (
  select v.tramo, v.llegada, sum(v.pendiente)::int as cantidad
  from nexo.cad_entrega_vigente v join caso c using (actividad_id, oc)
  where v.pendiente > 0 and v.sku in (select sku from materiales)
  group by v.tramo, v.llegada
), propuesta as (
  select e.id, e.tipo, e.momento, e.capa, e.version,
         (p.rol = 'agente' and e.persona_id = 'DES-01' and e.tipo = 'solicitud') as de_dani,
         sum(l.cantidad)::int as cantidad, min(l.llegada) as llegada, max(l.llegada) as ultima,
         json_agg(json_build_object('sku', ol.sku, 'cantidad', l.cantidad, 'llegada', l.llegada)
                  order by ol.linea) as lineas
  from caso c join nexo.cad_evento e on e.id = c.propuesta_evento and e.caso = c.id
  join nexo.cad_persona p on p.id = e.persona_id
  join nexo.cad_evento_linea l on l.evento_id = e.id
  join nexo.cad_entrega en on en.id = l.entrega_id and en.oc = c.oc
  join nexo.cad_oc_linea ol on ol.oc = en.oc and ol.linea = en.linea
  group by e.id, e.tipo, e.momento, e.capa, e.version, p.rol, e.persona_id
), pendientes as (
  select b.accion_id, b.caso, b.oc, b.accion, b.contacto_rol as rol, b.vence, b.vencida,
         b.propuesta_version, b.desfase
  from nexo.cad_bandeja b
), obra as (
  select o.nombre, o.comuna, r.ahora, r.zona_horaria as zona
  from nexo.cad_obra o join nexo.cad_reloj r on r.obra_id = o.id limit 1
)
select statement_timestamp() as lectura, row_to_json(o) as obra, row_to_json(c) as caso,
       (select json_agg(p order by revision desc) from programa p) as programa,
       (select json_agg(m order by requerido desc) from materiales m) as materiales,
       (select sum(fisico)::int from materiales) as fisico,
       (select sum(utiles)::int from materiales) as utiles,
       coalesce((select json_agg(t order by llegada, tramo) from entregas t),'[]') as entregas,
       (select row_to_json(q) from propuesta q) as propuesta,
       coalesce((select json_agg(b order by vence nulls last, accion_id) from pendientes b),'[]') as pendientes
from caso c cross join obra o
