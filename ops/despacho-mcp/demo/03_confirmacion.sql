-- Paso 3 de la demo: la distribuidora confirma la v2. Solo se acepta si bodega ya la aprobó.
select nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01',
       p_canal => 'whatsapp', p_texto => 'Confirmado, viernes 17 a las 8:30 con 130 ST y 48 RH.',
       p_clave => 'demo-confirmacion-v2');
select accion, contacto_nombre, vence_texto, hechos from nexo.cad_bandeja where caso = 'CANT-P4';
select sku, fisico, reservado, libre, comprometido from nexo.cad_stock_estado where sku like 'YC-%';
