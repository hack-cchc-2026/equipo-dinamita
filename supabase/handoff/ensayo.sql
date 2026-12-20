-- Prueba de permisos. Usar únicamente con el comando ensayar.
alter table nexo.drafts add column prueba_temporal_handoff boolean;
update nexo.state set version = version where id = 1 returning version;
create table nexo.prueba_temporal_handoff (id integer primary key);
insert into nexo.prueba_temporal_handoff values (1);
select count(*) as filas_de_prueba from nexo.prueba_temporal_handoff;
