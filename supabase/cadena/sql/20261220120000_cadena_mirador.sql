-- Cambio: cadena de valor ficticia (esquema + semilla). Generado por cargar.py.
-- Reversión: revertir_cadena.sql. Verificación: verificar_cadena.sql.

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

-- Semilla de la cadena de valor. Generado por cargar.py desde entrada/. No editar a mano.
-- Borra y vuelve a cargar todas las filas cad_, incluidas las de escenarios: sirve de reinicio.
delete from nexo.cad_recepcion;
delete from nexo.cad_evento_linea;
delete from nexo.cad_evento;
delete from nexo.cad_caso;
delete from nexo.cad_carga_pieza;
delete from nexo.cad_pieza;
delete from nexo.cad_reserva;
delete from nexo.cad_stock;
delete from nexo.cad_entrega;
delete from nexo.cad_oc_linea;
delete from nexo.cad_oc;
delete from nexo.cad_material;
delete from nexo.cad_cubicacion;
delete from nexo.cad_programa;
delete from nexo.cad_actividad;
delete from nexo.cad_persona;
delete from nexo.cad_empresa;
delete from nexo.cad_feriado;
delete from nexo.cad_obra;
insert into nexo.cad_obra (id, nombre, comuna, region, direccion, mandante, constructora, zona_horaria, inicio_obra, fecha_corte, termino_programado, ahora, jornada_inicio, recepcion_desde, recepcion_hasta, traslado_a_piso, origen) values
    ('MLA-01', 'Edificio Mirador Los Aromos', 'Ñuñoa', 'Región Metropolitana', 'Los Aromos 1450 (dirección ficticia), Ñuñoa', 'Inmobiliaria Aromos SpA (ficticia)', 'Constructora Cordillera Ltda. (ficticia)', 'America/Santiago', date '2027-03-01', date '2027-12-15', date '2028-09-26', (timestamp '2027-12-15 09:00' at time zone 'America/Santiago'), time '08:00', time '08:00', time '17:00', interval '180 minutes', 'nombre_y_ubicacion: 02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 2; inicio_obra: 02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 5 · C5; fecha_corte: 02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 5 · F5; termino_programado: 02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 5 · I5; calendario: 02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 3; id: Código interno de obra; direccion: 04_Ficha_y_Memorias_A_Edificio_Mirador_Los_Aromos.pdf · ficha del proyecto (transcrito); mandante: 04_Ficha_y_Memorias_A_Edificio_Mirador_Los_Aromos.pdf · ficha del proyecto (transcrito); constructora: 04_Ficha_y_Memorias_A_Edificio_Mirador_Los_Aromos.pdf · ficha del proyecto (transcrito); zona_horaria: Hora oficial de Chile continental; ahora: Reloj de la simulación: fecha de corte del paquete a las 09:00; jornada_inicio: Supuesto: las fechas del Gantt empiezan a las 08:00; recepcion_desde: Horario de recepción de bodega, lunes a viernes hábiles; recepcion_hasta: Horario de recepción de bodega, lunes a viernes hábiles; traslado_a_piso: Supuesto: descarga, conteo y alza de planchas al piso con huinche');
insert into nexo.cad_feriado (fecha, origen) values
    (date '2027-01-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 2'),
    (date '2027-03-26', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 3'),
    (date '2027-03-27', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 4'),
    (date '2027-05-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 5'),
    (date '2027-05-21', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 6'),
    (date '2027-06-21', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 7'),
    (date '2027-06-28', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 8'),
    (date '2027-07-16', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 9'),
    (date '2027-08-15', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 10'),
    (date '2027-09-17', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 11'),
    (date '2027-09-18', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 12'),
    (date '2027-09-19', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 13'),
    (date '2027-10-11', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 14'),
    (date '2027-10-31', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 15'),
    (date '2027-11-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 16'),
    (date '2027-12-08', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 17'),
    (date '2027-12-25', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 18'),
    (date '2028-01-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 19'),
    (date '2028-04-14', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 20'),
    (date '2028-04-15', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 21'),
    (date '2028-05-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 22'),
    (date '2028-05-21', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 23'),
    (date '2028-06-20', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 24'),
    (date '2028-06-26', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 25'),
    (date '2028-07-16', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 26'),
    (date '2028-08-15', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 27'),
    (date '2028-09-18', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 28'),
    (date '2028-09-19', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 29'),
    (date '2028-10-09', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 30'),
    (date '2028-10-27', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 31'),
    (date '2028-11-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 32'),
    (date '2028-12-08', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 33'),
    (date '2028-12-25', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 34'),
    (date '2029-01-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 35'),
    (date '2029-03-30', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 36'),
    (date '2029-03-31', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 37'),
    (date '2029-05-01', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 38'),
    (date '2029-05-21', '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Feriados · fila 39');
insert into nexo.cad_empresa (rut, razon_social, tipo, giro, direccion, rut_ficticio, capa, origen) values
    ('76.918.420-1', 'Inmobiliaria Aromos SpA (ficticia)', 'mandante', 'Desarrollo y venta de proyectos inmobiliarios', 'Las Condes, Región Metropolitana', true, 'tipo', 'Nombre en 04_Ficha_y_Memorias (PDF). RUT inventado por Dinamita'),
    ('77.341.065-8', 'Constructora Cordillera Ltda. (ficticia)', 'constructora', 'Construcción de edificios', 'Providencia, Región Metropolitana', true, 'tipo', 'Nombre en 04_Ficha_y_Memorias (PDF). RUT inventado por Dinamita'),
    ('76.552.871-2', 'Distribuidora Tabiques del Mapocho SpA (ficticia)', 'proveedor', 'Venta al por mayor de materiales de construcción', 'Quilicura, Región Metropolitana', true, 'dinamita', 'Inventado por Dinamita'),
    ('77.068.334-3', 'Prefabricados Altos de Lampa SpA (ficticia)', 'planta', 'Fabricación de elementos de hormigón para la construcción', 'Lampa, Región Metropolitana', true, 'dinamita', 'Inventado por Dinamita'),
    ('76.834.217-2', 'Montajes Interiores Pudahuel Ltda. (ficticia)', 'subcontrato', 'Montaje de tabiquería y cielos', 'Pudahuel, Región Metropolitana', true, 'dinamita', 'Inventado por Dinamita');
insert into nexo.cad_persona (id, nombre, cargo, rol, empresa_rut, telefono, telefono_ficticio, facultad, tope_recargo_clp) values
    ('BOD-01', 'Luis Vera', 'Jefe de bodega', 'bodega', '77.341.065-8', '+56 9 0000 0101', true, 'Aprueba pedir cambios de fecha, cantidad o pieza sin recargo y verifica la recepción', 0),
    ('TER-01', 'Camila Soto', 'Jefa de terreno', 'terreno', '77.341.065-8', '+56 9 0000 0102', true, 'Decide si la cuadrilla puede ejecutar y valida sustituciones técnicas', 0),
    ('COM-01', 'Felipe Ríos', 'Encargado de adquisiciones', 'compras', '77.341.065-8', '+56 9 0000 0103', true, 'Decide recargos, compras nuevas y faltantes escalados', 1500000),
    ('OTE-01', 'Paula Méndez', 'Ingeniera de oficina técnica', 'oficina_tecnica', '77.341.065-8', '+56 9 0000 0104', true, 'Emite las revisiones del programa y los planos de despiece', 0),
    ('ADM-01', 'Rodrigo Fuentes', 'Administrador de obra', 'administracion', '77.341.065-8', '+56 9 0000 0105', true, 'Aprueba cambios al programa de obra', 0),
    ('PRV-01', 'Andrea Rojas', 'Ejecutiva comercial', 'proveedor', '76.552.871-2', '+56 9 0000 0201', true, 'Ofrece y confirma cambios de despacho de la OC-1795', null),
    ('PLA-01', 'Jorge Contreras', 'Jefe de despacho de planta', 'planta', '77.068.334-3', '+56 9 0000 0301', true, 'Arma la carga y confirma cambios hasta la hora de corte', null),
    ('SUB-01', 'Héctor Muñoz', 'Capataz de tabiquería', 'subcontrato', '76.834.217-2', '+56 9 0000 0401', true, 'Coordina las cuadrillas de tabiques', null),
    ('DES-01', 'Dani', 'Asistente de IA de Despacho', 'agente', null, null, false, 'Calcula, propone y redacta. No aprueba ni confirma', null);
insert into nexo.cad_actividad (id, edt, nombre, dur_dh, predecesoras, inicio, fin, holgura_dh, critica, costo_uf, origen) values
    (15, '3.11', 'Obra gruesa piso 1 (muros + losa)', 9, '13FC', date '2027-09-27', date '2027-10-07', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 22'),
    (16, '3.12', 'Obra gruesa piso 2 (muros + losa)', 9, '15FC', date '2027-10-08', date '2027-10-21', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 23'),
    (17, '3.13', 'Obra gruesa piso 3 (muros + losa)', 9, '16FC', date '2027-10-22', date '2027-11-04', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 24'),
    (18, '3.14', 'Obra gruesa piso 4 (muros + losa)', 9, '17FC', date '2027-11-05', date '2027-11-17', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 25'),
    (19, '3.15', 'Obra gruesa piso 5 (muros + losa)', 9, '18FC', date '2027-11-18', date '2027-11-30', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 26'),
    (20, '3.16', 'Obra gruesa piso 6 (muros + losa)', 9, '19FC', date '2027-12-01', date '2027-12-14', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 27'),
    (21, '3.17', 'Obra gruesa piso 7 (muros + losa)', 9, '20FC', date '2027-12-15', date '2027-12-27', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 28'),
    (22, '3.18', 'Obra gruesa piso 8 (muros + losa)', 9, '21FC', date '2027-12-28', date '2028-01-07', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 29'),
    (23, '3.19', 'Obra gruesa piso 9 (muros + losa)', 9, '22FC', date '2028-01-10', date '2028-01-20', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 30'),
    (24, '3.20', 'Obra gruesa piso 10 (muros + losa)', 9, '23FC', date '2028-01-21', date '2028-02-02', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 31'),
    (25, '3.21', 'Obra gruesa piso 11 (muros + losa)', 9, '24FC', date '2028-02-03', date '2028-02-15', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 32'),
    (26, '3.22', 'Obra gruesa piso 12 (muros + losa)', 9, '25FC', date '2028-02-16', date '2028-02-28', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 33'),
    (27, '3.23', 'Obra gruesa piso 13 (muros + losa)', 9, '26FC', date '2028-02-29', date '2028-03-10', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 34'),
    (28, '3.24', 'Obra gruesa piso 14 (muros + losa)', 9, '27FC', date '2028-03-13', date '2028-03-23', 0, true, 2237.7, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 35'),
    (29, '3.30', 'Losa cubierta, sala de máquinas y antepechos', 10, '28FC', date '2028-03-24', date '2028-04-06', 0, true, 1657.6, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 36'),
    (30, '3.31', 'Desmontaje grúa torre', 5, '29FC+5', date '2028-04-17', date '2028-04-21', 106, false, 649.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 37'),
    (31, '4.1.1', 'Tabiquería y shafts piso 1', 10, '18FC', date '2027-11-18', date '2027-12-01', 67, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 38'),
    (32, '4.1.2', 'Instalaciones embutidas (sanitarias, eléctricas, gas) piso 1', 8, '31FC-4', date '2027-11-26', date '2027-12-07', 178, false, 1079.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 39'),
    (33, '4.1.3', 'Cielos, revestimientos y pinturas piso 1', 10, '32FC', date '2027-12-09', date '2027-12-22', 178, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 40'),
    (34, '4.1.4', 'Ventanas, puertas, muebles y artefactos piso 1', 8, '33FC-2', date '2027-12-21', date '2027-12-30', 178, false, 894.8, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 41'),
    (35, '4.1.5', 'Pisos, quincallería y aseo piso 1', 8, '34FC', date '2027-12-31', date '2028-01-11', 178, false, 596.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 42'),
    (36, '4.2.1', 'Tabiquería y shafts piso 2', 10, '19FC, 31FC-5', date '2027-12-01', date '2027-12-15', 63, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 43'),
    (37, '4.2.2', 'Instalaciones embutidas (sanitarias, eléctricas, gas) piso 2', 8, '36FC-4', date '2027-12-10', date '2027-12-21', 169, false, 1079.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 44'),
    (38, '4.2.3', 'Cielos, revestimientos y pinturas piso 2', 10, '37FC', date '2027-12-22', date '2028-01-04', 169, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 45'),
    (39, '4.2.4', 'Ventanas, puertas, muebles y artefactos piso 2', 8, '38FC-2', date '2028-01-03', date '2028-01-12', 169, false, 894.8, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 46'),
    (40, '4.2.5', 'Pisos, quincallería y aseo piso 2', 8, '39FC', date '2028-01-13', date '2028-01-24', 169, false, 596.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 47'),
    (41, '4.3.1', 'Tabiquería y shafts piso 3', 10, '20FC, 36FC-5', date '2027-12-15', date '2027-12-28', 59, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 48'),
    (42, '4.3.2', 'Instalaciones embutidas (sanitarias, eléctricas, gas) piso 3', 8, '41FC-4', date '2027-12-23', date '2028-01-03', 160, false, 1079.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 49'),
    (43, '4.3.3', 'Cielos, revestimientos y pinturas piso 3', 10, '42FC', date '2028-01-04', date '2028-01-17', 160, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 50'),
    (44, '4.3.4', 'Ventanas, puertas, muebles y artefactos piso 3', 8, '43FC-2', date '2028-01-14', date '2028-01-25', 160, false, 894.8, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 51'),
    (45, '4.3.5', 'Pisos, quincallería y aseo piso 3', 8, '44FC', date '2028-01-26', date '2028-02-04', 160, false, 596.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 52'),
    (46, '4.4.1', 'Tabiquería y shafts piso 4', 10, '21FC, 41FC-5', date '2027-12-28', date '2028-01-10', 55, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 53'),
    (47, '4.4.2', 'Instalaciones embutidas (sanitarias, eléctricas, gas) piso 4', 8, '46FC-4', date '2028-01-05', date '2028-01-14', 151, false, 1079.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 54'),
    (48, '4.4.3', 'Cielos, revestimientos y pinturas piso 4', 10, '47FC', date '2028-01-17', date '2028-01-28', 151, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 55'),
    (49, '4.4.4', 'Ventanas, puertas, muebles y artefactos piso 4', 8, '48FC-2', date '2028-01-27', date '2028-02-07', 151, false, 894.8, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 56'),
    (50, '4.4.5', 'Pisos, quincallería y aseo piso 4', 8, '49FC', date '2028-02-08', date '2028-02-17', 151, false, 596.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 57'),
    (51, '4.5.1', 'Tabiquería y shafts piso 5', 10, '22FC, 46FC-5', date '2028-01-10', date '2028-01-21', 51, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 58'),
    (52, '4.5.2', 'Instalaciones embutidas (sanitarias, eléctricas, gas) piso 5', 8, '51FC-4', date '2028-01-18', date '2028-01-27', 142, false, 1079.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 59'),
    (53, '4.5.3', 'Cielos, revestimientos y pinturas piso 5', 10, '52FC', date '2028-01-28', date '2028-02-10', 142, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 60'),
    (54, '4.5.4', 'Ventanas, puertas, muebles y artefactos piso 5', 8, '53FC-2', date '2028-02-09', date '2028-02-18', 142, false, 894.8, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 61'),
    (55, '4.5.5', 'Pisos, quincallería y aseo piso 5', 8, '54FC', date '2028-02-21', date '2028-03-01', 142, false, 596.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 62'),
    (56, '4.6.1', 'Tabiquería y shafts piso 6', 10, '23FC, 51FC-5', date '2028-01-21', date '2028-02-03', 47, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 63'),
    (57, '4.6.2', 'Instalaciones embutidas (sanitarias, eléctricas, gas) piso 6', 8, '56FC-4', date '2028-01-31', date '2028-02-09', 133, false, 1079.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 64'),
    (58, '4.6.3', 'Cielos, revestimientos y pinturas piso 6', 10, '57FC', date '2028-02-10', date '2028-02-23', 133, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 65'),
    (59, '4.6.4', 'Ventanas, puertas, muebles y artefactos piso 6', 8, '58FC-2', date '2028-02-22', date '2028-03-02', 133, false, 894.8, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 66'),
    (60, '4.6.5', 'Pisos, quincallería y aseo piso 6', 8, '59FC', date '2028-03-03', date '2028-03-14', 133, false, 596.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 67'),
    (61, '4.7.1', 'Tabiquería y shafts piso 7', 10, '24FC, 56FC-5', date '2028-02-03', date '2028-02-16', 43, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 68'),
    (62, '4.7.2', 'Instalaciones embutidas (sanitarias, eléctricas, gas) piso 7', 8, '61FC-4', date '2028-02-11', date '2028-02-22', 124, false, 1079.9, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 69'),
    (63, '4.7.3', 'Cielos, revestimientos y pinturas piso 7', 10, '62FC', date '2028-02-23', date '2028-03-07', 124, false, 1118.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 70'),
    (64, '4.7.4', 'Ventanas, puertas, muebles y artefactos piso 7', 8, '63FC-2', date '2028-03-06', date '2028-03-15', 124, false, 894.8, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 71'),
    (65, '4.7.5', 'Pisos, quincallería y aseo piso 7', 8, '64FC', date '2028-03-16', date '2028-03-27', 124, false, 596.5, '02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx · Programa · fila 72');
insert into nexo.cad_programa (revision, actividad_id, inicio, fin, motivo, capa) values
    (1, 15, (timestamp '2027-09-27 08:00' at time zone 'America/Santiago'), date '2027-10-07', 'Línea base de la documentación tipo', 'tipo'),
    (1, 16, (timestamp '2027-10-08 08:00' at time zone 'America/Santiago'), date '2027-10-21', 'Línea base de la documentación tipo', 'tipo'),
    (1, 17, (timestamp '2027-10-22 08:00' at time zone 'America/Santiago'), date '2027-11-04', 'Línea base de la documentación tipo', 'tipo'),
    (1, 18, (timestamp '2027-11-05 08:00' at time zone 'America/Santiago'), date '2027-11-17', 'Línea base de la documentación tipo', 'tipo'),
    (1, 19, (timestamp '2027-11-18 08:00' at time zone 'America/Santiago'), date '2027-11-30', 'Línea base de la documentación tipo', 'tipo'),
    (1, 20, (timestamp '2027-12-01 08:00' at time zone 'America/Santiago'), date '2027-12-14', 'Línea base de la documentación tipo', 'tipo'),
    (1, 21, (timestamp '2027-12-15 08:00' at time zone 'America/Santiago'), date '2027-12-27', 'Línea base de la documentación tipo', 'tipo'),
    (1, 22, (timestamp '2027-12-28 08:00' at time zone 'America/Santiago'), date '2028-01-07', 'Línea base de la documentación tipo', 'tipo'),
    (1, 23, (timestamp '2028-01-10 08:00' at time zone 'America/Santiago'), date '2028-01-20', 'Línea base de la documentación tipo', 'tipo'),
    (1, 24, (timestamp '2028-01-21 08:00' at time zone 'America/Santiago'), date '2028-02-02', 'Línea base de la documentación tipo', 'tipo'),
    (1, 25, (timestamp '2028-02-03 08:00' at time zone 'America/Santiago'), date '2028-02-15', 'Línea base de la documentación tipo', 'tipo'),
    (1, 26, (timestamp '2028-02-16 08:00' at time zone 'America/Santiago'), date '2028-02-28', 'Línea base de la documentación tipo', 'tipo'),
    (1, 27, (timestamp '2028-02-29 08:00' at time zone 'America/Santiago'), date '2028-03-10', 'Línea base de la documentación tipo', 'tipo'),
    (1, 28, (timestamp '2028-03-13 08:00' at time zone 'America/Santiago'), date '2028-03-23', 'Línea base de la documentación tipo', 'tipo'),
    (1, 29, (timestamp '2028-03-24 08:00' at time zone 'America/Santiago'), date '2028-04-06', 'Línea base de la documentación tipo', 'tipo'),
    (1, 30, (timestamp '2028-04-17 08:00' at time zone 'America/Santiago'), date '2028-04-21', 'Línea base de la documentación tipo', 'tipo'),
    (1, 31, (timestamp '2027-11-18 08:00' at time zone 'America/Santiago'), date '2027-12-01', 'Línea base de la documentación tipo', 'tipo'),
    (1, 32, (timestamp '2027-11-26 08:00' at time zone 'America/Santiago'), date '2027-12-07', 'Línea base de la documentación tipo', 'tipo'),
    (1, 33, (timestamp '2027-12-09 08:00' at time zone 'America/Santiago'), date '2027-12-22', 'Línea base de la documentación tipo', 'tipo'),
    (1, 34, (timestamp '2027-12-21 08:00' at time zone 'America/Santiago'), date '2027-12-30', 'Línea base de la documentación tipo', 'tipo'),
    (1, 35, (timestamp '2027-12-31 08:00' at time zone 'America/Santiago'), date '2028-01-11', 'Línea base de la documentación tipo', 'tipo'),
    (1, 36, (timestamp '2027-12-01 08:00' at time zone 'America/Santiago'), date '2027-12-15', 'Línea base de la documentación tipo', 'tipo'),
    (1, 37, (timestamp '2027-12-10 08:00' at time zone 'America/Santiago'), date '2027-12-21', 'Línea base de la documentación tipo', 'tipo'),
    (1, 38, (timestamp '2027-12-22 08:00' at time zone 'America/Santiago'), date '2028-01-04', 'Línea base de la documentación tipo', 'tipo'),
    (1, 39, (timestamp '2028-01-03 08:00' at time zone 'America/Santiago'), date '2028-01-12', 'Línea base de la documentación tipo', 'tipo'),
    (1, 40, (timestamp '2028-01-13 08:00' at time zone 'America/Santiago'), date '2028-01-24', 'Línea base de la documentación tipo', 'tipo'),
    (1, 41, (timestamp '2027-12-15 08:00' at time zone 'America/Santiago'), date '2027-12-28', 'Línea base de la documentación tipo', 'tipo'),
    (1, 42, (timestamp '2027-12-23 08:00' at time zone 'America/Santiago'), date '2028-01-03', 'Línea base de la documentación tipo', 'tipo'),
    (1, 43, (timestamp '2028-01-04 08:00' at time zone 'America/Santiago'), date '2028-01-17', 'Línea base de la documentación tipo', 'tipo'),
    (1, 44, (timestamp '2028-01-14 08:00' at time zone 'America/Santiago'), date '2028-01-25', 'Línea base de la documentación tipo', 'tipo'),
    (1, 45, (timestamp '2028-01-26 08:00' at time zone 'America/Santiago'), date '2028-02-04', 'Línea base de la documentación tipo', 'tipo'),
    (1, 46, (timestamp '2027-12-28 08:00' at time zone 'America/Santiago'), date '2028-01-10', 'Línea base de la documentación tipo', 'tipo'),
    (1, 47, (timestamp '2028-01-05 08:00' at time zone 'America/Santiago'), date '2028-01-14', 'Línea base de la documentación tipo', 'tipo'),
    (1, 48, (timestamp '2028-01-17 08:00' at time zone 'America/Santiago'), date '2028-01-28', 'Línea base de la documentación tipo', 'tipo'),
    (1, 49, (timestamp '2028-01-27 08:00' at time zone 'America/Santiago'), date '2028-02-07', 'Línea base de la documentación tipo', 'tipo'),
    (1, 50, (timestamp '2028-02-08 08:00' at time zone 'America/Santiago'), date '2028-02-17', 'Línea base de la documentación tipo', 'tipo'),
    (1, 51, (timestamp '2028-01-10 08:00' at time zone 'America/Santiago'), date '2028-01-21', 'Línea base de la documentación tipo', 'tipo'),
    (1, 52, (timestamp '2028-01-18 08:00' at time zone 'America/Santiago'), date '2028-01-27', 'Línea base de la documentación tipo', 'tipo'),
    (1, 53, (timestamp '2028-01-28 08:00' at time zone 'America/Santiago'), date '2028-02-10', 'Línea base de la documentación tipo', 'tipo'),
    (1, 54, (timestamp '2028-02-09 08:00' at time zone 'America/Santiago'), date '2028-02-18', 'Línea base de la documentación tipo', 'tipo'),
    (1, 55, (timestamp '2028-02-21 08:00' at time zone 'America/Santiago'), date '2028-03-01', 'Línea base de la documentación tipo', 'tipo'),
    (1, 56, (timestamp '2028-01-21 08:00' at time zone 'America/Santiago'), date '2028-02-03', 'Línea base de la documentación tipo', 'tipo'),
    (1, 57, (timestamp '2028-01-31 08:00' at time zone 'America/Santiago'), date '2028-02-09', 'Línea base de la documentación tipo', 'tipo'),
    (1, 58, (timestamp '2028-02-10 08:00' at time zone 'America/Santiago'), date '2028-02-23', 'Línea base de la documentación tipo', 'tipo'),
    (1, 59, (timestamp '2028-02-22 08:00' at time zone 'America/Santiago'), date '2028-03-02', 'Línea base de la documentación tipo', 'tipo'),
    (1, 60, (timestamp '2028-03-03 08:00' at time zone 'America/Santiago'), date '2028-03-14', 'Línea base de la documentación tipo', 'tipo'),
    (1, 61, (timestamp '2028-02-03 08:00' at time zone 'America/Santiago'), date '2028-02-16', 'Línea base de la documentación tipo', 'tipo'),
    (1, 62, (timestamp '2028-02-11 08:00' at time zone 'America/Santiago'), date '2028-02-22', 'Línea base de la documentación tipo', 'tipo'),
    (1, 63, (timestamp '2028-02-23 08:00' at time zone 'America/Santiago'), date '2028-03-07', 'Línea base de la documentación tipo', 'tipo'),
    (1, 64, (timestamp '2028-03-06 08:00' at time zone 'America/Santiago'), date '2028-03-15', 'Línea base de la documentación tipo', 'tipo'),
    (1, 65, (timestamp '2028-03-16 08:00' at time zone 'America/Santiago'), date '2028-03-27', 'Línea base de la documentación tipo', 'tipo');
insert into nexo.cad_cubicacion (actividad_id, partida, m2, avance, criterio, origen) values
    (31, '4.1', 244.4, 1.0, 'tab*2.35*pis_eq con pis_eq = 0,5', '01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Presupuesto · fila 38; 01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Cubicaciones · fila 38; avance: Dinamita: piso 1 terminado el 2027-12-01 (no se usa el avance real del paquete)'),
    (36, '4.1', 488.8, 1.0, 'tab*2.35*pis_eq con pis_eq = 1', '01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Presupuesto · fila 38; 01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Cubicaciones · fila 38; avance: Dinamita: piso 2 terminado el 2027-12-14'),
    (41, '4.1', 488.8, 0.0, 'tab*2.35*pis_eq con pis_eq = 1', '01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Presupuesto · fila 38; 01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Cubicaciones · fila 38; avance: Dinamita: piso 3 parte hoy, 2027-12-15'),
    (46, '4.1', 488.8, 0.0, 'tab*2.35*pis_eq con pis_eq = 1', '01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Presupuesto · fila 38; 01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Cubicaciones · fila 38; avance: Dinamita: sin iniciar'),
    (51, '4.1', 488.8, 0.0, 'tab*2.35*pis_eq con pis_eq = 1', '01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Presupuesto · fila 38; 01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Cubicaciones · fila 38; avance: Dinamita: sin iniciar'),
    (56, '4.1', 488.8, 0.0, 'tab*2.35*pis_eq con pis_eq = 1', '01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Presupuesto · fila 38; 01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Cubicaciones · fila 38; avance: Dinamita: sin iniciar'),
    (61, '4.1', 488.8, 0.0, 'tab*2.35*pis_eq con pis_eq = 1', '01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Presupuesto · fila 38; 01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx · Cubicaciones · fila 38; avance: Dinamita: sin iniciar');
insert into nexo.cad_material (sku, descripcion, unidad, partida, rendimiento, contenido_m2, fraccion, precio_unit_clp, origen) values
    ('YC-ST15', 'Plancha yeso-cartón ST 15 mm, 1,20 × 2,40 m, borde rebajado', 'plancha', '4.1', 2.1, 2.88, 0.73256, 10368, 'Rendimiento y precio por m² del APU TB. Formato 1,20 × 2,40 y reparto ST/RH por superficie seca y húmeda: supuestos Dinamita'),
    ('YC-RH15', 'Plancha yeso-cartón RH 15 mm (resistente a la humedad), 1,20 × 2,40 m', 'plancha', '4.1', 2.1, 2.88, 0.26744, 10368, 'Rendimiento y precio por m² del APU TB, que no distingue ST de RH. Formato y reparto: supuestos Dinamita'),
    ('PAN-GRC', 'Panel GRC de revestimiento de fachada, despiece por frente', 'un', null, null, null, null, 485000, 'Agregado por Dinamita: el paquete no trae prefabricados');
insert into nexo.cad_oc (codigo, obra_id, proveedor_rut, comprador_id, emitida, condicion_pago, lugar_entrega, hora_corte_cambio, regla_aviso, lead_time_dh) values
    ('OC-1795', 'MLA-01', '76.552.871-2', 'COM-01', '2027-10-25', '30 días desde la factura', 'Bodega de obra, Los Aromos 1450 (dirección ficticia), Ñuñoa', time '12:00', 'Cambios de fecha o cantidad hasta las 12:00 del día hábil anterior a la llegada', 5),
    ('OC-1847', 'MLA-01', '77.068.334-3', 'COM-01', '2027-11-10', '30 días desde la factura', 'Acopio de prefabricados bajo la grúa torre, Los Aromos 1450 (dirección ficticia), Ñuñoa', null, 'Cambios de carga hasta la hora de corte de cada despacho', 10),
    ('OC-1852', 'MLA-01', '77.068.334-3', 'COM-01', '2027-11-12', '30 días desde la factura', 'Acopio de prefabricados bajo la grúa torre, Los Aromos 1450 (dirección ficticia), Ñuñoa', null, 'Cambios de carga hasta la hora de corte de cada despacho', 10);
insert into nexo.cad_oc_linea (oc, linea, sku, cantidad, precio_unit_clp) values
    ('OC-1795', 1, 'YC-ST15', 1703, 10368),
    ('OC-1795', 2, 'YC-RH15', 624, 10368),
    ('OC-1847', 1, 'PAN-GRC', 20, 485000),
    ('OC-1852', 1, 'PAN-GRC', 8, 485000);
insert into nexo.cad_entrega (id, oc, linea, cantidad, llegada, actividad_id, frente, corte_cambio, hora_uso, transporte) values
    ('E-1795-P1-ST', 'OC-1795', 1, 131, (timestamp '2027-11-11 08:30' at time zone 'America/Santiago'), 31, null, null, null, 'entregado'),
    ('E-1795-P1-RH', 'OC-1795', 2, 48, (timestamp '2027-11-11 08:30' at time zone 'America/Santiago'), 31, null, null, null, 'entregado'),
    ('E-1795-P2-ST', 'OC-1795', 1, 262, (timestamp '2027-11-24 08:30' at time zone 'America/Santiago'), 36, null, null, null, 'entregado'),
    ('E-1795-P2-RH', 'OC-1795', 2, 96, (timestamp '2027-11-24 08:30' at time zone 'America/Santiago'), 36, null, null, null, 'entregado'),
    ('E-1795-P3-ST', 'OC-1795', 1, 262, (timestamp '2027-12-07 08:30' at time zone 'America/Santiago'), 41, null, null, null, 'entregado'),
    ('E-1795-P3-RH', 'OC-1795', 2, 96, (timestamp '2027-12-07 08:30' at time zone 'America/Santiago'), 41, null, null, null, 'entregado'),
    ('E-1795-P4-ST', 'OC-1795', 1, 262, (timestamp '2027-12-21 08:30' at time zone 'America/Santiago'), 46, null, null, null, 'programado'),
    ('E-1795-P4-RH', 'OC-1795', 2, 96, (timestamp '2027-12-21 08:30' at time zone 'America/Santiago'), 46, null, null, null, 'programado'),
    ('E-1795-P5-ST', 'OC-1795', 1, 262, (timestamp '2028-01-03 08:30' at time zone 'America/Santiago'), 51, null, null, null, 'programado'),
    ('E-1795-P5-RH', 'OC-1795', 2, 96, (timestamp '2028-01-03 08:30' at time zone 'America/Santiago'), 51, null, null, null, 'programado'),
    ('E-1795-P6-ST', 'OC-1795', 1, 262, (timestamp '2028-01-14 08:30' at time zone 'America/Santiago'), 56, null, null, null, 'programado'),
    ('E-1795-P6-RH', 'OC-1795', 2, 96, (timestamp '2028-01-14 08:30' at time zone 'America/Santiago'), 56, null, null, null, 'programado'),
    ('E-1795-P7-ST', 'OC-1795', 1, 262, (timestamp '2028-01-27 08:30' at time zone 'America/Santiago'), 61, null, null, null, 'programado'),
    ('E-1795-P7-RH', 'OC-1795', 2, 96, (timestamp '2028-01-27 08:30' at time zone 'America/Santiago'), 61, null, null, null, 'programado'),
    ('E-1847-1', 'OC-1847', 1, 20, (timestamp '2027-12-15 16:30' at time zone 'America/Santiago'), null, 'A y B', (timestamp '2027-12-15 15:00' at time zone 'America/Santiago'), (timestamp '2027-12-16 08:00' at time zone 'America/Santiago'), 'en_planta'),
    ('E-1852-1', 'OC-1852', 1, 8, (timestamp '2027-12-16 16:30' at time zone 'America/Santiago'), null, 'C', (timestamp '2027-12-16 15:00' at time zone 'America/Santiago'), (timestamp '2027-12-17 08:00' at time zone 'America/Santiago'), 'programado');
insert into nexo.cad_stock (sku, ubicacion, fisico_util, bloqueado, contado_en, contado_por) values
    ('YC-ST15', 'Acopio en losa del piso 3', 262, 0, (timestamp '2027-12-15 07:30' at time zone 'America/Santiago'), 'BOD-01'),
    ('YC-ST15', 'Bodega subterráneo -1, sector B', 18, 4, (timestamp '2027-12-15 07:30' at time zone 'America/Santiago'), 'BOD-01'),
    ('YC-RH15', 'Acopio en losa del piso 3', 96, 0, (timestamp '2027-12-15 07:30' at time zone 'America/Santiago'), 'BOD-01'),
    ('YC-RH15', 'Bodega subterráneo -1, sector B', 4, 0, (timestamp '2027-12-15 07:30' at time zone 'America/Santiago'), 'BOD-01');
insert into nexo.cad_reserva (id, actividad_id, sku, cantidad, creada, creada_por, motivo) values
    ('RES-0412', 41, 'YC-ST15', 262, (timestamp '2027-12-07 09:30' at time zone 'America/Santiago'), 'BOD-01', 'Lote del piso 3 (guía 58015), ya alzado a la losa'),
    ('RES-0413', 41, 'YC-RH15', 96, (timestamp '2027-12-07 09:30' at time zone 'America/Santiago'), 'BOD-01', 'Lote del piso 3 (guía 58015), ya alzado a la losa');
insert into nexo.cad_pieza (oc, pieza, frente, frente_descripcion, revision, plano, descripcion, peso_kg) values
    ('OC-1847', 'A1', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC de esquina 2,20 × 1,10 m', 130),
    ('OC-1847', 'A2', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A3', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A4', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A5', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A6', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A7', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A8', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A9', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'A10', 'A', 'Fachada norte del piso 3, sobre eje A entre ejes 1 y 9', 'B', 'FAC-03', 'Panel GRC de esquina 2,20 × 1,10 m', 130),
    ('OC-1847', 'B1', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC de esquina 2,20 × 1,10 m', 130),
    ('OC-1847', 'B2', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B3', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B4', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B5', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B6', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B7', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B8', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B9', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC 2,90 × 1,10 m', 175),
    ('OC-1847', 'B10', 'B', 'Fachada sur del piso 3, sobre eje D entre ejes 1 y 9', 'B', 'FAC-04', 'Panel GRC de esquina 2,20 × 1,10 m', 130),
    ('OC-1852', 'C1', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250),
    ('OC-1852', 'C2', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250),
    ('OC-1852', 'C3', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250),
    ('OC-1852', 'C4', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250),
    ('OC-1852', 'C5', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250),
    ('OC-1852', 'C6', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250),
    ('OC-1852', 'C7', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250),
    ('OC-1852', 'C8', 'C', 'Fachada oriente de los pisos 3 y 4, sobre eje 9 entre ejes A y D', 'B', 'FAC-05', 'Panel GRC 4,20 × 1,10 m', 250);
insert into nexo.cad_carga_pieza (entrega_id, version, pieza, revision, capa) values
    ('E-1847-1', 1, 'A1', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A2', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A3', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A4', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A5', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A6', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A7', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A8', 'B', 'dinamita'),
    ('E-1847-1', 1, 'A9', 'B', 'dinamita'),
    ('E-1847-1', 1, 'B1', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C1', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C2', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C3', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C4', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C5', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C7', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C8', 'B', 'dinamita'),
    ('E-1852-1', 1, 'C6', 'A', 'dinamita');
insert into nexo.cad_caso (id, tipo, oc, entrega_id, actividad_id, frente, descripcion) values
    ('CANT-P4', 'cantidad', 'OC-1795', null, 46, null, 'Planchas de yeso-cartón para la tabiquería del piso 4'),
    ('IDEN-1847', 'identidad', 'OC-1847', 'E-1847-1', null, 'A', 'Paneles GRC de hoy: completar el frente A'),
    ('IDEN-1852', 'identidad', 'OC-1852', 'E-1852-1', null, 'C', 'Paneles GRC de mañana: frente C (manifiesto ciego)');
insert into nexo.cad_recepcion (proveedor_rut, folio, entrega_id, tramo, despachado, aceptado, rechazado, motivo, momento, recibe_id, evidencia, capa) values
    ('76.552.871-2', 57102, 'E-1795-P1-ST', 'base', 131, 131, 0, null, (timestamp '2027-11-11 08:55' at time zone 'America/Santiago'), 'BOD-01', 'Guía de despacho electrónica 57102 firmada', 'dinamita'),
    ('76.552.871-2', 57102, 'E-1795-P1-RH', 'base', 48, 48, 0, null, (timestamp '2027-11-11 08:55' at time zone 'America/Santiago'), 'BOD-01', 'Guía de despacho electrónica 57102 firmada', 'dinamita'),
    ('76.552.871-2', 57688, 'E-1795-P2-ST', 'base', 262, 262, 0, null, (timestamp '2027-11-24 09:10' at time zone 'America/Santiago'), 'BOD-01', 'Guía de despacho electrónica 57688 firmada', 'dinamita'),
    ('76.552.871-2', 57688, 'E-1795-P2-RH', 'base', 96, 96, 0, null, (timestamp '2027-11-24 09:10' at time zone 'America/Santiago'), 'BOD-01', 'Guía de despacho electrónica 57688 firmada', 'dinamita'),
    ('76.552.871-2', 58015, 'E-1795-P3-ST', 'base', 262, 262, 0, null, (timestamp '2027-12-07 08:50' at time zone 'America/Santiago'), 'BOD-01', 'Guía de despacho electrónica 58015 firmada', 'dinamita'),
    ('76.552.871-2', 58015, 'E-1795-P3-RH', 'base', 96, 96, 0, null, (timestamp '2027-12-07 08:50' at time zone 'America/Santiago'), 'BOD-01', 'Guía de despacho electrónica 58015 firmada', 'dinamita');
