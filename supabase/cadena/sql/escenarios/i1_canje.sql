-- I1. OC-1847: bodega aprueba pedir el canje y planta lo confirma antes del
-- corte de las 15:00. La carga v2 reemplaza la B1 por la A10.
insert into nexo.cad_evento (id, caso, tipo, version, momento, persona_id, canal, texto) values
    ('EV-I-01', 'IDEN-1847', 'solicitud', 1, timestamp '2027-12-15 09:15' at time zone 'America/Santiago', 'DES-01',
     'whatsapp', 'Luis, planta ofrece 10 de los 20 de hoy: de la A1 a la A9 y la B1. Al frente A le falta la A10. ¿Das el OK para pedir que cambien la B1 por la A10 antes de las 15:00?')
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, texto) values
    ('EV-I-02', 'IDEN-1847', 'aprobacion', 'EV-I-01', timestamp '2027-12-15 09:22' at time zone 'America/Santiago',
     'BOD-01', 'whatsapp', 'Ok, que la cambien.')
on conflict do nothing;
insert into nexo.cad_carga_pieza (entrega_id, version, pieza, revision, capa)
select 'E-1847-1', 2, 'A' || n, 'B', 'escenario' from generate_series(1, 10) n
on conflict do nothing;
insert into nexo.cad_evento (id, caso, tipo, ref, momento, persona_id, canal, carga_version, texto) values
    ('EV-I-03', 'IDEN-1847', 'confirmacion', 'EV-I-01', timestamp '2027-12-15 11:40' at time zone 'America/Santiago',
     'PLA-01', 'telefono', 2, 'Listo, sacamos la B1 y cargamos la A10. El camión sale después de las 15:00.')
on conflict do nothing;
