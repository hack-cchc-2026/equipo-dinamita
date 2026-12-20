-- Auxiliares de las pruebas del motor de desfases. Van SIN prefijo cad_ para no
-- alterar los conteos de verificar_cadena.sql, que se intercala después de cada
-- escenario. La tabla tiene RLS y es de nexo_owner (verificar_nexo.sql exige RLS
-- en todo el esquema). 99_cierre.sql junta las fallas y elimina todo esto.
create table if not exists nexo.prueba_motor_resultado (
    n integer generated always as identity primary key,
    escenario text not null,
    comprobacion text not null,
    esperado text,
    medido text,
    ok boolean not null,
    detalle text
);
alter table nexo.prueba_motor_resultado enable row level security;
alter table nexo.prueba_motor_resultado owner to nexo_owner;

-- Anota una comprobación. No lanza excepción: las fallas se juntan y 99_cierre
-- las informa todas. p_detalle guarda, por ejemplo, la respuesta completa.
create or replace function nexo.prueba_motor(p_escenario text, p_comprobacion text, p_esperado text,
                                             p_medido text, p_detalle text default null)
returns boolean
language plpgsql
set search_path = pg_catalog, nexo
as $prueba_motor$
declare
    v_ok boolean := p_esperado is not distinct from p_medido;
begin
    insert into nexo.prueba_motor_resultado (escenario, comprobacion, esperado, medido, ok, detalle)
    values (p_escenario, p_comprobacion, p_esperado, p_medido, v_ok,
            case when v_ok then null else left(p_detalle, 600) end);
    return v_ok;
end
$prueba_motor$;
alter function nexo.prueba_motor(text, text, text, text, text) owner to nexo_owner;

-- Hora de Santiago como texto AAAA-MM-DD HH:MM (el formato de los JSON del motor).
create or replace function nexo.prueba_hora(p timestamptz)
returns text
language sql
immutable
set search_path = pg_catalog
as $prueba_hora$ select to_char(p at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI') $prueba_hora$;
alter function nexo.prueba_hora(timestamptz) owner to nexo_owner;

-- Un campo de las líneas de cifras de las filas de cad_bandeja de un caso y una
-- acción, filtrando por sku o por entrega_id. Si hay varias, las une con coma.
create or replace function nexo.prueba_linea(p_caso text, p_accion text, p_sku_o_entrega text, p_campo text)
returns text
language plpgsql
stable
set search_path = pg_catalog, nexo
as $prueba_linea$
declare
    v text;
begin
    select string_agg(l ->> p_campo, ',' order by l ->> p_campo) into v
    from nexo.cad_bandeja b
    cross join lateral jsonb_array_elements(coalesce(b.cifras -> 'lineas', '[]'::jsonb)) l
    where b.caso = p_caso and b.accion = p_accion
      and (l ->> 'sku' = p_sku_o_entrega or l ->> 'entrega_id' = p_sku_o_entrega);
    return v;
end
$prueba_linea$;
alter function nexo.prueba_linea(text, text, text, text) owner to nexo_owner;

select 'preludio de pruebas: OK' as resultado;
