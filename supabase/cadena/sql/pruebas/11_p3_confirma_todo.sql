-- 11 · Perturbación P3: el proveedor confirma todo (sin contraoferta). C1 +
-- solicitud + aprobación + confirmación de la v1. Ya no falta nada; el
-- compromiso se divide en adelanto 244 + saldo 18 (ST) y 92 + 4 (RH); la guía
-- sigue pendiente y el físico no cambia.
select nexo.cad_reiniciar();
-- @programa entrada/programa_rev2.csv OTE-01 p11-prog-rev2 - Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3

do $p11$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?',
        p_clave => 'p11-wa-0001', p_momento => timestamp '2027-12-15 09:10' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P3', 'solicitud: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Ya, dale. Pídeselas.', p_clave => 'p11-wa-0002',
        p_momento => timestamp '2027-12-15 09:25' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P3', 'aprobación: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 1, p_persona_id => 'PRV-01',
        p_canal => 'whatsapp', p_texto => 'Confirmado: viernes 17 a las 8:30 van las 244 ST y las 92 RH.',
        p_clave => 'p11-wa-0003', p_momento => timestamp '2027-12-15 11:30' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P3', 'confirmación v1: ok', 'true', r ->> 'ok', r::text);
end
$p11$;

select nexo.prueba_motor('P3', 'faltante ST/RH', '0/0',
    (select string_agg(faltante::text, '/' order by sku desc) from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('P3', 'sin día sin material', null,
    (select string_agg(primer_dia_sin_material::text, ',') from nexo.cad_faltante where revision = 2 and actividad_id = 46));
select nexo.prueba_motor('P3', 'E-1795-P4-ST adelanto + saldo', 'adelanto:244,saldo:18',
    (select string_agg(tramo || ':' || cantidad, ',' order by tramo) from nexo.cad_entrega_vigente where entrega_id = 'E-1795-P4-ST'));
select nexo.prueba_motor('P3', 'E-1795-P4-RH adelanto + saldo', 'adelanto:92,saldo:4',
    (select string_agg(tramo || ':' || cantidad, ',' order by tramo) from nexo.cad_entrega_vigente where entrega_id = 'E-1795-P4-RH'));
select nexo.prueba_motor('P3', 'ST físico 280', '280',
    (select fisico::text from nexo.cad_stock_estado where sku = 'YC-ST15'));
select nexo.prueba_motor('P3', 'bandeja: acciones', 'recibir',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'CANT-P4'));
select nexo.prueba_motor('P3', 'bandeja recibir: total', '336',
    (select string_agg(cifras ->> 'total', ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'recibir'));
select nexo.prueba_motor('P3', 'bandeja recibir: contacto/copia', 'BOD-01/TER-01',
    (select string_agg(contacto_id || '/' || copia_id, ',') from nexo.cad_bandeja where caso = 'CANT-P4' and accion = 'recibir'));
select nexo.prueba_motor('P3', 'guía pendiente: sin recepciones del piso 4', '0',
    (select count(*)::text from nexo.cad_recepcion where entrega_id in ('E-1795-P4-ST', 'E-1795-P4-RH')));
select nexo.prueba_motor('P3', 'sin desfases vigentes', '0',
    (select count(*)::text from nexo.cad_desfase where caso = 'CANT-P4' and estado = 'vigente'));
