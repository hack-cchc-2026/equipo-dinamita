-- Ejecutar inmediatamente después de cargar la instantánea de la versión 9.
do $validar$
begin
    if (select count(*) from nexo.state where id = 1 and version = 9 and undo is not null) <> 1
        or (select count(*) from nexo.drafts) <> 4
        or (select count(*) from nexo.organizaciones where matriz is null) <> 6
        or (select count(*) from nexo.paquetes) <> 5
        or (select count(*) from nexo.solicitudes where not cerrada) <> 4
        or (select count(*) from nexo.actividad) <> 9
        or (select count(*) from nexo.recepciones) <> 1
        or (select sum(aceptadas) from nexo.recepciones) is distinct from 75
        or (select sum(reservadas) from nexo.paquetes) is distinct from 75
        or (select sum(faltan) from nexo.paquetes) is distinct from 25
        or exists (select empresa from nexo.paquetes except select nombre from nexo.organizaciones)
        or exists (select responsable from nexo.solicitudes except select nombre from nexo.organizaciones)
        or exists (select paquete from nexo.solicitudes except select codigo from nexo.paquetes)
    then
        raise exception 'La carga no coincide con Nexo v9';
    end if;
    if has_schema_privilege('anon', 'nexo', 'USAGE')
        or has_schema_privilege('authenticated', 'nexo', 'USAGE')
        or exists (select 1 from pg_tables where schemaname = 'nexo' and not rowsecurity)
    then
        raise exception 'Revisar permisos del esquema nexo';
    end if;
end
$validar$;

select oc.codigo, oc.cantidad, sum(r.aceptadas) aceptadas,
       oc.cantidad - sum(r.aceptadas) pendientes,
       (select count(*) from nexo.paquetes) paquetes,
       (select count(*) from nexo.drafts) borradores
from nexo.ordenes_compra oc join nexo.recepciones r on r.orden = oc.codigo
group by oc.codigo;
