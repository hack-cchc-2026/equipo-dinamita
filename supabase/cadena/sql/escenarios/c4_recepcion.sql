-- C4. Llega el adelanto. Bodega acepta 128 ST y rechaza 2 con cantos quebrados.
-- La misma guía llega de nuevo como foto y no se vuelve a contar.
insert into nexo.cad_evento (id, caso, tipo, momento, persona_id, canal, texto) values
    ('EV-C-07', null, 'reloj', timestamp '2027-12-17 09:00' at time zone 'America/Santiago', 'DES-01', 'sistema',
     'Viernes 17 a las 09:00')
on conflict do nothing;
insert into nexo.cad_recepcion (proveedor_rut, folio, entrega_id, tramo, despachado, aceptado, rechazado, motivo,
                                momento, recibe_id, evidencia, capa) values
    ('76.552.871-2', 58397, 'E-1795-P4-ST', 'adelanto', 130, 128, 2,
     'Cantos quebrados en 2 planchas, devueltas en el mismo camión',
     timestamp '2027-12-17 08:50' at time zone 'America/Santiago', 'BOD-01', 'Foto de la guía 58397 firmada', 'escenario'),
    ('76.552.871-2', 58397, 'E-1795-P4-RH', 'adelanto', 48, 48, 0, null,
     timestamp '2027-12-17 08:50' at time zone 'America/Santiago', 'BOD-01', 'Foto de la guía 58397 firmada', 'escenario')
on conflict do nothing;
insert into nexo.cad_recepcion (proveedor_rut, folio, entrega_id, tramo, despachado, aceptado, rechazado, motivo,
                                momento, recibe_id, evidencia, capa) values
    ('76.552.871-2', 58397, 'E-1795-P4-ST', 'adelanto', 130, 128, 2,
     'Cantos quebrados en 2 planchas, devueltas en el mismo camión',
     timestamp '2027-12-17 08:58' at time zone 'America/Santiago', 'BOD-01', 'Misma guía reenviada por WhatsApp', 'escenario')
on conflict do nothing;
