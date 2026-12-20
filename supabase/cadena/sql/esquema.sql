-- Cadena de valor ficticia de Despacho sobre el Edificio Mirador Los Aromos.
-- Objetos nuevos con prefijo cad_ en el esquema nexo. No toca las tablas ni
-- vistas de Nexo. Idempotente: se puede volver a ejecutar sin error.
-- Capas: 'tipo' = documentación tipo de los organizadores (columna origen),
-- 'dinamita' = datos ficticios agregados por el equipo, 'escenario' = filas que
-- producen los escenarios de ensayo.

create table if not exists nexo.cad_obra (
    id text primary key,
    nombre text not null,
    comuna text not null,
    region text not null,
    direccion text not null,
    mandante text not null,
    constructora text not null,
    zona_horaria text not null,
    inicio_obra date not null,
    fecha_corte date not null,
    termino_programado date not null,
    ahora timestamptz not null,
    jornada_inicio time not null,
    recepcion_desde time not null,
    recepcion_hasta time not null check (recepcion_hasta > recepcion_desde),
    traslado_a_piso interval not null,
    origen text not null
);

create table if not exists nexo.cad_feriado (
    fecha date primary key,
    origen text not null
);

create table if not exists nexo.cad_empresa (
    rut text primary key check (rut ~ '^[0-9]{1,2}\.[0-9]{3}\.[0-9]{3}-[0-9K]$'),
    razon_social text not null unique,
    tipo text not null check (tipo in ('mandante','constructora','proveedor','planta','subcontrato')),
    giro text not null,
    direccion text not null,
    rut_ficticio boolean not null check (rut_ficticio),
    capa text not null check (capa in ('tipo','dinamita')),
    origen text not null
);

create table if not exists nexo.cad_persona (
    id text primary key,
    nombre text not null,
    cargo text not null,
    rol text not null check (rol in ('bodega','terreno','compras','oficina_tecnica',
        'administracion','proveedor','planta','subcontrato','agente')),
    empresa_rut text references nexo.cad_empresa(rut),
    telefono text,
    telefono_ficticio boolean not null,
    facultad text not null,
    tope_recargo_clp integer check (tope_recargo_clp >= 0),
    check (telefono is null or (telefono_ficticio and telefono ~ '^\+56 9 0000 [0-9]{4}$'))
);

create table if not exists nexo.cad_actividad (
    id integer primary key,
    edt text not null,
    nombre text not null,
    dur_dh integer not null check (dur_dh >= 0),
    predecesoras text,
    inicio date not null,
    fin date not null check (fin >= inicio),
    holgura_dh integer not null,
    critica boolean not null,
    costo_uf numeric,
    origen text not null
);

create table if not exists nexo.cad_programa (
    revision integer not null check (revision >= 1),
    actividad_id integer not null references nexo.cad_actividad(id),
    inicio timestamptz not null,
    fin date not null,
    emitida timestamptz,
    emitida_por text references nexo.cad_persona(id),
    motivo text not null,
    capa text not null check (capa in ('tipo','escenario')),
    primary key (revision, actividad_id),
    check ((revision = 1) = (capa = 'tipo'))
);

create table if not exists nexo.cad_cubicacion (
    actividad_id integer primary key references nexo.cad_actividad(id),
    partida text not null,
    m2 numeric not null check (m2 > 0),
    avance numeric not null check (avance between 0 and 1),
    criterio text not null,
    origen text not null
);

create table if not exists nexo.cad_material (
    sku text primary key,
    descripcion text not null,
    unidad text not null,
    partida text,
    rendimiento numeric,
    contenido_m2 numeric,
    fraccion numeric check (fraccion > 0 and fraccion <= 1),
    precio_unit_clp integer not null check (precio_unit_clp > 0),
    origen text not null,
    check ((partida is null) = (rendimiento is null) and (partida is null) = (contenido_m2 is null)
        and (partida is null) = (fraccion is null))
);

create table if not exists nexo.cad_oc (
    codigo text primary key,
    obra_id text not null references nexo.cad_obra(id),
    proveedor_rut text not null references nexo.cad_empresa(rut),
    comprador_id text not null references nexo.cad_persona(id),
    emitida date not null,
    condicion_pago text not null,
    lugar_entrega text not null,
    hora_corte_cambio time,
    regla_aviso text not null,
    lead_time_dh integer not null check (lead_time_dh > 0)
);

create table if not exists nexo.cad_oc_linea (
    oc text not null references nexo.cad_oc(codigo),
    linea integer not null check (linea > 0),
    sku text not null references nexo.cad_material(sku),
    cantidad integer not null check (cantidad > 0),
    precio_unit_clp integer not null check (precio_unit_clp > 0),
    primary key (oc, linea)
);

create table if not exists nexo.cad_entrega (
    id text primary key,
    oc text not null,
    linea integer not null,
    cantidad integer not null check (cantidad > 0),
    llegada timestamptz not null,
    actividad_id integer references nexo.cad_actividad(id),
    frente text,
    corte_cambio timestamptz,
    hora_uso timestamptz,
    transporte text not null check (transporte in ('programado','en_planta','en_ruta','entregado')),
    foreign key (oc, linea) references nexo.cad_oc_linea(oc, linea),
    check (corte_cambio is null or corte_cambio < llegada)
);

create table if not exists nexo.cad_stock (
    sku text not null references nexo.cad_material(sku),
    ubicacion text not null,
    fisico_util integer not null check (fisico_util >= 0),
    bloqueado integer not null check (bloqueado >= 0),
    contado_en timestamptz not null,
    contado_por text not null references nexo.cad_persona(id),
    primary key (sku, ubicacion)
);

create table if not exists nexo.cad_reserva (
    id text primary key,
    actividad_id integer not null references nexo.cad_actividad(id),
    sku text not null references nexo.cad_material(sku),
    cantidad integer not null check (cantidad > 0),
    creada timestamptz not null,
    creada_por text not null references nexo.cad_persona(id),
    motivo text not null
);

create table if not exists nexo.cad_pieza (
    oc text not null references nexo.cad_oc(codigo),
    pieza text not null check (pieza ~ '^[A-Z][0-9]{1,2}$'),
    frente text not null check (frente ~ '^[A-Z]$' and left(pieza, 1) = frente),
    frente_descripcion text not null,
    revision text not null check (revision ~ '^[A-Z]$'),
    plano text not null,
    descripcion text not null,
    peso_kg integer not null check (peso_kg > 0),
    primary key (oc, pieza)
);

create table if not exists nexo.cad_carga_pieza (
    entrega_id text not null references nexo.cad_entrega(id),
    version integer not null check (version >= 1),
    pieza text not null check (pieza ~ '^[A-Z][0-9]{1,2}$'),
    revision text not null check (revision ~ '^[A-Z]$'),
    capa text not null check (capa in ('dinamita','escenario')),
    primary key (entrega_id, version, pieza)
);

create table if not exists nexo.cad_caso (
    id text primary key,
    tipo text not null check (tipo in ('cantidad','identidad')),
    oc text not null references nexo.cad_oc(codigo),
    entrega_id text references nexo.cad_entrega(id),
    actividad_id integer references nexo.cad_actividad(id),
    frente text,
    descripcion text not null,
    check ((tipo = 'cantidad') = (actividad_id is not null)
        and (tipo = 'identidad') = (entrega_id is not null and frente is not null))
);

-- Libro de eventos. Una propuesta (solicitud o contraoferta) tiene versión; la
-- aprobación y la confirmación apuntan a una propuesta concreta por ref.
create table if not exists nexo.cad_evento (
    id text primary key,
    caso text references nexo.cad_caso(id),
    tipo text not null check (tipo in ('solicitud','contraoferta','aprobacion','confirmacion',
        'rechazo','aviso_transporte','reloj')),
    version integer,
    ref text references nexo.cad_evento(id),
    momento timestamptz not null,
    persona_id text not null references nexo.cad_persona(id),
    canal text not null check (canal in ('whatsapp','telefono','correo','sistema')),
    recargo_clp integer not null default 0 check (recargo_clp >= 0),
    transporte text check (transporte in ('en_planta','en_ruta','entregado')),
    carga_version integer,
    texto text not null,
    capa text not null default 'escenario' check (capa = 'escenario'),
    check ((tipo in ('solicitud','contraoferta')) = (version is not null)),
    check ((tipo in ('aprobacion','confirmacion','rechazo')) = (ref is not null)),
    check ((tipo = 'aviso_transporte') = (transporte is not null)),
    check (tipo = 'reloj' or caso is not null)
);
create unique index if not exists cad_evento_version_uq on nexo.cad_evento (caso, version)
    where tipo in ('solicitud','contraoferta');
create unique index if not exists cad_evento_confirmacion_uq on nexo.cad_evento (ref)
    where tipo = 'confirmacion';
create unique index if not exists cad_evento_aprobacion_uq on nexo.cad_evento (ref, persona_id)
    where tipo = 'aprobacion';

create table if not exists nexo.cad_evento_linea (
    evento_id text not null references nexo.cad_evento(id),
    entrega_id text not null references nexo.cad_entrega(id),
    cantidad integer not null check (cantidad > 0),
    llegada timestamptz not null,
    primary key (evento_id, entrega_id)
);

-- Guías de despacho recibidas. La clave impide registrar dos veces la misma guía.
create table if not exists nexo.cad_recepcion (
    proveedor_rut text not null references nexo.cad_empresa(rut),
    folio integer not null check (folio > 0),
    entrega_id text not null references nexo.cad_entrega(id),
    tramo text not null check (tramo in ('base','adelanto','saldo')),
    despachado integer not null check (despachado > 0),
    aceptado integer not null check (aceptado >= 0),
    rechazado integer not null check (rechazado >= 0),
    motivo text,
    momento timestamptz not null,
    recibe_id text not null references nexo.cad_persona(id),
    evidencia text not null,
    capa text not null check (capa in ('dinamita','escenario')),
    primary key (proveedor_rut, folio, entrega_id),
    check (aceptado + rechazado <= despachado),
    check ((rechazado > 0) = (motivo is not null))
);

create index if not exists cad_programa_actividad_idx on nexo.cad_programa (actividad_id);
create index if not exists cad_entrega_oc_idx on nexo.cad_entrega (oc, linea);
create index if not exists cad_entrega_actividad_idx on nexo.cad_entrega (actividad_id);
create index if not exists cad_evento_caso_idx on nexo.cad_evento (caso, tipo);
create index if not exists cad_evento_ref_idx on nexo.cad_evento (ref);
create index if not exists cad_evento_linea_entrega_idx on nexo.cad_evento_linea (entrega_id);
create index if not exists cad_recepcion_entrega_idx on nexo.cad_recepcion (entrega_id);

alter table nexo.cad_obra enable row level security;
alter table nexo.cad_feriado enable row level security;
alter table nexo.cad_empresa enable row level security;
alter table nexo.cad_persona enable row level security;
alter table nexo.cad_actividad enable row level security;
alter table nexo.cad_programa enable row level security;
alter table nexo.cad_cubicacion enable row level security;
alter table nexo.cad_material enable row level security;
alter table nexo.cad_oc enable row level security;
alter table nexo.cad_oc_linea enable row level security;
alter table nexo.cad_entrega enable row level security;
alter table nexo.cad_stock enable row level security;
alter table nexo.cad_reserva enable row level security;
alter table nexo.cad_pieza enable row level security;
alter table nexo.cad_carga_pieza enable row level security;
alter table nexo.cad_caso enable row level security;
alter table nexo.cad_evento enable row level security;
alter table nexo.cad_evento_linea enable row level security;
alter table nexo.cad_recepcion enable row level security;

-- Reloj de la simulación: la hora de corte de la obra o el último evento.
create or replace view nexo.cad_reloj with (security_invoker = true) as
select o.id as obra_id,
       greatest(o.ahora, coalesce((select max(e.momento) from nexo.cad_evento e), o.ahora)) as ahora,
       o.zona_horaria
from nexo.cad_obra o;

-- Compromisos vigentes del proveedor. Una propuesta confirmada divide la entrega
-- en adelanto y saldo; sin confirmación rige la entrega del plan.
create or replace view nexo.cad_entrega_vigente with (security_invoker = true) as
with confirmadas as (
    select el.entrega_id, el.cantidad, el.llegada, p.id as propuesta_id
    from nexo.cad_evento p
    join nexo.cad_evento_linea el on el.evento_id = p.id
    where p.tipo in ('solicitud','contraoferta')
      and exists (select 1 from nexo.cad_evento c where c.tipo = 'confirmacion' and c.ref = p.id)
), tramos as (
    select e.id as entrega_id, 'base'::text as tramo, e.cantidad, e.llegada, null::text as propuesta_id
    from nexo.cad_entrega e
    where not exists (select 1 from confirmadas c where c.entrega_id = e.id)
    union all
    select c.entrega_id, 'adelanto', c.cantidad, c.llegada, c.propuesta_id from confirmadas c
    union all
    select c.entrega_id, 'saldo', e.cantidad - c.cantidad, e.llegada, c.propuesta_id
    from confirmadas c join nexo.cad_entrega e on e.id = c.entrega_id
    where e.cantidad > c.cantidad
), recibido as (
    select entrega_id, tramo, sum(aceptado)::integer as aceptado, sum(rechazado)::integer as rechazado
    from nexo.cad_recepcion group by entrega_id, tramo
)
select t.entrega_id, t.tramo, e.oc, e.linea, l.sku, e.actividad_id, e.frente, t.cantidad, t.llegada,
       t.propuesta_id, coalesce(r.aceptado, 0) as aceptado, coalesce(r.rechazado, 0) as rechazado,
       t.cantidad - coalesce(r.aceptado, 0) as pendiente,
       case when t.cantidad - coalesce(r.aceptado, 0) = 0 then 'recibida'
            when r.entrega_id is null then 'por_recibir'
            else 'por_reponer' end as estado
from tramos t
join nexo.cad_entrega e on e.id = t.entrega_id
join nexo.cad_oc_linea l on l.oc = e.oc and l.linea = e.linea
left join recibido r on r.entrega_id = t.entrega_id and r.tramo = t.tramo;

-- Existencias por material, con las cuatro cantidades separadas.
create or replace view nexo.cad_stock_estado with (security_invoker = true) as
with conteo as (
    select sku, sum(fisico_util)::integer as util, sum(bloqueado)::integer as bloqueado,
           max(contado_en) as contado_en
    from nexo.cad_stock group by sku
), recibido as (
    select l.sku, sum(r.aceptado)::integer as aceptado
    from nexo.cad_recepcion r
    join nexo.cad_entrega e on e.id = r.entrega_id
    join nexo.cad_oc_linea l on l.oc = e.oc and l.linea = e.linea
    left join conteo c on c.sku = l.sku
    where c.contado_en is null or r.momento > c.contado_en
    group by l.sku
), reservado as (
    select sku, sum(cantidad)::integer as cantidad from nexo.cad_reserva group by sku
), comprometido as (
    select sku, sum(pendiente)::integer as pendiente from nexo.cad_entrega_vigente group by sku
)
select m.sku, m.descripcion, m.unidad, c.contado_en,
       coalesce(c.util, 0) as conteo_util,
       coalesce(r.aceptado, 0) as recibido,
       coalesce(c.util, 0) + coalesce(r.aceptado, 0) as fisico,
       coalesce(c.bloqueado, 0) as bloqueado,
       coalesce(s.cantidad, 0) as reservado,
       coalesce(c.util, 0) + coalesce(r.aceptado, 0) - coalesce(s.cantidad, 0) as libre,
       coalesce(p.pendiente, 0) as comprometido
from nexo.cad_material m
left join conteo c on c.sku = m.sku
left join recibido r on r.sku = m.sku
left join reservado s on s.sku = m.sku
left join comprometido p on p.sku = m.sku;

-- Faltante por actividad, material y revisión del programa.
-- faltante = requerido - reserva propia - entradas antes de la última descarga
-- viable - saldo libre asignado por orden de inicio (cada plancha libre se
-- asigna una sola vez). primer_dia_sin_material recorre los días hábiles de la
-- actividad con consumo lineal y las entregas que llegan a tiempo para cada día.
create or replace view nexo.cad_faltante with (security_invoker = true) as
with obra as (
    select * from nexo.cad_obra order by id limit 1
), revisiones as (
    select distinct revision from nexo.cad_programa
), programa as (
    select r.revision, p.actividad_id, p.inicio, p.fin, p.revision as revision_fila
    from revisiones r
    cross join lateral (
        select distinct on (q.actividad_id) q.actividad_id, q.inicio, q.fin, q.revision
        from nexo.cad_programa q
        where q.revision <= r.revision
        order by q.actividad_id, q.revision desc
    ) p
), requerido as (
    select pr.revision, pr.revision_fila, pr.actividad_id, pr.inicio, pr.fin, m.sku,
           ceil(round(c.m2 * (1 - c.avance) * m.rendimiento * m.fraccion / m.contenido_m2, 6))::integer
               as requerido
    from programa pr
    join nexo.cad_cubicacion c on c.actividad_id = pr.actividad_id
    join nexo.cad_material m on m.partida = c.partida
), limite as (
    select q.*, ((ant.dia + o.recepcion_hasta) at time zone o.zona_horaria) - o.traslado_a_piso
               as llegada_limite
    from requerido q
    cross join obra o
    cross join lateral (
        select max(g.d)::date as dia
        from generate_series(((q.inicio at time zone o.zona_horaria)::date - 21)::timestamp,
                             ((q.inicio at time zone o.zona_horaria)::date - 1)::timestamp,
                             interval '1 day') g(d)
        where extract(isodow from g.d) < 6
          and not exists (select 1 from nexo.cad_feriado f where f.fecha = g.d::date)
    ) ant
), calculo as (
    select l.*, coalesce(rs.cantidad, 0) as reservado,
           coalesce((select sum(v.pendiente) from nexo.cad_entrega_vigente v
                     where v.actividad_id = l.actividad_id and v.sku = l.sku
                       and v.estado = 'por_recibir' and v.llegada <= l.llegada_limite), 0)::integer
               as entradas_a_tiempo
    from limite l
    left join (select actividad_id, sku, sum(cantidad)::integer as cantidad
               from nexo.cad_reserva group by actividad_id, sku) rs
           on rs.actividad_id = l.actividad_id and rs.sku = l.sku
), necesidad as (
    select c.*, greatest(0, c.requerido - c.reservado - c.entradas_a_tiempo) as necesidad, s.libre
    from calculo c join nexo.cad_stock_estado s on s.sku = c.sku
), asignado as (
    select n.*,
           least(n.necesidad, greatest(0, n.libre - coalesce(sum(n.necesidad) over (
               partition by n.revision, n.sku order by n.inicio, n.actividad_id
               rows between unbounded preceding and 1 preceding), 0)))::integer as libre_asignado
    from necesidad n
)
select a.revision, a.revision_fila, a.actividad_id, act.edt, act.nombre as actividad, a.sku,
       a.inicio as hora_uso, a.fin, a.llegada_limite, a.requerido, a.reservado as reservado_propio,
       a.entradas_a_tiempo, a.libre_asignado, a.necesidad - a.libre_asignado as faltante,
       quiebre.dia as primer_dia_sin_material
from asignado a
join nexo.cad_actividad act on act.id = a.actividad_id
cross join obra o
left join lateral (
    select min(d.dia) as dia
    from (
        select g.d::date as dia, row_number() over (order by g.d) as k
        from generate_series((a.inicio at time zone o.zona_horaria)::date::timestamp,
                             a.fin::timestamp, interval '1 day') g(d)
        where extract(isodow from g.d) < 6
          and not exists (select 1 from nexo.cad_feriado f where f.fecha = g.d::date)
    ) d
    cross join lateral (
        select max(x.d)::date as dia
        from generate_series((d.dia - 21)::timestamp, (d.dia - 1)::timestamp, interval '1 day') x(d)
        where extract(isodow from x.d) < 6
          and not exists (select 1 from nexo.cad_feriado f where f.fecha = x.d::date)
    ) ant
    where a.requerido > 0
      and a.reservado + a.libre_asignado
          + coalesce((select sum(v.pendiente) from nexo.cad_entrega_vigente v
                      where v.actividad_id = a.actividad_id and v.sku = a.sku and v.estado = 'por_recibir'
                        and v.llegada <= ((ant.dia + o.recepcion_hasta) at time zone o.zona_horaria)
                                         - o.traslado_a_piso), 0)
          < ceil(a.requerido::numeric * d.k / greatest(act.dur_dh, 1))
) quiebre on true;

-- Piezas por frente: lista de oficina técnica contra la carga vigente de planta.
-- La identidad de una pieza es su código y su revisión de plano.
create or replace view nexo.cad_piezas_diff with (security_invoker = true) as
with carga as (
    select c.id as caso, c.entrega_id,
           coalesce((select max(ev.carga_version) from nexo.cad_evento ev
                     where ev.caso = c.id and ev.tipo = 'confirmacion'), 1) as version
    from nexo.cad_caso c
    where c.tipo = 'identidad'
)
select c.id as caso, c.oc, c.frente,
       (select p.frente_descripcion from nexo.cad_pieza p where p.oc = c.oc and p.frente = c.frente limit 1)
           as frente_descripcion,
       e.cantidad as acordadas, k.version as carga_version,
       (select count(*) from nexo.cad_carga_pieza x where x.entrega_id = k.entrega_id and x.version = k.version)
           ::integer as en_carga,
       (select count(*) from nexo.cad_pieza p where p.oc = c.oc and p.frente = c.frente)::integer
           as requeridas_frente,
       array(select p.pieza || ' Rev. ' || p.revision from nexo.cad_pieza p
             where p.oc = c.oc and p.frente = c.frente
               and not exists (select 1 from nexo.cad_carga_pieza x
                               where x.entrega_id = k.entrega_id and x.version = k.version
                                 and x.pieza = p.pieza and x.revision = p.revision)
             order by left(p.pieza, 1), substr(p.pieza, 2)::integer) as faltan,
       array(select x.pieza || ' Rev. ' || x.revision from nexo.cad_carga_pieza x
             where x.entrega_id = k.entrega_id and x.version = k.version
               and not exists (select 1 from nexo.cad_pieza p
                               where p.oc = c.oc and p.frente = c.frente
                                 and p.pieza = x.pieza and p.revision = x.revision)
             order by left(x.pieza, 1), substr(x.pieza, 2)::integer, x.revision) as sobran
from nexo.cad_caso c
join carga k on k.caso = c.id
join nexo.cad_entrega e on e.id = c.entrega_id;

-- Último momento en que el proveedor aún puede cambiar el despacho, separado de
-- la llegada límite a obra y de la hora de uso.
create or replace view nexo.cad_viabilidad with (security_invoker = true) as
with obra as (
    select * from nexo.cad_obra order by id limit 1
), propuesta as (
    select distinct on (p.caso) p.caso, p.id, p.version,
           (select min(el.llegada) from nexo.cad_evento_linea el where el.evento_id = p.id) as llegada
    from nexo.cad_evento p
    where p.tipo in ('solicitud','contraoferta')
    order by p.caso, p.momento desc, p.version desc
), transporte as (
    select distinct on (t.caso) t.caso, t.transporte
    from nexo.cad_evento t where t.tipo = 'aviso_transporte'
    order by t.caso, t.momento desc
), base as (
    select c.id as caso, c.tipo, c.oc, oc.hora_corte_cambio, oc.lead_time_dh,
           e.corte_cambio, e.llegada as llegada_entrega,
           coalesce(t.transporte, e.transporte, 'programado') as transporte,
           coalesce(pg.inicio, e.hora_uso) as hora_uso,
           pr.llegada as llegada_propuesta
    from nexo.cad_caso c
    join nexo.cad_oc oc on oc.codigo = c.oc
    left join nexo.cad_entrega e on e.id = c.entrega_id
    left join transporte t on t.caso = c.id
    left join propuesta pr on pr.caso = c.id
    left join lateral (
        select q.inicio from nexo.cad_programa q
        where q.actividad_id = c.actividad_id order by q.revision desc limit 1
    ) pg on true
), limite as (
    select b.*,
           case when b.tipo = 'cantidad' then
               ((ant.dia + o.recepcion_hasta) at time zone o.zona_horaria) - o.traslado_a_piso end
               as llegada_limite
    from base b
    cross join obra o
    cross join lateral (
        select max(g.d)::date as dia
        from generate_series(((b.hora_uso at time zone o.zona_horaria)::date - 21)::timestamp,
                             ((b.hora_uso at time zone o.zona_horaria)::date - 1)::timestamp,
                             interval '1 day') g(d)
        where extract(isodow from g.d) < 6
          and not exists (select 1 from nexo.cad_feriado f where f.fecha = g.d::date)
    ) ant
), objetivo as (
    select l.*, coalesce(l.llegada_propuesta, l.llegada_limite, l.llegada_entrega) as llegada_objetivo
    from limite l
), corte as (
    select j.*,
           coalesce(j.corte_cambio,
                    ((ant.dia + j.hora_corte_cambio) at time zone o.zona_horaria)) as ultimo_momento_cambio
    from objetivo j
    cross join obra o
    cross join lateral (
        select max(g.d)::date as dia
        from generate_series(((j.llegada_objetivo at time zone o.zona_horaria)::date - 21)::timestamp,
                             ((j.llegada_objetivo at time zone o.zona_horaria)::date - 1)::timestamp,
                             interval '1 day') g(d)
        where extract(isodow from g.d) < 6
          and not exists (select 1 from nexo.cad_feriado f where f.fecha = g.d::date)
    ) ant
)
select k.caso, k.tipo, k.oc, r.ahora, k.ultimo_momento_cambio, k.llegada_objetivo, k.llegada_limite,
       k.hora_uso, k.transporte, k.lead_time_dh as plazo_fabricacion_dh,
       k.ultimo_momento_cambio - r.ahora as margen,
       (r.ahora <= k.ultimo_momento_cambio
        and (k.llegada_limite is null or k.llegada_objetivo <= k.llegada_limite)
        and k.transporte in ('programado','en_planta')) as viable,
       case when k.transporte not in ('programado','en_planta') then 'El camión ya salió de planta'
            when r.ahora > k.ultimo_momento_cambio then 'Pasó el último momento para cambiar el despacho'
            when k.llegada_limite is not null and k.llegada_objetivo > k.llegada_limite
                then 'La llegada propuesta no deja tiempo para subir el material antes de su uso'
            else 'Todavía se puede cambiar' end as motivo
from corte k
cross join nexo.cad_reloj r;

-- Estado de cada caso y quién debe actuar ahora.
create or replace view nexo.cad_estado_caso with (security_invoker = true) as
with reloj as (
    select ahora from nexo.cad_reloj
), rev as (
    select max(revision) as revision from nexo.cad_programa
), problema as (
    select c.id as caso,
           case when c.tipo = 'cantidad' then
                (select coalesce(sum(f.faltante), 0) from nexo.cad_faltante f, rev
                 where f.actividad_id = c.actividad_id and f.revision = rev.revision)
                else (select cardinality(d.faltan) from nexo.cad_piezas_diff d where d.caso = c.id) end
               ::integer as faltante,
           case when c.tipo = 'cantidad' then
                (select min(f.primer_dia_sin_material) from nexo.cad_faltante f, rev
                 where f.actividad_id = c.actividad_id and f.revision = rev.revision) end
               as primer_dia_sin_material,
           case when c.tipo = 'cantidad' then
                exists (select 1 from nexo.cad_faltante f, rev
                        where f.actividad_id = c.actividad_id and f.revision = rev.revision
                          and f.primer_dia_sin_material is not null)
                else (select cardinality(d.faltan) > 0 from nexo.cad_piezas_diff d where d.caso = c.id) end
               as hay_riesgo
    from nexo.cad_caso c
), ultima as (
    select distinct on (p.caso) p.caso, p.id, p.version, p.tipo, p.recargo_clp
    from nexo.cad_evento p where p.tipo in ('solicitud','contraoferta')
    order by p.caso, p.momento desc, p.version desc
), situacion as (
    select c.id as caso, c.tipo, c.descripcion, c.oc, c.actividad_id, pb.faltante,
           pb.primer_dia_sin_material, pb.hay_riesgo,
           u.id as propuesta, u.version as propuesta_version, u.recargo_clp,
           exists (select 1 from nexo.cad_evento a join nexo.cad_persona pe on pe.id = a.persona_id
                   where a.tipo = 'aprobacion' and a.ref = u.id
                     and ((pe.rol = 'bodega' and u.recargo_clp <= coalesce(pe.tope_recargo_clp, 0))
                          or (pe.rol = 'compras' and u.recargo_clp <= coalesce(pe.tope_recargo_clp, 0))))
               as aprobada,
           (select count(*) from nexo.cad_evento a join nexo.cad_evento q on q.id = a.ref
            where a.tipo = 'aprobacion' and q.caso = c.id and q.id is distinct from u.id)::integer
               as aprobaciones_caducadas,
           exists (select 1 from nexo.cad_evento x where x.tipo = 'confirmacion' and x.ref = u.id) as confirmada,
           exists (select 1 from nexo.cad_evento x where x.tipo = 'rechazo' and x.ref = u.id) as rechazada,
           (select coalesce(sum(v.pendiente), 0) from nexo.cad_entrega_vigente v
            where v.propuesta_id = u.id and v.tramo = 'adelanto' and v.estado = 'por_recibir')::integer
               as adelanto_por_recibir,
           (select coalesce(sum(v.pendiente), 0) from nexo.cad_entrega_vigente v
            where v.propuesta_id = u.id and v.estado = 'por_reponer')::integer as por_reponer,
           v.viable, v.ultimo_momento_cambio, v.transporte, v.llegada_objetivo
    from nexo.cad_caso c
    join problema pb on pb.caso = c.id
    left join ultima u on u.caso = c.id
    left join nexo.cad_viabilidad v on v.caso = c.id
), nombres as (
    select (select nombre || ' (bodega)' from nexo.cad_persona where rol = 'bodega' order by id limit 1) as bodega,
           (select nombre || ' (compras)' from nexo.cad_persona where rol = 'compras' order by id limit 1) as compras,
           (select nombre || ' (terreno)' from nexo.cad_persona where rol = 'terreno' order by id limit 1) as terreno,
           (select nombre || ' (IA de Despacho)' from nexo.cad_persona where rol = 'agente' order by id limit 1)
               as agente
)
select s.caso, s.tipo, s.oc, s.descripcion, r.ahora, s.faltante, s.primer_dia_sin_material,
       s.propuesta_version, s.aprobada, s.aprobaciones_caducadas, s.confirmada, s.viable,
       s.ultimo_momento_cambio,
       case
         when s.confirmada and s.adelanto_por_recibir > 0 then n.bodega
         when s.confirmada and s.tipo = 'identidad' and not s.hay_riesgo then n.bodega
         when s.confirmada and s.por_reponer > 0 then prov.nombre || ' (proveedor) y ' || n.compras
         when not s.hay_riesgo then null
         when s.rechazada or not coalesce(s.viable, true) then
              case when s.tipo = 'identidad' then n.terreno || ' y ' || n.bodega
                   else n.bodega || ' y ' || n.compras end
         when s.propuesta is null then n.agente
         when not s.aprobada and s.recargo_clp > 0 then n.compras
         when not s.aprobada then n.bodega
         when not s.confirmada then prov.nombre || ' (proveedor)'
       end as siguiente_actor,
       case
         when s.confirmada and s.adelanto_por_recibir > 0 then
              'Recibir y verificar ' || s.adelanto_por_recibir || ' unidades adelantadas'
         when s.confirmada and s.tipo = 'identidad' and not s.hay_riesgo then
              'Recibir la carga corregida y pedir fecha para el saldo'
         when s.confirmada and s.por_reponer > 0 then
              'Reponer ' || s.por_reponer || ' unidades rechazadas; Compras sigue el reclamo'
         when not s.hay_riesgo then 'Sin acción: el material llega a tiempo'
         when s.rechazada then 'Buscar alternativa: el proveedor no puede'
         when not coalesce(s.viable, true) and s.tipo = 'identidad' then
              'Acordar otro turno para la pieza faltante y avisar a terreno'
         when not coalesce(s.viable, true) then 'Escalar: venció el plazo para cambiar el despacho'
         when s.propuesta is null then 'Preparar la propuesta para bodega'
         when not s.aprobada and s.recargo_clp > 0 then 'Aprobar el recargo de la propuesta v' || s.propuesta_version
         when not s.aprobada then 'Aprobar la propuesta v' || s.propuesta_version
         when not s.confirmada then 'Confirmar la propuesta v' || s.propuesta_version || ' antes del corte'
       end as accion
from situacion s
cross join reloj r
cross join nombres n
left join lateral (
    select pe.nombre from nexo.cad_oc oc join nexo.cad_persona pe on pe.empresa_rut = oc.proveedor_rut
    where oc.codigo = s.oc and pe.rol in ('proveedor','planta') order by pe.id limit 1
) prov on true;

alter table nexo.cad_obra owner to nexo_owner;
alter table nexo.cad_feriado owner to nexo_owner;
alter table nexo.cad_empresa owner to nexo_owner;
alter table nexo.cad_persona owner to nexo_owner;
alter table nexo.cad_actividad owner to nexo_owner;
alter table nexo.cad_programa owner to nexo_owner;
alter table nexo.cad_cubicacion owner to nexo_owner;
alter table nexo.cad_material owner to nexo_owner;
alter table nexo.cad_oc owner to nexo_owner;
alter table nexo.cad_oc_linea owner to nexo_owner;
alter table nexo.cad_entrega owner to nexo_owner;
alter table nexo.cad_stock owner to nexo_owner;
alter table nexo.cad_reserva owner to nexo_owner;
alter table nexo.cad_pieza owner to nexo_owner;
alter table nexo.cad_carga_pieza owner to nexo_owner;
alter table nexo.cad_caso owner to nexo_owner;
alter table nexo.cad_evento owner to nexo_owner;
alter table nexo.cad_evento_linea owner to nexo_owner;
alter table nexo.cad_recepcion owner to nexo_owner;
alter view nexo.cad_reloj owner to nexo_owner;
alter view nexo.cad_entrega_vigente owner to nexo_owner;
alter view nexo.cad_stock_estado owner to nexo_owner;
alter view nexo.cad_faltante owner to nexo_owner;
alter view nexo.cad_piezas_diff owner to nexo_owner;
alter view nexo.cad_viabilidad owner to nexo_owner;
alter view nexo.cad_estado_caso owner to nexo_owner;
