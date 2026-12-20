-- Reversión del motor de desfases (20261220150000_motor_desfases.sql). Sin CASCADE.
-- Elimina vistas, funciones y tablas nuevas, restaura cad_piezas_diff tal como
-- está en esquema.sql, borra los casos que abrió el motor (con sus eventos) y
-- quita las columnas agregadas a cad_caso. Se puede ejecutar dos veces.

drop view if exists nexo.cad_bandeja;
drop view if exists nexo.cad_caso_motor;

do $revertir_funciones$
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
        execute format('drop function %s', v_f);
    end loop;
end
$revertir_funciones$;

drop table if exists nexo.cad_registro;
drop table if exists nexo.cad_propuesta;
drop table if exists nexo.cad_desfase;

-- Definición original de esquema.sql.
create or replace view nexo.cad_piezas_diff with (security_invoker = true) as
with carga as (
    select c.id as caso, c.entrega_id,
           coalesce((select max(ev.carga_version) from nexo.cad_evento ev
                     where ev.caso = c.id and ev.tipo = 'confirmacion'), 1) as version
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

-- Casos abiertos por el motor, con sus eventos y líneas.
do $revertir_casos$
begin
    if exists (select 1 from information_schema.columns
               where table_schema = 'nexo' and table_name = 'cad_caso' and column_name = 'creado_por') then
        execute $sql$
            delete from nexo.cad_evento_linea where evento_id in (
                select e.id from nexo.cad_evento e join nexo.cad_caso c on c.id = e.caso where c.creado_por = 'motor')
        $sql$;
        execute $sql$
            delete from nexo.cad_evento where caso in (select id from nexo.cad_caso where creado_por = 'motor')
        $sql$;
        execute $sql$ delete from nexo.cad_caso where creado_por = 'motor' $sql$;
    end if;
end
$revertir_casos$;

alter table nexo.cad_caso drop column if exists creado_por;
alter table nexo.cad_caso drop column if exists revision_cierre;
alter table nexo.cad_caso drop column if exists motivo_cierre;
alter table nexo.cad_caso drop column if exists cerrado_en;
alter table nexo.cad_caso drop column if exists abierto_en;
alter table nexo.cad_caso drop column if exists ciclo;
alter table nexo.cad_caso drop column if exists estado;
