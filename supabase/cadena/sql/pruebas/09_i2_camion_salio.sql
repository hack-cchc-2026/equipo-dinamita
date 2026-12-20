-- 09 · I2 (y perturbación P5, segunda mitad: si el camión ya salió, alternativa).
-- Bodega da el OK, pero planta avisa a las 15:05 que el camión salió con la carga
-- original. El canje deja de ser viable y se escala a terreno.
select nexo.cad_reiniciar();

do $p09$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'IDEN-1847', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, planta ofrece 10 de los 20 de hoy: de la A1 a la A9 y la B1. Al frente A le falta la A10. ¿Das el OK para pedir que cambien la B1 por la A10 antes de las 15:00?',
        p_clave => 'p09-wa-0001', p_momento => timestamp '2027-12-15 09:15' at time zone 'America/Santiago');
    perform nexo.prueba_motor('09', 'solicitud: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'IDEN-1847', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ok, que la cambien.', p_clave => 'p09-wa-0002',
        p_momento => timestamp '2027-12-15 09:22' at time zone 'America/Santiago');
    perform nexo.prueba_motor('09', 'aprobación: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_aviso_transporte(p_caso => 'IDEN-1847', p_transporte => 'en_ruta', p_persona_id => 'PLA-01',
        p_canal => 'telefono', p_texto => 'El camión ya salió con la carga como estaba, A1 a A9 y B1.',
        p_clave => 'p09-tel-0004', p_momento => timestamp '2027-12-15 15:05' at time zone 'America/Santiago');
    perform nexo.prueba_motor('09', 'aviso en_ruta: ok', 'true', r ->> 'ok', r::text);
end
$p09$;

select nexo.prueba_motor('09', 'viable', 'false',
    (select viable::text from nexo.cad_viabilidad where caso = 'IDEN-1847'));
select nexo.prueba_motor('09', 'motivo', 'El camión ya salió de planta',
    (select motivo from nexo.cad_viabilidad where caso = 'IDEN-1847'));
select nexo.prueba_motor('09', 'desfase corte_vencido vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1847' and estado = 'vigente' and tipo = 'corte_vencido'));
select nexo.prueba_motor('09', 'pieza_equivocada sigue vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1847' and estado = 'vigente' and tipo = 'pieza_equivocada'));
select nexo.prueba_motor('09', 'bandeja escalar: contacto', 'TER-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'escalar'));
select nexo.prueba_motor('09', 'bandeja escalar: copia', 'BOD-01',
    (select string_agg(copia_id, ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'escalar'));
select nexo.prueba_motor('09', 'sin pedir_confirmacion tras salir el camión', '0',
    (select count(*)::text from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'pedir_confirmacion'));
select nexo.prueba_motor('09', 'fase escalado', 'escalado',
    (select fase from nexo.cad_caso_motor where caso = 'IDEN-1847'));
select nexo.prueba_motor('P5', 'camión salió: escalar a terreno con copia a bodega', 'escalar/TER-01/BOD-01',
    (select string_agg(accion || '/' || contacto_id || '/' || copia_id, ',') from nexo.cad_bandeja
     where caso = 'IDEN-1847' and accion = 'escalar'));

do $p09b$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_confirmacion(p_caso => 'IDEN-1847', p_version => 1, p_persona_id => 'PLA-01',
        p_canal => 'telefono', p_texto => 'Al final sí cambiamos la B1.', p_clave => 'p09-tel-0005',
        p_carga => '["A1 Rev. B", "A2 Rev. B", "A3 Rev. B", "A4 Rev. B", "A5 Rev. B",
                     "A6 Rev. B", "A7 Rev. B", "A8 Rev. B", "A9 Rev. B", "A10 Rev. B"]'::jsonb,
        p_momento => timestamp '2027-12-15 15:10' at time zone 'America/Santiago');
    raise notice 'P09: confirmar con el camión en ruta devolvió ok = %, codigo = %', r ->> 'ok', r ->> 'codigo';
end
$p09b$;
