-- 05 · C4. C3 + llega el adelanto (guía 58397): 130 ST despachadas, 128
-- aceptadas y 2 rechazadas; 48 RH. La misma guía llega otra vez como foto y no
-- se cuenta dos veces. Solo lo aceptado entra al stock físico.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p05-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p05$
declare
    r jsonb;
begin
    -- Preparación: C2 + C3.
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p05-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p05-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Hola Luis, el viernes a las 8:30 te puedo mandar 130 ST y 48 RH, que es lo que tengo en bodega. El resto llega de fábrica el lunes, así que va el martes 21 como estaba.',
        p_clave => 'p05-wa-0003',
        p_lineas => '[{"sku": "YC-ST15", "cantidad": 130, "llegada": "2027-12-17 08:30"},
                      {"sku": "YC-RH15", "cantidad": 48, "llegada": "2027-12-17 08:30"}]'::jsonb,
        p_momento => timestamp '2027-12-15 10:40' at time zone 'America/Santiago');
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ok, con eso parten el lunes y el martes llega el resto.',
        p_clave => 'p05-wa-0004', p_momento => timestamp '2027-12-15 11:05' at time zone 'America/Santiago');
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp',
        p_texto => 'Confirmado: viernes 17 a las 8:30, 130 ST y 48 RH. Te mando la guía cuando salga el camión.',
        p_clave => 'p05-wa-0005', p_momento => timestamp '2027-12-15 11:30' at time zone 'America/Santiago');
    perform nexo.prueba_motor('05', 'preparación: C3 confirmada', 'true', r ->> 'ok', r::text);

    -- C4.
    r := nexo.cad_avanzar_reloj(p_momento => timestamp '2027-12-17 09:00' at time zone 'America/Santiago',
                                p_texto => 'Viernes 17 a las 09:00');
    perform nexo.prueba_motor('05', 'reloj al viernes 17 09:00: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_recepcion(p_entrega_id => 'E-1795-P4-ST', p_folio => 58397, p_despachado => 130,
        p_aceptado => 128, p_rechazado => 2, p_motivo => 'Cantos quebrados en 2 planchas, devueltas en el mismo camión',
        p_recibe_id => 'BOD-01', p_evidencia => 'Foto de la guía 58397 firmada', p_clave => 'p05-guia-58397-st',
        p_momento => timestamp '2027-12-17 08:50' at time zone 'America/Santiago');
    perform nexo.prueba_motor('05', 'guía ST: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('05', 'guía ST: tramo', 'adelanto', r ->> 'tramo', r::text);
    perform nexo.prueba_motor('05', 'guía ST: por_reponer', '2', r ->> 'por_reponer', r::text);
    perform nexo.prueba_motor('05', 'guía ST: stock.fisico', '408', r -> 'stock' ->> 'fisico', r::text);
    r := nexo.cad_registrar_recepcion(p_entrega_id => 'E-1795-P4-RH', p_folio => 58397, p_despachado => 48,
        p_aceptado => 48, p_rechazado => 0, p_motivo => null,
        p_recibe_id => 'BOD-01', p_evidencia => 'Foto de la guía 58397 firmada', p_clave => 'p05-guia-58397-rh',
        p_momento => timestamp '2027-12-17 08:50' at time zone 'America/Santiago');
    perform nexo.prueba_motor('05', 'guía RH: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('05', 'guía RH: tramo', 'adelanto', r ->> 'tramo', r::text);
    r := nexo.cad_registrar_recepcion(p_entrega_id => 'E-1795-P4-ST', p_folio => 58397, p_despachado => 130,
        p_aceptado => 128, p_rechazado => 2, p_motivo => 'Cantos quebrados en 2 planchas, devueltas en el mismo camión',
        p_recibe_id => 'BOD-01', p_evidencia => 'Misma guía reenviada por WhatsApp', p_clave => 'p05-guia-58397-st-foto',
        p_momento => timestamp '2027-12-17 08:58' at time zone 'America/Santiago');
    perform nexo.prueba_motor('05', 'guía ST repetida (otra clave): ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('05', 'guía ST repetida (otra clave): repetido', 'true', r ->> 'repetido', r::text);
end
$p05$;

select nexo.prueba_motor('05', 'una sola recepción por línea de la guía 58397', '2',
    (select count(*)::text from nexo.cad_recepcion where folio = 58397));
select nexo.prueba_motor('05', 'ST físico/recibido/libre/comprometido', '408/128/146/920',
    (select concat_ws('/', fisico, recibido, libre, comprometido) from nexo.cad_stock_estado where sku = 'YC-ST15'));
select nexo.prueba_motor('05', 'RH físico/recibido', '148/48',
    (select concat_ws('/', fisico, recibido) from nexo.cad_stock_estado where sku = 'YC-RH15'));
select nexo.prueba_motor('05', 'bandeja reponer: cifras.total', '2',
    (select string_agg(cifras ->> 'total', ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'reponer'));
select nexo.prueba_motor('05', 'bandeja reponer: contacto', 'PRV-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'reponer'));
select nexo.prueba_motor('05', 'bandeja reponer: copia', 'COM-01',
    (select string_agg(copia_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'reponer'));
select nexo.prueba_motor('05', 'línea reponer ST: por_reponer y folio', '2/58397',
    nexo.prueba_linea('CANT-P4', 'reponer', 'E-1795-P4-ST', 'por_reponer') || '/' ||
    nexo.prueba_linea('CANT-P4', 'reponer', 'E-1795-P4-ST', 'folio'));
select nexo.prueba_motor('05', 'sin fila recibir', '0',
    (select count(*)::text from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'recibir'));
select nexo.prueba_motor('05', 'fase por_reponer', 'por_reponer',
    (select fase from nexo.cad_caso_motor where caso = 'CANT-P4'));

do $p05b$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_recepcion(p_entrega_id => 'E-1795-P4-ST', p_folio => 58400, p_despachado => 2,
        p_aceptado => 2, p_rechazado => 0, p_motivo => null,
        p_recibe_id => 'TER-01', p_evidencia => 'Foto de terreno', p_clave => 'p05-guia-58400',
        p_momento => timestamp '2027-12-17 09:05' at time zone 'America/Santiago');
    perform nexo.prueba_motor('05', 'recepción por terreno: codigo', 'sin_facultad', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_recepcion(p_entrega_id => 'E-1795-P4-ST', p_folio => 58401, p_despachado => 200,
        p_aceptado => 200, p_rechazado => 0, p_motivo => null,
        p_recibe_id => 'BOD-01', p_evidencia => 'Foto de guía', p_clave => 'p05-guia-58401',
        p_momento => timestamp '2027-12-17 09:06' at time zone 'America/Santiago');
    raise notice 'P05: aceptar 200 de E-1795-P4-ST devolvió codigo = %', r ->> 'codigo';
    perform nexo.prueba_motor('05', 'aceptar 200: excede_pendiente o cantidad_invalida', 'true',
        (coalesce(r ->> 'codigo', '') in ('excede_pendiente', 'cantidad_invalida'))::text, r::text);
    r := nexo.cad_registrar_recepcion(p_entrega_id => 'E-1795-P4-ST', p_folio => 58402, p_despachado => 2,
        p_aceptado => 1, p_rechazado => 1, p_motivo => null,
        p_recibe_id => 'BOD-01', p_evidencia => 'Foto de guía', p_clave => 'p05-guia-58402',
        p_momento => timestamp '2027-12-17 09:07' at time zone 'America/Santiago');
    perform nexo.prueba_motor('05', 'rechazo sin motivo: codigo', 'falta_dato', r ->> 'codigo', r::text);
end
$p05b$;

select nexo.prueba_motor('05', 'los rechazos no tocan el stock', '408',
    (select fisico::text from nexo.cad_stock_estado where sku = 'YC-ST15'));
