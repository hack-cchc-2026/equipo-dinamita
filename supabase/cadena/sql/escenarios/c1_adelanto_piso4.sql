-- C1. Hipótesis Dinamita, no del paquete: oficina técnica emite la revisión 2
-- del programa. Una segunda cuadrilla de tabiquería permite partir el piso 4 el
-- lunes 20 detrás de la obra gruesa del piso 6 (descimbre a dos pisos), sin
-- esperar al piso 3. Las órdenes de compra y las entregas no cambian.
insert into nexo.cad_programa (revision, actividad_id, inicio, fin, emitida, emitida_por, motivo, capa) values
    (2, 46, timestamp '2027-12-20 08:00' at time zone 'America/Santiago', date '2027-12-31',
     timestamp '2027-12-14 18:00' at time zone 'America/Santiago', 'OTE-01',
     'Hipótesis Dinamita: segunda cuadrilla de tabiquería; el piso 4 sigue a la obra gruesa del piso 6 y deja de esperar al piso 3',
     'escenario')
on conflict do nothing;
