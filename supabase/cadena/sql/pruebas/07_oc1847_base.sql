-- 07 · OC-1847 base. Planta ofrece 10 de los 20 paneles de hoy: al frente A le
-- falta la A10 Rev. B y sobra la B1 Rev. B. Corte 15:00, camión en planta.
select nexo.cad_reiniciar();

select nexo.prueba_motor('07', 'IDEN-1847 abierto', 'abierto',
    (select estado from nexo.cad_caso_motor where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'IDEN-1847 fase', 'por_proponer',
    (select fase from nexo.cad_caso_motor where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'piezas_diff en_carga/acordadas', '10/20',
    (select en_carga || '/' || acordadas from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'piezas_diff faltan', 'A10 Rev. B',
    (select array_to_string(faltan, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'piezas_diff sobran', 'B1 Rev. B',
    (select array_to_string(sobran, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'viable', 'true',
    (select viable::text from nexo.cad_viabilidad where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'corte', '2027-12-15 15:00',
    (select nexo.prueba_hora(ultimo_momento_cambio) from nexo.cad_viabilidad where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'desfase pieza_equivocada vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1847' and estado = 'vigente' and tipo = 'pieza_equivocada'));
select nexo.prueba_motor('07', 'sin revision_equivocada', '0',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1847' and estado = 'vigente' and tipo = 'revision_equivocada'));
select nexo.prueba_motor('07', 'bandeja: acciones', 'proponer',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'IDEN-1847'));
select nexo.prueba_motor('07', 'bandeja proponer: contacto', 'BOD-01',
    (select string_agg(contacto_id, ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'proponer'));
select nexo.prueba_motor('07', 'bandeja proponer: canje',
    '[{"quitar": "B1 Rev. B", "poner": "A10 Rev. B"}]'::jsonb::text,
    (select string_agg((cifras -> 'canje')::text, ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'proponer'));
select nexo.prueba_motor('07', 'bandeja proponer: saldo_sin_fecha', '10',
    (select string_agg(cifras ->> 'saldo_sin_fecha', ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'proponer'));
select nexo.prueba_motor('07', 'bandeja proponer: faltan/sobran en cifras', '["A10 Rev. B"]/["B1 Rev. B"]',
    (select string_agg((cifras -> 'faltan')::text || '/' || (cifras -> 'sobran')::text, ',') from nexo.cad_bandeja
     where caso = 'IDEN-1847' and accion = 'proponer'));
select nexo.prueba_motor('07', 'bandeja proponer: vence', '2027-12-15 15:00',
    (select string_agg(nexo.prueba_hora(vence), ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'proponer'));
select nexo.prueba_motor('07', 'bandeja proponer: caso_tipo', 'identidad',
    (select string_agg(caso_tipo, ',') from nexo.cad_bandeja where caso = 'IDEN-1847' and accion = 'proponer'));
