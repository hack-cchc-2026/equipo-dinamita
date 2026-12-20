-- Paso 2 de la demo: la distribuidora ofrece menos de lo pedido. El OK anterior de bodega caduca.
select nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp',
       p_texto => 'Para el viernes te puedo mandar 130 ST y 48 RH. El resto sale el martes como estaba.',
       p_clave => 'demo-contraoferta-v2',
       p_lineas => '[{"sku": "YC-ST15", "cantidad": 130, "llegada": "2027-12-17 08:30"},
                     {"sku": "YC-RH15", "cantidad": 48, "llegada": "2027-12-17 08:30"}]');
select accion, contacto_nombre, vence_texto, hechos from nexo.cad_bandeja where caso = 'CANT-P4';
