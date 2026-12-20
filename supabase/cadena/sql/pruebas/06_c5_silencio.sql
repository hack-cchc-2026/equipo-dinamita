-- 06 · C5 (y perturbación P1: bodega aprueba y el proveedor no responde). C1 +
-- solicitud + aprobación de la v1; la distribuidora no contesta. Antes del corte
-- la acción queda guardada con responsable y vencimiento; a las 12:30 del jueves
-- 16 ya no es viable y se escala a compras.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p06-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p06$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p06-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    perform nexo.prueba_motor('06', 'preparación: solicitud ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p06-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    perform nexo.prueba_motor('06', 'preparación: aprobación ok', 'true', r ->> 'ok', r::text);
end
$p06$;

-- P1 · El caso, el responsable y el vencimiento quedan guardados en la bandeja.
select nexo.prueba_motor('P1', 'bandeja: acción pendiente', 'pedir_confirmacion',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('P1', 'pedir_confirmacion: contacto', 'PRV-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'pedir_confirmacion'));
select nexo.prueba_motor('P1', 'pedir_confirmacion: vence', '2027-12-16 12:00',
    (select string_agg(nexo.prueba_hora(vence), ',') from nexo.cad_bandeja
     where caso = 'CANT-P4' and accion = 'pedir_confirmacion'));
select nexo.prueba_motor('P1', 'pedir_confirmacion: vencida', 'false',
    (select string_agg(vencida::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'pedir_confirmacion'));
select nexo.prueba_motor('P1', 'pedir_confirmacion: propuesta v1 aprobada', '1/true',
    (select string_agg(propuesta_version || '/' || aprobada, ',') from nexo.cad_bandeja
     where caso = 'CANT-P4' and accion = 'pedir_confirmacion'));
select nexo.prueba_motor('P1', 'pedir_confirmacion: aprobador', 'BOD-01',
    (select string_agg(aprobador_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'pedir_confirmacion'));
select nexo.prueba_motor('P1', 'fase por_confirmar', 'por_confirmar',
    (select fase from nexo.cad_caso_motor where caso = 'CANT-P4'));

do $p06b$
declare
    r jsonb;
begin
    r := nexo.cad_avanzar_reloj(p_momento => timestamp '2027-12-16 12:30' at time zone 'America/Santiago',
                                p_texto => 'Jueves 16 a las 12:30, sin respuesta de la distribuidora');
    perform nexo.prueba_motor('06', 'reloj al jueves 16 12:30: ok', 'true', r ->> 'ok', r::text);
end
$p06b$;

select nexo.prueba_motor('06', 'reloj', '2027-12-16 12:30',
    (select nexo.prueba_hora(ahora) from nexo.cad_reloj));
select nexo.prueba_motor('06', 'cad_viabilidad.viable', 'false',
    (select viable::text from nexo.cad_viabilidad where caso = 'CANT-P4'));
select nexo.prueba_motor('06', 'desfase corte_vencido vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente' and tipo = 'corte_vencido'));
select nexo.prueba_motor('06', 'faltante 336', '336',
    (select sum(faltante)::text from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('06', 'primer día sin material', '2027-12-20',
    (select string_agg(distinct primer_dia_sin_material::text, ',') from nexo.cad_faltante
     where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('06', 'bandeja escalar: contacto', 'COM-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
select nexo.prueba_motor('06', 'bandeja escalar: copia', 'BOD-01',
    (select string_agg(copia_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
select nexo.prueba_motor('06', 'bandeja escalar: vence = hora de uso', '2027-12-20 08:00',
    (select string_agg(nexo.prueba_hora(vence), ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
select nexo.prueba_motor('06', 'fase escalado', 'escalado',
    (select fase from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('P1', 'tras el corte: escalar a compras', 'escalar/COM-01',
    (select string_agg(accion || '/' || contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
