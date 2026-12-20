-- 13 · Perturbación P6: una lista externa de piezas que el motor no conoce de
-- antemano. Una OC nueva (OC-1860) cuya carga informa planta; el motor debe abrir
-- solo el caso de identidad, deducir el frente y proponer el canje. Además, un
-- re-manifiesto de planta para E-1852-1 cambia el tipo de desfase de IDEN-1852.
select nexo.cad_reiniciar();

-- DATOS MAESTROS insertados a mano: único lugar de las pruebas donde se escribe
-- directo en tablas cad_. Son la OC, su línea, su entrega y el despiece que
-- oficina técnica cargaría al emitir la OC; no son estado del motor. Se borran al
-- final de este archivo.
insert into nexo.cad_oc (codigo, obra_id, proveedor_rut, comprador_id, emitida, condicion_pago, lugar_entrega,
                         hora_corte_cambio, regla_aviso, lead_time_dh)
select 'OC-1860', o.id, '77.068.334-3', 'COM-01', date '2027-11-26', '30 días desde la factura',
       'Acopio de prefabricados bajo la grúa torre, Los Aromos 1450 (dirección ficticia), Ñuñoa',
       null, 'Cambios de carga hasta la hora de corte de cada despacho', 10
from nexo.cad_obra o;
insert into nexo.cad_oc_linea (oc, linea, sku, cantidad, precio_unit_clp)
values ('OC-1860', 1, 'PAN-GRC', 6, 485000);
insert into nexo.cad_entrega (id, oc, linea, cantidad, llegada, actividad_id, frente, corte_cambio, hora_uso, transporte)
values ('E-1860-1', 'OC-1860', 1, 6, timestamp '2027-12-17 16:30' at time zone 'America/Santiago', null, 'D',
        timestamp '2027-12-17 15:00' at time zone 'America/Santiago',
        timestamp '2027-12-20 08:00' at time zone 'America/Santiago', 'programado');
insert into nexo.cad_pieza (oc, pieza, frente, frente_descripcion, revision, plano, descripcion, peso_kg)
select 'OC-1860', 'D' || n, 'D', 'Fachada sur del piso 4, sobre eje D entre ejes 1 y 6', 'C', 'FAC-06',
       'Panel GRC 2,90 × 1,10 m', 175
from generate_series(1, 6) n
union all
select 'OC-1860', 'E' || n, 'E', 'Fachada poniente del piso 4, sobre eje 1 entre ejes A y D', 'A', 'FAC-07',
       'Panel GRC 2,40 × 1,10 m', 150
from generate_series(1, 4) n;
-- FIN DE LOS DATOS MAESTROS.

select nexo.prueba_motor('P6', 'la OC nueva no abre caso sin carga', '0',
    (select count(*)::text from nexo.cad_caso where entrega_id = 'E-1860-1'));

do $p13$
declare
    r jsonb;
begin
    r := nexo.cad_registrar_carga(p_entrega_id => 'E-1860-1',
        p_piezas => '[{"pieza": "D1"}, {"pieza": "D2"}, {"pieza": "D3"}, {"pieza": "D5"}, {"pieza": "D6"}, {"pieza": "E2"}]'::jsonb,
        p_persona_id => 'PLA-01', p_canal => 'telefono', p_texto => 'Mañana van la D1, D2, D3, D5, D6 y la E2.',
        p_clave => 'p13-tel-0001', p_momento => timestamp '2027-12-15 09:30' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P6', 'carga sin revisión: codigo', 'falta_dato', r ->> 'codigo', r::text);
    r := nexo.cad_registrar_carga(p_entrega_id => 'E-1860-1',
        p_piezas => '["D1 Rev. C", "D2 Rev. C", "D3 Rev. C", "D5 Rev. C", "D6 Rev. C", "Z9 Rev. A"]'::jsonb,
        p_persona_id => 'PLA-01', p_canal => 'telefono', p_texto => 'Y la Z9.',
        p_clave => 'p13-tel-0002', p_momento => timestamp '2027-12-15 09:31' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P6', 'carga con Z9: codigo', 'pieza_desconocida', r ->> 'codigo', r::text);
    perform nexo.prueba_motor('P6', 'carga con Z9: detalle.piezas nombra Z9', 'true',
        coalesce((r -> 'detalle' ->> 'piezas') like '%Z9%', false)::text, r::text);
    perform nexo.prueba_motor('P6', 'cargas rechazadas no abren caso', '0',
        (select count(*)::text from nexo.cad_caso where entrega_id = 'E-1860-1'));

    r := nexo.cad_registrar_carga(p_entrega_id => 'E-1860-1',
        p_piezas => '["D1 Rev. C", "D2 Rev. C", "D3 Rev. C", "D5 Rev. C", "D6 Rev. C", "E2 Rev. A"]'::jsonb,
        p_persona_id => 'PLA-01', p_canal => 'telefono',
        p_texto => 'Mañana van la D1, D2, D3, D5 y D6 revisión C, y la E2 revisión A.',
        p_clave => 'p13-tel-0003', p_momento => timestamp '2027-12-15 09:32' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P6', 'carga válida: ok', 'true', r ->> 'ok', r::text);
    perform nexo.prueba_motor('P6', 'carga válida: carga_version', '1', r ->> 'carga_version', r::text);
    perform nexo.prueba_motor('P6', 'carga válida: devuelve el caso nuevo', 'true',
        (r ->> 'caso' = (select id from nexo.cad_caso where entrega_id = 'E-1860-1'))::text, r::text);
    perform nexo.prueba_motor('P6', 'carga válida: faltan', '["D4 Rev. C"]', (r -> 'faltan')::text, r::text);
    perform nexo.prueba_motor('P6', 'carga válida: sobran', '["E2 Rev. A"]', (r -> 'sobran')::text, r::text);
end
$p13$;

select nexo.prueba_motor('P6', 'caso nuevo: tipo/oc/frente/creado_por', 'identidad/OC-1860/D/motor',
    (select string_agg(concat_ws('/', tipo, oc, frente, creado_por), ',') from nexo.cad_caso where entrega_id = 'E-1860-1'));
select nexo.prueba_motor('P6', 'caso nuevo abierto', 'abierto',
    (select string_agg(m.estado, ',') from nexo.cad_caso_motor m join nexo.cad_caso c on c.id = m.caso
     where c.entrega_id = 'E-1860-1'));
select nexo.prueba_motor('P6', 'piezas_diff faltan/sobran', 'D4 Rev. C/E2 Rev. A',
    (select string_agg(array_to_string(d.faltan, ', ') || '/' || array_to_string(d.sobran, ', '), ',')
     from nexo.cad_piezas_diff d join nexo.cad_caso c on c.id = d.caso where c.entrega_id = 'E-1860-1'));
select nexo.prueba_motor('P6', 'desfase pieza_equivocada vigente', '1',
    (select count(*)::text from nexo.cad_desfase d join nexo.cad_caso c on c.id = d.caso
     where c.entrega_id = 'E-1860-1' and d.estado = 'vigente' and d.tipo = 'pieza_equivocada'));
select nexo.prueba_motor('P6', 'bandeja: acciones', 'proponer',
    (select string_agg(distinct b.accion, ',') from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where c.entrega_id = 'E-1860-1'));
select nexo.prueba_motor('P6', 'bandeja proponer: canje', '[{"quitar": "E2 Rev. A", "poner": "D4 Rev. C"}]'::jsonb::text,
    (select string_agg((b.cifras -> 'canje')::text, ',') from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where c.entrega_id = 'E-1860-1' and b.accion = 'proponer'));
select nexo.prueba_motor('P6', 'bandeja proponer: vence', '2027-12-17 15:00',
    (select string_agg(nexo.prueba_hora(b.vence), ',') from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where c.entrega_id = 'E-1860-1' and b.accion = 'proponer'));
select nexo.prueba_motor('P6', 'bandeja proponer: contacto', 'BOD-01',
    (select string_agg(b.contacto_id, ',') from nexo.cad_bandeja b join nexo.cad_caso c on c.id = b.caso
     where c.entrega_id = 'E-1860-1' and b.accion = 'proponer'));

do $p13b$
declare
    r jsonb;
    v_caso text := (select id from nexo.cad_caso where entrega_id = 'E-1860-1');
begin
    r := nexo.cad_registrar_solicitud(p_caso => v_caso, p_persona_id => 'DES-01', p_canal => 'whatsapp',
        p_texto => 'Luis, para el viernes planta manda la E2 en vez de la D4. ¿Pido que la cambien antes de las 15:00?',
        p_clave => 'p13-wa-0004', p_momento => timestamp '2027-12-15 09:40' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P6', 'solicitud: ok/version', 'true/1', (r ->> 'ok') || '/' || (r ->> 'version'), r::text);
    r := nexo.cad_registrar_aprobacion(p_caso => v_caso, p_version => 1, p_persona_id => 'BOD-01',
        p_canal => 'whatsapp', p_texto => 'Sí, que manden la D4.', p_clave => 'p13-wa-0005',
        p_momento => timestamp '2027-12-15 09:50' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P6', 'aprobación: ok', 'true', r ->> 'ok', r::text);
    r := nexo.cad_registrar_confirmacion(p_caso => v_caso, p_version => 1, p_persona_id => 'PLA-01',
        p_canal => 'telefono', p_texto => 'Hecho: van de la D1 a la D6, revisión C.', p_clave => 'p13-tel-0006',
        p_carga => '["D1 Rev. C", "D2 Rev. C", "D3 Rev. C", "D4 Rev. C", "D5 Rev. C", "D6 Rev. C"]'::jsonb,
        p_momento => timestamp '2027-12-15 10:00' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P6', 'confirmación con carga D1..D6: ok', 'true', r ->> 'ok', r::text);

    -- Re-manifiesto de planta para E-1852-1, sin confirmación previa: trae la C6
    -- en Rev. B pero ya no la C8.
    r := nexo.cad_registrar_carga(p_entrega_id => 'E-1852-1',
        p_piezas => '[{"pieza": "C1", "revision": "B"}, {"pieza": "C2", "revision": "B"}, {"pieza": "C3", "revision": "B"},
                      {"pieza": "C4", "revision": "B"}, {"pieza": "C5", "revision": "B"}, {"pieza": "C6", "revision": "B"},
                      {"pieza": "C7", "revision": "B"}]'::jsonb,
        p_persona_id => 'PLA-01', p_canal => 'telefono',
        p_texto => 'Corrijo el manifiesto de mañana: la C6 va en revisión B; la C8 no alcanza a salir.',
        p_clave => 'p13-tel-0007', p_momento => timestamp '2027-12-15 10:10' at time zone 'America/Santiago');
    perform nexo.prueba_motor('P6', 're-manifiesto E-1852-1: ok/caso', 'true/IDEN-1852',
        (r ->> 'ok') || '/' || (r ->> 'caso'), r::text);
end
$p13b$;

select nexo.prueba_motor('P6', 'tras confirmar: faltan/sobran vacíos', '/',
    (select string_agg(array_to_string(d.faltan, ', ') || '/' || array_to_string(d.sobran, ', '), ',')
     from nexo.cad_piezas_diff d join nexo.cad_caso c on c.id = d.caso where c.entrega_id = 'E-1860-1'));
select nexo.prueba_motor('P6', 'tras confirmar: pieza_equivocada resuelto', 'resuelto',
    (select string_agg(distinct d.estado, ',') from nexo.cad_desfase d join nexo.cad_caso c on c.id = d.caso
     where c.entrega_id = 'E-1860-1' and d.tipo = 'pieza_equivocada'));
select nexo.prueba_motor('P6', 'IDEN-1852 faltan', 'C8 Rev. B',
    (select array_to_string(faltan, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1852'));
select nexo.prueba_motor('P6', 'IDEN-1852 sobran', '',
    (select array_to_string(sobran, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1852'));
select nexo.prueba_motor('P6', 'IDEN-1852 revision_equivocada resuelto', 'resuelto',
    (select string_agg(distinct estado, ',') from nexo.cad_desfase where caso = 'IDEN-1852' and tipo = 'revision_equivocada'));
select nexo.prueba_motor('P6', 'IDEN-1852 pieza_equivocada vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1852' and estado = 'vigente' and tipo = 'pieza_equivocada'));

-- Las invariantes también deben valer con la OC nueva y su caso abierto.
-- @verificar

-- Limpieza de los DATOS MAESTROS de este archivo (ver arriba), para que los
-- escenarios siguientes y el reinicio final partan de la semilla.
select nexo.cad_reiniciar();
delete from nexo.cad_pieza where oc = 'OC-1860';
delete from nexo.cad_entrega where oc = 'OC-1860';
delete from nexo.cad_oc_linea where oc = 'OC-1860';
delete from nexo.cad_oc where codigo = 'OC-1860';
