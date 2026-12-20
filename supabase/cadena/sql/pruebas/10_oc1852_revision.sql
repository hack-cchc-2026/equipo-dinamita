-- 10 · OC-1852, manifiesto ciego. Llegan 8 de 8, pero la C6 viene en Rev. A y
-- el plano vigente es Rev. B: mismo código, otra revisión.
select nexo.cad_reiniciar();

select nexo.prueba_motor('10', 'faltan', 'C6 Rev. B',
    (select array_to_string(faltan, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1852'));
select nexo.prueba_motor('10', 'sobran', 'C6 Rev. A',
    (select array_to_string(sobran, ', ') from nexo.cad_piezas_diff where caso = 'IDEN-1852'));
select nexo.prueba_motor('10', 'IDEN-1852 abierto', 'abierto',
    (select estado from nexo.cad_caso_motor where caso = 'IDEN-1852'));
select nexo.prueba_motor('10', 'desfase revision_equivocada vigente', '1',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1852' and estado = 'vigente' and tipo = 'revision_equivocada'));
select nexo.prueba_motor('10', 'sin pieza_equivocada (mismo código)', '0',
    (select count(*)::text from nexo.cad_desfase where caso = 'IDEN-1852' and estado = 'vigente' and tipo = 'pieza_equivocada'));
select nexo.prueba_motor('10', 'cifras del desfase nombran C6, A y B', 'true',
    (select bool_and(cifras::text like '%C6%' and cifras::text ~ '"A"|Rev\. A' and cifras::text ~ '"B"|Rev\. B')::text
     from nexo.cad_desfase where caso = 'IDEN-1852' and estado = 'vigente' and tipo = 'revision_equivocada'));
select nexo.prueba_motor('10', 'bandeja: acciones', 'proponer',
    (select string_agg(distinct accion, ',') from nexo.cad_bandeja where caso = 'IDEN-1852'));
select nexo.prueba_motor('10', 'bandeja proponer: desfase', 'revision_equivocada',
    (select string_agg(desfase, ',') from nexo.cad_bandeja where caso = 'IDEN-1852' and accion = 'proponer'));
select nexo.prueba_motor('10', 'bandeja proponer: revision_equivocada pieza/cargada/requerida', 'C6/A/B',
    (select string_agg(x ->> 'pieza' || '/' || (x ->> 'cargada') || '/' || (x ->> 'requerida'), ',')
     from nexo.cad_bandeja b cross join lateral jsonb_array_elements(b.cifras -> 'revision_equivocada') x
     where b.caso = 'IDEN-1852' and b.accion = 'proponer'));
select nexo.prueba_motor('10', 'bandeja proponer: plano de la C6', 'FAC-05',
    (select string_agg(x ->> 'plano', ',')
     from nexo.cad_bandeja b cross join lateral jsonb_array_elements(b.cifras -> 'revision_equivocada') x
     where b.caso = 'IDEN-1852' and b.accion = 'proponer'));
select nexo.prueba_motor('10', 'bandeja proponer: vence = corte 16-dic 15:00', '2027-12-16 15:00',
    (select string_agg(nexo.prueba_hora(vence), ',') from nexo.cad_bandeja where caso = 'IDEN-1852' and accion = 'proponer'));
