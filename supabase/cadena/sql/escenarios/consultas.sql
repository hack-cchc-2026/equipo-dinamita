-- Consultas que muestran el estado tras cada escenario (horas de Santiago).
select caso, siguiente_actor, accion, faltante, primer_dia_sin_material as quiebre, propuesta_version as v,
       aprobada, aprobaciones_caducadas as caducadas, confirmada, viable,
       to_char(ultimo_momento_cambio at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI') as ultimo_momento
from nexo.cad_estado_caso order by caso;
select revision as rev, edt, sku, to_char(hora_uso at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI') as uso,
       to_char(llegada_limite at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI') as llegada_limite,
       requerido, reservado_propio as reserva, entradas_a_tiempo as a_tiempo, libre_asignado as libre, faltante,
       primer_dia_sin_material as quiebre
from nexo.cad_faltante where actividad_id in (41, 46, 51) order by revision, actividad_id, sku;
select sku, fisico, reservado, libre, comprometido, recibido from nexo.cad_stock_estado order by sku;
select caso, carga_version as v, en_carga, acordadas, requeridas_frente, faltan, sobran
from nexo.cad_piezas_diff order by caso;
