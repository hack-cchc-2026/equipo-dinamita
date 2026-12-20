-- 08 · I1 (y perturbación P5, primera mitad: B1 sustituye a A10 y el canje se
-- confirma antes de las 15:00). Bodega da el OK a las 09:22 y planta confirma a
-- las 11:40 con la carga corregida A1..A10 Rev. B (carga v2).
select nexo.cad_reiniciar();

do $p08$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'IDEN-1847', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, planta ofrece 10 de los 20 de hoy: de la A1 a la A9 y la B1. Al frente A le falta la A10. ¿Das el OK para pedir que cambien la B1 por la A10 antes de las 15:00?',
        p_clave => 'p08-wa-0001', p_momento => timestamp '2027-12-15 09:15' at time zone 'America/Santiago');
    perform nexo.prueba_motor('08', 'solicitud: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('08', 'solicitud: version', '1', r ->> 'version', r::text);
    perform nexo.prueba_motor('08', 'solicitud: canje', '[{"quitar": "B1 Rev. B", "poner": "A10 Rev. B"}]'::jsonb::text,
        (r -> 'cifras' -> 'canje')::text, r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'IDEN-1847', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ok, que la cambien.', p_clave => 'p08-wa-0002',
        p_momento => timestamp '2027-12-15 09:22' at time zone 'America/Santiago');
    perform nexo.prueba_motor('08', 'aprobación: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('08', 'aprobación: siguiente pedir_confirmacion a PLA-01', 'pedir_confirmacion/PLA-01',
        (select string_agg(s ->> 'accion' || '/' || (s ->> 'contacto_id'), ',') from jsonb_array_elements(r -> 'siguiente') s),
        r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'IDEN-1847', p_version => 1, p_persona_id => 'PLA-01',
        p_canal => 'telefono', p_texto => 'Listo, hacemos el cambio.', p_clave => 'p08-tel-0003a',
        p_momento => timestamp '2027-12-15 11:35' at time zone 'America/Santiago');
    perform nexo.prueba_motor('08', 'confirmar sin p_carga: codigo', 'falta_dato', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'IDEN-1847', p_version => 1, p_persona_id => 'PLA-01',
        p_canal => 'telefono', p_texto => 'Listo, sacamos la B1 y cargamos la A10. El camión sale después de las 15:00.',
        p_clave => 'p08-tel-0003',
        p_carga => '["A1 Rev. B", "A2 Rev. B", "A3 Rev. B", "A4 Rev. B", "A5 Rev. B",
                     "A6 Rev. B", "A7 Rev. B", "A8 Rev. B", "A9 Rev. B", "A10 Rev. B"]'::jsonb,
        p_momento => timestamp '2027-12-15 11:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('08', 'confirmación con carga: ok', 'true', r ->> 'ok', r::text);
end
$p08$;

select nexo.prueba_motor('08', 'faltan {}', '',
    (select array_to_string(faltan, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
select nexo.prueba_motor('08', 'sobran {}', '',
    (select array_to_string(sobran, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
select nexo.prueba_motor('08', 'carga_version 2', '2',
    (select carga_version::text from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
select nexo.prueba_motor('08', 'en_carga 10', '10',
    (select en_carga::text from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
select nexo.prueba_motor('08', 'bandeja: acciones', 'recibir',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'IDEN-1847'));
select nexo.prueba_motor('08', 'bandeja recibir: contacto', 'BOD-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'recibir'));
select nexo.prueba_motor('08', 'bandeja recibir: saldo_sin_fecha', '10',
    (select string_agg(cifras ->> 'saldo_sin_fecha', ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'recibir'));
select nexo.prueba_motor('08', 'pieza_equivocada resuelto', 'resuelto',
    (select string_agg(distinct estado, ',') from nexo.cad_desfase where caso = 'IDEN-1847' and tipo = 'pieza_equivocada'));
select nexo.prueba_motor('08', 'sin desfases vigentes', '0',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1847' and estado = 'vigente'));
select nexo.prueba_motor('08', 'evento de confirmación guarda la carga v2', '2',
    (select string_agg(carga_version::text, ',') from nexo.cad_evento where caso = 'IDEN-1847' and tipo = 'confirmacion'));
select nexo.prueba_motor('P5', 'canje confirmado antes de las 15:00: faltan y sobran vacíos', '/',
    (select array_to_string(faltan, ',') || '/' || array_to_string(sobran, ',') from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
