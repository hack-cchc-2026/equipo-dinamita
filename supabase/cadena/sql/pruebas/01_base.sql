-- 01 · Base, sin cambios. El piso 4 (rev 1) usa el 28-dic 08:00 y su entrega
-- del 21-dic llega antes del límite del 27-dic 14:00: faltante 0. CANT-P4 no
-- tiene desfase ni acción. OC-1847 y OC-1852 sí (ver 07 y 10).
select nexo.cad_reiniciar();

select nexo.prueba_motor('01', 'faltante rev1 act46 ST', '0',
    (select faltante::text from nexo.cad_faltante where revision = 1 and actividad_id = 46 and sku = 'YC-ST15'));
select nexo.prueba_motor('01', 'faltante rev1 act46 RH', '0',
    (select faltante::text from nexo.cad_faltante where revision = 1 and actividad_id = 46 and sku = 'YC-RH15'));
select nexo.prueba_motor('01', 'hora de uso act46', '2027-12-28 08:00',
    (select string_agg(distinct nexo.prueba_hora(hora_uso), ',') from nexo.cad_faltante
     where revision = 1 and actividad_id = 46));
select nexo.prueba_motor('01', 'llegada límite act46', '2027-12-27 14:00',
    (select string_agg(distinct nexo.prueba_hora(llegada_limite), ',') from nexo.cad_faltante
     where revision = 1 and actividad_id = 46));
select nexo.prueba_motor('01', 'sin día sin material act46', null,
    (select string_agg(primer_dia_sin_material::text, ',') from nexo.cad_faltante
     where revision = 1 and actividad_id = 46));
select nexo.prueba_motor('01', 'faltante act41 ST/RH', '0/0',
    (select string_agg(faltante::text, '/' order by sku) from nexo.cad_faltante
     where revision = 1 and actividad_id = 41));
select nexo.prueba_motor('01', 'reservado act41 ST/RH', '262/96',
    (select string_agg(reservado_propio::text, '/' order by sku desc) from nexo.cad_faltante
     where revision = 1 and actividad_id = 41));
select nexo.prueba_motor('01', 'stock ST físico/reservado/libre/comprometido', '280/262/18/1048',
    (select concat_ws('/', fisico, reservado, libre, comprometido) from nexo.cad_stock_estado where sku = 'YC-ST15'));
select nexo.prueba_motor('01', 'CANT-P4 estado', 'sin_desfase',
    (select estado from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('01', 'CANT-P4 fase', 'sin_desfase',
    (select fase from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('01', 'CANT-P4 sin filas en bandeja', '0',
    (select count(*)::text from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('01', 'CANT-P4 sin desfases vigentes', '0',
    (select count(*)::text from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente'));
select nexo.prueba_motor('01', 'no hay casos abiertos por el motor', '0',
    (select count(*)::text from nexo.cad_caso where creado_por = 'motor'));
select nexo.prueba_motor('01', 'la semilla marca sus casos', 'semilla,semilla,semilla',
    (select string_agg(creado_por, ',' order by id) from nexo.cad_caso));

do $p01$
declare
    r jsonb;
begin
    r := nexo.cad_detectar();
    perform nexo.prueba_motor('01', 'cad_detectar tras reiniciar: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('01', 'cad_detectar tras reiniciar: cambios', '0', r ->> 'cambios', r::text);
    r := nexo.cad_detectar('prueba');
    perform nexo.prueba_motor('01', 'cad_detectar otra vez: cambios', '0', r ->> 'cambios', r::text);
    perform nexo.prueba_motor('01', 'cad_detectar devuelve el origen', 'prueba', r ->> 'origen', r::text);
end
$p01$;
