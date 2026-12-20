-- Lectura coherente del caso de cantidad del puente y de la bandeja que vigila Dani.
-- Sin textos de conversación, destinatarios, números de teléfono ni campos privados.
-- El registro del agente trae el resumen que deja el motor (quién, rol y qué), no las palabras de la conversación.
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
         (p.rol = 'agente' and e.tipo = 'solicitud') as del_agente,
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
), actividad as (
  select r.id, r.caso, cs.oc, r.aceptado, r.codigo, replace(r.funcion, 'cad_registrar_', '') as tipo,
         r.resultado->>'mensaje' as mensaje, e.canal, r.creado,
         pa.nombre as persona, pa.rol as persona_rol
  from nexo.cad_registro r
  left join nexo.cad_caso cs on cs.id = r.caso
  left join nexo.cad_evento e on e.id = r.resultado->>'evento'
  left join nexo.cad_persona pa on pa.id = e.persona_id
  order by r.id desc limit 12
), inventario as (
  -- Existencias por material, igual que la herramienta stock del agente. Útiles = físico − reservado.
  -- El faltante sale de la revisión vigente del programa, sumado sobre todas las actividades.
  select s.sku, s.descripcion, s.unidad, s.fisico, s.reservado, greatest(s.libre, 0) as utiles,
         s.comprometido, prox.llegada, prox.cantidad, prox.oc,
         coalesce(fa.faltan, 0) as faltan, fa.actividad as falta_actividad, fa.hora_uso as falta_fecha
  from nexo.cad_stock_estado s
  left join lateral (
    select v.llegada, sum(v.pendiente)::int as cantidad, min(v.oc) as oc
    from nexo.cad_entrega_vigente v
    where v.sku = s.sku and v.pendiente > 0 and v.estado <> 'recibida'
    group by v.llegada order by v.llegada limit 1
  ) prox on true
  left join lateral (
    select (sum(f.faltante) over ())::int as faltan, f.actividad, f.hora_uso
    from nexo.cad_faltante f
    where f.sku = s.sku and f.faltante > 0
      and f.revision = (select max(revision) from nexo.cad_programa)
    order by f.hora_uso, f.actividad_id limit 1
  ) fa on true
  where s.fisico > 0 or s.comprometido > 0 or fa.faltan > 0
), obra as (
  select o.nombre, o.comuna, r.ahora, r.zona_horaria as zona
  from nexo.cad_obra o join nexo.cad_reloj r on r.obra_id = o.id limit 1
), semana as (
  select date_trunc('week', ahora at time zone zona)::date + 7 as lunes, zona from obra
), programacion as (
  select distinct on (actividad_id) actividad_id, inicio, fin
  from nexo.cad_programa order by actividad_id, revision desc
), ronda as (
  -- Solo la ronda de seguimiento semanal. Una consulta a cada proveedor de la ronda.
  select v.oc, v.entrega_id, em.razon_social as proveedor, m.descripcion as material,
         a.nombre as partida, a.critica, a.holgura_dh as holgura, v.cantidad,
         e.llegada as original, v.llegada, pe.inicio, pe.fin,
         case when v.propuesta_id is not null and v.llegada<>e.llegada then 'reagendada'
              when v.propuesta_id is not null then 'confirmada'
              when respuesta.tipo is not null then respuesta.tipo
              when exists (select 1 from nexo.cad_evento ev where ev.caso=cs.id and ev.tipo='solicitud')
                then 'pendiente' else 'sin_consulta' end as estado,
         respuesta.momento, respuesta.alternativa
  from nexo.cad_entrega_vigente v
  join nexo.cad_entrega e on e.id=v.entrega_id
  join nexo.cad_oc oc on oc.codigo=v.oc
  join nexo.cad_empresa em on em.rut=oc.proveedor_rut
  join nexo.cad_material m on m.sku=v.sku
  join nexo.cad_caso cs on cs.oc=v.oc and cs.id like 'ART-SEM-%'
  join nexo.cad_actividad a on a.id=v.actividad_id
  join programacion pe on pe.actividad_id=a.id
  cross join semana s
  left join lateral (
    select ev.tipo, ev.momento, el.llegada as alternativa
    from nexo.cad_evento ev join nexo.cad_persona pp on pp.id=ev.persona_id
    left join nexo.cad_evento_linea el on el.evento_id=ev.id and el.entrega_id=e.id
    where ev.caso=cs.id and pp.empresa_rut=oc.proveedor_rut
      and ev.tipo in ('contraoferta','rechazo','confirmacion')
    order by ev.momento desc, ev.id desc limit 1
  ) respuesta on true
  where (pe.inicio at time zone s.zona)::date<s.lunes+7 and pe.fin>=s.lunes
    and (e.llegada at time zone s.zona)::date between s.lunes and s.lunes+6
), cemento as (
  select sku, descripcion, unidad, fisico, reservado, libre, comprometido
  from nexo.cad_stock_estado where sku='CEM-25'
), borrador as (
  -- Solo campos explícitos de una solicitud que publique el canal. Nunca leer el mensaje.
  select d.id, d.posicion, d.data->>'cantidad_solicitada' as solicitada,
         d.data->>'cantidad_compra' as comprar, d.data->>'fecha_necesaria' as fecha,
         d.data->>'estado' as estado
  from nexo.drafts d join cemento cm on d.data->>'sku'=cm.sku
  where d.data->>'cantidad_solicitada' ~ '^[1-9][0-9]{0,6}$'
    and d.data->>'estado' in ('solicitada','propuesta','aprobada','rechazada')
  order by d.posicion desc limit 1
), compra as (
  select o.codigo, l.cantidad, o.emitida, min(e.llegada) as llegada
  from nexo.cad_oc o join nexo.cad_oc_linea l on l.oc=o.codigo
  join cemento cm on cm.sku=l.sku
  left join nexo.cad_entrega e on e.oc=l.oc and e.linea=l.linea
  group by o.codigo,l.linea,l.cantidad,o.emitida order by o.emitida desc,o.codigo desc limit 1
)
select statement_timestamp() as lectura, row_to_json(o) as obra, row_to_json(c) as caso,
       (select row_to_json(cm) from cemento cm) as cemento,
       (select row_to_json(br) from borrador br) as borrador,
       (select row_to_json(cp) from compra cp) as compra,
       (select lunes from semana) as lunes,
       coalesce((select json_agg(r order by critica desc,holgura,original,oc) from ronda r),'[]') as ronda,
       (select json_agg(p order by revision desc) from programa p) as programa,
       (select json_agg(m order by requerido desc) from materiales m) as materiales,
       (select sum(fisico)::int from materiales) as fisico,
       (select sum(utiles)::int from materiales) as utiles,
       coalesce((select json_agg(t order by llegada, tramo) from entregas t),'[]') as entregas,
       (select row_to_json(q) from propuesta q) as propuesta,
       coalesce((select json_agg(a order by id desc) from actividad a),'[]') as actividad,
       coalesce((select json_agg(b order by vence nulls last, accion_id) from pendientes b),'[]') as pendientes,
       coalesce((select json_agg(i order by faltan > 0 desc, descripcion) from inventario i),'[]') as inventario
from caso c cross join obra o
