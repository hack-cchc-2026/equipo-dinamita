-- 03 · C2. Dani propone (v1: 244 ST + 92 RH al viernes 17 08:30), bodega aprueba
-- y la distribuidora contraoferta 130 ST + 48 RH (v2). La aprobación de la v1
-- caduca y ya no sirve para confirmar.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p03-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p03$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p03-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    perform nexo.prueba_motor('03', 'solicitud: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('03', 'solicitud: version', '1', r ->> 'version', r::text);
    perform nexo.prueba_motor('03', 'solicitud: líneas ST/RH', '244/92',
        (select string_agg(l ->> 'cantidad', '/' order by l ->> 'sku' desc)
         from jsonb_array_elements(r -> 'cifras' -> 'lineas') l), r::text);
    perform nexo.prueba_motor('03', 'solicitud: llegada', '2027-12-17 08:30',
        (select string_agg(distinct l ->> 'llegada', ',') from jsonb_array_elements(r -> 'cifras' -> 'lineas') l),
        r::text);
    perform nexo.prueba_motor('03', 'solicitud: siguiente = aprobar', 'aprobar',
        (select string_agg(distinct s ->> 'accion', ',') from jsonb_array_elements(r -> 'siguiente') s), r::text);

    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p03-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    perform nexo.prueba_motor('03', 'aprobación v1: ok', 'true', r ->> 'ok', r::text);

    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Hola Luis, el viernes a las 8:30 te puedo mandar 130 ST y 48 RH, que es lo que tengo en bodega. El resto llega de fábrica el lunes, así que va el martes 21 como estaba.',
        p_clave => 'p03-wa-0003',
        p_lineas => '[{"sku": "YC-ST15", "cantidad": 130, "llegada": "2027-12-17 08:30"},
                      {"sku": "YC-RH15", "cantidad": 48, "llegada": "2027-12-17 08:30"}]'::jsonb,
        p_momento => timestamp '2027-12-15 10:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('03', 'contraoferta: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('03', 'contraoferta: version', '2', r ->> 'version', r::text);
end
$p03$;

select nexo.prueba_motor('03', 'desfase aprobacion_caducada vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente'
     and tipo = 'aprobacion_caducada'));
select nexo.prueba_motor('03', 'cad_estado_caso.aprobaciones_caducadas', '1',
    (select aprobaciones_caducadas::text from nexo.cad_estado_caso where caso = 'CANT-P4'));
select nexo.prueba_motor('03', 'bandeja: acciones de CANT-P4', 'aprobar',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('03', 'bandeja aprobar: propuesta_version', '2',
    (select string_agg(propuesta_version::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('03', 'bandeja aprobar: contacto', 'BOD-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('03', 'bandeja aprobar: aprobador', 'BOD-01',
    (select string_agg(aprobador_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('03', 'bandeja aprobar: aprobada', 'false',
    (select string_agg(aprobada::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('03', 'bandeja aprobar: recargo', '0',
    (select string_agg(recargo_clp::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('03', 'línea ST: faltante 244, cantidad ofrecida 130', '244/130',
    nexo.prueba_linea('CANT-P4', 'aprobar', 'YC-ST15', 'faltante') || '/' ||
    nexo.prueba_linea('CANT-P4', 'aprobar', 'YC-ST15', 'cantidad'));
select nexo.prueba_motor('03', 'línea RH: faltante 92, cantidad ofrecida 48', '92/48',
    nexo.prueba_linea('CANT-P4', 'aprobar', 'YC-RH15', 'faltante') || '/' ||
    nexo.prueba_linea('CANT-P4', 'aprobar', 'YC-RH15', 'cantidad'));
select nexo.prueba_motor('03', 'faltante sigue en 336', '336',
    (select sum(faltante)::text from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('03', 'cad_caso_motor fase', 'por_aprobar',
    (select fase from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('03', 'cad_caso_motor propuesta_version/aprobada', '2/false',
    (select propuesta_version || '/' || aprobada from nexo.cad_caso_motor where caso = 'CANT-P4'));

do $p03b$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Confirmado, viernes 8:30.', p_clave => 'p03-wa-0004',
        p_momento => timestamp '2027-12-15 10:50' at time zone 'America/Santiago');
    perform nexo.prueba_motor('03', 'confirmar v2 sin aprobación: ok', 'false', r ->> 'ok', r::text);
    perform nexo.prueba_motor('03', 'confirmar v2 sin aprobación: codigo', 'sin_aprobacion_vigente', r ->> 'codigo', r::text);

    -- Otra persona con facultad (compras) aprueba la v1: ya no es la vigente.
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'COM-01',
        p_canal => 'whatsapp', p_texto => 'Apruebo la v1.', p_clave => 'p03-wa-0005',
        p_momento => timestamp '2027-12-15 10:52' at time zone 'America/Santiago');
    perform nexo.prueba_motor('03', 'aprobar v1 superada: codigo', 'version_superada', r ->> 'codigo', r::text);
    perform nexo.prueba_motor('03', 'aprobar v1 superada: version_vigente', '2', r -> 'detalle' ->> 'version_vigente', r::text);

    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Te confirmo lo primero que pediste.', p_clave => 'p03-wa-0006',
        p_momento => timestamp '2027-12-15 10:55' at time zone 'America/Santiago');
    perform nexo.prueba_motor('03', 'confirmar v1 superada: codigo', 'version_superada', r ->> 'codigo', r::text);
end
$p03b$;

select nexo.prueba_motor('03', 'no hay confirmaciones', '0',
    (select count(*)::text from nexo.cad_evento where caso = 'CANT-P4' and tipo = 'confirmacion'));
select nexo.prueba_motor('03', 'rechazos anotados en cad_registro', '3',
    (select count(*)::text from nexo.cad_registro where clave in ('p03-wa-0004', 'p03-wa-0005', 'p03-wa-0006')
     and not aceptado));
select nexo.prueba_motor('03', 'tras los rechazos la bandeja sigue en aprobar v2', 'aprobar/2',
    (select string_agg(accion || '/' || propuesta_version, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
