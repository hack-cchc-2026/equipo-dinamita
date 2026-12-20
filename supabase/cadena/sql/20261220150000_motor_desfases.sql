-- Motor de detección de desfases de Despacho (contrato: supabase/cadena/CONTRATO.md).
-- Agrega al esquema nexo 3 tablas (cad_desfase, cad_propuesta, cad_registro), 2
-- vistas (cad_bandeja, cad_caso_motor), 7 columnas en cad_caso y las funciones
-- cad_detectar, cad_avanzar_reloj, cad_registrar_* y cad_reiniciar, con sus
-- auxiliares internas cad_i_*. Cambia solo el cuerpo de cad_piezas_diff (mismas
-- columnas). Idempotente: se puede ejecutar dos veces. Sin BEGIN/COMMIT.
-- Reversión: revertir_motor.sql.

-- ---------------------------------------------------------------------------
-- Columnas nuevas de cad_caso
-- ---------------------------------------------------------------------------
alter table nexo.cad_caso add column if not exists estado text not null default 'sin_desfase'
    check (estado in ('sin_desfase','abierto','cerrado'));
alter table nexo.cad_caso add column if not exists ciclo integer not null default 0;
alter table nexo.cad_caso add column if not exists abierto_en timestamptz;
alter table nexo.cad_caso add column if not exists cerrado_en timestamptz;
alter table nexo.cad_caso add column if not exists motivo_cierre text;
alter table nexo.cad_caso add column if not exists revision_cierre integer;
alter table nexo.cad_caso add column if not exists creado_por text not null default 'semilla'
    check (creado_por in ('semilla','motor'));

-- ---------------------------------------------------------------------------
-- Tablas nuevas
-- ---------------------------------------------------------------------------
create table if not exists nexo.cad_desfase (
    id bigint generated always as identity primary key,
    caso text not null references nexo.cad_caso(id) on delete cascade,
    ciclo integer not null,
    tipo text not null check (tipo in ('faltante_cantidad','pieza_equivocada','revision_equivocada',
        'entrega_tardia','corte_vencido','aprobacion_caducada')),
    clave text not null,
    estado text not null default 'vigente' check (estado in ('vigente','resuelto')),
    detectado_en timestamptz not null,
    actualizado_en timestamptz not null,
    resuelto_en timestamptz,
    motivo_resolucion text,
    revision_programa integer,
    cifras jsonb not null default '{}'::jsonb,
    resumen text not null,
    check ((estado = 'resuelto') = (resuelto_en is not null))
);
create unique index if not exists cad_desfase_vigente_uq on nexo.cad_desfase (caso, tipo, clave)
    where estado = 'vigente';
create index if not exists cad_desfase_caso_idx on nexo.cad_desfase (caso, estado);

create table if not exists nexo.cad_propuesta (
    evento_id text primary key references nexo.cad_evento(id) on delete cascade,
    caso text not null references nexo.cad_caso(id) on delete cascade,
    ciclo integer not null,
    revision_programa integer,
    carga_version integer,
    canje jsonb,
    cifras jsonb not null
);
create index if not exists cad_propuesta_caso_idx on nexo.cad_propuesta (caso, ciclo);

create table if not exists nexo.cad_registro (
    id bigint generated always as identity primary key,
    clave text,
    funcion text not null,
    caso text,
    aceptado boolean not null,
    codigo text,
    resultado jsonb not null,
    momento timestamptz not null,
    creado timestamptz not null default now()
);
create unique index if not exists cad_registro_clave_uq on nexo.cad_registro (clave) where aceptado;

alter table nexo.cad_desfase enable row level security;
alter table nexo.cad_propuesta enable row level security;
alter table nexo.cad_registro enable row level security;
alter table nexo.cad_desfase owner to nexo_owner;
alter table nexo.cad_propuesta owner to nexo_owner;
alter table nexo.cad_registro owner to nexo_owner;

-- ---------------------------------------------------------------------------
-- cad_piezas_diff: compara contra la última carga informada por planta.
-- ---------------------------------------------------------------------------
create or replace view nexo.cad_piezas_diff with (security_invoker = true) as
with carga as (
    select c.id as caso, c.entrega_id,
           coalesce((select max(x.version) from nexo.cad_carga_pieza x where x.entrega_id = c.entrega_id), 1)
               as version
    from nexo.cad_caso c
    where c.tipo = 'identidad'
)
select c.id as caso, c.oc, c.frente,
       (select p.frente_descripcion from nexo.cad_pieza p where p.oc = c.oc and p.frente = c.frente limit 1)
           as frente_descripcion,
       e.cantidad as acordadas, k.version as carga_version,
       (select count(*) from nexo.cad_carga_pieza x where x.entrega_id = k.entrega_id and x.version = k.version)
           ::integer as en_carga,
       (select count(*) from nexo.cad_pieza p where p.oc = c.oc and p.frente = c.frente)::integer
           as requeridas_frente,
       array(select p.pieza || ' Rev. ' || p.revision from nexo.cad_pieza p
             where p.oc = c.oc and p.frente = c.frente
               and not exists (select 1 from nexo.cad_carga_pieza x
                               where x.entrega_id = k.entrega_id and x.version = k.version
                                 and x.pieza = p.pieza and x.revision = p.revision)
             order by left(p.pieza, 1), substr(p.pieza, 2)::integer) as faltan,
       array(select x.pieza || ' Rev. ' || x.revision from nexo.cad_carga_pieza x
             where x.entrega_id = k.entrega_id and x.version = k.version
               and not exists (select 1 from nexo.cad_pieza p
                               where p.oc = c.oc and p.frente = c.frente
                                 and p.pieza = x.pieza and p.revision = x.revision)
             order by left(x.pieza, 1), substr(x.pieza, 2)::integer, x.revision) as sobran
from nexo.cad_caso c
join carga k on k.caso = c.id
join nexo.cad_entrega e on e.id = c.entrega_id;
alter view nexo.cad_piezas_diff owner to nexo_owner;

-- ---------------------------------------------------------------------------
-- Auxiliares: reloj, calendario y formato
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_i_tz() returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select coalesce((select zona_horaria from nexo.cad_obra order by id limit 1), 'America/Santiago')
$f$;

create or replace function nexo.cad_i_reloj() returns timestamptz
language sql volatile set search_path = pg_catalog, nexo as $f$
    select ahora from nexo.cad_reloj order by obra_id limit 1
$f$;

create or replace function nexo.cad_i_rev() returns integer
language sql volatile set search_path = pg_catalog, nexo as $f$
    select max(revision) from nexo.cad_programa
$f$;

create or replace function nexo.cad_i_rev_actividad(p_actividad integer) returns integer
language sql volatile set search_path = pg_catalog, nexo as $f$
    select max(revision) from nexo.cad_programa where actividad_id = p_actividad
$f$;

create or replace function nexo.cad_i_hm(p timestamptz) returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select to_char(p at time zone nexo.cad_i_tz(), 'YYYY-MM-DD HH24:MI')
$f$;

create or replace function nexo.cad_i_dia_texto(p date) returns text
language sql immutable set search_path = pg_catalog, nexo as $f$
    select case when p is null then null else
        (array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'])[extract(isodow from p)::integer]
        || ' ' || extract(day from p)::integer || '-'
        || (array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'])[extract(month from p)::integer]
    end
$f$;

create or replace function nexo.cad_i_fecha_texto(p timestamptz) returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select case when p is null then null else
        nexo.cad_i_dia_texto((p at time zone nexo.cad_i_tz())::date) || ' '
        || to_char(p at time zone nexo.cad_i_tz(), 'HH24:MI')
    end
$f$;

create or replace function nexo.cad_i_habil(p date) returns boolean
language sql stable set search_path = pg_catalog, nexo as $f$
    select extract(isodow from p) < 6 and not exists (select 1 from nexo.cad_feriado f where f.fecha = p)
$f$;

create or replace function nexo.cad_i_habil_anterior(p date) returns date
language sql stable set search_path = pg_catalog, nexo as $f$
    select max(g.d)::date
    from generate_series((p - 21)::timestamp, (p - 1)::timestamp, interval '1 day') g(d)
    where nexo.cad_i_habil(g.d::date)
$f$;

-- Límite de llegada para el material que se usa el día p: día hábil anterior a
-- recepcion_hasta menos el traslado a piso (mismo cálculo que cad_faltante).
create or replace function nexo.cad_i_limite_dia(p date) returns timestamptz
language sql stable set search_path = pg_catalog, nexo as $f$
    select ((nexo.cad_i_habil_anterior(p) + o.recepcion_hasta) at time zone o.zona_horaria) - o.traslado_a_piso
    from nexo.cad_obra o order by o.id limit 1
$f$;

create or replace function nexo.cad_i_y(p text[]) returns text
language sql immutable set search_path = pg_catalog as $f$
    select case when coalesce(cardinality(p), 0) = 0 then ''
                when cardinality(p) = 1 then p[1]
                else array_to_string(p[1:cardinality(p) - 1], ', ') || ' y ' || p[cardinality(p)] end
$f$;

create or replace function nexo.cad_i_clp(p integer) returns text
language sql immutable set search_path = pg_catalog as $f$
    select '$' || replace(to_char(coalesce(p, 0), 'FM999,999,999,990'), ',', '.')
$f$;

create or replace function nexo.cad_i_corto(p_sku text) returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select case when position(' ST ' in ' ' || m.descripcion || ' ') > 0 then 'ST'
                when position(' RH ' in ' ' || m.descripcion || ' ') > 0 then 'RH'
                else split_part(m.descripcion, ',', 1) end
    from nexo.cad_material m where m.sku = p_sku
$f$;

create or replace function nexo.cad_i_plural(p_unidad text, p_n integer) returns text
language sql immutable set search_path = pg_catalog as $f$
    select case when p_unidad = 'un' then case when p_n = 1 then 'unidad' else 'unidades' end
                when p_n = 1 then p_unidad
                when p_unidad ~ '[aeiou]$' then p_unidad || 's'
                else p_unidad || 'es' end
$f$;

-- '244 planchas ST y 92 RH' a partir de líneas {sku, <campo>}.
create or replace function nexo.cad_i_lista(p_lineas jsonb, p_campo text) returns text
language plpgsql stable set search_path = pg_catalog, nexo as $f$
declare
    v_x jsonb;
    v_partes text[] := '{}';
    v_unidad text := null;
    v_u text;
    v_n integer;
begin
    for v_x in select value from jsonb_array_elements(coalesce(p_lineas, '[]'::jsonb)) loop
        v_n := (v_x ->> p_campo)::integer;
        if v_n is null or v_n = 0 then continue; end if;
        v_u := coalesce(v_x ->> 'unidad', (select unidad from nexo.cad_material where sku = v_x ->> 'sku'));
        if v_unidad is distinct from v_u then
            v_partes := v_partes || format('%s %s %s', v_n, nexo.cad_i_plural(v_u, v_n), nexo.cad_i_corto(v_x ->> 'sku'));
            v_unidad := v_u;
        else
            v_partes := v_partes || format('%s %s', v_n, nexo.cad_i_corto(v_x ->> 'sku'));
        end if;
    end loop;
    return nexo.cad_i_y(v_partes);
end
$f$;

-- ---------------------------------------------------------------------------
-- Auxiliares: personas y contacto
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_i_rol(p_rol text) returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select id from nexo.cad_persona where rol = p_rol order by id limit 1
$f$;

create or replace function nexo.cad_i_contacto_proveedor(p_oc text) returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select pe.id from nexo.cad_oc o join nexo.cad_persona pe on pe.empresa_rut = o.proveedor_rut
    where o.codigo = p_oc and pe.rol in ('proveedor','planta') order by pe.id limit 1
$f$;

create or replace function nexo.cad_i_persona(p_id text) returns jsonb
language sql stable set search_path = pg_catalog, nexo as $f$
    select jsonb_build_object('id', id, 'nombre', nombre, 'rol', rol) from nexo.cad_persona where id = p_id
$f$;

create or replace function nexo.cad_i_quien(p_id text) returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select nombre || ' (' || rol || ')' from nexo.cad_persona where id = p_id
$f$;

create or replace function nexo.cad_i_canal(p_caso text, p_persona text) returns text
language sql stable set search_path = pg_catalog, nexo as $f$
    select coalesce(
        (select e.canal from nexo.cad_evento e
         where e.caso = p_caso and e.persona_id = p_persona and e.canal <> 'sistema'
         order by e.momento desc, e.id desc limit 1),
        (select case when rol = 'planta' then 'telefono' else 'whatsapp' end from nexo.cad_persona where id = p_persona))
$f$;

-- Orden de un material dentro de la OC (línea), para listar ST antes que RH.
create or replace function nexo.cad_i_orden(p_oc text, p_sku text) returns integer
language sql stable set search_path = pg_catalog, nexo as $f$
    select coalesce((select min(linea) from nexo.cad_oc_linea where oc = p_oc and sku = p_sku), 999)
$f$;

create or replace function nexo.cad_i_carga_version(p_entrega text) returns integer
language sql stable set search_path = pg_catalog, nexo as $f$
    select coalesce((select max(version) from nexo.cad_carga_pieza where entrega_id = p_entrega), 1)
$f$;

-- ---------------------------------------------------------------------------
-- Auxiliares: estado de un caso
-- ---------------------------------------------------------------------------

-- Propuesta vigente del ciclo actual: la última solicitud o contraoferta.
create or replace function nexo.cad_i_propuesta(p_caso text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_c nexo.cad_caso%rowtype;
    v_id text; v_version integer; v_tipo text; v_recargo integer; v_momento timestamptz; v_persona text;
    v_rev integer; v_carga integer; v_canje jsonb;
    v_conf text; v_conf_m timestamptz; v_rech text; v_rech_p text; v_rech_rol text;
    v_apr text; v_apr_m timestamptz; v_apr_p text;
    v_obs boolean := false;
    v_tope_com integer;
    v_esperado text;
begin
    select * into v_c from nexo.cad_caso where id = p_caso;
    if not found then return null; end if;
    select e.id, e.version, e.tipo, e.recargo_clp, e.momento, e.persona_id, p.revision_programa, p.carga_version, p.canje
      into v_id, v_version, v_tipo, v_recargo, v_momento, v_persona, v_rev, v_carga, v_canje
    from nexo.cad_evento e join nexo.cad_propuesta p on p.evento_id = e.id
    where e.caso = p_caso and e.tipo in ('solicitud','contraoferta') and p.ciclo = v_c.ciclo
    order by e.version desc limit 1;
    if v_id is null then return null; end if;

    select x.id, x.momento into v_conf, v_conf_m from nexo.cad_evento x
    where x.tipo = 'confirmacion' and x.ref = v_id order by x.momento, x.id limit 1;
    select x.id, x.persona_id, pe.rol into v_rech, v_rech_p, v_rech_rol
    from nexo.cad_evento x join nexo.cad_persona pe on pe.id = x.persona_id
    where x.tipo = 'rechazo' and x.ref = v_id order by x.momento, x.id limit 1;
    select x.id, x.momento, x.persona_id into v_apr, v_apr_m, v_apr_p
    from nexo.cad_evento x join nexo.cad_persona pe on pe.id = x.persona_id
    where x.tipo = 'aprobacion' and x.ref = v_id and pe.rol in ('bodega','compras')
      and v_recargo <= coalesce(pe.tope_recargo_clp, 0)
    order by x.momento, x.id limit 1;

    if v_conf is null then
        if v_c.tipo = 'cantidad' then
            v_obs := v_rev is distinct from nexo.cad_i_rev_actividad(v_c.actividad_id);
        else
            v_obs := v_carga is distinct from nexo.cad_i_carga_version(v_c.entrega_id);
        end if;
    end if;

    v_tope_com := (select coalesce(tope_recargo_clp, 0) from nexo.cad_persona where id = nexo.cad_i_rol('compras'));
    v_esperado := case when v_recargo = 0 then nexo.cad_i_rol('bodega')
                       when v_recargo <= coalesce(v_tope_com, 0) then nexo.cad_i_rol('compras') end;

    return jsonb_build_object(
        'evento', v_id, 'version', v_version, 'tipo', v_tipo, 'recargo_clp', v_recargo,
        'momento', v_momento, 'persona_id', v_persona, 'ciclo', v_c.ciclo,
        'revision_programa', v_rev, 'carga_version', v_carga, 'canje', v_canje,
        'confirmada', v_conf is not null, 'confirmacion_evento', v_conf, 'confirmacion_momento', v_conf_m,
        'rechazada', v_rech is not null, 'rechazo_evento', v_rech, 'rechazada_por_id', v_rech_p,
        'rechazada_por', v_rech_rol,
        'aprobada', v_apr is not null, 'aprobacion_evento', v_apr, 'aprobacion_momento', v_apr_m,
        'aprobado_por', v_apr_p,
        'aprobador_esperado', v_esperado, 'tope_compras', v_tope_com,
        'obsoleta', v_obs);
end
$f$;

-- Diferencia de piezas de un caso de identidad, separando piezas equivocadas de
-- revisiones equivocadas.
create or replace function nexo.cad_i_diff(p_caso text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_d record;
    v_rev jsonb;
    v_fp jsonb;
    v_sp jsonb;
    v_e nexo.cad_entrega%rowtype;
begin
    select d.* into v_d from nexo.cad_piezas_diff d where d.caso = p_caso;
    if v_d.caso is null then return null; end if;
    select e.* into v_e from nexo.cad_entrega e join nexo.cad_caso c on c.entrega_id = e.id where c.id = p_caso;
    with f as (
        select x, split_part(x, ' Rev. ', 1) as cod, split_part(x, ' Rev. ', 2) as rv, o
        from unnest(v_d.faltan) with ordinality u(x, o)
    ), s as (
        select x, split_part(x, ' Rev. ', 1) as cod, split_part(x, ' Rev. ', 2) as rv, o
        from unnest(v_d.sobran) with ordinality u(x, o)
    ), rp as (
        select f.cod, s.rv as cargada, f.rv as requerida, f.o
        from f join s on s.cod = f.cod and s.rv <> f.rv
    )
    select coalesce((select jsonb_agg(jsonb_build_object('pieza', rp.cod, 'cargada', rp.cargada,
                                                         'requerida', rp.requerida,
                                                         'plano', (select p.plano from nexo.cad_pieza p
                                                                   where p.oc = v_d.oc and p.pieza = rp.cod))
                                      order by rp.o) from rp), '[]'::jsonb),
           coalesce((select jsonb_agg(f.x order by f.o) from f where not exists (select 1 from rp where rp.cod = f.cod)),
                    '[]'::jsonb),
           coalesce((select jsonb_agg(s.x order by s.o) from s where not exists (select 1 from rp where rp.cod = s.cod)),
                    '[]'::jsonb)
      into v_rev, v_fp, v_sp;
    return jsonb_build_object(
        'entrega_id', v_e.id, 'frente', v_d.frente, 'frente_descripcion', v_d.frente_descripcion,
        'acordadas', v_d.acordadas, 'en_carga', v_d.en_carga, 'carga_version', v_d.carga_version,
        'faltan', to_jsonb(v_d.faltan), 'sobran', to_jsonb(v_d.sobran),
        'faltan_pieza', v_fp, 'sobran_pieza', v_sp, 'revision', v_rev);
end
$f$;

-- Desfases raíz vigentes de un caso (calculados en vivo).
create or replace function nexo.cad_i_raiz(p_caso text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_c nexo.cad_caso%rowtype;
    v_rev integer := nexo.cad_i_rev();
    v_out jsonb := '[]'::jsonb;
    v_lineas jsonb;
    v_primer date;
    v_hora timestamptz;
    v_limite timestamptz;
    v_nombre text;
    v_total integer;
    v_d jsonb;
    v_txt text;
begin
    select * into v_c from nexo.cad_caso where id = p_caso;
    if not found then return v_out; end if;
    if v_c.tipo = 'cantidad' then
        select min(f.primer_dia_sin_material), min(f.hora_uso), min(f.llegada_limite), min(f.actividad),
               sum(f.faltante)::integer,
               jsonb_agg(jsonb_build_object('sku', f.sku, 'unidad', m.unidad, 'requerido', f.requerido,
                                            'faltante', f.faltante,
                                            'primer_dia_sin_material', f.primer_dia_sin_material::text)
                         order by nexo.cad_i_orden(v_c.oc, f.sku), f.sku)
          into v_primer, v_hora, v_limite, v_nombre, v_total, v_lineas
        from nexo.cad_faltante f join nexo.cad_material m on m.sku = f.sku
        where f.actividad_id = v_c.actividad_id and f.revision = v_rev;
        if v_primer is not null then
            v_out := v_out || jsonb_build_array(jsonb_build_object(
                'tipo', 'faltante_cantidad', 'clave', v_c.actividad_id::text, 'revision_programa', v_rev,
                'cifras', jsonb_build_object('actividad_id', v_c.actividad_id, 'actividad', v_nombre,
                                             'revision_programa', v_rev, 'hora_uso', nexo.cad_i_hm(v_hora),
                                             'primer_dia_sin_material', v_primer::text,
                                             'llegada_limite', nexo.cad_i_hm(v_limite),
                                             'lineas', v_lineas, 'total_faltante', v_total),
                'resumen', format('Faltan %s para %s: primer día sin material el %s (programa rev %s).',
                                  nexo.cad_i_lista(v_lineas, 'faltante'), v_nombre,
                                  nexo.cad_i_dia_texto(v_primer), v_rev)));
        end if;
    else
        v_d := nexo.cad_i_diff(p_caso);
        if v_d is null then return v_out; end if;
        if jsonb_array_length(v_d -> 'faltan_pieza') > 0 or jsonb_array_length(v_d -> 'sobran_pieza') > 0 then
            v_txt := format('A la carga v%s de %s', v_d ->> 'carga_version', v_d ->> 'entrega_id');
            if jsonb_array_length(v_d -> 'faltan_pieza') > 0 then
                v_txt := v_txt || format(' le falta %s',
                    nexo.cad_i_y(array(select 'la ' || x from jsonb_array_elements_text(v_d -> 'faltan_pieza') x)));
            end if;
            if jsonb_array_length(v_d -> 'sobran_pieza') > 0 then
                v_txt := v_txt || case when jsonb_array_length(v_d -> 'faltan_pieza') > 0 then ' y' else '' end
                    || format(' trae %s, que no es del frente %s',
                        nexo.cad_i_y(array(select 'la ' || x from jsonb_array_elements_text(v_d -> 'sobran_pieza') x)),
                        v_d ->> 'frente');
            end if;
            v_out := v_out || jsonb_build_array(jsonb_build_object(
                'tipo', 'pieza_equivocada', 'clave', 'piezas', 'revision_programa', null,
                'cifras', jsonb_build_object('entrega_id', v_d -> 'entrega_id', 'frente', v_d -> 'frente',
                                             'carga_version', v_d -> 'carga_version',
                                             'faltan', v_d -> 'faltan_pieza', 'sobran', v_d -> 'sobran_pieza'),
                'resumen', v_txt || '.'));
        end if;
        if jsonb_array_length(v_d -> 'revision') > 0 then
            v_out := v_out || jsonb_build_array(jsonb_build_object(
                'tipo', 'revision_equivocada', 'clave', 'revision', 'revision_programa', null,
                'cifras', jsonb_build_object('entrega_id', v_d -> 'entrega_id', 'frente', v_d -> 'frente',
                                             'carga_version', v_d -> 'carga_version', 'piezas', v_d -> 'revision'),
                'resumen', format('La carga v%s de %s trae %s.', v_d ->> 'carga_version', v_d ->> 'entrega_id',
                    nexo.cad_i_y(array(select format('la %s en Rev. %s y el plano %s pide Rev. %s',
                                                     r ->> 'pieza', r ->> 'cargada', r ->> 'plano', r ->> 'requerida')
                                       from jsonb_array_elements(v_d -> 'revision') r)))));
        end if;
    end if;
    return v_out;
end
$f$;

-- Aprobaciones del ciclo que apuntan a una versión que ya no es la vigente,
-- mientras la vigente no tenga aprobación propia.
create or replace function nexo.cad_i_caducadas(p_caso text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_p jsonb := nexo.cad_i_propuesta(p_caso);
    v_vigente text;
begin
    if v_p is not null and not (v_p ->> 'obsoleta')::boolean then
        if (v_p ->> 'aprobada')::boolean then return '[]'::jsonb; end if;
        v_vigente := v_p ->> 'evento';
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object('aprobacion', a.id, 'version_aprobada', q.version,
                                            'version_vigente', case when v_vigente is not null then (v_p -> 'version') end,
                                            'aprobado_por', a.persona_id,
                                            'momento', nexo.cad_i_hm(a.momento))
                         order by a.momento, a.id)
        from nexo.cad_evento a
        join nexo.cad_evento q on q.id = a.ref
        join nexo.cad_propuesta pp on pp.evento_id = q.id
        join nexo.cad_caso c on c.id = q.caso
        where a.tipo = 'aprobacion' and q.caso = p_caso and pp.ciclo = c.ciclo
          and (v_vigente is null or q.id <> v_vigente)), '[]'::jsonb);
end
$f$;

-- Desfases derivados de un caso abierto: entrega_tardia, corte_vencido y
-- aprobacion_caducada.
create or replace function nexo.cad_i_derivados(p_caso text, p_raiz jsonb) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_c nexo.cad_caso%rowtype;
    v_o nexo.cad_obra%rowtype;
    v_reloj timestamptz := nexo.cad_i_reloj();
    v_rev integer := nexo.cad_i_rev();
    v_out jsonb := '[]'::jsonb;
    v_claves text[] := '{}';
    v_p jsonb;
    v_r record;
    v_lim timestamptz;
    v_cierre timestamptz;
    v_viable boolean; v_umc timestamptz; v_motivo text; v_transporte text;
    v_a jsonb;
begin
    select * into v_c from nexo.cad_caso where id = p_caso;
    select * into v_o from nexo.cad_obra order by id limit 1;
    v_p := nexo.cad_i_propuesta(p_caso);
    if v_p is not null and (v_p ->> 'obsoleta')::boolean then v_p := null; end if;

    -- (i) Entregas que llegan después del límite del primer día sin material.
    if v_c.tipo = 'cantidad' and jsonb_array_length(p_raiz) > 0 then
        for v_r in
            select v.entrega_id, v.tramo, v.sku, v.pendiente, v.llegada, f.primer_dia_sin_material as dia
            from nexo.cad_entrega_vigente v
            join nexo.cad_faltante f on f.actividad_id = v.actividad_id and f.sku = v.sku and f.revision = v_rev
            where v.actividad_id = v_c.actividad_id and v.oc = v_c.oc and v.pendiente > 0
              and f.primer_dia_sin_material is not null
            order by v.entrega_id, v.tramo
        loop
            v_lim := nexo.cad_i_limite_dia(v_r.dia);
            if v_r.llegada > v_lim then
                v_claves := v_claves || (v_r.entrega_id || ':' || v_r.tramo);
                v_out := v_out || jsonb_build_array(jsonb_build_object(
                    'tipo', 'entrega_tardia', 'clave', v_r.entrega_id || ':' || v_r.tramo, 'revision_programa', v_rev,
                    'cifras', jsonb_build_object('entrega_id', v_r.entrega_id, 'tramo', v_r.tramo, 'sku', v_r.sku,
                                                 'pendiente', v_r.pendiente, 'llegada', nexo.cad_i_hm(v_r.llegada),
                                                 'llegada_limite', nexo.cad_i_hm(v_lim),
                                                 'primer_dia_sin_material', v_r.dia::text,
                                                 'motivo', 'llega_despues_del_limite'),
                    'resumen', format('%s (%s, %s %s) llega el %s, después del límite del %s.',
                                      v_r.entrega_id, v_r.tramo, v_r.pendiente, nexo.cad_i_corto(v_r.sku),
                                      nexo.cad_i_fecha_texto(v_r.llegada), nexo.cad_i_fecha_texto(v_lim))));
            end if;
        end loop;
    end if;

    -- (ii) Entregas cuyo día de llegada cerró la recepción sin guía.
    for v_r in
        select v.entrega_id, v.tramo, v.sku, v.pendiente, v.llegada
        from nexo.cad_entrega_vigente v
        where v.estado = 'por_recibir' and v.pendiente > 0
          and ((v_c.tipo = 'identidad' and v.entrega_id = v_c.entrega_id)
               or (v_c.tipo = 'cantidad' and v.actividad_id = v_c.actividad_id and v.oc = v_c.oc))
        order by v.entrega_id, v.tramo
    loop
        v_cierre := (((v_r.llegada at time zone v_o.zona_horaria)::date + v_o.recepcion_hasta) at time zone v_o.zona_horaria);
        if v_r.llegada <= v_reloj and v_reloj > v_cierre
           and not ((v_r.entrega_id || ':' || v_r.tramo) = any(v_claves)) then
            v_claves := v_claves || (v_r.entrega_id || ':' || v_r.tramo);
            v_out := v_out || jsonb_build_array(jsonb_build_object(
                'tipo', 'entrega_tardia', 'clave', v_r.entrega_id || ':' || v_r.tramo, 'revision_programa', v_rev,
                'cifras', jsonb_build_object('entrega_id', v_r.entrega_id, 'tramo', v_r.tramo, 'sku', v_r.sku,
                                             'pendiente', v_r.pendiente, 'llegada', nexo.cad_i_hm(v_r.llegada),
                                             'cierre_recepcion', nexo.cad_i_hm(v_cierre), 'motivo', 'sin_guia'),
                'resumen', format('%s (%s) debía llegar el %s y no hay guía: la recepción cerró el %s.',
                                  v_r.entrega_id, v_r.tramo, nexo.cad_i_fecha_texto(v_r.llegada),
                                  nexo.cad_i_fecha_texto(v_cierre))));
        end if;
    end loop;

    -- Corte vencido: hay desfase raíz, la propuesta no está confirmada y ya no es viable.
    select viable, ultimo_momento_cambio, motivo, transporte into v_viable, v_umc, v_motivo, v_transporte
    from nexo.cad_viabilidad where caso = p_caso;
    if jsonb_array_length(p_raiz) > 0 and (v_p is null or not (v_p ->> 'confirmada')::boolean)
       and v_viable is false then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
            'tipo', 'corte_vencido', 'clave', 'corte', 'revision_programa', v_rev,
            'cifras', jsonb_build_object('motivo', v_motivo, 'ultimo_momento_cambio', nexo.cad_i_hm(v_umc),
                                         'transporte', v_transporte),
            'resumen', format('%s (último momento para cambiar el despacho: %s).', v_motivo,
                              nexo.cad_i_fecha_texto(v_umc))));
    end if;

    -- Aprobaciones caducadas.
    for v_a in select value from jsonb_array_elements(nexo.cad_i_caducadas(p_caso)) loop
        v_out := v_out || jsonb_build_array(jsonb_build_object(
            'tipo', 'aprobacion_caducada', 'clave', v_a ->> 'aprobacion', 'revision_programa', v_rev,
            'cifras', v_a,
            'resumen', format('La aprobación de %s era para la v%s%s.', nexo.cad_i_quien(v_a ->> 'aprobado_por'),
                              v_a ->> 'version_aprobada',
                              case when v_a ->> 'version_vigente' is not null
                                   then '; la vigente es la v' || (v_a ->> 'version_vigente')
                                   else ' y ya no hay propuesta vigente' end)));
    end loop;
    return v_out;
end
$f$;

-- ---------------------------------------------------------------------------
-- Cifras de una propuesta (sugerida o registrada)
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_i_cifras_cantidad(p_caso text, p_evento text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_c nexo.cad_caso%rowtype;
    v_tz text := nexo.cad_i_tz();
    v_rev integer := nexo.cad_i_rev();
    v_hora timestamptz; v_limite timestamptz; v_nombre text; v_primer date; v_revfila integer;
    v_umc timestamptz;
    v_lineas jsonb := '[]'::jsonb;
    v_sin text[] := '{}';
    v_f record;
    v_t record;
    v_cant integer;
    v_lleg timestamptz;
    v_out jsonb;
begin
    select * into v_c from nexo.cad_caso where id = p_caso;
    select min(f.hora_uso), min(f.llegada_limite), min(f.actividad), min(f.primer_dia_sin_material), min(f.revision_fila)
      into v_hora, v_limite, v_nombre, v_primer, v_revfila
    from nexo.cad_faltante f where f.actividad_id = v_c.actividad_id and f.revision = v_rev;
    select ultimo_momento_cambio into v_umc from nexo.cad_viabilidad where caso = p_caso;

    if p_evento is null then
        for v_f in
            select f.*, m.unidad from nexo.cad_faltante f join nexo.cad_material m on m.sku = f.sku
            where f.actividad_id = v_c.actividad_id and f.revision = v_rev and f.faltante > 0
            order by nexo.cad_i_orden(v_c.oc, f.sku), f.sku
        loop
            select v.entrega_id, v.llegada, e.cantidad into v_t
            from nexo.cad_entrega_vigente v join nexo.cad_entrega e on e.id = v.entrega_id
            where v.actividad_id = v_c.actividad_id and v.oc = v_c.oc and v.sku = v_f.sku
              and v.tramo = 'base' and v.estado = 'por_recibir'
            order by v.llegada, v.entrega_id limit 1;
            if v_t.entrega_id is null then
                v_sin := v_sin || v_f.sku;
                v_cant := null; v_lleg := null;
            else
                v_cant := least(v_f.faltante, v_t.cantidad);
                v_lleg := ((v_f.llegada_limite at time zone v_tz)::date + (v_t.llegada at time zone v_tz)::time)
                          at time zone v_tz;
                if v_lleg > v_f.llegada_limite then v_lleg := v_f.llegada_limite; end if;
            end if;
            v_lineas := v_lineas || jsonb_build_array(jsonb_build_object(
                'sku', v_f.sku, 'unidad', v_f.unidad, 'entrega_id', v_t.entrega_id,
                'llegada_plan', nexo.cad_i_hm(v_t.llegada),
                'requerido', v_f.requerido, 'reservado', v_f.reservado_propio, 'libre', v_f.libre_asignado,
                'a_tiempo', v_f.entradas_a_tiempo, 'faltante', v_f.faltante,
                'cantidad', v_cant, 'llegada', nexo.cad_i_hm(v_lleg)));
            v_t := null;
        end loop;
    else
        select coalesce(jsonb_agg(jsonb_build_object(
                   'sku', l.sku, 'unidad', m.unidad, 'entrega_id', el.entrega_id,
                   'llegada_plan', nexo.cad_i_hm(e.llegada),
                   'requerido', f.requerido, 'reservado', f.reservado_propio, 'libre', f.libre_asignado,
                   'a_tiempo', f.entradas_a_tiempo, 'faltante', coalesce(f.faltante, 0),
                   'cantidad', el.cantidad, 'llegada', nexo.cad_i_hm(el.llegada)) order by l.linea, l.sku, el.entrega_id),
               '[]'::jsonb)
          into v_lineas
        from nexo.cad_evento_linea el
        join nexo.cad_entrega e on e.id = el.entrega_id
        join nexo.cad_oc_linea l on l.oc = e.oc and l.linea = e.linea
        join nexo.cad_material m on m.sku = l.sku
        left join nexo.cad_faltante f on f.actividad_id = v_c.actividad_id and f.sku = l.sku and f.revision = v_rev
        where el.evento_id = p_evento;
    end if;

    v_out := jsonb_build_object(
        'actividad_id', v_c.actividad_id, 'actividad', v_nombre, 'revision_programa', v_revfila,
        'hora_uso', nexo.cad_i_hm(v_hora), 'primer_dia_sin_material', v_primer::text,
        'llegada_limite', nexo.cad_i_hm(v_limite), 'ultimo_momento_cambio', nexo.cad_i_hm(v_umc),
        'lineas', v_lineas,
        'total_faltante', coalesce((select sum((x ->> 'faltante')::integer) from jsonb_array_elements(v_lineas) x), 0),
        'total_cantidad', coalesce((select sum((x ->> 'cantidad')::integer) from jsonb_array_elements(v_lineas) x), 0));
    if cardinality(v_sin) > 0 then
        v_out := v_out || jsonb_build_object('sin_entrega_pendiente', to_jsonb(v_sin));
    end if;
    return v_out;
end
$f$;

create or replace function nexo.cad_i_cifras_identidad(p_caso text, p_evento text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_d jsonb := nexo.cad_i_diff(p_caso);
    v_canje jsonb := '[]'::jsonb;
    v_fp text[]; v_sp text[];
    v_i integer;
    v_r jsonb;
    v_e nexo.cad_entrega%rowtype;
    v_transporte text; v_hora timestamptz; v_umc timestamptz;
begin
    if v_d is null then return null; end if;
    select e.* into v_e from nexo.cad_entrega e where e.id = v_d ->> 'entrega_id';
    select transporte, hora_uso, ultimo_momento_cambio into v_transporte, v_hora, v_umc
    from nexo.cad_viabilidad where caso = p_caso;
    if p_evento is not null then
        v_canje := (select canje from nexo.cad_propuesta where evento_id = p_evento);
    end if;
    if p_evento is null or v_canje is null then
        v_canje := '[]'::jsonb;
        v_fp := array(select x from jsonb_array_elements_text(v_d -> 'faltan_pieza') x);
        v_sp := array(select x from jsonb_array_elements_text(v_d -> 'sobran_pieza') x);
        for v_i in 1 .. greatest(coalesce(cardinality(v_fp), 0), coalesce(cardinality(v_sp), 0)) loop
            v_canje := v_canje || jsonb_build_array(jsonb_build_object('quitar', v_sp[v_i], 'poner', v_fp[v_i]));
        end loop;
        for v_r in select value from jsonb_array_elements(v_d -> 'revision') loop
            v_canje := v_canje || jsonb_build_array(jsonb_build_object(
                'quitar', (v_r ->> 'pieza') || ' Rev. ' || (v_r ->> 'cargada'),
                'poner', (v_r ->> 'pieza') || ' Rev. ' || (v_r ->> 'requerida')));
        end loop;
    end if;
    return jsonb_build_object(
        'entrega_id', v_d -> 'entrega_id', 'frente', v_d -> 'frente', 'frente_descripcion', v_d -> 'frente_descripcion',
        'acordadas', v_d -> 'acordadas', 'en_carga', v_d -> 'en_carga',
        'saldo_sin_fecha', (v_d ->> 'acordadas')::integer - (v_d ->> 'en_carga')::integer,
        'carga_version', v_d -> 'carga_version', 'faltan', v_d -> 'faltan', 'sobran', v_d -> 'sobran',
        'canje', v_canje, 'revision_equivocada', v_d -> 'revision',
        'corte', nexo.cad_i_hm(coalesce(v_e.corte_cambio, v_umc)), 'transporte', v_transporte,
        'hora_uso', nexo.cad_i_hm(v_hora));
end
$f$;

create or replace function nexo.cad_i_propuesta_sugerida(p_caso text) returns jsonb
language sql volatile set search_path = pg_catalog, nexo as $f$
    select case c.tipo when 'cantidad' then nexo.cad_i_cifras_cantidad(c.id, null)
                       else nexo.cad_i_cifras_identidad(c.id, null) end
    from nexo.cad_caso c where c.id = p_caso
$f$;

create or replace function nexo.cad_i_canje_texto(p_canje jsonb) returns text
language sql immutable set search_path = pg_catalog as $f$
    select nexo.cad_i_y(array(
        select concat_ws(' y ',
                         case when x ->> 'quitar' is not null then 'quitar la ' || (x ->> 'quitar') end,
                         case when x ->> 'poner' is not null then 'poner la ' || (x ->> 'poner') end)
        from jsonb_array_elements(coalesce(p_canje, '[]'::jsonb)) with ordinality t(x, o) order by o))
$f$;

-- ---------------------------------------------------------------------------
-- Bandeja de acciones
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_i_fila(p_caso text, p_accion text, p_sufijo text, p_desfase text,
                                           p_contacto text, p_copia text, p_aprobador text, p_aprobada boolean,
                                           p_version integer, p_recargo integer, p_vence timestamptz,
                                           p_cifras jsonb, p_hechos text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_reloj timestamptz := nexo.cad_i_reloj();
    v_ct nexo.cad_persona%rowtype;
    v_cp nexo.cad_persona%rowtype;
    v_ap nexo.cad_persona%rowtype;
begin
    select * into v_ct from nexo.cad_persona where id = p_contacto;
    select * into v_cp from nexo.cad_persona where id = p_copia;
    select * into v_ap from nexo.cad_persona where id = p_aprobador;
    return jsonb_build_object(
        'accion_id', p_caso || ':' || p_accion || coalesce(':' || p_sufijo, ''),
        'desfase', p_desfase, 'accion', p_accion,
        'contacto_id', v_ct.id, 'contacto_nombre', v_ct.nombre, 'contacto_rol', v_ct.rol,
        'contacto_canal', nexo.cad_i_canal(p_caso, v_ct.id), 'contacto_telefono', v_ct.telefono,
        'copia_id', v_cp.id, 'copia_nombre', v_cp.nombre, 'copia_rol', v_cp.rol,
        'aprobador_id', v_ap.id, 'aprobador_nombre', v_ap.nombre, 'aprobador_rol', v_ap.rol,
        'aprobada', coalesce(p_aprobada, false), 'propuesta_version', p_version, 'recargo_clp', coalesce(p_recargo, 0),
        'vence', p_vence, 'vence_texto', nexo.cad_i_fecha_texto(p_vence),
        'vencida', coalesce(p_vence < v_reloj, false),
        'cifras', coalesce(p_cifras, '{}'::jsonb), 'hechos', p_hechos, 'ahora', v_reloj);
end
$f$;

create or replace function nexo.cad_i_bandeja_caso(p_caso text) returns setof jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_c nexo.cad_caso%rowtype;
    v_p jsonb;
    v_pv jsonb;
    v_raiz jsonb;
    v_has boolean;
    v_viable boolean; v_umc timestamptz; v_vmotivo text; v_hora timestamptz; v_transporte text;
    v_bod text := nexo.cad_i_rol('bodega');
    v_com text := nexo.cad_i_rol('compras');
    v_ter text := nexo.cad_i_rol('terreno');
    v_prov text;
    v_desf text;
    v_cif jsonb;
    v_lin jsonb;
    v_total integer;
    v_vence timestamptz;
    v_r record;
    v_g record;
    v_motivo text;
    v_version integer;
    v_recargo integer;
    v_aprobador text;
    v_ev text;
    v_txt text;
    v_primer date;
begin
    select * into v_c from nexo.cad_caso where id = p_caso;
    if not found or v_c.estado <> 'abierto' then return; end if;
    v_prov := nexo.cad_i_contacto_proveedor(v_c.oc);
    v_p := nexo.cad_i_propuesta(p_caso);
    v_pv := case when v_p is not null and not (v_p ->> 'obsoleta')::boolean then v_p end;
    v_raiz := nexo.cad_i_raiz(p_caso);
    v_has := jsonb_array_length(v_raiz) > 0;
    select viable, ultimo_momento_cambio, motivo, hora_uso, transporte
      into v_viable, v_umc, v_vmotivo, v_hora, v_transporte
    from nexo.cad_viabilidad where caso = p_caso;
    v_desf := coalesce(v_raiz -> 0 ->> 'tipo',
        (select d.tipo from nexo.cad_desfase d
         where d.caso = p_caso and d.ciclo = v_c.ciclo
           and d.tipo in ('faltante_cantidad','pieza_equivocada','revision_equivocada')
         order by d.detectado_en desc, d.id desc limit 1),
        case v_c.tipo when 'cantidad' then 'faltante_cantidad' else 'pieza_equivocada' end);
    v_version := (v_pv ->> 'version')::integer;
    v_recargo := coalesce((v_pv ->> 'recargo_clp')::integer, 0);
    v_ev := v_pv ->> 'evento';
    v_aprobador := case when v_pv is null then v_bod
                        when (v_pv ->> 'aprobada')::boolean then v_pv ->> 'aprobado_por'
                        else v_pv ->> 'aprobador_esperado' end;
    if v_c.tipo = 'cantidad' then
        select min(f.primer_dia_sin_material) into v_primer
        from nexo.cad_faltante f where f.actividad_id = v_c.actividad_id and f.revision = nexo.cad_i_rev();
    end if;

    -- 1-3. Propuesta confirmada: recibir, reponer.
    if v_pv is not null and (v_pv ->> 'confirmada')::boolean then
        if v_c.tipo = 'cantidad' then
            select jsonb_agg(jsonb_build_object('entrega_id', v.entrega_id, 'tramo', v.tramo, 'sku', v.sku,
                                                'cantidad', v.pendiente, 'llegada', nexo.cad_i_hm(v.llegada))
                             order by v.llegada, v.linea, v.sku),
                   sum(v.pendiente)::integer, min(v.llegada)
              into v_lin, v_total, v_vence
            from nexo.cad_entrega_vigente v
            where v.propuesta_id = v_ev and v.tramo = 'adelanto' and v.estado = 'por_recibir';
            if v_lin is not null then
                return next nexo.cad_i_fila(p_caso, 'recibir', 'v' || v_version, v_desf, v_bod, v_ter,
                    v_aprobador, true, v_version, v_recargo, v_vence,
                    jsonb_build_object('lineas', v_lin, 'total', v_total),
                    format('Llegan %s adelantadas el %s (%s en total). Bodega verifica la guía: solo lo aceptado entra al stock.',
                           nexo.cad_i_lista(v_lin, 'cantidad'), nexo.cad_i_fecha_texto(v_vence), v_total));
            end if;
        elsif not v_has then
            v_cif := nexo.cad_i_cifras_identidad(p_caso, v_ev);
            select e.llegada into v_vence from nexo.cad_entrega e where e.id = v_c.entrega_id;
            return next nexo.cad_i_fila(p_caso, 'recibir', 'v' || v_version, v_desf, v_bod, v_ter,
                v_aprobador, true, v_version, v_recargo, v_vence, v_cif,
                format('%s confirmó la carga v%s de %s: %s de %s piezas, frente %s completo. Quedan %s sin fecha. Llega el %s.',
                       nexo.cad_i_quien(v_prov), v_cif ->> 'carga_version', v_c.entrega_id, v_cif ->> 'en_carga',
                       v_cif ->> 'acordadas', v_c.frente, v_cif ->> 'saldo_sin_fecha', nexo.cad_i_fecha_texto(v_vence)));
        end if;
        for v_r in
            select v.entrega_id, v.tramo, v.sku, v.pendiente
            from nexo.cad_entrega_vigente v
            where v.propuesta_id = v_ev and v.estado = 'por_reponer'
            order by v.entrega_id, v.tramo
        loop
            select r.folio, r.motivo into v_g from nexo.cad_recepcion r
            where r.entrega_id = v_r.entrega_id and r.tramo = v_r.tramo and r.rechazado > 0
            order by r.momento desc limit 1;
            v_lin := jsonb_build_array(jsonb_build_object('entrega_id', v_r.entrega_id, 'tramo', v_r.tramo,
                'sku', v_r.sku, 'por_reponer', v_r.pendiente, 'folio', v_g.folio, 'motivo', v_g.motivo));
            return next nexo.cad_i_fila(p_caso, 'reponer', v_r.entrega_id, v_desf, v_prov, v_com,
                v_aprobador, true, v_version, v_recargo,
                case when v_primer is not null then
                    ((v_primer + (select jornada_inicio from nexo.cad_obra order by id limit 1))
                     at time zone nexo.cad_i_tz()) end,
                jsonb_build_object('lineas', v_lin, 'total', v_r.pendiente),
                format('La guía %s trajo %s %s rechazadas (%s). %s debe reponerlas; compras sigue el reclamo.',
                       v_g.folio, v_r.pendiente, nexo.cad_i_corto(v_r.sku), coalesce(v_g.motivo, 'sin motivo'),
                       nexo.cad_i_quien(v_prov)));
            v_g := null;
        end loop;
        if v_has then
            v_cif := case v_c.tipo when 'cantidad' then nexo.cad_i_cifras_cantidad(p_caso, v_ev)
                                   else nexo.cad_i_cifras_identidad(p_caso, null) end;
            v_motivo := case v_c.tipo when 'cantidad'
                then format('La propuesta v%s confirmada ya no cubre el programa rev %s', v_version, nexo.cad_i_rev())
                else format('La carga corregida v%s todavía no coincide con el frente %s', v_cif ->> 'carga_version', v_c.frente) end;
            return next nexo.cad_i_fila(p_caso, 'escalar', 'v' || v_version, v_desf,
                case v_c.tipo when 'cantidad' then v_com else v_ter end, v_bod,
                v_aprobador, true, v_version, v_recargo,
                case v_c.tipo when 'cantidad' then (select min(hora_uso) from nexo.cad_faltante
                                                    where actividad_id = v_c.actividad_id and revision = nexo.cad_i_rev())
                              else v_hora end,
                v_cif || jsonb_build_object('motivo', v_motivo),
                v_motivo || '. ' || (v_raiz -> 0 ->> 'resumen'));
        end if;
        return;
    end if;

    if not v_has then return; end if;

    -- 4. Sin propuesta confirmada y con desfase.
    v_cif := case v_c.tipo when 'cantidad' then nexo.cad_i_cifras_cantidad(p_caso, v_ev)
                           else nexo.cad_i_cifras_identidad(p_caso, v_ev) end;
    v_motivo := null;
    if v_pv is not null and (v_pv ->> 'rechazada')::boolean then
        v_motivo := format('%s rechazó la propuesta v%s', nexo.cad_i_quien(v_pv ->> 'rechazada_por_id'), v_version);
    elsif v_viable is false then
        v_motivo := v_vmotivo;
        v_desf := 'corte_vencido';
    elsif v_pv is not null and v_pv ->> 'aprobador_esperado' is null then
        v_motivo := format('El recargo de %s supera el tope de compras (%s)', nexo.cad_i_clp(v_recargo),
                           nexo.cad_i_clp((v_pv ->> 'tope_compras')::integer));
    elsif v_pv is null and v_c.tipo = 'cantidad' and v_cif ? 'sin_entrega_pendiente' then
        v_motivo := format('No hay entrega del plan que adelantar para %s: es una compra nueva',
                           nexo.cad_i_y(array(select nexo.cad_i_corto(x)
                                              from jsonb_array_elements_text(v_cif -> 'sin_entrega_pendiente') x)));
    end if;

    if v_motivo is not null then
        if v_c.tipo = 'cantidad' then
            v_txt := format('%s. Faltan %s para partir %s el %s (programa rev %s). Compras decide.',
                            v_motivo, nexo.cad_i_lista(v_cif -> 'lineas', 'faltante'), v_cif ->> 'actividad',
                            nexo.cad_i_fecha_texto((select min(hora_uso) from nexo.cad_faltante
                                                    where actividad_id = v_c.actividad_id and revision = nexo.cad_i_rev())),
                            v_cif ->> 'revision_programa');
        else
            v_txt := format('%s. %s Terreno acuerda otro turno con bodega; el montaje es el %s.',
                            v_motivo, v_raiz -> 0 ->> 'resumen', nexo.cad_i_fecha_texto(v_hora));
        end if;
        return next nexo.cad_i_fila(p_caso, 'escalar', coalesce('v' || v_version, 'c' || v_c.ciclo), v_desf,
            case v_c.tipo when 'cantidad' then v_com else v_ter end, v_bod,
            v_aprobador, coalesce((v_pv ->> 'aprobada')::boolean, false), v_version, v_recargo,
            case v_c.tipo when 'cantidad' then (select min(hora_uso) from nexo.cad_faltante
                                                where actividad_id = v_c.actividad_id and revision = nexo.cad_i_rev())
                          else v_hora end,
            v_cif || jsonb_build_object('motivo', v_motivo), v_txt);
        return;
    end if;

    if v_pv is null then
        if v_c.tipo = 'cantidad' then
            v_txt := format('Faltan %s para partir %s el %s (programa rev %s).',
                            nexo.cad_i_lista(v_cif -> 'lineas', 'faltante'), v_cif ->> 'actividad',
                            nexo.cad_i_fecha_texto((select min(hora_uso) from nexo.cad_faltante
                                                    where actividad_id = v_c.actividad_id and revision = nexo.cad_i_rev())),
                            v_cif ->> 'revision_programa');
            if v_primer is not null and v_primer::text <> left(v_cif ->> 'hora_uso', 10) then
                v_txt := left(v_txt, -1) || format('; el primer día sin material es el %s.', nexo.cad_i_dia_texto(v_primer));
            end if;
            v_txt := v_txt || format(' La entrega del plan llega el %s. Hay que %s al %s; el proveedor acepta cambios hasta el %s.',
                nexo.cad_i_fecha_texto((select min((x ->> 'llegada_plan')::timestamp at time zone nexo.cad_i_tz())
                                        from jsonb_array_elements(v_cif -> 'lineas') x)),
                case when (v_cif ->> 'total_cantidad') = (v_cif ->> 'total_faltante') then 'adelantarlas'
                     else 'adelantar ' || nexo.cad_i_lista(v_cif -> 'lineas', 'cantidad') end,
                nexo.cad_i_fecha_texto((select min((x ->> 'llegada')::timestamp at time zone nexo.cad_i_tz())
                                        from jsonb_array_elements(v_cif -> 'lineas') x)),
                nexo.cad_i_fecha_texto(v_umc));
        else
            v_txt := format('%s ofrece %s de las %s piezas acordadas para %s (carga v%s). %s Hay que pedir: %s, antes del %s.',
                            nexo.cad_i_quien(v_prov), v_cif ->> 'en_carga', v_cif ->> 'acordadas', v_c.entrega_id,
                            v_cif ->> 'carga_version',
                            (select string_agg(x ->> 'resumen', ' ') from jsonb_array_elements(v_raiz) x),
                            nexo.cad_i_canje_texto(v_cif -> 'canje'), nexo.cad_i_fecha_texto(v_umc));
        end if;
        return next nexo.cad_i_fila(p_caso, 'proponer', 'c' || v_c.ciclo, v_desf, v_bod, null,
            v_bod, false, null, 0, v_umc, v_cif, v_txt);
        return;
    end if;

    if not (v_pv ->> 'aprobada')::boolean then
        if jsonb_array_length(nexo.cad_i_caducadas(p_caso)) > 0 then v_desf := 'aprobacion_caducada'; end if;
        if v_c.tipo = 'cantidad' then
            v_txt := format('La propuesta v%s pide %s para el %s (faltan %s).',
                            v_version, nexo.cad_i_lista(v_cif -> 'lineas', 'cantidad'),
                            nexo.cad_i_fecha_texto((select min((x ->> 'llegada')::timestamp at time zone nexo.cad_i_tz())
                                                    from jsonb_array_elements(v_cif -> 'lineas') x)),
                            nexo.cad_i_lista(v_cif -> 'lineas', 'faltante'));
        else
            v_txt := format('La propuesta v%s pide a planta %s en %s.', v_version,
                            nexo.cad_i_canje_texto(v_cif -> 'canje'), v_c.entrega_id);
        end if;
        if v_desf = 'aprobacion_caducada' then
            v_txt := v_txt || ' La aprobación anterior caducó con esta versión.';
        end if;
        v_txt := v_txt || format(' La aprueba %s, %s. Plazo: %s.',
            coalesce(nexo.cad_i_quien(v_pv ->> 'aprobador_esperado'), 'nadie'),
            case when v_recargo = 0 then 'sin recargo' else 'con recargo de ' || nexo.cad_i_clp(v_recargo) end,
            nexo.cad_i_fecha_texto(v_umc));
        return next nexo.cad_i_fila(p_caso, 'aprobar', 'v' || v_version, v_desf, v_pv ->> 'aprobador_esperado', null,
            v_pv ->> 'aprobador_esperado', false, v_version, v_recargo, v_umc, v_cif, v_txt);
        return;
    end if;

    if v_c.tipo = 'cantidad' then
        v_txt := format('%s aprobó la propuesta v%s: %s el %s. Falta que %s confirme antes del %s.',
                        nexo.cad_i_quien(v_pv ->> 'aprobado_por'), v_version,
                        nexo.cad_i_lista(v_cif -> 'lineas', 'cantidad'),
                        nexo.cad_i_fecha_texto((select min((x ->> 'llegada')::timestamp at time zone nexo.cad_i_tz())
                                                from jsonb_array_elements(v_cif -> 'lineas') x)),
                        nexo.cad_i_quien(v_prov), nexo.cad_i_fecha_texto(v_umc));
    else
        v_txt := format('%s aprobó la propuesta v%s: %s. Falta que %s confirme la carga corregida antes del %s.',
                        nexo.cad_i_quien(v_pv ->> 'aprobado_por'), v_version, nexo.cad_i_canje_texto(v_cif -> 'canje'),
                        nexo.cad_i_quien(v_prov), nexo.cad_i_fecha_texto(v_umc));
    end if;
    if v_recargo > 0 then
        v_txt := v_txt || format(' Recargo aprobado: %s.', nexo.cad_i_clp(v_recargo));
    end if;
    return next nexo.cad_i_fila(p_caso, 'pedir_confirmacion', 'v' || v_version, v_desf, v_prov, null,
        v_pv ->> 'aprobado_por', true, v_version, v_recargo, v_umc, v_cif, v_txt);
end
$f$;

create or replace function nexo.cad_i_motor_caso(p_caso text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_c nexo.cad_caso%rowtype;
    v_p jsonb;
    v_acc text[];
    v_fase text;
    v_viable boolean;
    v_umc timestamptz;
begin
    select * into v_c from nexo.cad_caso where id = p_caso;
    v_p := nexo.cad_i_propuesta(p_caso);
    if v_p is not null and (v_p ->> 'obsoleta')::boolean then v_p := null; end if;
    select viable, ultimo_momento_cambio into v_viable, v_umc from nexo.cad_viabilidad where caso = p_caso;
    if v_c.estado = 'abierto' then
        v_acc := array(select b ->> 'accion' from nexo.cad_i_bandeja_caso(p_caso) b);
        v_fase := case when 'recibir' = any(v_acc) then 'por_recibir'
                       when 'reponer' = any(v_acc) then 'por_reponer'
                       when 'escalar' = any(v_acc) then 'escalado'
                       when 'proponer' = any(v_acc) then 'por_proponer'
                       when 'aprobar' = any(v_acc) then 'por_aprobar'
                       when 'pedir_confirmacion' = any(v_acc) then 'por_confirmar'
                       else 'escalado' end;
    else
        v_fase := v_c.estado;
    end if;
    return jsonb_build_object(
        'fase', v_fase, 'propuesta_evento', v_p ->> 'evento', 'propuesta_version', (v_p ->> 'version')::integer,
        'recargo_clp', coalesce((v_p ->> 'recargo_clp')::integer, 0),
        'aprobada', coalesce((v_p ->> 'aprobada')::boolean, false),
        'aprobador_id', case when v_p is null then null
                             when (v_p ->> 'aprobada')::boolean then v_p ->> 'aprobado_por'
                             else v_p ->> 'aprobador_esperado' end,
        'confirmada', coalesce((v_p ->> 'confirmada')::boolean, false),
        'rechazada_por', v_p ->> 'rechazada_por',
        'viable', v_viable, 'ultimo_momento_cambio', v_umc);
end
$f$;

-- ---------------------------------------------------------------------------
-- Detección
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_detectar(p_origen text default 'manual') returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_reloj timestamptz;
    v_rev integer;
    v_r record;
    v_c record;
    v_oc text;
    v_raiz jsonb;
    v_has boolean;
    v_p jsonb;
    v_estado text;
    v_desired jsonb;
    v_d jsonb;
    v_ex nexo.cad_desfase%rowtype;
    v_motivo text;
    v_abiertos jsonb := '[]'::jsonb;
    v_cerrados jsonb := '[]'::jsonb;
    v_nuevos jsonb := '[]'::jsonb;
    v_resueltos jsonb := '[]'::jsonb;
    v_actualizados integer := 0;
    v_claves text[];
    v_vigentes integer;
begin
    perform pg_advisory_xact_lock(hashtext('nexo.cad_motor'));
    v_reloj := nexo.cad_i_reloj();
    v_rev := nexo.cad_i_rev();

    -- 1. Casos de cantidad nuevos: actividades con día sin material y sin caso.
    for v_r in
        select f.actividad_id, min(f.actividad) as nombre
        from nexo.cad_faltante f
        where f.revision = v_rev and f.primer_dia_sin_material is not null
          and not exists (select 1 from nexo.cad_caso k where k.tipo = 'cantidad' and k.actividad_id = f.actividad_id)
        group by f.actividad_id order by f.actividad_id
    loop
        v_oc := coalesce(
            (select v.oc from nexo.cad_entrega_vigente v where v.actividad_id = v_r.actividad_id and v.pendiente > 0
             order by v.llegada, v.entrega_id limit 1),
            (select e.oc from nexo.cad_entrega e where e.actividad_id = v_r.actividad_id order by e.llegada desc limit 1));
        if v_oc is null then continue; end if;
        insert into nexo.cad_caso (id, tipo, oc, actividad_id, descripcion, creado_por)
        values ('CANT-ACT' || v_r.actividad_id, 'cantidad', v_oc, v_r.actividad_id,
                'Material para ' || v_r.nombre, 'motor')
        on conflict (id) do nothing;
    end loop;

    -- 2-5. Estado y desfases de cada caso.
    for v_c in select * from nexo.cad_caso order by id loop
        v_raiz := nexo.cad_i_raiz(v_c.id);
        v_has := jsonb_array_length(v_raiz) > 0;
        v_estado := v_c.estado;
        v_motivo := null;
        if v_estado in ('sin_desfase','cerrado') and v_has then
            update nexo.cad_caso set estado = 'abierto', ciclo = ciclo + 1, abierto_en = v_reloj,
                   cerrado_en = null, motivo_cierre = null, revision_cierre = null
            where id = v_c.id;
            v_estado := 'abierto';
            v_abiertos := v_abiertos || to_jsonb(v_c.id);
        elsif v_estado = 'abierto' and not v_has then
            v_p := nexo.cad_i_propuesta(v_c.id);
            if v_p is not null and (v_p ->> 'obsoleta')::boolean then v_p := null; end if;
            if v_p is null or not (v_p ->> 'confirmada')::boolean then
                v_motivo := case v_c.tipo
                    when 'cantidad' then format('El programa rev %s dejó sin efecto el desfase: el material del plan llega a tiempo', v_rev)
                    else format('La carga v%s ya coincide con el frente', nexo.cad_i_carga_version(v_c.entrega_id)) end;
            elsif v_c.tipo = 'cantidad'
                  and not exists (select 1 from nexo.cad_entrega_vigente v
                                  where v.propuesta_id = v_p ->> 'evento' and v.tramo = 'adelanto' and v.pendiente > 0) then
                v_motivo := 'Resuelto: el adelanto se recibió completo';
            end if;
            if v_motivo is not null then
                update nexo.cad_caso set estado = 'cerrado', cerrado_en = v_reloj, motivo_cierre = v_motivo,
                       revision_cierre = v_rev
                where id = v_c.id;
                v_estado := 'cerrado';
                v_cerrados := v_cerrados || to_jsonb(v_c.id);
            end if;
        end if;

        if v_estado = 'abierto' then
            v_desired := v_raiz || nexo.cad_i_derivados(v_c.id, v_raiz);
        else
            v_desired := '[]'::jsonb;
        end if;

        v_claves := '{}';
        for v_d in select value from jsonb_array_elements(v_desired) loop
            v_claves := v_claves || ((v_d ->> 'tipo') || '|' || (v_d ->> 'clave'));
            select * into v_ex from nexo.cad_desfase
            where caso = v_c.id and tipo = v_d ->> 'tipo' and clave = v_d ->> 'clave' and estado = 'vigente';
            if v_ex.id is null then
                insert into nexo.cad_desfase (caso, ciclo, tipo, clave, estado, detectado_en, actualizado_en,
                                              revision_programa, cifras, resumen)
                select v_c.id, k.ciclo, v_d ->> 'tipo', v_d ->> 'clave', 'vigente', v_reloj, v_reloj,
                       (v_d ->> 'revision_programa')::integer, v_d -> 'cifras', v_d ->> 'resumen'
                from nexo.cad_caso k where k.id = v_c.id;
                v_nuevos := v_nuevos || jsonb_build_array(jsonb_build_object('caso', v_c.id, 'tipo', v_d ->> 'tipo',
                                                                             'clave', v_d ->> 'clave'));
            elsif v_ex.cifras is distinct from (v_d -> 'cifras') or v_ex.resumen is distinct from (v_d ->> 'resumen')
                  or v_ex.revision_programa is distinct from (v_d ->> 'revision_programa')::integer then
                update nexo.cad_desfase set cifras = v_d -> 'cifras', resumen = v_d ->> 'resumen',
                       revision_programa = (v_d ->> 'revision_programa')::integer, actualizado_en = v_reloj
                where id = v_ex.id;
                v_actualizados := v_actualizados + 1;
            end if;
            v_ex := null;
        end loop;

        for v_ex in
            select * from nexo.cad_desfase d
            where d.caso = v_c.id and d.estado = 'vigente' and not ((d.tipo || '|' || d.clave) = any(v_claves))
        loop
            update nexo.cad_desfase set estado = 'resuelto', resuelto_en = v_reloj, actualizado_en = v_reloj,
                   motivo_resolucion = coalesce(
                       (select motivo_cierre from nexo.cad_caso where id = v_c.id and estado = 'cerrado'),
                       case v_ex.tipo
                           when 'faltante_cantidad' then format('El programa rev %s ya no deja días sin material', v_rev)
                           when 'pieza_equivocada' then 'La carga vigente ya no trae piezas equivocadas'
                           when 'revision_equivocada' then 'La carga vigente ya trae las revisiones del plano'
                           when 'entrega_tardia' then 'La entrega ya no está atrasada: llegó, se recibió o ya no hace falta antes'
                           when 'corte_vencido' then 'Ya no hay cambio de despacho pendiente'
                           when 'aprobacion_caducada' then 'La versión vigente ya tiene aprobación propia o el caso cambió de ciclo'
                       end)
            where id = v_ex.id;
            v_resueltos := v_resueltos || jsonb_build_array(jsonb_build_object('caso', v_c.id, 'tipo', v_ex.tipo,
                                                                               'clave', v_ex.clave));
        end loop;
        v_ex := null;
    end loop;

    select count(*) into v_vigentes from nexo.cad_desfase where estado = 'vigente';
    return jsonb_build_object(
        'ok', true, 'origen', p_origen, 'reloj', nexo.cad_i_hm(v_reloj),
        'casos_abiertos', v_abiertos, 'casos_cerrados', v_cerrados,
        'desfases_nuevos', v_nuevos, 'desfases_resueltos', v_resueltos,
        'vigentes', v_vigentes,
        'cambios', jsonb_array_length(v_abiertos) + jsonb_array_length(v_cerrados) + jsonb_array_length(v_nuevos)
                   + jsonb_array_length(v_resueltos) + v_actualizados);
end
$f$;

-- ---------------------------------------------------------------------------
-- Auxiliares de las funciones de registro
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_i_rechazo(p_funcion text, p_clave text, p_caso text, p_codigo text,
                                              p_mensaje text, p_detalle jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v jsonb := jsonb_build_object('ok', false, 'funcion', p_funcion, 'caso', p_caso, 'codigo', p_codigo,
                                  'mensaje', p_mensaje, 'detalle', coalesce(p_detalle, '{}'::jsonb));
begin
    insert into nexo.cad_registro (clave, funcion, caso, aceptado, codigo, resultado, momento)
    values (nullif(btrim(p_clave), ''), p_funcion, p_caso, false, p_codigo, v, nexo.cad_i_reloj());
    return v;
end
$f$;

-- Clave de idempotencia: null si se puede seguir; si no, la respuesta.
create or replace function nexo.cad_i_previo(p_funcion text, p_clave text, p_sujeto text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_r nexo.cad_registro%rowtype;
begin
    perform pg_advisory_xact_lock(hashtext('nexo.cad_motor'));
    if p_clave is null or btrim(p_clave) = '' then
        return nexo.cad_i_rechazo(p_funcion, null, p_sujeto, 'falta_clave',
            'Falta la clave de idempotencia (p_clave): el id del mensaje, de la llamada o de la guía.',
            jsonb_build_object('campo', 'p_clave'));
    end if;
    select * into v_r from nexo.cad_registro where clave = p_clave and aceptado;
    if v_r.id is null then return null; end if;
    if v_r.funcion = p_funcion and coalesce(v_r.resultado ->> 'entrega_id', v_r.caso, '') = coalesce(p_sujeto, '') then
        return v_r.resultado || jsonb_build_object('repetido', true);
    end if;
    return nexo.cad_i_rechazo(p_funcion, p_clave, p_sujeto, 'clave_reutilizada',
        format('La clave %s ya se usó en %s%s.', p_clave, v_r.funcion, coalesce(' para ' || v_r.caso, '')),
        jsonb_build_object('funcion', v_r.funcion, 'caso', v_r.caso));
end
$f$;

create or replace function nexo.cad_i_aceptar(p_funcion text, p_clave text, p_caso text, p_resultado jsonb,
                                              p_momento timestamptz) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_det jsonb := nexo.cad_detectar(p_funcion);
    v jsonb;
begin
    v := jsonb_build_object('ok', true, 'repetido', false, 'funcion', p_funcion, 'caso', p_caso) || p_resultado;
    v := v || jsonb_build_object(
        'siguiente', coalesce((select jsonb_agg(to_jsonb(b) order by b.caso, b.accion_id) from nexo.cad_bandeja b
                               where p_caso is null or b.caso = p_caso), '[]'::jsonb),
        'deteccion', jsonb_build_object('cambios', v_det -> 'cambios', 'vigentes', v_det -> 'vigentes'));
    insert into nexo.cad_registro (clave, funcion, caso, aceptado, codigo, resultado, momento)
    values (nullif(btrim(p_clave), ''), p_funcion, p_caso, true, null, v, coalesce(p_momento, nexo.cad_i_reloj()));
    return v;
end
$f$;

-- Existencia, canal, texto y estado del caso para las transiciones.
create or replace function nexo.cad_i_chequeo(p_funcion text, p_clave text, p_caso text, p_persona text,
                                              p_canal text, p_texto text) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_c nexo.cad_caso%rowtype;
begin
    select * into v_c from nexo.cad_caso where id = p_caso;
    if v_c.id is null then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'caso_inexistente',
            format('No existe el caso %s.', p_caso), jsonb_build_object('caso', p_caso));
    end if;
    if not exists (select 1 from nexo.cad_persona where id = p_persona) then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'persona_inexistente',
            format('No existe la persona %s.', p_persona), jsonb_build_object('persona_id', p_persona));
    end if;
    if p_canal is null or p_canal not in ('whatsapp','telefono','correo','sistema') then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'entrada_invalida',
            format('Canal desconocido: %s. Usa whatsapp, telefono, correo o sistema.', coalesce(p_canal, 'null')),
            jsonb_build_object('campo', 'p_canal'));
    end if;
    if p_texto is null or btrim(p_texto) = '' then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'entrada_invalida',
            'Falta el texto del mensaje o de la llamada (p_texto).', jsonb_build_object('campo', 'p_texto'));
    end if;
    if v_c.estado = 'cerrado' then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'caso_cerrado',
            format('El caso %s está cerrado desde el %s: %s. La respuesta queda anotada y no lo reabre.',
                   p_caso, nexo.cad_i_fecha_texto(v_c.cerrado_en),
                   lower(left(v_c.motivo_cierre, 1)) || substr(v_c.motivo_cierre, 2)),
            jsonb_build_object('cerrado_en', nexo.cad_i_hm(v_c.cerrado_en), 'revision_cierre', v_c.revision_cierre,
                               'motivo_cierre', v_c.motivo_cierre));
    end if;
    if v_c.estado = 'sin_desfase' then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'caso_sin_desfase',
            format('El caso %s no tiene desfase: el material llega a tiempo. No hay nada que pedir.', p_caso),
            '{}'::jsonb);
    end if;
    return null;
end
$f$;

-- Reglas de versión para aprobación, confirmación y rechazo.
create or replace function nexo.cad_i_version(p_funcion text, p_clave text, p_caso text, p_version integer,
                                              p_p jsonb) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
begin
    if p_p is null then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'sin_propuesta',
            format('El caso %s no tiene propuesta vigente. Primero hay que proponer.', p_caso), '{}'::jsonb);
    end if;
    if p_version is null then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'entrada_invalida',
            'Falta la versión de la propuesta (p_version).', jsonb_build_object('campo', 'p_version'));
    end if;
    if not exists (select 1 from nexo.cad_evento where caso = p_caso and version = p_version
                   and tipo in ('solicitud','contraoferta')) then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'version_inexistente',
            format('La propuesta v%s no existe en el caso %s.', p_version, p_caso),
            jsonb_build_object('version_vigente', p_p -> 'version'));
    end if;
    if p_version <> (p_p ->> 'version')::integer then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'version_superada',
            format('La v%s ya no es la vigente: la vigente es la v%s.', p_version, p_p ->> 'version'),
            jsonb_build_object('version_vigente', p_p -> 'version'));
    end if;
    if (p_p ->> 'obsoleta')::boolean then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'propuesta_obsoleta',
            format('La propuesta v%s quedó obsoleta: el programa o la carga cambiaron después. Hay que proponer de nuevo con las cifras actuales.',
                   p_version),
            jsonb_build_object('version_vigente', p_p -> 'version'));
    end if;
    if (p_p ->> 'rechazada')::boolean and p_funcion <> 'cad_registrar_rechazo' then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'propuesta_rechazada',
            format('La propuesta v%s ya fue rechazada por %s. Hay que escalar.', p_version,
                   nexo.cad_i_quien(p_p ->> 'rechazada_por_id')),
            jsonb_build_object('rechazada_por', p_p -> 'rechazada_por'));
    end if;
    return null;
end
$f$;

create or replace function nexo.cad_i_momento(p_funcion text, p_clave text, p_caso text, p_momento timestamptz,
                                               p_minimo timestamptz, p_estricto boolean) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_max timestamptz := (select max(momento) from nexo.cad_evento where caso = p_caso);
    v_min timestamptz := greatest(v_max, p_minimo);
begin
    if v_min is not null and (p_momento < v_min or (p_estricto and p_momento <= coalesce(p_minimo, '-infinity'))) then
        return nexo.cad_i_rechazo(p_funcion, p_clave, p_caso, 'momento_invalido',
            format('El momento %s es anterior a lo que responde (%s).', nexo.cad_i_hm(p_momento), nexo.cad_i_hm(v_min)),
            jsonb_build_object('momento', nexo.cad_i_hm(p_momento), 'minimo', nexo.cad_i_hm(v_min)));
    end if;
    return null;
end
$f$;

create or replace function nexo.cad_i_evento_id(p_caso text) returns text
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_n integer;
    v_pref text := coalesce(p_caso, 'RELOJ');
    v_id text;
begin
    v_n := (select count(*) from nexo.cad_evento where caso is not distinct from p_caso) + 1;
    loop
        v_id := v_pref || '#' || case when p_caso is null then v_n::text else lpad(v_n::text, 2, '0') end;
        exit when not exists (select 1 from nexo.cad_evento where id = v_id);
        v_n := v_n + 1;
    end loop;
    return v_id;
end
$f$;

-- Inserta un evento de reloj si p_momento es posterior al reloj.
create or replace function nexo.cad_i_adelantar(p_momento timestamptz, p_texto text) returns text
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_id text;
begin
    if p_momento is null or p_momento <= nexo.cad_i_reloj() then return null; end if;
    v_id := nexo.cad_i_evento_id(null);
    insert into nexo.cad_evento (id, caso, tipo, momento, persona_id, canal, texto, capa)
    values (v_id, null, 'reloj', p_momento, nexo.cad_i_rol('agente'), 'sistema',
            coalesce(nullif(btrim(p_texto), ''), 'Reloj: ' || nexo.cad_i_fecha_texto(p_momento)), 'escenario');
    return v_id;
end
$f$;

-- Normaliza una lista de piezas: [{"pieza","revision"}] o ["A1 Rev. B"].
create or replace function nexo.cad_i_piezas(p_oc text, p_piezas jsonb) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_x jsonb;
    v_p text; v_r text; v_m text[];
    v_out jsonb := '[]'::jsonb;
    v_codigos text[] := '{}';
    v_falta text[] := '{}';
    v_desc text[] := '{}';
begin
    if p_piezas is null or jsonb_typeof(p_piezas) <> 'array' or jsonb_array_length(p_piezas) = 0 then
        return jsonb_build_object('ok', false, 'codigo', 'entrada_invalida',
            'mensaje', 'La lista de piezas debe ser un arreglo no vacío.', 'detalle', jsonb_build_object('campo', 'piezas'));
    end if;
    for v_x in select value from jsonb_array_elements(p_piezas) loop
        v_p := null; v_r := null;
        if jsonb_typeof(v_x) = 'object' then
            v_p := upper(btrim(v_x ->> 'pieza'));
            v_r := nullif(upper(btrim(coalesce(v_x ->> 'revision', ''))), '');
        elsif jsonb_typeof(v_x) = 'string' then
            v_m := regexp_match(v_x #>> '{}', '^\s*([A-Za-z][0-9]{1,2})\s*(?:[,;-]?\s*[Rr]ev(?:isi[oó]n)?\.?\s*([A-Za-z]))?\s*$');
            if v_m is null then
                return jsonb_build_object('ok', false, 'codigo', 'entrada_invalida',
                    'mensaje', format('No se entiende la pieza «%s». Formato: «A1 Rev. B».', v_x #>> '{}'),
                    'detalle', jsonb_build_object('campo', 'piezas', 'valor', v_x #>> '{}'));
            end if;
            v_p := upper(v_m[1]); v_r := upper(v_m[2]);
        end if;
        if v_p is null or v_p !~ '^[A-Z][0-9]{1,2}$' or (v_r is not null and v_r !~ '^[A-Z]$') then
            return jsonb_build_object('ok', false, 'codigo', 'entrada_invalida',
                'mensaje', format('Pieza no válida: %s.', v_x::text), 'detalle', jsonb_build_object('campo', 'piezas'));
        end if;
        if v_p = any(v_codigos) then
            return jsonb_build_object('ok', false, 'codigo', 'entrada_invalida',
                'mensaje', format('La pieza %s viene dos veces en la carga.', v_p),
                'detalle', jsonb_build_object('campo', 'piezas', 'valor', v_p));
        end if;
        v_codigos := v_codigos || v_p;
        if not exists (select 1 from nexo.cad_pieza where oc = p_oc and pieza = v_p) then
            v_desc := v_desc || v_p;
        end if;
        if v_r is null then v_falta := v_falta || v_p; end if;
        v_out := v_out || jsonb_build_array(jsonb_build_object('pieza', v_p, 'revision', v_r));
    end loop;
    if cardinality(v_desc) > 0 then
        return jsonb_build_object('ok', false, 'codigo', 'pieza_desconocida',
            'mensaje', format('%s no está en el despiece de la %s. Hay que pedir aclaración a planta u oficina técnica.',
                              nexo.cad_i_y(v_desc), p_oc),
            'detalle', jsonb_build_object('piezas', to_jsonb(v_desc)));
    end if;
    if cardinality(v_falta) > 0 then
        return jsonb_build_object('ok', false, 'codigo', 'falta_dato',
            'mensaje', format('Falta la revisión de plano de %s. Hay que pedírsela a planta.', nexo.cad_i_y(v_falta)),
            'detalle', jsonb_build_object('falta', to_jsonb(array(select 'revision de ' || x from unnest(v_falta) x)),
                                          'piezas', to_jsonb(v_falta)));
    end if;
    return jsonb_build_object('ok', true, 'piezas', v_out);
end
$f$;

-- ---------------------------------------------------------------------------
-- Reloj
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_avanzar_reloj(p_momento timestamptz, p_texto text default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_avanzar_reloj';
    v_reloj timestamptz;
    v_id text;
begin
    perform pg_advisory_xact_lock(hashtext('nexo.cad_motor'));
    v_reloj := nexo.cad_i_reloj();
    if p_momento is null or p_momento <= v_reloj then
        return nexo.cad_i_rechazo(v_f, null, null, 'momento_invalido',
            format('El reloj solo avanza: ya marca el %s.', nexo.cad_i_fecha_texto(v_reloj)),
            jsonb_build_object('reloj', nexo.cad_i_hm(v_reloj), 'momento', nexo.cad_i_hm(p_momento)));
    end if;
    v_id := nexo.cad_i_adelantar(p_momento, p_texto);
    return nexo.cad_i_aceptar(v_f, null, null,
        jsonb_build_object('evento', v_id, 'momento', nexo.cad_i_hm(p_momento),
                           'reloj_antes', nexo.cad_i_hm(v_reloj),
                           'mensaje', 'El reloj avanzó al ' || nexo.cad_i_fecha_texto(p_momento) || '.'),
        p_momento);
end
$f$;

-- ---------------------------------------------------------------------------
-- Programa (onboarding)
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_registrar_programa(p_filas jsonb, p_emitida_por text, p_motivo text, p_clave text,
                                                       p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_programa';
    v jsonb;
    v_pe nexo.cad_persona%rowtype;
    v_o nexo.cad_obra%rowtype;
    v_x jsonb;
    v_id_txt text; v_ini_txt text; v_fin_txt text;
    v_id integer; v_ini date; v_fin date;
    v_ini_ts timestamptz;
    v_ant_ini timestamptz; v_ant_fin date;
    v_ids integer[] := '{}';
    v_cambios jsonb := '[]'::jsonb;
    v_rev integer;
    v_m timestamptz;
    v_c jsonb;
begin
    v := nexo.cad_i_previo(v_f, p_clave, null);
    if v is not null then return v; end if;
    select * into v_pe from nexo.cad_persona where id = p_emitida_por;
    if v_pe.id is null then
        return nexo.cad_i_rechazo(v_f, p_clave, null, 'persona_inexistente',
            format('No existe la persona %s.', p_emitida_por), jsonb_build_object('persona_id', p_emitida_por));
    end if;
    if v_pe.rol not in ('oficina_tecnica','administracion') then
        return nexo.cad_i_rechazo(v_f, p_clave, null, 'sin_facultad',
            format('%s no puede emitir el programa: lo emite oficina técnica o administración.', nexo.cad_i_quien(v_pe.id)),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_rol('oficina_tecnica'))));
    end if;
    if p_motivo is null or btrim(p_motivo) = '' then
        return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrada_invalida', 'Falta el motivo de la revisión (p_motivo).',
            jsonb_build_object('campo', 'p_motivo'));
    end if;
    if p_filas is null or jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) = 0 then
        return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrada_invalida',
            'p_filas debe ser un arreglo no vacío con las filas del programa (ID, Inicio, Fin).',
            jsonb_build_object('campo', 'p_filas'));
    end if;
    select * into v_o from nexo.cad_obra order by id limit 1;
    for v_x in select value from jsonb_array_elements(p_filas) loop
        if jsonb_typeof(v_x) <> 'object' then
            return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrada_invalida', 'Cada fila de p_filas debe ser un objeto.',
                jsonb_build_object('campo', 'p_filas', 'fila', v_x));
        end if;
        v_id_txt := btrim(coalesce(v_x ->> 'ID', v_x ->> 'id', v_x ->> 'actividad_id'));
        v_ini_txt := btrim(coalesce(v_x ->> 'Inicio', v_x ->> 'inicio'));
        v_fin_txt := btrim(coalesce(v_x ->> 'Fin', v_x ->> 'fin'));
        if v_id_txt is null or v_id_txt !~ '^[0-9]+$' or v_ini_txt is null or v_ini_txt !~ '^\d{4}-\d{2}-\d{2}$'
           or v_fin_txt is null or v_fin_txt !~ '^\d{4}-\d{2}-\d{2}$' then
            return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrada_invalida',
                'Cada fila necesita ID numérico, Inicio y Fin en formato AAAA-MM-DD.',
                jsonb_build_object('campo', 'p_filas', 'fila', v_x));
        end if;
        v_id := v_id_txt::integer;
        begin
            v_ini := v_ini_txt::date;
            v_fin := v_fin_txt::date;
        exception when others then
            v_ini := null;
        end;
        if v_ini is null then
            return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrada_invalida',
                format('Fecha imposible en la actividad %s.', v_id), jsonb_build_object('campo', 'p_filas', 'fila', v_x));
        end if;
        if v_id = any(v_ids) then
            return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrada_invalida',
                format('La actividad %s viene dos veces.', v_id), jsonb_build_object('campo', 'p_filas', 'actividad_id', v_id));
        end if;
        v_ids := v_ids || v_id;
        if not exists (select 1 from nexo.cad_actividad where id = v_id) then
            return nexo.cad_i_rechazo(v_f, p_clave, null, 'actividad_desconocida',
                format('La actividad %s no está en el programa.', v_id), jsonb_build_object('actividad_id', v_id));
        end if;
        if not nexo.cad_i_habil(v_ini) or not nexo.cad_i_habil(v_fin) then
            return nexo.cad_i_rechazo(v_f, p_clave, null, 'fecha_no_habil',
                format('La actividad %s %s en un día no hábil (%s).', v_id,
                       case when not nexo.cad_i_habil(v_ini) then 'parte' else 'termina' end,
                       case when not nexo.cad_i_habil(v_ini) then v_ini else v_fin end),
                jsonb_build_object('actividad_id', v_id,
                                   'fecha', (case when not nexo.cad_i_habil(v_ini) then v_ini else v_fin end)::text));
        end if;
        if v_fin < v_ini then
            return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrada_invalida',
                format('La actividad %s termina antes de partir.', v_id),
                jsonb_build_object('campo', 'p_filas', 'actividad_id', v_id));
        end if;
        v_ini_ts := (v_ini + v_o.jornada_inicio) at time zone v_o.zona_horaria;
        select q.inicio, q.fin into v_ant_ini, v_ant_fin from nexo.cad_programa q
        where q.actividad_id = v_id order by q.revision desc limit 1;
        if v_ant_ini is distinct from v_ini_ts or v_ant_fin is distinct from v_fin then
            v_cambios := v_cambios || jsonb_build_array(jsonb_build_object(
                'actividad_id', v_id, 'inicio_antes', ((v_ant_ini at time zone v_o.zona_horaria)::date)::text,
                'inicio', v_ini::text, 'fin_antes', v_ant_fin::text, 'fin', v_fin::text,
                'inicio_ts', v_ini_ts));
        end if;
        v_ant_ini := null; v_ant_fin := null;
    end loop;

    if jsonb_array_length(v_cambios) = 0 then
        return nexo.cad_i_aceptar(v_f, p_clave, null,
            jsonb_build_object('sin_cambios', true, 'revision', nexo.cad_i_rev(), 'actividades', '[]'::jsonb,
                               'mensaje', 'El programa no cambia: no se crea revisión.'),
            p_momento);
    end if;
    v_rev := nexo.cad_i_rev() + 1;
    v_m := coalesce(p_momento, nexo.cad_i_reloj() + interval '1 second');
    perform nexo.cad_i_adelantar(p_momento, 'Programa rev ' || v_rev || ' emitido');
    for v_c in select value from jsonb_array_elements(v_cambios) loop
        insert into nexo.cad_programa (revision, actividad_id, inicio, fin, emitida, emitida_por, motivo, capa)
        values (v_rev, (v_c ->> 'actividad_id')::integer, (v_c ->> 'inicio_ts')::timestamptz, (v_c ->> 'fin')::date,
                v_m, v_pe.id, p_motivo, 'escenario');
    end loop;
    return nexo.cad_i_aceptar(v_f, p_clave, null,
        jsonb_build_object('sin_cambios', false, 'revision', v_rev, 'momento', nexo.cad_i_hm(v_m),
                           'actividades', (select jsonb_agg(x - 'inicio_ts') from jsonb_array_elements(v_cambios) x),
                           'mensaje', format('%s emitió el programa rev %s con %s actividad(es) modificada(s).',
                                             nexo.cad_i_quien(v_pe.id), v_rev, jsonb_array_length(v_cambios))),
        v_m);
end
$f$;

-- ---------------------------------------------------------------------------
-- Carga informada por planta
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_registrar_carga(p_entrega_id text, p_piezas jsonb, p_persona_id text, p_canal text,
                                                    p_texto text, p_clave text,
                                                    p_frente text default null, p_momento timestamptz default null)
returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_carga';
    v jsonb;
    v_e nexo.cad_entrega%rowtype;
    v_oc nexo.cad_oc%rowtype;
    v_pe nexo.cad_persona%rowtype;
    v_n jsonb;
    v_version integer;
    v_caso text;
    v_frente text;
    v_d record;
    v_igual boolean;
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_entrega_id);
    if v is not null then return v; end if;
    select * into v_e from nexo.cad_entrega where id = p_entrega_id;
    if v_e.id is null then
        return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrega_inexistente',
            format('No existe la entrega %s.', p_entrega_id), jsonb_build_object('entrega_id', p_entrega_id));
    end if;
    select * into v_oc from nexo.cad_oc where codigo = v_e.oc;
    v_caso := (select id from nexo.cad_caso where tipo = 'identidad' and entrega_id = p_entrega_id order by id limit 1);
    select * into v_pe from nexo.cad_persona where id = p_persona_id;
    if v_pe.id is null then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'persona_inexistente',
            format('No existe la persona %s.', p_persona_id), jsonb_build_object('persona_id', p_persona_id));
    end if;
    if p_canal is null or p_canal not in ('whatsapp','telefono','correo','sistema') then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'entrada_invalida',
            format('Canal desconocido: %s.', coalesce(p_canal, 'null')), jsonb_build_object('campo', 'p_canal'));
    end if;
    if v_pe.empresa_rut is distinct from v_oc.proveedor_rut then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'sin_facultad',
            format('%s no es de la empresa que despacha la %s.', nexo.cad_i_quien(v_pe.id), v_e.oc),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_contacto_proveedor(v_e.oc))));
    end if;
    v_n := nexo.cad_i_piezas(v_e.oc, p_piezas);
    if not (v_n ->> 'ok')::boolean then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, v_n ->> 'codigo', v_n ->> 'mensaje', v_n -> 'detalle');
    end if;
    if p_frente is not null and not exists (select 1 from nexo.cad_pieza where oc = v_e.oc and frente = upper(btrim(p_frente))) then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'entrada_invalida',
            format('El frente %s no está en el despiece de la %s.', p_frente, v_e.oc), jsonb_build_object('campo', 'p_frente'));
    end if;

    v_version := (select max(version) from nexo.cad_carga_pieza where entrega_id = p_entrega_id);
    -- Repetición por contenido: la misma lista que la carga vigente.
    if v_version is not null then
        select (select array_agg(pieza || revision order by pieza) from nexo.cad_carga_pieza
                where entrega_id = p_entrega_id and version = v_version)
               = (select array_agg((x ->> 'pieza') || (x ->> 'revision') order by x ->> 'pieza')
                  from jsonb_array_elements(v_n -> 'piezas') x)
          into v_igual;
    end if;
    if not coalesce(v_igual, false) then
        v_version := coalesce(v_version, 0) + 1;
        insert into nexo.cad_carga_pieza (entrega_id, version, pieza, revision, capa)
        select p_entrega_id, v_version, x ->> 'pieza', x ->> 'revision', 'escenario'
        from jsonb_array_elements(v_n -> 'piezas') x;
    end if;

    if v_caso is null then
        v_frente := coalesce(upper(btrim(p_frente)),
            (select left(x ->> 'pieza', 1) from jsonb_array_elements(v_n -> 'piezas') x
             where exists (select 1 from nexo.cad_pieza p where p.oc = v_e.oc and p.pieza = x ->> 'pieza'
                           and p.frente = left(x ->> 'pieza', 1))
             group by 1 order by count(*) desc, 1 limit 1));
        v_caso := 'IDEN-' || replace(p_entrega_id, 'E-', '');
        insert into nexo.cad_caso (id, tipo, oc, entrega_id, frente, descripcion, creado_por)
        values (v_caso, 'identidad', v_e.oc, p_entrega_id, v_frente,
                format('Paneles de la entrega %s: completar el frente %s', p_entrega_id, v_frente), 'motor');
    end if;
    perform nexo.cad_i_adelantar(p_momento, 'Carga informada por planta para ' || p_entrega_id);
    select d.faltan, d.sobran into v_d from nexo.cad_piezas_diff d where d.caso = v_caso;
    return nexo.cad_i_aceptar(v_f, p_clave, v_caso,
        jsonb_build_object('repetido', coalesce(v_igual, false), 'entrega_id', p_entrega_id,
                           'carga_version', v_version,
                           'momento', nexo.cad_i_hm(coalesce(p_momento, nexo.cad_i_reloj())),
                           'faltan', to_jsonb(v_d.faltan), 'sobran', to_jsonb(v_d.sobran),
                           'mensaje', format('Carga v%s de %s%s: %s.', v_version, p_entrega_id,
                                             case when coalesce(v_igual, false) then ' (sin cambios)' else '' end,
                                             case when cardinality(v_d.faltan) + cardinality(v_d.sobran) = 0
                                                  then 'coincide con el frente'
                                                  else concat_ws('; ',
                                                      case when cardinality(v_d.faltan) > 0 then 'faltan ' || array_to_string(v_d.faltan, ', ') end,
                                                      case when cardinality(v_d.sobran) > 0 then 'sobran ' || array_to_string(v_d.sobran, ', ') end)
                                             end)),
        p_momento);
end
$f$;

-- ---------------------------------------------------------------------------
-- Transiciones
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_registrar_solicitud(p_caso text, p_persona_id text, p_canal text, p_texto text,
                                                        p_clave text, p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_solicitud';
    v jsonb;
    v_c nexo.cad_caso%rowtype;
    v_pe nexo.cad_persona%rowtype;
    v_p jsonb;
    v_s jsonb;
    v_m timestamptz;
    v_id text;
    v_version integer;
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_caso);
    if v is not null then return v; end if;
    v := nexo.cad_i_chequeo(v_f, p_clave, p_caso, p_persona_id, p_canal, p_texto);
    if v is not null then return v; end if;
    select * into v_c from nexo.cad_caso where id = p_caso;
    select * into v_pe from nexo.cad_persona where id = p_persona_id;
    if v_pe.rol not in ('agente','bodega','compras','terreno') then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_facultad',
            format('%s no registra solicitudes: las propone Dani o la constructora.', nexo.cad_i_quien(v_pe.id)),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_rol('agente'))));
    end if;
    v_p := nexo.cad_i_propuesta(p_caso);
    if v_p is not null and not (v_p ->> 'obsoleta')::boolean and not (v_p ->> 'rechazada')::boolean then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'propuesta_vigente',
            format('Ya hay una propuesta en curso (v%s%s). Sigue con esa.', v_p ->> 'version',
                   case when (v_p ->> 'confirmada')::boolean then ', confirmada' else '' end),
            jsonb_build_object('version_vigente', v_p -> 'version'));
    end if;
    v_s := nexo.cad_i_propuesta_sugerida(p_caso);
    if v_c.tipo = 'cantidad' then
        if v_s ? 'sin_entrega_pendiente' then
            return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_entrega_pendiente',
                format('No hay entrega del plan que adelantar para %s: es una compra nueva. Hay que escalar a compras.',
                       nexo.cad_i_y(array(select nexo.cad_i_corto(x) from jsonb_array_elements_text(v_s -> 'sin_entrega_pendiente') x))),
                jsonb_build_object('skus', v_s -> 'sin_entrega_pendiente'));
        end if;
        if jsonb_array_length(v_s -> 'lineas') = 0 then
            return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'caso_sin_desfase',
                'No hay faltante que proponer con el programa vigente.', '{}'::jsonb);
        end if;
    end if;
    v_m := coalesce(p_momento, nexo.cad_i_reloj() + interval '1 second');
    v := nexo.cad_i_momento(v_f, p_clave, p_caso, v_m, null, false);
    if v is not null then return v; end if;

    v_version := coalesce((select max(version) from nexo.cad_evento where caso = p_caso
                           and tipo in ('solicitud','contraoferta')), 0) + 1;
    v_id := nexo.cad_i_evento_id(p_caso);
    insert into nexo.cad_evento (id, caso, tipo, version, momento, persona_id, canal, recargo_clp, texto, capa)
    values (v_id, p_caso, 'solicitud', v_version, v_m, v_pe.id, p_canal, 0, p_texto, 'escenario');
    if v_c.tipo = 'cantidad' then
        insert into nexo.cad_evento_linea (evento_id, entrega_id, cantidad, llegada)
        select v_id, x ->> 'entrega_id', (x ->> 'cantidad')::integer,
               (x ->> 'llegada')::timestamp at time zone nexo.cad_i_tz()
        from jsonb_array_elements(v_s -> 'lineas') x;
        v_s := nexo.cad_i_cifras_cantidad(p_caso, v_id);
    end if;
    insert into nexo.cad_propuesta (evento_id, caso, ciclo, revision_programa, carga_version, canje, cifras)
    values (v_id, p_caso, v_c.ciclo,
            case when v_c.tipo = 'cantidad' then nexo.cad_i_rev_actividad(v_c.actividad_id) end,
            case when v_c.tipo = 'identidad' then nexo.cad_i_carga_version(v_c.entrega_id) end,
            case when v_c.tipo = 'identidad' then v_s -> 'canje' end,
            v_s);
    return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
        jsonb_build_object('evento', v_id, 'version', v_version, 'momento', nexo.cad_i_hm(v_m), 'cifras', v_s,
                           'mensaje', format('%s registró la propuesta v%s. La aprueba %s.', nexo.cad_i_quien(v_pe.id),
                                             v_version, nexo.cad_i_quien(nexo.cad_i_rol('bodega')))),
        v_m);
end
$f$;

create or replace function nexo.cad_registrar_aprobacion(p_caso text, p_version integer, p_persona_id text,
                                                         p_canal text, p_texto text, p_clave text,
                                                         p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_aprobacion';
    v jsonb;
    v_pe nexo.cad_persona%rowtype;
    v_p jsonb;
    v_m timestamptz;
    v_id text;
    v_rec integer;
    v_orig text;
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_caso);
    if v is not null then return v; end if;
    v := nexo.cad_i_chequeo(v_f, p_clave, p_caso, p_persona_id, p_canal, p_texto);
    if v is not null then return v; end if;
    select * into v_pe from nexo.cad_persona where id = p_persona_id;
    v_p := nexo.cad_i_propuesta(p_caso);
    if v_pe.rol not in ('bodega','compras') then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_facultad',
            format('%s no puede aprobar: aprueba bodega sin recargo y compras con recargo.', nexo.cad_i_quien(v_pe.id)),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(coalesce(v_p ->> 'aprobador_esperado', nexo.cad_i_rol('bodega')))));
    end if;
    v := nexo.cad_i_version(v_f, p_clave, p_caso, p_version, v_p);
    if v is not null then return v; end if;
    v_rec := (v_p ->> 'recargo_clp')::integer;
    if v_pe.rol = 'bodega' and v_rec > 0 then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_facultad',
            format('La v%s trae un recargo de %s: bodega no aprueba recargos. %s', p_version, nexo.cad_i_clp(v_rec),
                   case when v_p ->> 'aprobador_esperado' is not null
                        then 'Lo decide ' || nexo.cad_i_quien(v_p ->> 'aprobador_esperado') || '.'
                        else 'Supera también el tope de compras: hay que escalar o renegociar.' end),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(v_p ->> 'aprobador_esperado'),
                               'recargo_clp', v_rec));
    end if;
    if v_rec > coalesce(v_pe.tope_recargo_clp, 0) then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'recargo_excede_tope',
            format('El recargo de %s supera el tope de %s (%s). Hay que escalar o renegociar.', nexo.cad_i_clp(v_rec),
                   nexo.cad_i_quien(v_pe.id), nexo.cad_i_clp(coalesce(v_pe.tope_recargo_clp, 0))),
            jsonb_build_object('tope_clp', coalesce(v_pe.tope_recargo_clp, 0), 'recargo_clp', v_rec));
    end if;
    -- Repetición por contenido: la misma persona ya aprobó esta versión.
    v_orig := (select id from nexo.cad_evento where tipo = 'aprobacion' and ref = v_p ->> 'evento'
               and persona_id = v_pe.id limit 1);
    if v_orig is not null then
        return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
            jsonb_build_object('repetido', true, 'evento', v_orig, 'version', p_version,
                               'momento', nexo.cad_i_hm((select momento from nexo.cad_evento where id = v_orig)),
                               'mensaje', format('%s ya había aprobado la v%s; no se cuenta dos veces.',
                                                 nexo.cad_i_quien(v_pe.id), p_version)),
            null);
    end if;
    v_m := coalesce(p_momento, nexo.cad_i_reloj() + interval '1 second');
    v := nexo.cad_i_momento(v_f, p_clave, p_caso, v_m, (v_p ->> 'momento')::timestamptz, false);
    if v is not null then return v; end if;
    v_id := nexo.cad_i_evento_id(p_caso);
    insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto, capa)
    values (v_id, p_caso, 'aprobacion', v_p ->> 'evento', v_m, v_pe.id, p_canal, p_texto, 'escenario');
    return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
        jsonb_build_object('evento', v_id, 'version', p_version, 'momento', nexo.cad_i_hm(v_m),
                           'mensaje', format('%s aprobó la propuesta v%s.', nexo.cad_i_quien(v_pe.id), p_version)),
        v_m);
end
$f$;

create or replace function nexo.cad_registrar_contraoferta(p_caso text, p_persona_id text, p_canal text, p_texto text,
                                                           p_clave text, p_lineas jsonb default null,
                                                           p_recargo_clp integer default 0,
                                                           p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_contraoferta';
    v jsonb;
    v_c nexo.cad_caso%rowtype;
    v_pe nexo.cad_persona%rowtype;
    v_oc nexo.cad_oc%rowtype;
    v_p jsonb;
    v_x jsonb;
    v_ent text;
    v_e nexo.cad_entrega%rowtype;
    v_cant integer;
    v_lleg timestamptz;
    v_ll_txt text;
    v_lineas jsonb := '[]'::jsonb;
    v_ents text[] := '{}';
    v_m timestamptz;
    v_id text;
    v_version integer;
    v_rec integer := coalesce(p_recargo_clp, 0);
    v_cif jsonb;
    v_tz text := nexo.cad_i_tz();
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_caso);
    if v is not null then return v; end if;
    v := nexo.cad_i_chequeo(v_f, p_clave, p_caso, p_persona_id, p_canal, p_texto);
    if v is not null then return v; end if;
    select * into v_c from nexo.cad_caso where id = p_caso;
    select * into v_pe from nexo.cad_persona where id = p_persona_id;
    select * into v_oc from nexo.cad_oc where codigo = v_c.oc;
    if v_pe.empresa_rut is distinct from v_oc.proveedor_rut then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_facultad',
            format('%s no es del proveedor de la %s: la contraoferta la hace el proveedor.', nexo.cad_i_quien(v_pe.id), v_c.oc),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_contacto_proveedor(v_c.oc))));
    end if;
    v_p := nexo.cad_i_propuesta(p_caso);
    if v_p is null or (v_p ->> 'obsoleta')::boolean then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_propuesta',
            format('El caso %s no tiene propuesta vigente a la que responder. Primero hay que proponer.', p_caso), '{}'::jsonb);
    end if;
    if (v_p ->> 'confirmada')::boolean then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'propuesta_vigente',
            format('La propuesta v%s ya está confirmada; no se abre otra versión.', v_p ->> 'version'),
            jsonb_build_object('version_vigente', v_p -> 'version'));
    end if;
    if v_rec < 0 then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida', 'El recargo no puede ser negativo.',
            jsonb_build_object('campo', 'p_recargo_clp'));
    end if;
    if v_c.tipo = 'cantidad' then
        if p_lineas is null or jsonb_typeof(p_lineas) = 'null' then
            return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'falta_dato',
                'Falta lo que ofrece el proveedor (p_lineas): material, cantidad y llegada.',
                jsonb_build_object('falta', jsonb_build_array('p_lineas')));
        end if;
        if jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
            return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida', 'p_lineas debe ser un arreglo no vacío.',
                jsonb_build_object('campo', 'p_lineas'));
        end if;
        for v_x in select value from jsonb_array_elements(p_lineas) loop
            if jsonb_typeof(v_x) <> 'object' then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida', 'Cada línea debe ser un objeto.',
                    jsonb_build_object('campo', 'p_lineas', 'linea', v_x));
            end if;
            v_ent := v_x ->> 'entrega_id';
            if v_ent is null and v_x ->> 'sku' is not null then
                v_ent := (select e.id from nexo.cad_entrega e join nexo.cad_oc_linea l on l.oc = e.oc and l.linea = e.linea
                          where e.oc = v_c.oc and e.actividad_id = v_c.actividad_id and l.sku = v_x ->> 'sku'
                          order by exists (select 1 from nexo.cad_entrega_vigente v where v.entrega_id = e.id
                                           and v.pendiente > 0) desc, e.llegada limit 1);
                if v_ent is null then
                    return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrega_ajena',
                        format('No hay entrega de %s para la actividad del caso en la %s.', v_x ->> 'sku', v_c.oc),
                        jsonb_build_object('linea', v_x));
                end if;
            end if;
            if v_ent is null then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida',
                    'Cada línea necesita entrega_id o sku.', jsonb_build_object('campo', 'p_lineas', 'linea', v_x));
            end if;
            select * into v_e from nexo.cad_entrega where id = v_ent;
            if v_e.id is null then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrega_inexistente',
                    format('No existe la entrega %s.', v_ent), jsonb_build_object('entrega_id', v_ent));
            end if;
            if v_e.oc <> v_c.oc or v_e.actividad_id is distinct from v_c.actividad_id then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrega_ajena',
                    format('La entrega %s no es de la %s ni de la actividad del caso.', v_ent, v_c.oc),
                    jsonb_build_object('entrega_id', v_ent));
            end if;
            if v_ent = any(v_ents) then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida',
                    format('La entrega %s viene dos veces.', v_ent), jsonb_build_object('campo', 'p_lineas'));
            end if;
            v_ents := v_ents || v_ent;
            if coalesce(v_x ->> 'cantidad', '') !~ '^\s*[0-9]+\s*$' or (v_x ->> 'cantidad')::integer <= 0 then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida',
                    'La cantidad de cada línea debe ser un entero positivo.', jsonb_build_object('campo', 'cantidad', 'linea', v_x));
            end if;
            v_cant := (v_x ->> 'cantidad')::integer;
            if v_cant > v_e.cantidad then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'cantidad_invalida',
                    format('La oferta de %s supera lo pendiente de la entrega %s (%s).', v_cant, v_ent, v_e.cantidad),
                    jsonb_build_object('entrega_id', v_ent, 'cantidad', v_cant, 'maximo', v_e.cantidad));
            end if;
            v_ll_txt := btrim(v_x ->> 'llegada');
            if v_ll_txt is null or v_ll_txt !~ '^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$' then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida',
                    'La llegada de cada línea va como AAAA-MM-DD HH:MM (hora de Santiago).',
                    jsonb_build_object('campo', 'llegada', 'linea', v_x));
            end if;
            begin
                v_lleg := v_ll_txt::timestamp at time zone v_tz;
            exception when others then
                v_lleg := null;
            end;
            if v_lleg is null then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida', format('Fecha imposible: %s.', v_ll_txt),
                    jsonb_build_object('campo', 'llegada', 'linea', v_x));
            end if;
            if not nexo.cad_i_habil((v_lleg at time zone v_tz)::date) then
                return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'fecha_no_habil',
                    format('La llegada del %s cae en un día no hábil. Hay que pedir otra fecha.', nexo.cad_i_dia_texto((v_lleg at time zone v_tz)::date)),
                    jsonb_build_object('fecha', ((v_lleg at time zone v_tz)::date)::text, 'entrega_id', v_ent));
            end if;
            v_lineas := v_lineas || jsonb_build_array(jsonb_build_object('entrega_id', v_ent, 'cantidad', v_cant,
                                                                         'llegada', v_lleg));
            v_e := null;
        end loop;
    end if;
    v_m := coalesce(p_momento, nexo.cad_i_reloj() + interval '1 second');
    v := nexo.cad_i_momento(v_f, p_clave, p_caso, v_m, (v_p ->> 'momento')::timestamptz, false);
    if v is not null then return v; end if;

    v_version := coalesce((select max(version) from nexo.cad_evento where caso = p_caso
                           and tipo in ('solicitud','contraoferta')), 0) + 1;
    v_id := nexo.cad_i_evento_id(p_caso);
    insert into nexo.cad_evento (id, caso, tipo, version, momento, persona_id, canal, recargo_clp, texto, capa)
    values (v_id, p_caso, 'contraoferta', v_version, v_m, v_pe.id, p_canal, v_rec, p_texto, 'escenario');
    if v_c.tipo = 'cantidad' then
        insert into nexo.cad_evento_linea (evento_id, entrega_id, cantidad, llegada)
        select v_id, x ->> 'entrega_id', (x ->> 'cantidad')::integer, (x ->> 'llegada')::timestamptz
        from jsonb_array_elements(v_lineas) x;
    end if;
    insert into nexo.cad_propuesta (evento_id, caso, ciclo, revision_programa, carga_version, canje, cifras)
    values (v_id, p_caso, v_c.ciclo,
            case when v_c.tipo = 'cantidad' then nexo.cad_i_rev_actividad(v_c.actividad_id) end,
            case when v_c.tipo = 'identidad' then nexo.cad_i_carga_version(v_c.entrega_id) end,
            case when v_c.tipo = 'identidad' then v_p -> 'canje' end,
            '{}'::jsonb);
    v_cif := case v_c.tipo when 'cantidad' then nexo.cad_i_cifras_cantidad(p_caso, v_id)
                           else nexo.cad_i_cifras_identidad(p_caso, v_id) end;
    update nexo.cad_propuesta set cifras = v_cif where evento_id = v_id;
    return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
        jsonb_build_object('evento', v_id, 'version', v_version, 'momento', nexo.cad_i_hm(v_m), 'recargo_clp', v_rec,
                           'cifras', v_cif,
                           'mensaje', format('%s ofreció la v%s%s%s.%s', nexo.cad_i_quien(v_pe.id), v_version,
                                             case when v_c.tipo = 'cantidad'
                                                  then ': ' || nexo.cad_i_lista(v_cif -> 'lineas', 'cantidad') || ' para el '
                                                       || nexo.cad_i_fecha_texto((select min((x ->> 'llegada')::timestamp at time zone nexo.cad_i_tz())
                                                                                  from jsonb_array_elements(v_cif -> 'lineas') x))
                                                  else '' end,
                                             case when v_rec > 0 then ', con recargo de ' || nexo.cad_i_clp(v_rec) else '' end,
                                             case when (v_p ->> 'aprobada')::boolean
                                                  then format(' La aprobación de la v%s caducó.', v_p ->> 'version') else '' end)),
        v_m);
end
$f$;

create or replace function nexo.cad_registrar_confirmacion(p_caso text, p_version integer, p_persona_id text,
                                                           p_canal text, p_texto text, p_clave text,
                                                           p_carga jsonb default null,
                                                           p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_confirmacion';
    v jsonb;
    v_c nexo.cad_caso%rowtype;
    v_pe nexo.cad_persona%rowtype;
    v_oc nexo.cad_oc%rowtype;
    v_p jsonb;
    v_m timestamptz;
    v_id text;
    v_orig text;
    v_cad record;
    v_esp text;
    v_n jsonb;
    v_carga integer;
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_caso);
    if v is not null then return v; end if;
    v := nexo.cad_i_chequeo(v_f, p_clave, p_caso, p_persona_id, p_canal, p_texto);
    if v is not null then return v; end if;
    select * into v_c from nexo.cad_caso where id = p_caso;
    select * into v_pe from nexo.cad_persona where id = p_persona_id;
    select * into v_oc from nexo.cad_oc where codigo = v_c.oc;
    if v_pe.empresa_rut is distinct from v_oc.proveedor_rut then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_facultad',
            format('%s no puede confirmar: confirma el proveedor de la %s.', nexo.cad_i_quien(v_pe.id), v_c.oc),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_contacto_proveedor(v_c.oc))));
    end if;
    v_p := nexo.cad_i_propuesta(p_caso);
    v := nexo.cad_i_version(v_f, p_clave, p_caso, p_version, v_p);
    if v is not null then return v; end if;
    -- Repetición por contenido: esta versión ya está confirmada.
    v_orig := v_p ->> 'confirmacion_evento';
    if v_orig is not null then
        return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
            jsonb_build_object('repetido', true, 'evento', v_orig, 'version', p_version,
                               'momento', nexo.cad_i_hm((v_p ->> 'confirmacion_momento')::timestamptz),
                               'mensaje', format('La v%s ya estaba confirmada; no se crea un segundo compromiso.', p_version)),
            null);
    end if;
    if not (v_p ->> 'aprobada')::boolean then
        select a.id, a.persona_id, q.version into v_cad
        from nexo.cad_evento a join nexo.cad_evento q on q.id = a.ref join nexo.cad_propuesta pp on pp.evento_id = q.id
        where a.tipo = 'aprobacion' and q.caso = p_caso and pp.ciclo = v_c.ciclo
        order by a.momento desc, a.id desc limit 1;
        v_esp := v_p ->> 'aprobador_esperado';
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_aprobacion_vigente',
            format('La v%s no tiene aprobación vigente%s. %s No se da nada por confirmado.', p_version,
                   case when v_cad.id is not null
                        then format(': la aprobación de %s era para la v%s y caducó', nexo.cad_i_quien(v_cad.persona_id), v_cad.version)
                        else '' end,
                   case when v_esp is not null then 'Corresponde aprobar a ' || nexo.cad_i_quien(v_esp) || '.'
                        else 'El recargo supera el tope de compras: hay que escalar.' end),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(v_esp), 'version_vigente', p_version,
                               'aprobacion_caducada', case when v_cad.id is not null then
                                   jsonb_build_object('evento', v_cad.id, 'version', v_cad.version) end));
    end if;
    if v_c.tipo = 'identidad' then
        if p_carga is null or jsonb_typeof(p_carga) = 'null' then
            return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'falta_dato',
                'Falta la lista de la carga corregida (p_carga): el motor recalcula qué falta y qué sobra con esa lista.',
                jsonb_build_object('falta', jsonb_build_array('p_carga')));
        end if;
        v_n := nexo.cad_i_piezas(v_c.oc, p_carga);
        if not (v_n ->> 'ok')::boolean then
            return nexo.cad_i_rechazo(v_f, p_clave, p_caso, v_n ->> 'codigo', v_n ->> 'mensaje', v_n -> 'detalle');
        end if;
    end if;
    v_m := coalesce(p_momento, nexo.cad_i_reloj() + interval '1 second');
    v := nexo.cad_i_momento(v_f, p_clave, p_caso, v_m, (v_p ->> 'aprobacion_momento')::timestamptz, true);
    if v is not null then return v; end if;
    if v_c.tipo = 'identidad' then
        v_carga := coalesce((select max(version) from nexo.cad_carga_pieza where entrega_id = v_c.entrega_id), 0) + 1;
        insert into nexo.cad_carga_pieza (entrega_id, version, pieza, revision, capa)
        select v_c.entrega_id, v_carga, x ->> 'pieza', x ->> 'revision', 'escenario'
        from jsonb_array_elements(v_n -> 'piezas') x;
        update nexo.cad_propuesta set carga_version = v_carga where evento_id = v_p ->> 'evento';
    end if;
    v_id := nexo.cad_i_evento_id(p_caso);
    insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, carga_version, texto, capa)
    values (v_id, p_caso, 'confirmacion', v_p ->> 'evento', v_m, v_pe.id, p_canal, v_carga, p_texto, 'escenario');
    return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
        jsonb_build_object('evento', v_id, 'version', p_version, 'momento', nexo.cad_i_hm(v_m), 'carga_version', v_carga,
                           'mensaje', format('%s confirmó la propuesta v%s.%s', nexo.cad_i_quien(v_pe.id), p_version,
                                             case when v_c.tipo = 'cantidad'
                                                  then ' Confirmar no suma stock: entra lo que bodega acepte en la guía.'
                                                  else format(' Carga v%s registrada.', v_carga) end)),
        v_m);
end
$f$;

create or replace function nexo.cad_registrar_rechazo(p_caso text, p_version integer, p_persona_id text, p_canal text,
                                                      p_texto text, p_clave text,
                                                      p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_rechazo';
    v jsonb;
    v_c nexo.cad_caso%rowtype;
    v_pe nexo.cad_persona%rowtype;
    v_oc nexo.cad_oc%rowtype;
    v_p jsonb;
    v_m timestamptz;
    v_id text;
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_caso);
    if v is not null then return v; end if;
    v := nexo.cad_i_chequeo(v_f, p_clave, p_caso, p_persona_id, p_canal, p_texto);
    if v is not null then return v; end if;
    select * into v_c from nexo.cad_caso where id = p_caso;
    select * into v_pe from nexo.cad_persona where id = p_persona_id;
    select * into v_oc from nexo.cad_oc where codigo = v_c.oc;
    if v_pe.empresa_rut is distinct from v_oc.proveedor_rut and v_pe.rol not in ('bodega','compras') then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_facultad',
            format('%s no puede rechazar la propuesta: lo hace el proveedor o quien debía aprobar.', nexo.cad_i_quien(v_pe.id)),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_contacto_proveedor(v_c.oc))));
    end if;
    v_p := nexo.cad_i_propuesta(p_caso);
    v := nexo.cad_i_version(v_f, p_clave, p_caso, p_version, v_p);
    if v is not null then return v; end if;
    if (v_p ->> 'rechazada')::boolean then
        return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
            jsonb_build_object('repetido', true, 'evento', v_p ->> 'rechazo_evento', 'version', p_version,
                               'mensaje', format('La v%s ya estaba rechazada.', p_version)),
            null);
    end if;
    if (v_p ->> 'confirmada')::boolean then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'propuesta_vigente',
            format('La v%s ya está confirmada: un rechazo ahora es un incumplimiento y se escala a compras.', p_version),
            jsonb_build_object('version_vigente', v_p -> 'version'));
    end if;
    v_m := coalesce(p_momento, nexo.cad_i_reloj() + interval '1 second');
    v := nexo.cad_i_momento(v_f, p_clave, p_caso, v_m, (v_p ->> 'momento')::timestamptz, false);
    if v is not null then return v; end if;
    v_id := nexo.cad_i_evento_id(p_caso);
    insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto, capa)
    values (v_id, p_caso, 'rechazo', v_p ->> 'evento', v_m, v_pe.id, p_canal, p_texto, 'escenario');
    return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
        jsonb_build_object('evento', v_id, 'version', p_version, 'momento', nexo.cad_i_hm(v_m),
                           'mensaje', format('%s rechazó la propuesta v%s. El caso pasa a escalar.',
                                             nexo.cad_i_quien(v_pe.id), p_version)),
        v_m);
end
$f$;

create or replace function nexo.cad_registrar_aviso_transporte(p_caso text, p_transporte text, p_persona_id text,
                                                               p_canal text, p_texto text, p_clave text,
                                                               p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_aviso_transporte';
    v jsonb;
    v_c nexo.cad_caso%rowtype;
    v_pe nexo.cad_persona%rowtype;
    v_oc nexo.cad_oc%rowtype;
    v_m timestamptz;
    v_id text;
    v_ult text;
    v_ult_t text;
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_caso);
    if v is not null then return v; end if;
    v := nexo.cad_i_chequeo(v_f, p_clave, p_caso, p_persona_id, p_canal, p_texto);
    if v is not null then return v; end if;
    if p_transporte is null or p_transporte not in ('en_planta','en_ruta','entregado') then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'entrada_invalida',
            format('Transporte desconocido: %s. Usa en_planta, en_ruta o entregado.', coalesce(p_transporte, 'null')),
            jsonb_build_object('campo', 'p_transporte'));
    end if;
    select * into v_c from nexo.cad_caso where id = p_caso;
    select * into v_pe from nexo.cad_persona where id = p_persona_id;
    select * into v_oc from nexo.cad_oc where codigo = v_c.oc;
    if v_pe.empresa_rut is distinct from v_oc.proveedor_rut then
        return nexo.cad_i_rechazo(v_f, p_clave, p_caso, 'sin_facultad',
            format('%s no informa el transporte de la %s: lo informa el proveedor o la planta.', nexo.cad_i_quien(v_pe.id), v_c.oc),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_contacto_proveedor(v_c.oc))));
    end if;
    select id, transporte into v_ult, v_ult_t from nexo.cad_evento
    where caso = p_caso and tipo = 'aviso_transporte' order by momento desc, id desc limit 1;
    if v_ult_t = p_transporte then
        return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
            jsonb_build_object('repetido', true, 'evento', v_ult, 'transporte', p_transporte,
                               'mensaje', 'El aviso repite el estado ya registrado.'),
            null);
    end if;
    v_m := coalesce(p_momento, nexo.cad_i_reloj() + interval '1 second');
    v := nexo.cad_i_momento(v_f, p_clave, p_caso, v_m, null, false);
    if v is not null then return v; end if;
    v_id := nexo.cad_i_evento_id(p_caso);
    insert into nexo.cad_evento (id, caso, tipo, momento, persona_id, canal, transporte, texto, capa)
    values (v_id, p_caso, 'aviso_transporte', v_m, v_pe.id, p_canal, p_transporte, p_texto, 'escenario');
    return nexo.cad_i_aceptar(v_f, p_clave, p_caso,
        jsonb_build_object('evento', v_id, 'transporte', p_transporte, 'momento', nexo.cad_i_hm(v_m),
                           'mensaje', format('%s avisó que el camión %s.', nexo.cad_i_quien(v_pe.id),
                                             case p_transporte when 'en_planta' then 'sigue en planta'
                                                               when 'en_ruta' then 'ya salió de planta: el cambio de carga deja de ser viable'
                                                               else 'ya entregó' end)),
        v_m);
end
$f$;

-- ---------------------------------------------------------------------------
-- Recepción
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_registrar_recepcion(p_entrega_id text, p_folio integer, p_despachado integer,
                                                        p_aceptado integer, p_rechazado integer, p_motivo text,
                                                        p_recibe_id text, p_evidencia text, p_clave text,
                                                        p_momento timestamptz default null) returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
declare
    v_f text := 'cad_registrar_recepcion';
    v jsonb;
    v_e nexo.cad_entrega%rowtype;
    v_oc nexo.cad_oc%rowtype;
    v_pe nexo.cad_persona%rowtype;
    v_caso text;
    v_sku text;
    v_prev nexo.cad_recepcion%rowtype;
    v_tramo text;
    v_pend integer;
    v_m timestamptz;
    v_reloj timestamptz;
    v_stock jsonb;
    v_rep integer;
    v_rech integer := coalesce(p_rechazado, 0);
begin
    v := nexo.cad_i_previo(v_f, p_clave, p_entrega_id);
    if v is not null then return v; end if;
    select * into v_e from nexo.cad_entrega where id = p_entrega_id;
    if v_e.id is null then
        return nexo.cad_i_rechazo(v_f, p_clave, null, 'entrega_inexistente',
            format('No existe la entrega %s.', p_entrega_id), jsonb_build_object('entrega_id', p_entrega_id));
    end if;
    select * into v_oc from nexo.cad_oc where codigo = v_e.oc;
    v_sku := (select sku from nexo.cad_oc_linea where oc = v_e.oc and linea = v_e.linea);
    v_caso := coalesce(
        (select id from nexo.cad_caso where tipo = 'identidad' and entrega_id = p_entrega_id order by id limit 1),
        (select id from nexo.cad_caso where tipo = 'cantidad' and actividad_id = v_e.actividad_id and oc = v_e.oc
         order by id limit 1));
    select * into v_pe from nexo.cad_persona where id = p_recibe_id;
    if v_pe.id is null then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'persona_inexistente',
            format('No existe la persona %s.', p_recibe_id), jsonb_build_object('persona_id', p_recibe_id));
    end if;
    if p_folio is null or p_folio <= 0 or p_despachado is null or p_despachado <= 0 or p_aceptado is null
       or p_aceptado < 0 or v_rech < 0 then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'entrada_invalida',
            'Folio y despachado deben ser positivos; aceptado y rechazado, cero o más.',
            jsonb_build_object('campo', case when p_folio is null or p_folio <= 0 then 'p_folio'
                                             when p_despachado is null or p_despachado <= 0 then 'p_despachado'
                                             when p_aceptado is null or p_aceptado < 0 then 'p_aceptado'
                                             else 'p_rechazado' end));
    end if;
    if v_pe.rol <> 'bodega' then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'sin_facultad',
            format('%s no recibe guías: recibe bodega.', nexo.cad_i_quien(v_pe.id)),
            jsonb_build_object('corresponde_a', nexo.cad_i_persona(nexo.cad_i_rol('bodega'))));
    end if;
    -- La misma guía otra vez: nunca se cuenta dos veces.
    select * into v_prev from nexo.cad_recepcion
    where proveedor_rut = v_oc.proveedor_rut and folio = p_folio and entrega_id = p_entrega_id;
    if v_prev.folio is not null then
        select jsonb_build_object('sku', s.sku, 'fisico', s.fisico, 'libre', s.libre, 'comprometido', s.comprometido)
          into v_stock from nexo.cad_stock_estado s where s.sku = v_sku;
        v_rep := coalesce((select pendiente from nexo.cad_entrega_vigente where entrega_id = p_entrega_id
                           and tramo = v_prev.tramo and estado = 'por_reponer'), 0);
        return nexo.cad_i_aceptar(v_f, p_clave, v_caso,
            jsonb_build_object('repetido', true, 'entrega_id', p_entrega_id, 'folio', p_folio, 'tramo', v_prev.tramo,
                               'despachado', v_prev.despachado, 'aceptado', v_prev.aceptado, 'rechazado', v_prev.rechazado,
                               'difiere', (v_prev.despachado, v_prev.aceptado, v_prev.rechazado)
                                          is distinct from (p_despachado, p_aceptado, v_rech),
                               'momento', nexo.cad_i_hm(v_prev.momento),
                               'stock', v_stock, 'por_reponer', v_rep,
                               'mensaje', format('La guía %s de %s ya estaba registrada; no se cuenta dos veces.',
                                                 p_folio, p_entrega_id)),
            null);
    end if;
    if v_rech > 0 and (p_motivo is null or btrim(p_motivo) = '') then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'falta_dato',
            'La guía trae unidades rechazadas: falta el motivo del rechazo (p_motivo).',
            jsonb_build_object('falta', jsonb_build_array('p_motivo')));
    end if;
    if p_aceptado + v_rech > p_despachado then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'cantidad_invalida',
            format('Aceptado (%s) más rechazado (%s) supera lo despachado (%s).', p_aceptado, v_rech, p_despachado),
            jsonb_build_object('despachado', p_despachado, 'aceptado', p_aceptado, 'rechazado', v_rech));
    end if;
    select v.tramo, v.pendiente into v_tramo, v_pend from nexo.cad_entrega_vigente v
    where v.entrega_id = p_entrega_id and v.pendiente > 0
    order by case v.tramo when 'adelanto' then 1 when 'saldo' then 2 else 3 end limit 1;
    if v_tramo is null then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'cantidad_invalida',
            format('La entrega %s ya está recibida completa.', p_entrega_id), jsonb_build_object('entrega_id', p_entrega_id));
    end if;
    if p_aceptado > v_pend then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'excede_pendiente',
            format('La guía acepta %s y en %s (%s) quedan %s pendientes. Hay que revisar la guía.',
                   p_aceptado, p_entrega_id, v_tramo, v_pend),
            jsonb_build_object('tramo', v_tramo, 'pendiente', v_pend, 'aceptado', p_aceptado));
    end if;
    v_reloj := nexo.cad_i_reloj();
    v_m := coalesce(p_momento, v_reloj);
    if not nexo.cad_i_habil((v_m at time zone nexo.cad_i_tz())::date) then
        return nexo.cad_i_rechazo(v_f, p_clave, v_caso, 'fecha_no_habil',
            'La guía tiene fecha de un día no hábil.', jsonb_build_object('fecha', nexo.cad_i_hm(v_m)));
    end if;
    perform nexo.cad_i_adelantar(v_m, format('Recepción de la guía %s', p_folio));
    insert into nexo.cad_recepcion (proveedor_rut, folio, entrega_id, tramo, despachado, aceptado, rechazado, motivo,
                                    momento, recibe_id, evidencia, capa)
    values (v_oc.proveedor_rut, p_folio, p_entrega_id, v_tramo, p_despachado, p_aceptado, v_rech,
            case when v_rech > 0 then p_motivo end, v_m, v_pe.id,
            coalesce(nullif(btrim(p_evidencia), ''), 'Sin evidencia adjunta'), 'escenario');
    select jsonb_build_object('sku', s.sku, 'fisico', s.fisico, 'libre', s.libre, 'comprometido', s.comprometido)
      into v_stock from nexo.cad_stock_estado s where s.sku = v_sku;
    v_rep := coalesce((select pendiente from nexo.cad_entrega_vigente where entrega_id = p_entrega_id
                       and tramo = v_tramo and estado = 'por_reponer'), 0);
    return nexo.cad_i_aceptar(v_f, p_clave, v_caso,
        jsonb_build_object('entrega_id', p_entrega_id, 'folio', p_folio, 'tramo', v_tramo,
                           'despachado', p_despachado, 'aceptado', p_aceptado, 'rechazado', v_rech,
                           'momento', nexo.cad_i_hm(v_m), 'stock', v_stock, 'por_reponer', v_rep,
                           'mensaje', format('Guía %s: %s aceptadas%s de %s (%s). Solo las aceptadas entran al stock.',
                                             p_folio, p_aceptado,
                                             case when v_rech > 0 then format(' y %s rechazadas', v_rech) else '' end,
                                             p_entrega_id, v_tramo)),
        v_m);
end
$f$;

-- ---------------------------------------------------------------------------
-- Reinicio (solo operador)
-- ---------------------------------------------------------------------------
create or replace function nexo.cad_reiniciar() returns jsonb
language plpgsql volatile set search_path = pg_catalog, nexo as $f$
begin
    perform pg_advisory_xact_lock(hashtext('nexo.cad_motor'));
    delete from nexo.cad_recepcion where capa = 'escenario';
    delete from nexo.cad_evento_linea where evento_id in (select id from nexo.cad_evento where capa = 'escenario');
    delete from nexo.cad_propuesta;
    delete from nexo.cad_desfase;
    delete from nexo.cad_registro;
    delete from nexo.cad_evento where capa = 'escenario';
    delete from nexo.cad_carga_pieza where capa = 'escenario';
    delete from nexo.cad_programa where capa = 'escenario';
    delete from nexo.cad_caso where creado_por = 'motor';
    update nexo.cad_caso set estado = 'sin_desfase', ciclo = 0, abierto_en = null, cerrado_en = null,
           motivo_cierre = null, revision_cierre = null;
    return jsonb_build_object('ok', true, 'funcion', 'cad_reiniciar', 'deteccion', nexo.cad_detectar('reinicio'));
end
$f$;

-- ---------------------------------------------------------------------------
-- Vistas
-- ---------------------------------------------------------------------------
create or replace view nexo.cad_bandeja with (security_invoker = true) as
select b ->> 'accion_id' as accion_id,
       c.id as caso, c.tipo as caso_tipo, c.oc, c.descripcion,
       b ->> 'desfase' as desfase,
       b ->> 'accion' as accion,
       b ->> 'contacto_id' as contacto_id,
       b ->> 'contacto_nombre' as contacto_nombre,
       b ->> 'contacto_rol' as contacto_rol,
       b ->> 'contacto_canal' as contacto_canal,
       b ->> 'contacto_telefono' as contacto_telefono,
       b ->> 'copia_id' as copia_id,
       b ->> 'copia_nombre' as copia_nombre,
       b ->> 'copia_rol' as copia_rol,
       b ->> 'aprobador_id' as aprobador_id,
       b ->> 'aprobador_nombre' as aprobador_nombre,
       b ->> 'aprobador_rol' as aprobador_rol,
       (b ->> 'aprobada')::boolean as aprobada,
       (b ->> 'propuesta_version')::integer as propuesta_version,
       (b ->> 'recargo_clp')::integer as recargo_clp,
       (b ->> 'vence')::timestamptz as vence,
       b ->> 'vence_texto' as vence_texto,
       (b ->> 'vencida')::boolean as vencida,
       b -> 'cifras' as cifras,
       b ->> 'hechos' as hechos,
       (b ->> 'ahora')::timestamptz as ahora
from nexo.cad_caso c
cross join lateral nexo.cad_i_bandeja_caso(c.id) with ordinality as t(b, n)
where c.estado = 'abierto';
alter view nexo.cad_bandeja owner to nexo_owner;

create or replace view nexo.cad_caso_motor with (security_invoker = true) as
select c.id as caso, c.tipo, c.oc, c.estado, c.ciclo, c.abierto_en, c.cerrado_en, c.motivo_cierre, c.revision_cierre,
       m ->> 'fase' as fase,
       m ->> 'propuesta_evento' as propuesta_evento,
       (m ->> 'propuesta_version')::integer as propuesta_version,
       (m ->> 'recargo_clp')::integer as recargo_clp,
       (m ->> 'aprobada')::boolean as aprobada,
       m ->> 'aprobador_id' as aprobador_id,
       (m ->> 'confirmada')::boolean as confirmada,
       m ->> 'rechazada_por' as rechazada_por,
       (m ->> 'viable')::boolean as viable,
       (m ->> 'ultimo_momento_cambio')::timestamptz as ultimo_momento_cambio,
       array(select distinct d.tipo from nexo.cad_desfase d where d.caso = c.id and d.estado = 'vigente' order by d.tipo)
           as desfases_vigentes
from nexo.cad_caso c
cross join lateral nexo.cad_i_motor_caso(c.id) as m;
alter view nexo.cad_caso_motor owner to nexo_owner;

-- ---------------------------------------------------------------------------
-- Dueño y permisos de las funciones del motor
-- ---------------------------------------------------------------------------
do $permisos$
declare
    v_f regprocedure;
begin
    for v_f in
        select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'nexo'
          and (p.proname like 'cad\_i\_%'
               or p.proname in ('cad_detectar','cad_avanzar_reloj','cad_registrar_programa','cad_registrar_carga',
                                'cad_registrar_solicitud','cad_registrar_aprobacion','cad_registrar_contraoferta',
                                'cad_registrar_confirmacion','cad_registrar_rechazo','cad_registrar_aviso_transporte',
                                'cad_registrar_recepcion','cad_reiniciar'))
    loop
        execute format('alter function %s owner to nexo_owner', v_f);
        execute format('revoke all on function %s from public', v_f);
    end loop;
end
$permisos$;

select nexo.cad_detectar('instalacion');
