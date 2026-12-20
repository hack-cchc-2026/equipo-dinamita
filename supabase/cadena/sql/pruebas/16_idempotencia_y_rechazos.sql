-- 16 · Idempotencia y rechazos. Claves repetidas, claves reutilizadas, facultades,
-- fechas no hábiles, cantidades imposibles, reloj hacia atrás y programa emitido
-- por quien no corresponde. Ningún rechazo cambia el estado.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p16-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p16$
declare
    r jsonb;
    v_texto text := 'Luis, faltan 244 planchas ST y 92 RH para partir el piso 4 el lunes 20. ¿Las pido para el viernes 17?';
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => v_texto, p_clave => 'p16-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'solicitud: ok/repetido/version', 'true/false/1',
        concat_ws('/', r ->> 'ok', r ->> 'repetido', r ->> 'version'), r::text);
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => v_texto, p_clave => 'p16-wa-0001', p_momento => timestamp '2027-12-15 09:11' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'misma clave: ok/repetido/version', 'true/true/1',
        concat_ws('/', r ->> 'ok', r ->> 'repetido', r ->> 'version'), r::text);
    perform nexo.prueba_motor('16', 'misma clave: una sola propuesta', '1',
        (select count(*)::text from nexo.cad_evento where caso = 'CANT-P4' and tipo in ('solicitud', 'contraoferta')));

    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya.', p_clave => null);
    perform nexo.prueba_motor('16', 'clave nula: codigo', 'falta_clave', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya.', p_clave => '');
    perform nexo.prueba_motor('16', 'clave vacía: codigo', 'falta_clave', r ->> 'codigo', r::text);

    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => v_texto, p_clave => 'p16-wa-0002', p_momento => timestamp '2027-12-15 09:12' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'solicitud con propuesta en curso: codigo', 'propuesta_vigente', r ->> 'codigo', r::text);

    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Yo lo apruebo.', p_clave => 'p16-wa-0003',
        p_momento => timestamp '2027-12-15 09:13' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'aprobación por el proveedor: codigo', 'sin_facultad', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 7, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya.', p_clave => 'p16-wa-0004',
        p_momento => timestamp '2027-12-15 09:14' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'aprobación de una versión inexistente: codigo', 'version_inexistente', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'NO-EXISTE', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya.', p_clave => 'p16-wa-0005',
        p_momento => timestamp '2027-12-15 09:15' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'caso inexistente: codigo', 'caso_inexistente', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'fax', p_texto => 'Ya.', p_clave => 'p16-wa-0006',
        p_momento => timestamp '2027-12-15 09:16' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'canal desconocido: codigo', 'entrada_invalida', r ->> 'codigo', r::text);

    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p16-wa-0007',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'aprobación válida: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Confirmado.', p_clave => 'p16-wa-0007',
        p_momento => timestamp '2027-12-15 09:30' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'clave de la aprobación reutilizada en confirmación: codigo', 'clave_reutilizada',
        r ->> 'codigo', r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Confirmo yo.', p_clave => 'p16-wa-0008',
        p_momento => timestamp '2027-12-15 09:31' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'confirmación por bodega: codigo', 'sin_facultad', r ->> 'codigo', r::text);

    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Te las mando el sábado.', p_clave => 'p16-wa-0009',
        p_lineas => '[{"sku": "YC-ST15", "cantidad": 244, "llegada": "2027-12-18 08:30"}]'::jsonb,
        p_momento => timestamp '2027-12-15 09:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'contraoferta en sábado: codigo', 'fecha_no_habil', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Te mando 500.', p_clave => 'p16-wa-0010',
        p_lineas => '[{"sku": "YC-ST15", "cantidad": 500, "llegada": "2027-12-17 08:30"}]'::jsonb,
        p_momento => timestamp '2027-12-15 09:41' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'contraoferta de 500: codigo', 'cantidad_invalida', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
        p_texto => 'Puedo menos.', p_clave => 'p16-wa-0011', p_lineas => null,
        p_momento => timestamp '2027-12-15 09:42' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'contraoferta de cantidad sin líneas: codigo', 'falta_dato', r ->> 'codigo', r::text);
    perform nexo.prueba_motor('16', 'los rechazos no crean versiones', '1',
        (select count(*)::text from nexo.cad_evento where caso = 'CANT-P4' and tipo in ('solicitud', 'contraoferta')));
    perform nexo.prueba_motor('16', 'la bandeja sigue en pedir_confirmacion', 'pedir_confirmacion',
        (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));

    r := nexo.cad_registrar_rechazo(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'No puedo adelantar nada esta semana.', p_clave => 'p16-wa-0012',
        p_momento => timestamp '2027-12-15 10:00' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'rechazo del proveedor: ok', 'true', r ->> 'ok', r::text);
end
$p16$;

select nexo.prueba_motor('16', 'tras el rechazo: escalar', 'escalar',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('16', 'tras el rechazo: escalar a compras', 'COM-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'escalar'));
select nexo.prueba_motor('16', 'tras el rechazo: rechazada_por', 'proveedor',
    (select rechazada_por from nexo.cad_caso_motor where caso = 'CANT-P4'));

do $p16b$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Al final sí puedo.', p_clave => 'p16-wa-0013',
        p_momento => timestamp '2027-12-15 10:05' at time zone 'America/Santiago');
    perform nexo.prueba_motor('16', 'confirmar una versión rechazada: codigo', 'propuesta_rechazada', r ->> 'codigo', r::text);

    r := nexo.cad_avanzar_reloj(p_momento => timestamp '2027-12-15 08:00' at time zone 'America/Santiago',
                                p_texto => 'Hacia atrás');
    perform nexo.prueba_motor('16', 'reloj hacia atrás: codigo', 'momento_invalido', r ->> 'codigo', r::text);

    r := nexo.cad_registrar_programa(p_filas => '[{"ID": 46, "Inicio": "2027-12-21", "Fin": "2028-01-03"}]'::jsonb,
        p_emitida_por => 'BOD-01', p_motivo => 'Bodega quiere mover el piso 4', p_clave => 'p16-prog-bod');
    perform nexo.prueba_motor('16', 'programa emitido por bodega: codigo', 'sin_facultad', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_programa(p_filas => '[{"ID": 999, "Inicio": "2027-12-21", "Fin": "2028-01-03"}]'::jsonb,
        p_emitida_por => 'OTE-01', p_motivo => 'Actividad que no existe', p_clave => 'p16-prog-999');
    perform nexo.prueba_motor('16', 'programa con ID 999: codigo', 'actividad_desconocida', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_programa(p_filas => '[{"ID": 46, "Inicio": "2027-12-25", "Fin": "2028-01-07"}]'::jsonb,
        p_emitida_por => 'OTE-01', p_motivo => 'Partir en Navidad', p_clave => 'p16-prog-feriado');
    perform nexo.prueba_motor('16', 'programa que parte en feriado: codigo', 'fecha_no_habil', r ->> 'codigo', r::text);
    perform nexo.prueba_motor('16', 'los programas rechazados no crean revisiones', '2',
        (select count(distinct revision)::text from nexo.cad_programa));

    r := nexo.cad_detectar();
    r := nexo.cad_detectar();
    perform nexo.prueba_motor('16', 'cad_detectar dos veces: cambios', '0', r ->> 'cambios', r::text);
end
$p16b$;

-- Los 14 rechazos con clave de este archivo (0002 a 0011, 0013 y los tres programas).
select nexo.prueba_motor('16', 'todo rechazo con clave queda en cad_registro como no aceptado', '14',
    (select count(*)::text from nexo.cad_registro where not aceptado and clave like 'p16-%'));
select nexo.prueba_motor('16', 'cad_registro no repite claves aceptadas', '0',
    (select count(*)::text from (select clave from nexo.cad_registro where aceptado group by clave having count(*) > 1) x));
