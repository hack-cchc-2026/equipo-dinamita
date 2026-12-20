-- 04 · C3 (y perturbación P2: el proveedor confirma una parte). C2 + bodega
-- aprueba la v2 y la distribuidora confirma, dos veces con claves distintas.
-- Faltan 114 ST + 44 RH al inicio pero no hay día sin material: el saldo 132 +
-- 48 llega el 21-dic. Confirmar no suma stock físico.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p04-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p04$
declare
    r jsonb;
begin
    -- Preparación: C2.
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p04-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    perform nexo.prueba_motor('04', 'preparación: solicitud ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p04-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    perform nexo.prueba_motor('04', 'preparación: aprobación v1 ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Hola Luis, el viernes a las 8:30 te puedo mandar 130 ST y 48 RH, que es lo que tengo en bodega. El resto llega de fábrica el lunes, así que va el martes 21 como estaba.',
        p_clave => 'p04-wa-0003',
        p_lineas => '[{"sku": "YC-ST15", "cantidad": 130, "llegada": "2027-12-17 08:30"},
                      {"sku": "YC-RH15", "cantidad": 48, "llegada": "2027-12-17 08:30"}]'::jsonb,
        p_momento => timestamp '2027-12-15 10:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('04', 'preparación: contraoferta v2 ok', '2', r ->> 'version', r::text);

    -- C3.
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ok, con eso parten el lunes y el martes llega el resto.',
        p_clave => 'p04-wa-0004', p_momento => timestamp '2027-12-15 11:05' at time zone 'America/Santiago');
    perform nexo.prueba_motor('04', 'aprobación v2: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('04', 'aprobación v2: siguiente = pedir_confirmacion', 'pedir_confirmacion',
        (select string_agg(distinct s ->> 'accion', ',') from jsonb_array_elements(r -> 'siguiente') s), r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp',
        p_texto => 'Confirmado: viernes 17 a las 8:30, 130 ST y 48 RH. Te mando la guía cuando salga el camión.',
        p_clave => 'p04-wa-0005', p_momento => timestamp '2027-12-15 11:30' at time zone 'America/Santiago');
    perform nexo.prueba_motor('04', 'confirmación v2: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('04', 'confirmación v2: repetido', 'false', r ->> 'repetido', r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Confirmado entonces, viernes 8:30.',
        p_clave => 'p04-wa-0006', p_momento => timestamp '2027-12-15 11:32' at time zone 'America/Santiago');
    perform nexo.prueba_motor('04', 'confirmación repetida (otra clave): ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('04', 'confirmación repetida (otra clave): repetido', 'true', r ->> 'repetido', r::text);
end
$p04$;

select nexo.prueba_motor('04', 'un solo evento confirmacion', '1',
    (select count(*)::text from nexo.cad_evento where caso = 'CANT-P4' and tipo = 'confirmacion'));
select nexo.prueba_motor('04', 'faltante rev2 act46 ST/RH', '114/44',
    (select string_agg(faltante::text, '/' order by sku desc) from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('04', 'sin día sin material', null,
    (select string_agg(primer_dia_sin_material::text, ',') from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('04', 'E-1795-P4-ST tramos', 'adelanto:130:2027-12-17 08:30,saldo:132:2027-12-21 08:30',
    (select string_agg(tramo || ':' || cantidad || ':' || nexo.prueba_hora(llegada), ',' order by tramo)
     from nexo.cad_entrega_vigente where entrega_id = 'E-1795-P4-ST'));
select nexo.prueba_motor('04', 'E-1795-P4-RH tramos', 'adelanto:48,saldo:48',
    (select string_agg(tramo || ':' || cantidad, ',' order by tramo)
     from nexo.cad_entrega_vigente where entrega_id = 'E-1795-P4-RH'));
select nexo.prueba_motor('04', 'ST físico sigue en 280', '280',
    (select fisico::text from nexo.cad_stock_estado where sku = 'YC-ST15'));
select nexo.prueba_motor('04', 'bandeja: acciones de CANT-P4', 'recibir',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('04', 'bandeja recibir: contacto', 'BOD-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'recibir'));
select nexo.prueba_motor('04', 'bandeja recibir: copia', 'TER-01',
    (select string_agg(copia_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'recibir'));
select nexo.prueba_motor('04', 'bandeja recibir: cifras.total', '178',
    (select string_agg(cifras ->> 'total', ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'recibir'));
select nexo.prueba_motor('04', 'bandeja recibir: vence = llegada comprometida', '2027-12-17 08:30',
    (select string_agg(nexo.prueba_hora(vence), ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'recibir'));
select nexo.prueba_motor('04', 'línea recibir ST: adelanto 130', 'adelanto:130',
    nexo.prueba_linea('CANT-P4', 'recibir', 'E-1795-P4-ST', 'tramo') || ':' ||
    nexo.prueba_linea('CANT-P4', 'recibir', 'E-1795-P4-ST', 'cantidad'));
select nexo.prueba_motor('04', 'faltante_cantidad resuelto y no vigente', 'resuelto',
    (select string_agg(distinct estado, ',') from nexo.cad_desfase where caso = 'CANT-P4' and tipo = 'faltante_cantidad'));
select nexo.prueba_motor('04', 'aprobacion_caducada ya no vigente', '0',
    (select count(*)::text from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente' and tipo = 'aprobacion_caducada'));
select nexo.prueba_motor('04', 'caso sigue abierto', 'abierto',
    (select estado from nexo.cad_caso_motor where caso = 'CANT-P4'));
select nexo.prueba_motor('04', 'fase por_recibir', 'por_recibir',
    (select fase from nexo.cad_caso_motor where caso = 'CANT-P4'));

-- P2 · El proveedor confirma una parte: faltan 114 + 44 al inicio, el saldo
-- 132 + 48 queda para el 21-dic y el físico no cambia.
select nexo.prueba_motor('P2', 'faltante al inicio ST + RH', '114+44',
    (select string_agg(faltante::text, '+' order by sku desc) from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('P2', 'saldo ST + RH para el 21-dic', '132+48 2027-12-21 08:30',
    (select string_agg(cantidad::text, '+' order by sku desc) || ' ' || min(nexo.prueba_hora(llegada))
     from nexo.cad_entrega_vigente where entrega_id in ('E-1795-P4-ST', 'E-1795-P4-RH') and tramo = 'saldo'));
select nexo.prueba_motor('P2', 'físico ST/RH sin cambio', '280/100',
    (select string_agg(fisico::text, '/' order by sku desc) from nexo.cad_stock_estado
     where sku in ('YC-ST15', 'YC-RH15')));
