-- Solo antecedentes ficticios de la obra Mirador. Ejecutar una vez con la sesión
-- de datos. Ninguna fila guarda una interacción futura ni compra de cemento.
do $antecedentes$
declare
  f record;
  oc_id text;
  caso_id text;
  rut_demo text;
  solicitud_id text;
  momento timestamptz := '2027-12-14 10:00:00-03';
  llegada timestamptz;
  prevista timestamptz;
  bandeja_inicial jsonb;
  actual jsonb;
  n_confirmadas int;
  n_movidas int;
  n_pendientes int;
begin
  if not exists (select 1 from nexo.cad_reloj where obra_id='MLA-01'
      and (ahora at time zone zona_horaria)::date = date '2027-12-15') then
    raise exception 'Este lote corresponde al reloj de obra del 15 de diciembre de 2027';
  end if;
  if exists (select 1 from nexo.cad_material where descripcion ilike '%cemento%')
    or exists (select 1 from nexo.cad_oc where codigo between 'OC-9701' and 'OC-9710') then
    raise exception 'Ya existe cemento o una OC del lote. No se modifica ninguna fila';
  end if;
  select jsonb_agg(to_jsonb(b) order by accion_id) into bandeja_inicial from nexo.cad_bandeja b;
  insert into nexo.cad_material(sku,descripcion,unidad,precio_unit_clp,origen)
    values ('CEM-25','Cemento en saco de 25 kg','saco',5490,'Arteria · inventario ficticio');
  insert into nexo.cad_stock(sku,ubicacion,fisico_util,bloqueado,contado_en,contado_por)
    values ('CEM-25','Bodega central',10,0,'2027-12-15 08:00-03','BOD-01');

  -- Seguimiento de compras anteriores. Días relativos al lunes 20 de diciembre.
  -- Si falta la fecha ratificada, Compras sigue esperando una respuesta.
  for f in select * from (values
    (1,'Aceros Niebla','AC-B12','Barras de acero 12 mm','barra',80,7200,21,0,0),
    (2,'Color Sierra','PT-INT','Pintura interior','tineta',12,37500,33,0,0),
    (3,'Marcos Quillay','PT-INT80','Puerta interior 80 cm','unidad',8,55200,34,1,1),
    (4,'Tuberías Maipo Alto','PVC-50','Tubería PVC 50 mm','tira',32,3980,37,1,1),
    (5,'Cielos Las Lomas','PF-C38','Perfil de cielo 38 mm','tira',60,2750,38,2,2),
    (6,'Fijaciones Cordillera Sur','FI-T25','Tornillos para tabiquería','caja',6,7490,41,1,1),
    (7,'Redes Alto Claro','EL-C20','Conduit 20 mm','tira',50,1190,42,4,3),
    (8,'Vidrios Los Peumos','VI-DV','Termopanel','unidad',8,82000,34,2,1),
    (9,'Moldajes Piedraluz','ML-18','Tablero de moldaje','tablero',24,18990,21,0,null),
    (10,'Revestimientos Maitén','RV-C60','Cerámica 60 × 60','caja',15,16490,38,2,null)
  ) as fuentes(n,empresa,sku,material,unidad,cantidad,precio,actividad,dia,ratificado) loop
    oc_id := 'OC-' || (9700 + f.n);
    caso_id := 'ART-SEM-' || (9700 + f.n);
    rut_demo := '99.997.' || lpad(f.n::text,3,'0') || '-0';
    prevista := (date '2027-12-20' + f.dia + time '09:30') at time zone 'America/Santiago';
    llegada := (date '2027-12-20' + coalesce(f.ratificado,f.dia) + time '09:30') at time zone 'America/Santiago';
    solicitud_id := caso_id || '-SEGUIMIENTO';
    if not exists (select 1 from nexo.cad_programa where actividad_id=f.actividad
      and revision=(select max(revision) from nexo.cad_programa where actividad_id=f.actividad)
      and inicio<=llegada and fin>=(llegada at time zone 'America/Santiago')::date) then
      raise exception 'Entrega ajena al programa de la partida %', f.actividad;
    end if;
    insert into nexo.cad_empresa(rut,razon_social,tipo,giro,direccion,rut_ficticio,capa,origen)
      values (rut_demo,f.empresa || ' (ficticia)','proveedor','Materiales de construcción','Parque Industrial de Ensayo ' || f.n,true,'dinamita','Arteria · seguimiento semanal');
    insert into nexo.cad_persona(id,nombre,cargo,rol,empresa_rut,telefono_ficticio,facultad)
      values ('ART-PRV-' || f.n,'Despacho ' || f.empresa,'Logística','proveedor',rut_demo,true,'Confirmar entregas de su empresa');
    insert into nexo.cad_material(sku,descripcion,unidad,precio_unit_clp,origen)
      values (f.sku,f.material,f.unidad,f.precio,'Arteria · seguimiento semanal');
    insert into nexo.cad_oc(codigo,obra_id,proveedor_rut,comprador_id,emitida,condicion_pago,lugar_entrega,hora_corte_cambio,regla_aviso,lead_time_dh)
      values (oc_id,'MLA-01',rut_demo,'COM-01','2027-12-09','30 días','Bodega central','12:00','Mediodía del día hábil anterior',2);
    insert into nexo.cad_oc_linea(oc,linea,sku,cantidad,precio_unit_clp)
      values (oc_id,1,f.sku,f.cantidad,f.precio);
    insert into nexo.cad_entrega(id,oc,linea,cantidad,llegada,actividad_id,transporte)
      values ('E-' || oc_id,oc_id,1,f.cantidad,prevista,f.actividad,'programado');
    insert into nexo.cad_caso(id,tipo,oc,actividad_id,descripcion,ciclo)
      values (caso_id,'cantidad',oc_id,f.actividad,'Seguimiento semanal · ' || f.material,1);
    -- Confirmaciones históricas de órdenes ya emitidas por Compras. Sin canal saliente.
    insert into nexo.cad_evento(id,caso,tipo,version,momento,persona_id,canal,texto,capa)
      values (solicitud_id,caso_id,'solicitud',1,momento,'COM-01','sistema','Control de fecha de la orden emitida','escenario');
    insert into nexo.cad_evento_linea(evento_id,entrega_id,cantidad,llegada)
      values (solicitud_id,'E-' || oc_id,f.cantidad,llegada);
    insert into nexo.cad_propuesta(evento_id,caso,ciclo,revision_programa,cifras)
      select solicitud_id,caso_id,1,1,jsonb_build_object('actividad_id',a.id,'actividad',a.nombre,'revision_programa',1,
          'total_cantidad',f.cantidad,'lineas',jsonb_build_array(jsonb_build_object('sku',f.sku,'entrega_id','E-' || oc_id,
          'cantidad',f.cantidad,'llegada',to_char(llegada at time zone 'America/Santiago','YYYY-MM-DD HH24:MI'))))
      from nexo.cad_actividad a where a.id=f.actividad;
    if f.ratificado is not null then
      insert into nexo.cad_evento(id,caso,tipo,ref,momento,persona_id,canal,texto,capa) values
        (caso_id || '-VALIDACION',caso_id,'aprobacion',solicitud_id,momento+interval '10 minutes','COM-01','sistema','Validación histórica del turno de esta orden','escenario'),
        (caso_id || '-CONFIRMACION',caso_id,'confirmacion',solicitud_id,momento+interval '2 hours','ART-PRV-' || f.n,'sistema','Fecha ratificada en el registro de compras','escenario');
    end if;
  end loop;
  select count(*) filter(where v.propuesta_id is not null and v.llegada=e.llegada),
         count(*) filter(where v.propuesta_id is not null and v.llegada<>e.llegada),
         count(*) filter(where v.propuesta_id is null)
    into n_confirmadas,n_movidas,n_pendientes
    from nexo.cad_entrega_vigente v join nexo.cad_entrega e on e.id=v.entrega_id
    where v.oc between 'OC-9701' and 'OC-9710';
  if (n_confirmadas,n_movidas,n_pendientes) <> (6,2,2)
     or not exists (select 1 from nexo.cad_stock_estado where sku='CEM-25' and libre=10 and comprometido=0) then
    raise exception 'Revisar existencias y confirmaciones';
  end if;
  select jsonb_agg(to_jsonb(b) order by accion_id) into actual from nexo.cad_bandeja b;
  if actual is distinct from bandeja_inicial then raise exception 'Cambió la bandeja operativa'; end if;
end
$antecedentes$;
