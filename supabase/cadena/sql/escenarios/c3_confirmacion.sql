-- C3. Bodega aprueba la v2 y la distribuidora confirma. La confirmación
-- repetida por WhatsApp no crea un segundo compromiso.
insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto) values
    ('EV-C-04', 'CANT-P4', 'aprobacion', 'EV-C-03', timestamp '2027-12-15 11:05' at time zone 'America/Santiago',
     'BOD-01', 'whatsapp', 'Ok, con eso parten el lunes y el martes llega el resto.')
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto) values
    ('EV-C-05', 'CANT-P4', 'confirmacion', 'EV-C-03', timestamp '2027-12-15 11:30' at time zone 'America/Santiago',
     'PRV-01', 'whatsapp', 'Confirmado: viernes 17 a las 8:30, 130 ST y 48 RH. Te mando la guía cuando salga el camión.')
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto) values
    ('EV-C-06', 'CANT-P4', 'confirmacion', 'EV-C-03', timestamp '2027-12-15 11:32' at time zone 'America/Santiago',
     'PRV-01', 'whatsapp', 'Confirmado entonces, viernes 8:30.')
on conflict do nothing;
