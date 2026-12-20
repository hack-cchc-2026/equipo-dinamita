-- 12 · Perturbación P4: el programa vuelve atrás. C1 + solicitud + aprobación;
-- oficina técnica emite la rev 3 desde entrada/programa_vuelta_atras.csv (el
-- piso 4 vuelve al 28-dic). El caso se cierra y una respuesta tardía no lo reabre.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p12-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p12$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p12-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P4', 'solicitud: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p12-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P4', 'aprobación: ok', 'true', r ->> 'ok', r::text);
    -- @programa:r entrada/programa_vuelta_atras.csv OTE-01 p12-prog-rev3 2027-12-15 10:00 La obra gruesa del piso 6 se atrasa: el piso 4 vuelve al 28-dic
    perform nexo.prueba_motor('P4', 'programa rev3: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('P4', 'programa rev3: revision', '3', r ->> 'revision', r::text);
    perform nexo.prueba_motor('P4', 'programa rev3: 46 vuelve al 28-dic', '2027-12-28',
        (select a ->> 'inicio' from jsonb_array_elements(r -> 'actividades') a where a ->> 'actividad_id' = '46'), r::text);
end
$p12$;

select nexo.prueba_motor('P4', 'faltante rev3 act46', '0/0',
    (select string_agg(faltante::text, '/' order by sku desc) from nexo.cad_faltante where revision = 3 and actividad_id = 46));
select nexo.prueba_motor('P4', 'CANT-P4 cerrado', 'cerrado',
    (select estado from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('P4', 'revision_cierre', '3',
    (select revision_cierre::text from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('P4', 'motivo_cierre no nulo', 'true',
    (select (motivo_cierre is not null and motivo_cierre <> '')::text from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('P4', 'cad_caso guarda el cierre', 'cerrado/3',
    (select estado || '/' || revision_cierre from nexo.cad_caso where id = 'CANT-P4'));
select nexo.prueba_motor('P4', 'sin filas en bandeja', '0',
    (select count(*)::text from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('P4', 'sin desfases vigentes', '0',
    (select count(*)::text from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente'));

do $p12b$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Confirmado: viernes 17 a las 8:30 van las 244 ST y las 92 RH.',
        p_clave => 'p12-wa-0003', p_momento => timestamp '2027-12-15 10:30' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P4', 'confirmación tardía: ok', 'false', r ->> 'ok', r::text);
    perform nexo.prueba_motor('P4', 'confirmación tardía: codigo', 'caso_cerrado', r ->> 'codigo', r::text);
    perform nexo.prueba_motor('P4', 'confirmación tardía: detalle.revision_cierre', '3',
        r -> 'detalle' ->> 'revision_cierre', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'COM-01',
        p_canal => 'whatsapp', p_texto => 'Aprobado también por compras.', p_clave => 'p12-wa-0004',
        p_momento => timestamp '2027-12-15 10:35' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P4', 'aprobación tardía: codigo', 'caso_cerrado', r ->> 'codigo', r::text);
end
$p12b$;

select nexo.prueba_motor('P4', 'el caso sigue cerrado', 'cerrado',
    (select estado from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('P4', 'E-1795-P4-ST un solo tramo base de 262', 'base:262',
    (select string_agg(tramo || ':' || cantidad, ',') from nexo.cad_entrega_vigente where entrega_id = 'E-1795-P4-ST'));
select nexo.prueba_motor('P4', 'no hay evento confirmacion', '0',
    (select count(*)::text from nexo.cad_evento where caso = 'CANT-P4' and tipo = 'confirmacion'));
select nexo.prueba_motor('P4', 'cad_registro anota el rechazo caso_cerrado', '1',
    (select count(*)::text from nexo.cad_registro where clave = 'p12-wa-0003' and not aceptado and codigo = 'caso_cerrado'
     and funcion = 'cad_registrar_confirmacion'));
select nexo.prueba_motor('P4', 'detectar tras la respuesta tardía: cambios', '0', nexo.cad_detectar('prueba') ->> 'cambios');
select nexo.prueba_motor('P4', 'detectar no reabre', 'cerrado',
    (select estado from nexo.cad_caso_motor where caso = 'CANT-P4'));
