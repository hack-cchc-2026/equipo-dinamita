-- C2. Dani propone adelantar el faltante calculado, bodega aprueba pedirlo y la
-- distribuidora responde con menos. La aprobación de la v1 no vale para la v2.
insert into nexo.cad_evento (id, caso, tipo, version, momento, persona_id, canal, texto) values
    ('EV-C-01', 'CANT-P4', 'solicitud', 1, timestamp '2027-12-15 09:10' at time zone 'America/Santiago', 'DES-01',
     'whatsapp', 'Luis, con el piso 4 partiendo el lunes 20 no alcanza la entrega del martes 21. Faltan 244 planchas ST y 92 RH para partir. ¿Le pido a la distribuidora que las adelante al viernes 17 a las 8:30?')
on conflict do nothing;
insert into nexo.cad_evento_linea (evento_id, entrega_id, cantidad, llegada) values
    ('EV-C-01', 'E-1795-P4-ST', 244, timestamp '2027-12-17 08:30' at time zone 'America/Santiago'),
    ('EV-C-01', 'E-1795-P4-RH', 92, timestamp '2027-12-17 08:30' at time zone 'America/Santiago')
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto) values
    ('EV-C-02', 'CANT-P4', 'aprobacion', 'EV-C-01', timestamp '2027-12-15 09:25' at time zone 'America/Santiago',
     'BOD-01', 'whatsapp', 'Ya, dale. Pídeselas.')
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, version, momento, persona_id, canal, texto) values
    ('EV-C-03', 'CANT-P4', 'contraoferta', 2, timestamp '2027-12-15 10:40' at time zone 'America/Santiago', 'PRV-01',
     'whatsapp', 'Hola Luis, el viernes a las 8:30 te puedo mandar 130 ST y 48 RH, que es lo que tengo en bodega. El resto llega de fábrica el lunes, así que va el martes 21 como estaba.')
on conflict do nothing;
insert into nexo.cad_evento_linea (evento_id, entrega_id, cantidad, llegada) values
    ('EV-C-03', 'E-1795-P4-ST', 130, timestamp '2027-12-17 08:30' at time zone 'America/Santiago'),
    ('EV-C-03', 'E-1795-P4-RH', 48, timestamp '2027-12-17 08:30' at time zone 'America/Santiago')
on conflict do nothing;
