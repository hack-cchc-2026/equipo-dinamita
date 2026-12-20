-- Devuelve solo los tres casos del Mirador (CANT-P4, IDEN-1847 e IDEN-1852) al estado
-- que deja 01_adelanto_piso4.sql, sin tocar los demás casos de la base compartida
-- (por ejemplo los de seguimiento semanal ART-SEM-…). reiniciar.sql borra todo.
-- Conserva el programa rev 2. Ensayar con nexo.py ensayar antes de aplicar.
select pg_advisory_xact_lock(hashtext('nexo.cad_motor'));
delete from nexo.cad_recepcion where capa = 'escenario'
   and entrega_id in (select id from nexo.cad_entrega where oc in ('OC-1795', 'OC-1847', 'OC-1852'));
delete from nexo.cad_evento_linea
 where evento_id in (select id from nexo.cad_evento where caso in ('CANT-P4', 'IDEN-1847', 'IDEN-1852'));
delete from nexo.cad_propuesta where caso in ('CANT-P4', 'IDEN-1847', 'IDEN-1852');
delete from nexo.cad_desfase where caso in ('CANT-P4', 'IDEN-1847', 'IDEN-1852');
delete from nexo.cad_registro where caso in ('CANT-P4', 'IDEN-1847', 'IDEN-1852');
delete from nexo.cad_evento where caso in ('CANT-P4', 'IDEN-1847', 'IDEN-1852');
delete from nexo.cad_carga_pieza where capa = 'escenario'
   and entrega_id in (select id from nexo.cad_entrega where oc in ('OC-1847', 'OC-1852'));
update nexo.cad_caso set estado = 'sin_desfase', ciclo = 0, abierto_en = null, cerrado_en = null,
       motivo_cierre = null, revision_cierre = null
 where id in ('CANT-P4', 'IDEN-1847', 'IDEN-1852');
select nexo.cad_detectar('reinicio');
select nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp',
       p_texto => 'Luis, con el piso 4 partiendo el lunes 20 faltan 244 planchas ST y 92 RH. ¿Das el OK para pedirle a la distribuidora que las adelante al viernes 17?',
       p_clave => 'demo-solicitud-v1');
select caso, accion, contacto_nombre, propuesta_version, aprobada, vence_texto from nexo.cad_bandeja
 where caso in ('CANT-P4', 'IDEN-1847', 'IDEN-1852') order by caso;
