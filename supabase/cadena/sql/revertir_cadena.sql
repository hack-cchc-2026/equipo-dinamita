-- Reversión de la cadena de valor ficticia. Elimina solo los objetos cad_ del
-- esquema nexo, sin CASCADE, en orden inverso de dependencias. No toca Nexo.
drop view if exists nexo.cad_estado_caso;
drop view if exists nexo.cad_viabilidad;
drop view if exists nexo.cad_piezas_diff;
drop view if exists nexo.cad_faltante;
drop view if exists nexo.cad_stock_estado;
drop view if exists nexo.cad_entrega_vigente;
drop view if exists nexo.cad_reloj;
drop table if exists nexo.cad_recepcion;
drop table if exists nexo.cad_evento_linea;
drop table if exists nexo.cad_evento;
drop table if exists nexo.cad_caso;
drop table if exists nexo.cad_carga_pieza;
drop table if exists nexo.cad_pieza;
drop table if exists nexo.cad_reserva;
drop table if exists nexo.cad_stock;
drop table if exists nexo.cad_entrega;
drop table if exists nexo.cad_oc_linea;
drop table if exists nexo.cad_oc;
drop table if exists nexo.cad_material;
drop table if exists nexo.cad_cubicacion;
drop table if exists nexo.cad_programa;
drop table if exists nexo.cad_actividad;
drop table if exists nexo.cad_persona;
drop table if exists nexo.cad_empresa;
drop table if exists nexo.cad_feriado;
drop table if exists nexo.cad_obra;
