-- 02 · C1. Oficina técnica emite la rev 2 desde entrada/programa_rev2.csv (el
-- piso 4 parte el lunes 20-dic). Entra por onboarding.py: archivo -> función ->
-- detección. Faltan 244 ST y 92 RH; corte jueves 16-dic 12:00.
select nexo.cad_reiniciar();

do $p02$
declare
    r jsonb;
begin
    -- @programa:r entrada/programa_rev2.csv OTE-01 p02-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3
    perform nexo.prueba_motor('02', 'programa rev2: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('02', 'programa rev2: revision', '2', r ->> 'revision', r::text);
    perform nexo.prueba_motor('02', 'programa rev2: solo cambió la 46', '46',
        (select string_agg(a ->> 'actividad_id', ',') from jsonb_array_elements(r -> 'actividades') a), r::text);
    perform nexo.prueba_motor('02', 'programa rev2: inicio 46', '2027-12-20',
        (select a ->> 'inicio' from jsonb_array_elements(r -> 'actividades') a where a ->> 'actividad_id' = '46'),
        r::text);
end
$p02$;

select nexo.prueba_motor('02', 'cad_programa rev2 tiene solo la 46', '46',
    (select string_agg(actividad_id::text, ',') from nexo.cad_programa where revision = 2));
select nexo.prueba_motor('02', 'cad_programa rev2 inicio 46', '2027-12-20 08:00',
    (select nexo.prueba_hora(inicio) from nexo.cad_programa where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('02', 'rev2 emitida por OTE-01', 'OTE-01',
    (select emitida_por from nexo.cad_programa where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('02', 'faltante rev2 act46 ST/RH', '244/92',
    (select string_agg(faltante::text, '/' order by sku desc) from nexo.cad_faltante
     where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('02', 'primer día sin material', '2027-12-20',
    (select string_agg(distinct primer_dia_sin_material::text, ',') from nexo.cad_faltante
     where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('02', 'llegada límite', '2027-12-17 14:00',
    (select string_agg(distinct nexo.prueba_hora(llegada_limite), ',') from nexo.cad_faltante
     where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('02', 'último momento para cambiar (cad_viabilidad)', '2027-12-16 12:00',
    (select nexo.prueba_hora(ultimo_momento_cambio) from nexo.cad_viabilidad where caso = 'CANT-P4'));
select nexo.prueba_motor('02', 'piso 3 (act41) sigue en 0', '0/0',
    (select string_agg(faltante::text, '/' order by sku desc) from nexo.cad_faltante
     where revision = 2 and actividad_id = 41));
select nexo.prueba_motor('02', 'desfase de cantidad vigente en CANT-P4', 'true',
    (select exists (select 1 from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente'
                    and tipo in ('faltante_cantidad', 'entrega_tardia'))::text));
select nexo.prueba_motor('02', 'desfase faltante_cantidad vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente'
     and tipo = 'faltante_cantidad'));
select nexo.prueba_motor('02', 'desfase vigente con revision_programa 2', '2',
    (select string_agg(distinct revision_programa::text, ',') from nexo.cad_desfase
     where caso = 'CANT-P4' and estado = 'vigente' and tipo = 'faltante_cantidad'));
select nexo.prueba_motor('02', 'CANT-P4 abierto', 'abierto',
    (select estado from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('02', 'CANT-P4 fase', 'por_proponer',
    (select fase from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('02', 'bandeja: acciones de CANT-P4', 'proponer',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('02', 'bandeja proponer: contacto', 'BOD-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'proponer'));
select nexo.prueba_motor('02', 'bandeja proponer: contacto_rol', 'bodega',
    (select string_agg(contacto_rol, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'proponer'));
select nexo.prueba_motor('02', 'bandeja proponer: vence', '2027-12-16 12:00',
    (select string_agg(nexo.prueba_hora(vence), ',') from nexo.cad_bandeja
     where caso = 'CANT-P4' and accion = 'proponer'));
select nexo.prueba_motor('02', 'bandeja proponer: vencida', 'false',
    (select string_agg(vencida::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'proponer'));
select nexo.prueba_motor('02', 'bandeja proponer: desfase', 'true',
    (select bool_and(desfase in ('faltante_cantidad', 'entrega_tardia'))::text from nexo.cad_bandeja
     where caso = 'CANT-P4' and accion = 'proponer'));
select nexo.prueba_motor('02', 'línea ST: cantidad', '244', nexo.prueba_linea('CANT-P4', 'proponer', 'YC-ST15', 'cantidad'));
select nexo.prueba_motor('02', 'línea RH: cantidad', '92', nexo.prueba_linea('CANT-P4', 'proponer', 'YC-RH15', 'cantidad'));
select nexo.prueba_motor('02', 'línea ST: faltante', '244', nexo.prueba_linea('CANT-P4', 'proponer', 'YC-ST15', 'faltante'));
select nexo.prueba_motor('02', 'línea ST: entrega', 'E-1795-P4-ST', nexo.prueba_linea('CANT-P4', 'proponer', 'YC-ST15', 'entrega_id'));
select nexo.prueba_motor('02', 'línea ST: llegada', '2027-12-17 08:30', nexo.prueba_linea('CANT-P4', 'proponer', 'YC-ST15', 'llegada'));
select nexo.prueba_motor('02', 'línea RH: llegada', '2027-12-17 08:30', nexo.prueba_linea('CANT-P4', 'proponer', 'YC-RH15', 'llegada'));
select nexo.prueba_motor('02', 'línea ST: requerido/libre', '262/18',
    nexo.prueba_linea('CANT-P4', 'proponer', 'YC-ST15', 'requerido') || '/' ||
    nexo.prueba_linea('CANT-P4', 'proponer', 'YC-ST15', 'libre'));
select nexo.prueba_motor('02', 'cifras total_faltante', '336',
    (select string_agg(cifras ->> 'total_faltante', ',') from nexo.cad_bandeja
     where caso = 'CANT-P4' and accion = 'proponer'));
select nexo.prueba_motor('02', 'cifras ultimo_momento_cambio', '2027-12-16 12:00',
    (select string_agg(cifras ->> 'ultimo_momento_cambio', ',') from nexo.cad_bandeja
     where caso = 'CANT-P4' and accion = 'proponer'));
select nexo.prueba_motor('02', 'hechos menciona 244 y 92', 'true',
    (select bool_and(hechos like '%244%' and hechos like '%92%')::text from nexo.cad_bandeja
     where caso = 'CANT-P4' and accion = 'proponer'));

-- El mismo archivo otra vez: con otra clave no hay revisión nueva; con la misma, es repetición.
do $p02b$
declare
    r jsonb;
begin
    -- @programa:r entrada/programa_rev2.csv OTE-01 p02-prog-rev2-otra - Reenvío del mismo programa
    perform nexo.prueba_motor('02', 'mismo programa otra clave: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('02', 'mismo programa otra clave: sin_cambios', 'true', r ->> 'sin_cambios', r::text);
    perform nexo.prueba_motor('02', 'siguen 2 revisiones', '2',
        (select count(distinct revision)::text from nexo.cad_programa));
    -- @programa:r entrada/programa_rev2.csv OTE-01 p02-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3
    perform nexo.prueba_motor('02', 'misma clave: repetido', 'true', r ->> 'repetido', r::text);
    perform nexo.prueba_motor('02', 'misma clave: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('02', 'misma clave: devuelve la revisión original', '2', r ->> 'revision', r::text);
    perform nexo.prueba_motor('02', 'siguen 2 revisiones tras repetir', '2',
        (select count(distinct revision)::text from nexo.cad_programa));
end
$p02b$;

select nexo.prueba_motor('02', 'una sola fila proponer de CANT-P4', '1',
    (select count(*)::text from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'proponer'));
