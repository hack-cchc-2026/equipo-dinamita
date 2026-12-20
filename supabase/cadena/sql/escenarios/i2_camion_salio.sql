-- I2. OC-1847: bodega aprueba, pero planta avisa a las 15:05 que el camión ya
-- salió con la carga original. El canje ya no es viable.
insert into nexo.cad_evento (id, caso, tipo, version, momento, persona_id, canal, texto) values
    ('EV-I-01', 'IDEN-1847', 'solicitud', 1, timestamp '2027-12-15 09:15' at time zone 'America/Santiago', 'DES-01',
     'whatsapp', 'Luis, planta ofrece 10 de los 20 de hoy: de la A1 a la A9 y la B1. Al frente A le falta la A10. ¿Das el OK para pedir que cambien la B1 por la A10 antes de las 15:00?')
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto) values
    ('EV-I-02', 'IDEN-1847', 'aprobacion', 'EV-I-01', timestamp '2027-12-15 09:22' at time zone 'America/Santiago',
     'BOD-01', 'whatsapp', 'Ok, que la cambien.')
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, momento, persona_id, canal, transporte, texto) values
    ('EV-I-04', 'IDEN-1847', 'aviso_transporte', timestamp '2027-12-15 15:05' at time zone 'America/Santiago',
     'PLA-01', 'telefono', 'en_ruta', 'El camión ya salió con la carga como estaba, A1 a A9 y B1.')
on conflict do nothing;
