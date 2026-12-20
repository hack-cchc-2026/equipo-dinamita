-- Roles propios de la demo. La contraseña se establece por separado.
create role nexo_owner nologin nocreatedb nocreaterole;
create role nexo_fable login inherit nocreatedb nocreaterole connection limit 5;
grant nexo_owner to postgres with inherit true, set true;
grant nexo_owner to nexo_fable with inherit true, set true;
grant usage, create on schema nexo to nexo_owner;
alter table nexo.organizaciones owner to nexo_owner;
alter table nexo.ordenes_compra owner to nexo_owner;
alter table nexo.state owner to nexo_owner;
alter table nexo.drafts owner to nexo_owner;
alter view nexo.paquetes owner to nexo_owner;
alter view nexo.recepciones owner to nexo_owner;
alter view nexo.solicitudes owner to nexo_owner;
alter view nexo.actividad owner to nexo_owner;
alter role nexo_fable set search_path = nexo, pg_catalog;
