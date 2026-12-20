-- Cierre de las pruebas del motor: resumen por escenario, lista de fallas y
-- excepción si hay alguna (el ensayo entero se revierte). Después elimina los
-- auxiliares de 00_preludio.sql.
select escenario, total, fallidas
from (
    select escenario, min(n) as orden, count(*)::integer as total,
           (count(*) filter (where not ok))::integer as fallidas
    from nexo.prueba_motor_resultado group by escenario
    union all
    select 'TOTAL', 1000000, count(*)::integer, (count(*) filter (where not ok))::integer
    from nexo.prueba_motor_resultado
) s
order by orden;

select n, escenario, comprobacion, esperado, medido, detalle
from nexo.prueba_motor_resultado where not ok order by n;

do $cierre_pruebas$
declare
    v_fallas text;
    v_n integer;
begin
    select count(*), string_agg(format('%s / %s: esperado %s, medido %s', escenario, comprobacion,
                                       coalesce(esperado, 'null'), coalesce(medido, 'null')), E'\n' order by n)
      into v_n, v_fallas
    from nexo.prueba_motor_resultado where not ok;
    if v_n > 0 then
        raise exception E'Pruebas del motor: % comprobación(es) fallida(s)\n%', v_n, v_fallas;
    end if;
    if not exists (select 1 from nexo.prueba_motor_resultado) then
        raise exception 'Pruebas del motor: no se anotó ninguna comprobación';
    end if;
end
$cierre_pruebas$;

drop function nexo.prueba_linea(text, text, text, text);
drop function nexo.prueba_hora(timestamptz);
drop function nexo.prueba_motor(text, text, text, text, text);
drop table nexo.prueba_motor_resultado;

select 'pruebas del motor: OK' as resultado;
