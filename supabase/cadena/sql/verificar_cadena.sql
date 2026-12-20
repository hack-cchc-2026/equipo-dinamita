-- Invariantes de la cadena de valor. Lanza una excepción con el motivo si alguno
-- falla. Vale para la semilla y para cualquier punto de los escenarios.
do $verificar_cadena$
declare
    t text;
begin
    -- Seguridad y propiedad de los objetos nuevos.
    select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo' and c.relname like 'cad\_%' and c.relkind = 'r' and not c.relrowsecurity;
    if t is not null then raise exception 'Tablas cad_ sin RLS: %', t; end if;
    select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo' and c.relname like 'cad\_%' and c.relkind = 'v'
      and not coalesce(c.reloptions @> array['security_invoker=true'], false);
    if t is not null then raise exception 'Vistas cad_ sin security_invoker: %', t; end if;
    select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo' and c.relname like 'cad\_%' and c.relkind in ('r', 'v')
      and pg_get_userbyid(c.relowner) <> 'nexo_owner';
    if t is not null then raise exception 'Objetos cad_ con otro dueño: %', t; end if;
    -- Con el motor de desfases instalado (cad_desfase) hay 3 tablas y 2 vistas más.
    if (select count(*) from pg_class c join pg_namespace s on s.oid = c.relnamespace
        where s.nspname = 'nexo' and c.relname like 'cad\_%' and c.relkind = 'r')
           <> (case when to_regclass('nexo.cad_desfase') is not null then 22 else 19 end)
       or (select count(*) from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'nexo' and c.relname like 'cad\_%' and c.relkind = 'v')
           <> (case when to_regclass('nexo.cad_desfase') is not null then 9 else 7 end) then
        raise exception 'Se esperaban 19 tablas y 7 vistas cad_ (22 y 9 con el motor de desfases)';
    end if;

    -- Reloj único, con año y zona horaria.
    if (select count(*) from nexo.cad_obra) <> 1
       or (select ahora from nexo.cad_obra) <> timestamp '2027-12-15 09:00' at time zone 'America/Santiago'
       or (select fecha_corte from nexo.cad_obra) <> date '2027-12-15' then
        raise exception 'El reloj de la simulación debe partir el 2027-12-15 09:00 de Santiago';
    end if;

    -- Existencias: físico = conteo + recibido; libre = físico - reservado; nada negativo.
    select string_agg(sku, ', ') into t from nexo.cad_stock_estado
    where fisico <> conteo_util + recibido or libre <> fisico - reservado or libre < 0
       or reservado > fisico or comprometido < 0;
    if t is not null then raise exception 'Identidad de existencias rota en %', t; end if;

    -- Órdenes de compra: el plan cubre la OC, los tramos vigentes conservan el
    -- total y lo aceptado más lo pendiente es la cantidad de la línea.
    select string_agg(l.oc || '/' || l.linea, ', ') into t
    from nexo.cad_oc_linea l
    where l.cantidad <> (select coalesce(sum(e.cantidad), 0) from nexo.cad_entrega e
                         where e.oc = l.oc and e.linea = l.linea)
       or l.cantidad <> (select coalesce(sum(v.cantidad), 0) from nexo.cad_entrega_vigente v
                         where v.oc = l.oc and v.linea = l.linea)
       or l.cantidad <> (select coalesce(sum(v.aceptado + v.pendiente), 0) from nexo.cad_entrega_vigente v
                         where v.oc = l.oc and v.linea = l.linea)
       or l.cantidad <> (select coalesce(sum(r.aceptado), 0) from nexo.cad_recepcion r
                         join nexo.cad_entrega e on e.id = r.entrega_id where e.oc = l.oc and e.linea = l.linea)
                      + (select coalesce(sum(v.pendiente), 0) from nexo.cad_entrega_vigente v
                         where v.oc = l.oc and v.linea = l.linea);
    if t is not null then raise exception 'Saldo de OC descuadrado en %', t; end if;
    if exists (select 1 from nexo.cad_entrega_vigente where pendiente < 0 or cantidad <= 0) then
        raise exception 'Hay un tramo de entrega con cantidad o pendiente no válido';
    end if;
    select string_agg(r.folio || '/' || r.entrega_id || '/' || r.tramo, ', ') into t
    from nexo.cad_recepcion r
    where not exists (select 1 from nexo.cad_entrega_vigente v
                      where v.entrega_id = r.entrega_id and v.tramo = r.tramo);
    if t is not null then raise exception 'Recepciones sin tramo vigente: %', t; end if;

    -- Guías: un folio pertenece a un solo proveedor y a una sola OC, y viene del proveedor de esa OC.
    select string_agg(r.folio::text, ', ') into t from (
        select r.proveedor_rut, r.folio from nexo.cad_recepcion r join nexo.cad_entrega e on e.id = r.entrega_id
        group by r.proveedor_rut, r.folio having count(distinct e.oc) > 1) r;
    if t is not null then raise exception 'Guía usada en más de una OC: %', t; end if;
    if exists (select 1 from nexo.cad_recepcion r join nexo.cad_entrega e on e.id = r.entrega_id
               join nexo.cad_oc o on o.codigo = e.oc where o.proveedor_rut <> r.proveedor_rut) then
        raise exception 'Una guía no corresponde al proveedor de su OC';
    end if;
    if exists (select 1 from nexo.cad_recepcion r, nexo.cad_reloj k where r.momento > k.ahora) then
        raise exception 'Hay recepciones posteriores al reloj de la simulación';
    end if;

    -- Referencias que las claves foráneas no cubren.
    select string_agg(x.entrega_id || ':' || x.pieza, ', ') into t
    from nexo.cad_carga_pieza x join nexo.cad_entrega e on e.id = x.entrega_id
    where not exists (select 1 from nexo.cad_pieza p where p.oc = e.oc and p.pieza = x.pieza);
    if t is not null then raise exception 'Piezas cargadas que no están en la lista de su OC: %', t; end if;
    if exists (select 1 from nexo.cad_caso c join nexo.cad_entrega e on e.id = c.entrega_id where e.oc <> c.oc)
       or exists (select 1 from nexo.cad_evento_linea l join nexo.cad_evento p on p.id = l.evento_id
                  join nexo.cad_caso c on c.id = p.caso join nexo.cad_entrega e on e.id = l.entrega_id
                  where e.oc <> c.oc or p.tipo not in ('solicitud', 'contraoferta')) then
        raise exception 'Un caso o una propuesta apunta a una entrega de otra OC';
    end if;
    if exists (select 1 from nexo.cad_evento a join nexo.cad_evento p on p.id = a.ref
               where a.tipo in ('aprobacion', 'confirmacion', 'rechazo')
                 and (p.tipo not in ('solicitud', 'contraoferta') or p.caso <> a.caso)) then
        raise exception 'Una aprobación o confirmación no apunta a una propuesta de su caso';
    end if;
    if exists (select 1 from nexo.cad_evento a join nexo.cad_persona pe on pe.id = a.persona_id
               where a.tipo = 'aprobacion' and pe.rol not in ('bodega', 'compras')) then
        raise exception 'Solo bodega o compras pueden aprobar';
    end if;
    if exists (select 1 from nexo.cad_evento a join nexo.cad_persona pe on pe.id = a.persona_id
               join nexo.cad_caso c on c.id = a.caso join nexo.cad_oc o on o.codigo = c.oc
               where (a.tipo in ('confirmacion', 'rechazo', 'contraoferta', 'aviso_transporte'))
                 and (pe.empresa_rut is distinct from o.proveedor_rut)
                 and not (a.tipo = 'rechazo' and pe.rol in ('bodega', 'compras'))) then
        raise exception 'Solo el proveedor de la OC puede confirmar, rechazar u ofrecer (o bodega o compras, rechazar)';
    end if;

    -- Una aprobación vale para una versión de la propuesta. La confirmación exige
    -- una aprobación previa de esa misma versión y que no existiera una versión
    -- más nueva al confirmar.
    select string_agg(c.id, ', ') into t
    from nexo.cad_evento c join nexo.cad_evento p on p.id = c.ref
    where c.tipo = 'confirmacion'
      and (not exists (select 1 from nexo.cad_evento a where a.tipo = 'aprobacion' and a.ref = p.id
                       and a.momento < c.momento)
           or exists (select 1 from nexo.cad_evento n where n.caso = p.caso
                      and n.tipo in ('solicitud', 'contraoferta') and n.version > p.version
                      and n.momento <= c.momento));
    if t is not null then raise exception 'Confirmación sin aprobación vigente de su versión: %', t; end if;
    if exists (select 1 from nexo.cad_evento a join nexo.cad_evento p on p.id = a.ref
               where a.tipo in ('aprobacion', 'confirmacion') and a.momento < p.momento) then
        raise exception 'Hay una aprobación o confirmación anterior a su propuesta';
    end if;
    if exists (select entrega_id from nexo.cad_entrega_vigente where tramo = 'adelanto'
               group by entrega_id having count(distinct propuesta_id) > 1) then
        raise exception 'Una entrega tiene más de una propuesta confirmada';
    end if;

    -- Calendario: actividades, entregas, horas de uso y recepciones en días hábiles.
    select string_agg(x, ', ') into t from (
        select 'programa ' || revision || '/' || actividad_id as x, (inicio at time zone 'America/Santiago')::date as d
        from nexo.cad_programa
        union all select 'fin programa ' || revision || '/' || actividad_id, fin from nexo.cad_programa
        union all select 'llegada ' || id, (llegada at time zone 'America/Santiago')::date from nexo.cad_entrega
        union all select 'uso ' || id, (hora_uso at time zone 'America/Santiago')::date from nexo.cad_entrega
        where hora_uso is not null
        union all select 'propuesta ' || evento_id, (llegada at time zone 'America/Santiago')::date
        from nexo.cad_evento_linea
        union all select 'guía ' || folio, (momento at time zone 'America/Santiago')::date from nexo.cad_recepcion
    ) f
    where extract(isodow from f.d) > 5 or exists (select 1 from nexo.cad_feriado h where h.fecha = f.d);
    if t is not null then raise exception 'Fechas en días no hábiles: %', t; end if;

    -- OC-1847: los hechos que Dani dice por teléfono y WhatsApp, sobre la carga original (v1).
    if not exists (
        select 1 from nexo.cad_entrega e join nexo.cad_oc o on o.codigo = e.oc
        where e.id = 'E-1847-1' and e.oc = 'OC-1847' and e.cantidad = 20 and e.transporte = 'en_planta'
          and (e.llegada at time zone 'America/Santiago')::date = date '2027-12-15'
          and to_char(e.corte_cambio at time zone 'America/Santiago', 'HH24:MI') = '15:00'
          and (e.corte_cambio at time zone 'America/Santiago')::date = date '2027-12-15')
       or (select array_agg(pieza || revision order by pieza) from nexo.cad_carga_pieza
           where entrega_id = 'E-1847-1' and version = 1)
          <> array['A1B','A2B','A3B','A4B','A5B','A6B','A7B','A8B','A9B','B1B']
       or (select array_agg(pieza order by substr(pieza, 2)::integer) from nexo.cad_pieza
           where oc = 'OC-1847' and frente = 'A')
          <> array['A1','A2','A3','A4','A5','A6','A7','A8','A9','A10']
       or (select array_agg(p.pieza) from nexo.cad_pieza p
           where p.oc = 'OC-1847' and p.frente = 'A'
             and not exists (select 1 from nexo.cad_carga_pieza x where x.entrega_id = 'E-1847-1'
                             and x.version = 1 and x.pieza = p.pieza and x.revision = p.revision))
          <> array['A10']
       or (select array_agg(x.pieza) from nexo.cad_carga_pieza x
           where x.entrega_id = 'E-1847-1' and x.version = 1
             and not exists (select 1 from nexo.cad_pieza p where p.oc = 'OC-1847' and p.frente = 'A'
                             and p.pieza = x.pieza and p.revision = x.revision))
          <> array['B1'] then
        raise exception 'OC-1847 ya no coincide con lo que dice Dani: 20 hoy, carga A1-A9 + B1, falta A10, corte 15:00';
    end if;

    -- Datos personales ficticios y capa del paquete trazable.
    select string_agg(e.rut, ', ') into t
    from nexo.cad_empresa e
    cross join lateral (select replace(split_part(e.rut, '-', 1), '.', '') as cuerpo,
                               split_part(e.rut, '-', 2) as dv) p
    cross join lateral (
        select 11 - sum(substr(reverse(p.cuerpo), i, 1)::integer * (2 + (i - 1) % 6)) % 11 as r
        from generate_series(1, length(p.cuerpo)) i) s
    where p.dv <> case s.r when 11 then '0' when 10 then 'K' else s.r::text end;
    if t is not null then raise exception 'RUT con dígito verificador incorrecto: %', t; end if;
    if exists (select 1 from nexo.cad_persona where telefono is not null and not telefono_ficticio)
       or exists (select 1 from nexo.cad_empresa where not rut_ficticio or razon_social not like '%(ficticia)%') then
        raise exception 'Hay teléfonos, RUT o razones sociales no marcados como ficticios';
    end if;
    if exists (select 1 from nexo.cad_actividad where origen not like '02_Carta_Gantt_A_%fila%')
       or exists (select 1 from nexo.cad_feriado where origen not like '02_Carta_Gantt_A_%Feriados%')
       or exists (select 1 from nexo.cad_cubicacion where origen not like '01_Presupuesto_A_%') then
        raise exception 'Una fila de la documentación tipo no indica su archivo y fila de origen';
    end if;
    if (select m2 from nexo.cad_cubicacion where actividad_id = 46) <> 488.8
       or (select m2 from nexo.cad_cubicacion where actividad_id = 31) <> 244.4 then
        raise exception 'La cubicación por piso no coincide con tab*2.35*pis_eq del paquete';
    end if;
end
$verificar_cadena$;

select 'verificar_cadena: OK' as resultado,
       to_char((select ahora from nexo.cad_reloj) at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI') as reloj;
