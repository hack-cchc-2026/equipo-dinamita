-- C5. Bodega aprueba pedir el adelanto y la distribuidora no contesta. A las
-- 12:30 del jueves 16 ya pasó el corte de las 12:00 para el viernes 17.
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
insert into nexo.cad_evento (id, caso, tipo, momento, persona_id, canal, texto) values
    ('EV-C-90', null, 'reloj', timestamp '2027-12-16 12:30' at time zone 'America/Santiago', 'DES-01', 'sistema',
     'Jueves 16 a las 12:30, sin respuesta de la distribuidora')
on conflict do nothing;
