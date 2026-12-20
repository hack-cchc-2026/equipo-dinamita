-- 14 · Generalización de cantidad: un caso que la semilla no trae. El programa
-- de entrada/programa_piso5.csv adelanta el piso 4 al 20-dic y además el piso 5
-- (actividad 51) al miércoles 22-dic. El motor debe abrir solo un caso de
-- cantidad para la 51. El esperado se calcula aquí, aparte, desde las tablas
-- base (cubicación, materiales, conteo, reservas, entregas y feriados), sin leer
-- las vistas ni las tablas del motor: requerido = ceil(m2 × (1 − avance) ×
-- rendimiento × fracción / contenido_m2); el libre se asigna por orden de inicio,
-- primero al piso 4.
select nexo.cad_reiniciar();
-- @programa entrada/programa_piso5.csv OTE-01 p14-prog-piso5 - Segunda cuadrilla también para el piso 5: parte el miércoles 22-dic

-- Cálculo independiente: una fila por actividad y material con el faltante,
-- la entrega a adelantar, la llegada propuesta y el vencimiento esperados.
create temporary view prueba_esperado_14 as
with prog(actividad_id, inicio) as (
    values (46, date '2027-12-20'), (51, date '2027-12-22')
), habiles as (
    select g.d::date as dia
    from generate_series(date '2027-12-01', date '2028-01-31', interval '1 day') g(d)
    where extract(isodow from g.d) < 6 and not exists (select 1 from nexo.cad_feriado f where f.fecha = g.d::date)
), lim as (
    select p.*, (select max(h.dia) from habiles h where h.dia < p.inicio) as dia_limite from prog p
), req as (
    select l.actividad_id, l.inicio, l.dia_limite, m.sku,
           ceil(round(c.m2 * (1 - c.avance) * m.rendimiento * m.fraccion / m.contenido_m2, 6))::integer as requerido,
           ((l.dia_limite + (o.recepcion_hasta - o.traslado_a_piso)) at time zone o.zona_horaria) as limite
    from lim l
    join nexo.cad_cubicacion c on c.actividad_id = l.actividad_id
    join nexo.cad_material m on m.partida = c.partida
    cross join (select * from nexo.cad_obra limit 1) o
), ent as (
    select r.*,
           (select e.id from nexo.cad_entrega e join nexo.cad_oc_linea ol on ol.oc = e.oc and ol.linea = e.linea
            where e.actividad_id = r.actividad_id and ol.sku = r.sku and e.transporte <> 'entregado') as entrega_id,
           (select to_char(e.llegada at time zone 'America/Santiago', 'HH24:MI') from nexo.cad_entrega e
            join nexo.cad_oc_linea ol on ol.oc = e.oc and ol.linea = e.linea
            where e.actividad_id = r.actividad_id and ol.sku = r.sku and e.transporte <> 'entregado') as hora_entrega,
           coalesce((select sum(e.cantidad) from nexo.cad_entrega e join nexo.cad_oc_linea ol on ol.oc = e.oc and ol.linea = e.linea
                     where e.actividad_id = r.actividad_id and ol.sku = r.sku and e.transporte <> 'entregado'
                       and e.llegada <= r.limite), 0) as a_tiempo,
           coalesce((select sum(x.cantidad) from nexo.cad_reserva x where x.actividad_id = r.actividad_id and x.sku = r.sku), 0)
               as reservado
    from req r
), libre as (
    select m.sku,
           coalesce((select sum(s.fisico_util) from nexo.cad_stock s where s.sku = m.sku), 0)
           - coalesce((select sum(x.cantidad) from nexo.cad_reserva x where x.sku = m.sku), 0) as libre
    from nexo.cad_material m
), nec as (
    select e.*, greatest(0, e.requerido - e.reservado - e.a_tiempo) as necesidad, l.libre
    from ent e join libre l on l.sku = e.sku
), asig as (
    select n.*, least(n.necesidad, greatest(0, n.libre - coalesce(sum(n.necesidad) over (
               partition by n.sku order by n.inicio rows between unbounded preceding and 1 preceding), 0))) as libre_asig
    from nec n
)
select a.actividad_id, a.sku, a.requerido, a.libre_asig, a.necesidad - a.libre_asig as faltante, a.entrega_id,
       a.dia_limite::text || ' ' || a.hora_entrega as llegada,
       (select max(h.dia) from habiles h where h.dia < a.dia_limite)::text || ' 12:00' as vence,
       a.inicio::text || ' 08:00' as hora_uso
from asig a;

select nexo.prueba_motor('14', 'cálculo propio: piso 4 244/92 y piso 5 262/96', '46:244/92 51:262/96',
    (select string_agg(actividad_id || ':' || f, ' ' order by actividad_id) from (
        select actividad_id, string_agg(faltante::text, '/' order by sku desc) as f from prueba_esperado_14 group by actividad_id) x));

select nexo.prueba_motor('14', 'cad_faltante rev2 coincide con el cálculo propio',
    (select string_agg(actividad_id || ':' || sku || ':' || faltante, ' ' order by actividad_id, sku) from prueba_esperado_14),
    (select string_agg(actividad_id || ':' || sku || ':' || faltante, ' ' order by actividad_id, sku)
     from nexo.cad_faltante where revision = 2 and actividad_id in (46, 51)));
select nexo.prueba_motor('14', 'piso 5 primer día sin material', '2027-12-22',
    (select string_agg(distinct primer_dia_sin_material::text, ',') from nexo.cad_faltante where revision = 2 and actividad_id = 51));
select nexo.prueba_motor('14', 'caso de la 51: id', 'CANT-ACT51',
    (select string_agg(id, ',') from nexo.cad_caso where actividad_id = 51));
select nexo.prueba_motor('14', 'caso de la 51: tipo/oc/creado_por', 'cantidad/OC-1795/motor',
    (select string_agg(concat_ws('/', tipo, oc, creado_por), ',') from nexo.cad_caso where actividad_id = 51));
select nexo.prueba_motor('14', 'caso de la 51 abierto', 'abierto',
    (select string_agg(m.estado, ',') from nexo.cad_caso_motor m join nexo.cad_caso c on c.id = m.caso where c.actividad_id = 51));
select nexo.prueba_motor('14', 'CANT-P4 sigue siendo de semilla', 'semilla',
    (select creado_por from nexo.cad_caso where id = 'CANT-P4'));
select nexo.prueba_motor('14', 'un solo caso por actividad', '46:1 51:1',
    (select string_agg(actividad_id || ':' || n, ' ' order by actividad_id) from (
        select actividad_id, count(*) as n from nexo.cad_caso where actividad_id in (46, 51) group by actividad_id) x));
select nexo.prueba_motor('14', 'desfase faltante_cantidad vigente en ambos', '46,51',
    (select string_agg(distinct c.actividad_id::text, ',') from nexo.cad_desfase d join nexo.cad_caso c on c.id = d.caso
     where d.estado = 'vigente' and d.tipo = 'faltante_cantidad' and c.actividad_id in (46, 51)));
select nexo.prueba_motor('14', 'una fila proponer por caso', '46:1 51:1',
    (select string_agg(actividad_id || ':' || n, ' ' order by actividad_id) from (
        select c.actividad_id, count(*) as n from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
        where b.accion = 'proponer' and c.actividad_id in (46, 51) group by c.actividad_id) x));
select nexo.prueba_motor('14', 'líneas: cantidad = faltante calculado y entrega correcta',
    (select string_agg(actividad_id || ':' || sku || ':' || faltante || ':' || entrega_id, ' ' order by actividad_id, sku)
     from prueba_esperado_14),
    (select string_agg(c.actividad_id || ':' || (l ->> 'sku') || ':' || (l ->> 'cantidad') || ':' || (l ->> 'entrega_id'), ' '
                       order by c.actividad_id, l ->> 'sku')
     from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     cross join lateral jsonb_array_elements(b.cifras -> 'lineas') l
     where b.accion = 'proponer' and c.actividad_id in (46, 51)));
select nexo.prueba_motor('14', 'líneas: llegada propuesta = día límite a la hora de la entrega',
    (select string_agg(actividad_id || ':' || sku || ':' || llegada, ' ' order by actividad_id, sku) from prueba_esperado_14),
    (select string_agg(c.actividad_id || ':' || (l ->> 'sku') || ':' || (l ->> 'llegada'), ' ' order by c.actividad_id, l ->> 'sku')
     from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     cross join lateral jsonb_array_elements(b.cifras -> 'lineas') l
     where b.accion = 'proponer' and c.actividad_id in (46, 51)));
select nexo.prueba_motor('14', 'vence = día hábil anterior a la llegada propuesta, 12:00',
    (select string_agg(distinct actividad_id || ':' || vence, ' ') from prueba_esperado_14),
    (select string_agg(c.actividad_id || ':' || nexo.prueba_hora(b.vence), ' ' order by c.actividad_id)
     from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where b.accion = 'proponer' and c.actividad_id in (46, 51)));
select nexo.prueba_motor('14', 'vence de la 51', '2027-12-20 12:00',
    (select string_agg(nexo.prueba_hora(b.vence), ',') from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where b.accion = 'proponer' and c.actividad_id = 51));
select nexo.prueba_motor('14', 'cifras.hora_uso de la 51', '2027-12-22 08:00',
    (select string_agg(b.cifras ->> 'hora_uso', ',') from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where b.accion = 'proponer' and c.actividad_id = 51));
select nexo.prueba_motor('14', 'contacto de la 51', 'BOD-01',
    (select string_agg(b.contacto_id, ',') from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where b.accion = 'proponer' and c.actividad_id = 51));

-- El caso nuevo también avanza con las funciones del motor.
do $p14$
declare
    r jsonb;
    v_caso text := (select id from nexo.cad_caso where actividad_id = 51);
begin
    r := nexo.cad_registrar_solicitud(p_caso => v_caso, p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 5 partiendo el miércoles 22 tampoco alcanza su entrega del 3-ene. ¿Pido adelantarla?',
        p_clave => 'p14-wa-0001', p_momento => timestamp '2027-12-15 09:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('14', 'solicitud en el caso nuevo: ok/version', 'true/1',
        (r ->> 'ok') || '/' || (r ->> 'version'), r::text);
    perform nexo.prueba_motor('14', 'solicitud en el caso nuevo: líneas', '262/96',
        (select string_agg(l ->> 'cantidad', '/' order by l ->> 'sku' desc) from jsonb_array_elements(r -> 'cifras' -> 'lineas') l),
        r::text);
end
$p14$;

drop view prueba_esperado_14;
