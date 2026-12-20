-- Invariantes del motor de desfases (complementa verificar_cadena.sql). Lanza una
-- excepción con el motivo si alguno falla. Vale después de instalar el motor y en
-- cualquier punto de las pruebas. La última comprobación llama a
-- cad_detectar('verificacion'), que escribe, pero es idempotente: si la detección
-- ya estaba al día devuelve cambios = 0 y no toca nada.
do $verificar_motor$
declare
    t text;
    v_col text;
    r jsonb;
begin
    -- Objetos del motor: existen, con RLS, security_invoker y dueño nexo_owner.
    select string_agg(x, ', ') into t
    from unnest(array['cad_desfase', 'cad_propuesta', 'cad_registro']) x
    where not exists (select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace
                      where s.nspname = 'nexo' and c.relname = x and c.relkind = 'r');
    if t is not null then raise exception 'Faltan tablas del motor: %', t; end if;
    select string_agg(x, ', ') into t
    from unnest(array['cad_bandeja', 'cad_caso_motor']) x
    where not exists (select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace
                      where s.nspname = 'nexo' and c.relname = x and c.relkind = 'v');
    if t is not null then raise exception 'Faltan vistas del motor: %', t; end if;
    select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo' and c.relname in ('cad_desfase', 'cad_propuesta', 'cad_registro')
      and not c.relrowsecurity;
    if t is not null then raise exception 'Tablas del motor sin RLS: %', t; end if;
    select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo' and c.relname in ('cad_bandeja', 'cad_caso_motor')
      and not coalesce(c.reloptions @> array['security_invoker=true'], false);
    if t is not null then raise exception 'Vistas del motor sin security_invoker: %', t; end if;
    select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo' and c.relname in ('cad_desfase', 'cad_propuesta', 'cad_registro', 'cad_bandeja',
                                                'cad_caso_motor')
      and pg_get_userbyid(c.relowner) <> 'nexo_owner';
    if t is not null then raise exception 'Objetos del motor con otro dueño: %', t; end if;
    select string_agg(p.proname, ', ') into t
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'nexo' and p.proname like 'cad\_%' and pg_get_userbyid(p.proowner) <> 'nexo_owner';
    if t is not null then raise exception 'Funciones cad_ con otro dueño: %', t; end if;
    select string_agg(x, ', ') into t
    from unnest(array['cad_detectar', 'cad_avanzar_reloj', 'cad_reiniciar', 'cad_registrar_programa',
                      'cad_registrar_carga', 'cad_registrar_solicitud', 'cad_registrar_aprobacion',
                      'cad_registrar_contraoferta', 'cad_registrar_confirmacion', 'cad_registrar_rechazo',
                      'cad_registrar_aviso_transporte', 'cad_registrar_recepcion']) x
    where not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                      where s.nspname = 'nexo' and p.proname = x);
    if t is not null then raise exception 'Faltan funciones del contrato: %', t; end if;

    -- Estado de los casos y desfases.
    select string_agg(distinct c.id, ', ') into t
    from nexo.cad_caso c join nexo.cad_desfase d on d.caso = c.id
    where c.estado in ('cerrado', 'sin_desfase') and d.estado = 'vigente';
    if t is not null then raise exception 'Casos cerrados o sin desfase con desfases vigentes: %', t; end if;
    select string_agg(d.id::text || ' (' || d.caso || ')', ', ') into t
    from nexo.cad_desfase d left join nexo.cad_caso c on c.id = d.caso
    where d.estado = 'vigente' and (c.id is null or c.estado <> 'abierto' or d.ciclo is distinct from c.ciclo);
    if t is not null then raise exception 'Desfases vigentes fuera de un caso abierto o de su ciclo actual: %', t; end if;
    select string_agg(caso || '/' || tipo || '/' || coalesce(clave, '∅'), ', ') into t from (
        select caso, tipo, clave from nexo.cad_desfase where estado = 'vigente'
        group by caso, tipo, clave having count(*) > 1) x;
    if t is not null then raise exception 'Desfase vigente duplicado: %', t; end if;
    if exists (select 1 from nexo.cad_desfase where estado not in ('vigente', 'resuelto')
               or (estado = 'resuelto' and resuelto_en is null)) then
        raise exception 'Desfase con estado desconocido o resuelto sin fecha';
    end if;
    select string_agg(c.id, ', ') into t
    from nexo.cad_caso c
    where c.estado = 'abierto'
      and not exists (select 1 from nexo.cad_desfase d where d.caso = c.id and d.estado = 'vigente')
      and not exists (select 1 from nexo.cad_bandeja b where b.caso = c.id);
    if t is not null then raise exception 'Casos abiertos sin desfase vigente ni acción pendiente: %', t; end if;

    -- Bandeja.
    select string_agg(distinct b.caso, ', ') into t
    from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso where c.estado <> 'abierto';
    if t is not null then raise exception 'La bandeja muestra casos que no están abiertos: %', t; end if;
    select string_agg(accion_id, ', ') into t from (
        select accion_id from nexo.cad_bandeja group by accion_id having count(*) > 1 or accion_id is null) x;
    if t is not null or exists (select 1 from nexo.cad_bandeja where accion_id is null) then
        raise exception 'accion_id repetido o nulo en la bandeja: %', t;
    end if;
    select string_agg(accion_id, ', ') into t from nexo.cad_bandeja
    where accion in ('aprobar', 'pedir_confirmacion') and propuesta_version is null;
    if t is not null then raise exception 'Acciones de aprobar o pedir confirmación sin propuesta_version: %', t; end if;
    select string_agg(accion_id, ', ') into t from nexo.cad_bandeja
    where accion not in ('proponer', 'aprobar', 'pedir_confirmacion', 'recibir', 'reponer', 'escalar')
       or contacto_id is null or cifras is null;
    if t is not null then raise exception 'Filas de bandeja con acción desconocida, sin contacto o sin cifras: %', t; end if;

    -- Confirmaciones: siempre después de una aprobación de su misma propuesta, por
    -- alguien con facultad para el recargo de esa propuesta.
    select string_agg(c.id, ', ') into t
    from nexo.cad_evento c join nexo.cad_evento p on p.id = c.ref
    where c.tipo = 'confirmacion'
      and not exists (
          select 1 from nexo.cad_evento a join nexo.cad_persona pe on pe.id = a.persona_id
          where a.tipo = 'aprobacion' and a.ref = p.id and a.momento <= c.momento
            and pe.rol in ('bodega', 'compras')
            and p.recargo_clp <= coalesce(pe.tope_recargo_clp, 0)
            and (pe.rol = 'compras' or p.recargo_clp = 0));
    if t is not null then raise exception 'Confirmación sin aprobación previa con facultad: %', t; end if;
    select string_agg(a.id, ', ') into t
    from nexo.cad_evento a join nexo.cad_evento p on p.id = a.ref join nexo.cad_persona pe on pe.id = a.persona_id
    where a.tipo = 'aprobacion'
      and (pe.rol not in ('bodega', 'compras') or p.recargo_clp > coalesce(pe.tope_recargo_clp, 0));
    if t is not null then raise exception 'Aprobación por alguien sin facultad para su recargo: %', t; end if;

    -- Toda propuesta tiene su fila en cad_propuesta (la columna que apunta al
    -- evento se busca por nombre: el contrato no la fija).
    select column_name into v_col from information_schema.columns
    where table_schema = 'nexo' and table_name = 'cad_propuesta'
      and column_name in ('evento_id', 'evento', 'propuesta_id', 'propuesta', 'id')
    order by array_position(array['evento_id', 'evento', 'propuesta_id', 'propuesta', 'id']::text[], column_name::text)
    limit 1;
    if v_col is null then raise exception 'cad_propuesta no tiene una columna que apunte al evento'; end if;
    execute format('select string_agg(e.id, '', '') from nexo.cad_evento e
                    where e.tipo in (''solicitud'', ''contraoferta'')
                      and not exists (select 1 from nexo.cad_propuesta p where p.%I::text = e.id)', v_col) into t;
    if t is not null then raise exception 'Propuestas sin fila en cad_propuesta: %', t; end if;

    -- Idempotencia: una clave aceptada aparece una sola vez.
    select string_agg(clave, ', ') into t from (
        select clave from nexo.cad_registro where aceptado group by clave having count(*) > 1) x;
    if t is not null then raise exception 'Claves aceptadas más de una vez en cad_registro: %', t; end if;
    if exists (select 1 from nexo.cad_registro where not aceptado and codigo is null) then
        raise exception 'Hay registros rechazados sin código';
    end if;

    -- La detección ya estaba al día.
    r := nexo.cad_detectar('verificacion');
    if coalesce((r ->> 'ok')::boolean, false) is not true or (r ->> 'cambios') is distinct from '0' then
        raise exception 'La detección no estaba al día: %', r;
    end if;
end
$verificar_motor$;

select 'verificar_motor: OK' as resultado,
       (select count(*) from nexo.cad_desfase where estado = 'vigente') as desfases_vigentes,
       (select count(*) from nexo.cad_bandeja) as acciones_pendientes;
