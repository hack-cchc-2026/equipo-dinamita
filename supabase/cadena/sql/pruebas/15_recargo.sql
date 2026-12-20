-- 15 · Recargo. La distribuidora ofrece las 244 + 92 completas pero con un flete
-- extra de $180.000: ya no basta bodega (tope 0); aprueba compras (tope
-- $1.500.000). Variante: un recargo de $2.000.000 supera todos los topes y se
-- escala sin aprobador.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p15-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p15$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p15-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p15-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    perform nexo.prueba_motor('15', 'preparación: aprobación v1 ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Te las mando todas el viernes 8:30, pero va en un camión extra: son $180.000 de flete.',
        p_clave => 'p15-wa-0003',
        p_lineas => '[{"entrega_id": "E-1795-P4-ST", "cantidad": 244, "llegada": "2027-12-17 08:30"},
                      {"entrega_id": "E-1795-P4-RH", "cantidad": 92, "llegada": "2027-12-17 08:30"}]'::jsonb,
        p_recargo_clp => 180000,
        p_momento => timestamp '2027-12-15 10:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('15', 'contraoferta con recargo: ok/version', 'true/2', (r ->> 'ok') || '/' || (r ->> 'version'), r::text);
end
$p15$;

select nexo.prueba_motor('15', 'bandeja aprobar: contacto', 'COM-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('15', 'bandeja aprobar: aprobador', 'COM-01',
    (select string_agg(aprobador_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('15', 'bandeja aprobar: recargo_clp', '180000',
    (select string_agg(recargo_clp::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));
select nexo.prueba_motor('15', 'bandeja aprobar: propuesta_version', '2',
    (select string_agg(propuesta_version::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'aprobar'));

do $p15b$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Dale, págale el flete.', p_clave => 'p15-wa-0004',
        p_momento => timestamp '2027-12-15 10:50' at time zone 'America/Santiago');
    perform nexo.prueba_motor('15', 'bodega aprueba con recargo: codigo', 'sin_facultad', r ->> 'codigo', r::text);
    perform nexo.prueba_motor('15', 'bodega aprueba con recargo: corresponde_a nombra compras', 'true',
        coalesce((r -> 'detalle' ->> 'corresponde_a') ~* 'COM-01|compras|Felipe', false)::text, r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'COM-01',
        p_canal => 'whatsapp', p_texto => 'Aprobado el flete de $180.000.', p_clave => 'p15-wa-0005',
        p_momento => timestamp '2027-12-15 10:55' at time zone 'America/Santiago');
    perform nexo.prueba_motor('15', 'compras aprueba: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Confirmado, viernes 8:30 con camión extra.', p_clave => 'p15-wa-0006',
        p_momento => timestamp '2027-12-15 11:00' at time zone 'America/Santiago');
    perform nexo.prueba_motor('15', 'confirmación: ok', 'true', r ->> 'ok', r::text);
end
$p15b$;

select nexo.prueba_motor('15', 'tras confirmar: faltante 0/0', '0/0',
    (select string_agg(faltante::text, '/' order by sku desc) from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('15', 'tras confirmar: recibir', 'recibir',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));

-- Variante: recargo sobre todos los topes.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p15b-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p15c$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p15b-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p15b-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Solo puedo traerlas desde otra planta: son $2.000.000 adicionales.',
        p_clave => 'p15b-wa-0003',
        p_lineas => '[{"sku": "YC-ST15", "cantidad": 244, "llegada": "2027-12-17 08:30"},
                      {"sku": "YC-RH15", "cantidad": 92, "llegada": "2027-12-17 08:30"}]'::jsonb,
        p_recargo_clp => 2000000,
        p_momento => timestamp '2027-12-15 10:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('15', 'variante: contraoferta 2.000.000 ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'COM-01',
        p_canal => 'whatsapp', p_texto => 'Apruebo.', p_clave => 'p15b-wa-0004',
        p_momento => timestamp '2027-12-15 10:50' at time zone 'America/Santiago');
    perform nexo.prueba_motor('15', 'variante: compras sobre su tope: codigo', 'recargo_excede_tope', r ->> 'codigo', r::text);
    perform nexo.prueba_motor('15', 'variante: detalle tope/recargo', '1500000/2000000',
        (r -> 'detalle' ->> 'tope_clp') || '/' || (r -> 'detalle' ->> 'recargo_clp'), r::text);
end
$p15c$;

select nexo.prueba_motor('15', 'variante: bandeja escalar', 'escalar',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('15', 'variante: escalar sin aprobador', null,
    (select string_agg(coalesce(aprobador_id, ''), ',') filter (where aprobador_id is not null)
     from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
select nexo.prueba_motor('15', 'variante: hay fila escalar', '1',
    (select count(*)::text from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
select nexo.prueba_motor('15', 'variante: escalar recargo_clp', '2000000',
    (select string_agg(recargo_clp::text, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
select nexo.prueba_motor('15', 'variante: escalar contacto compras', 'COM-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
