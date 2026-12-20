-- Borra solo la capa de escenarios (eventos, recepciones nuevas, cargas
-- corregidas y revisiones del programa). La base queda igual que la semilla.
delete from nexo.cad_recepcion where capa = 'escenario';
delete from nexo.cad_evento_linea where evento_id in (select id from nexo.cad_evento where capa = 'escenario');
delete from nexo.cad_evento where capa = 'escenario';
delete from nexo.cad_carga_pieza where capa = 'escenario';
delete from nexo.cad_programa where capa = 'escenario';
