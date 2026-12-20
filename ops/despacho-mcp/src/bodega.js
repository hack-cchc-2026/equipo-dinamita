// Caso de cantidad para la pantalla de bodega de Clau (demo/bodega). Lee el
// estado del caso desde las vistas cad_ y lo traduce a la forma de su caso.json
// (un solo material en «placas»). Todas las cifras salen de la base: aquí solo
// se eligen filas, se renombran campos y se arman frases con esos números.
// La correspondencia campo por campo está en README.md («Pantalla de bodega»).
import { z } from 'zod';
import { enumerar, momento } from './formato.js';

export const BODEGA = 'BOD-01';
export const CANAL = 'sistema';
export const PREFIJO_CLAVE = 'pantalla-bodega-';
export const CASO_POR_DEFECTO = { id: 'CANT-P4', oc: 'OC-1795' };

// ¿Están instalados el motor y las dos funciones que usa la pantalla, con permiso de ejecución?
export const SQL_MOTOR_PRESENTE = `
select (to_regclass('nexo.cad_bandeja') is not null
        and to_regclass('nexo.cad_caso_motor') is not null
        and to_regclass('nexo.cad_registro') is not null
        and coalesce(has_function_privilege(
              to_regprocedure('nexo.cad_registrar_aprobacion(text,integer,text,text,text,text,timestamptz)'), 'execute'), false)
        and coalesce(has_function_privilege(
              to_regprocedure('nexo.cad_registrar_rechazo(text,integer,text,text,text,text,timestamptz)'), 'execute'), false))
       as motor`;

export const SQL_CLAVE_ACEPTADA = 'select 1 as hay from nexo.cad_registro where clave = $1 and aceptado limit 1';

// Partes comunes a las dos variantes. $1 = caso, $2 = OC.
const CTE_COMUNES = `
c as (
    select c.id, c.oc, c.actividad_id, c.descripcion
    from nexo.cad_caso c where c.id = $1 and c.oc = $2 and c.tipo = 'cantidad'
), obra as (
    select o.nombre, o.comuna, o.zona_horaria,
           (extract(epoch from o.traslado_a_piso) / 60)::integer as minutos_hasta_uso
    from nexo.cad_obra o order by o.id limit 1
), rev as (
    select max(revision) as r from nexo.cad_programa
), f as (
    select f.sku, f.actividad, f.hora_uso, f.llegada_limite, f.requerido, f.reservado_propio,
           f.entradas_a_tiempo, f.libre_asignado, f.faltante, f.primer_dia_sin_material,
           s.fisico, s.reservado, s.libre, s.comprometido, s.contado_en, ol.linea
    from nexo.cad_faltante f
    join c on c.actividad_id = f.actividad_id
    join rev on rev.r = f.revision
    join nexo.cad_stock_estado s on s.sku = f.sku
    left join nexo.cad_oc_linea ol on ol.oc = c.oc and ol.sku = f.sku
), totales as (
    select sum(f.requerido)::integer as necesarias,
           sum(f.fisico)::integer as aceptadas,
           sum(f.reservado_propio)::integer as reservadas_este_frente,
           sum(f.reservado - f.reservado_propio)::integer as reservadas_otro_frente,
           -- útiles: reserva propia + libre que el cálculo asigna si falta; todo el libre si no falta.
           sum(f.reservado_propio + case when f.faltante > 0 then f.libre_asignado
                                         else greatest(f.libre, f.libre_asignado) end)::integer as utiles,
           -- a tiempo: lo que llega antes del límite, sin pasar de lo que aún falta cubrir,
           -- para que útiles + a tiempo + faltan = necesarias también cuando sobra cobertura.
           sum(least(f.entradas_a_tiempo, greatest(f.requerido - f.reservado_propio
               - case when f.faltante > 0 then f.libre_asignado
                      else greatest(f.libre, f.libre_asignado) end, 0)))::integer as a_tiempo,
           sum(f.faltante)::integer as faltan,
           min(f.hora_uso) as inicio,
           min(f.llegada_limite) as llegada_limite,
           min(f.primer_dia_sin_material) as primer_dia_sin_material,
           min(f.actividad) as actividad,
           max(f.contado_en) as contado_en
    from f
), saldo as (
    select coalesce(sum(v.pendiente), 0)::integer as saldo
    from nexo.cad_entrega_vigente v join c on c.oc = v.oc
    where v.sku in (select sku from f)
), otro as (
    select string_agg(distinct initcap(coalesce(substring(a.nombre from 'piso [0-9]+'), a.nombre)), ', ') as frentes
    from nexo.cad_reserva r
    join c on r.actividad_id <> c.actividad_id
    join nexo.cad_actividad a on a.id = r.actividad_id
    where r.sku in (select sku from f)
), rechazos as (
    select coalesce(sum(r.rechazado), 0)::integer as rechazadas
    from nexo.cad_recepcion r
    join nexo.cad_entrega en on en.id = r.entrega_id
    join c on c.oc = en.oc
    join nexo.cad_oc_linea ol on ol.oc = en.oc and ol.linea = en.linea
    where ol.sku in (select sku from f)
), tramos as (
    select v.tramo, sum(v.pendiente)::integer as cantidad, min(v.llegada) as llegada,
           jsonb_agg(jsonb_build_object('sku', v.sku, 'cantidad', v.pendiente, 'llegada', v.llegada)
                     order by v.linea) as lineas
    from nexo.cad_entrega_vigente v join c on c.actividad_id = v.actividad_id and c.oc = v.oc
    where v.pendiente > 0
    group by v.tramo
), plan as (
    select sum(en.cantidad)::integer as cantidad, min(en.llegada) as llegada,
           jsonb_agg(jsonb_build_object('sku', ol.sku, 'cantidad', en.cantidad, 'llegada', en.llegada)
                     order by ol.linea) as lineas
    from nexo.cad_entrega en join c on c.actividad_id = en.actividad_id and c.oc = en.oc
    join nexo.cad_oc_linea ol on ol.oc = en.oc and ol.linea = en.linea
), props as (
    select e.id, e.tipo, e.version, e.momento, e.recargo_clp,
           sum(l.cantidad)::integer as cantidad, min(l.llegada) as llegada,
           jsonb_agg(jsonb_build_object('sku', ol.sku, 'cantidad', l.cantidad, 'llegada', l.llegada)
                     order by ol.linea) as lineas
    from nexo.cad_evento e
    join c on c.id = e.caso
    join nexo.cad_evento_linea l on l.evento_id = e.id
    join nexo.cad_entrega en on en.id = l.entrega_id
    join nexo.cad_oc_linea ol on ol.oc = en.oc and ol.linea = en.linea
    where e.tipo in ('solicitud','contraoferta')
    group by e.id, e.tipo, e.version, e.momento, e.recargo_clp
), prog as (
    select x.* from (
        select p.revision, p.inicio, p.emitida, p.motivo, pe.nombre as persona, pe.rol,
               lag(p.inicio) over (order by p.revision) as inicio_antes,
               -- un OK sin confirmar de la propuesta de ese momento deja de servir
               exists (select 1 from props q join nexo.cad_evento a on a.ref = q.id and a.tipo = 'aprobacion'
                       where p.emitida is not null and a.momento <= p.emitida
                         and q.momento = (select max(q2.momento) from props q2 where q2.momento <= p.emitida)
                         and not exists (select 1 from nexo.cad_evento x where x.ref = q.id
                                         and x.tipo in ('confirmacion','rechazo') and x.momento <= p.emitida))
                   as ok_caducado
        from nexo.cad_programa p join c on c.actividad_id = p.actividad_id
        left join nexo.cad_persona pe on pe.id = p.emitida_por
    ) x where x.revision > 1
), ev as (
    select e.id, e.tipo, e.version, e.momento, e.transporte, e.texto, pe.nombre as persona, pe.rol,
           coalesce(e.version, pr.version) as version_ref,
           coalesce(po.cantidad, pr.cantidad) as cantidad, coalesce(po.llegada, pr.llegada) as llegada,
           coalesce(po.lineas, pr.lineas) as lineas,
           -- contraoferta que deja sin efecto el OK de la versión anterior
           (e.tipo = 'contraoferta' and exists (
               select 1 from nexo.cad_evento a join nexo.cad_evento q on q.id = a.ref
               where a.tipo = 'aprobacion' and q.caso = e.caso and q.version = e.version - 1
                 and a.momento <= e.momento)) as ok_caducado
    from nexo.cad_evento e
    join c on c.id = e.caso
    join nexo.cad_persona pe on pe.id = e.persona_id
    left join props po on po.id = e.id
    left join props pr on pr.id = e.ref
    where e.tipo <> 'reloj'
), rec as (
    select r.folio, r.entrega_id, r.tramo, r.despachado, r.aceptado, r.rechazado, r.motivo, r.momento,
           ol.sku, pe.nombre as persona
    from nexo.cad_recepcion r
    join nexo.cad_entrega en on en.id = r.entrega_id
    join c on c.actividad_id = en.actividad_id and c.oc = en.oc
    join nexo.cad_oc_linea ol on ol.oc = en.oc and ol.linea = en.linea
    join nexo.cad_persona pe on pe.id = r.recibe_id
)`;

const SELECT_COMUN = `
select c.id as caso_id, c.oc, c.descripcion,
       obra.nombre as obra, obra.comuna, obra.zona_horaria, obra.minutos_hasta_uso,
       t.necesarias, t.aceptadas, t.reservadas_este_frente, t.reservadas_otro_frente, t.utiles, t.a_tiempo,
       t.faltan, t.inicio, t.llegada_limite, t.primer_dia_sin_material, t.actividad, t.contado_en,
       s.saldo, coalesce(o.frentes, 'otros frentes') as otro_frente, rz.rechazadas,
       initcap(coalesce(substring(t.actividad from 'piso [0-9]+'), t.actividad)) as frente,
       btrim(regexp_replace(t.actividad, '\\s+piso [0-9]+$', '')) as partida,
       (select e.razon_social from nexo.cad_oc oc join nexo.cad_empresa e on e.rut = oc.proveedor_rut
        where oc.codigo = c.oc) as proveedor,
       (select e.razon_social from nexo.cad_empresa e where e.tipo = 'subcontrato' order by e.rut limit 1)
           as contratista,
       (select p.nombre || ' · ' || p.cargo from nexo.cad_persona p where p.rol = 'bodega' order by p.id limit 1)
           as responsable,
       (select count(*) from nexo.cad_evento e where e.caso = c.id or e.tipo = 'reloj')::integer
         + (select count(*) from rec)::integer + rev.r as revision,
       (select coalesce(jsonb_agg(to_jsonb(f) order by f.linea nulls last, f.sku), '[]'::jsonb) from f) as materiales,
       (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from tramos x) as tramos,
       (select to_jsonb(x) from plan x where x.cantidad is not null) as plan,
       (select coalesce(jsonb_agg(to_jsonb(x) order by x.version), '[]'::jsonb) from props x) as propuestas,
       (select coalesce(jsonb_agg(to_jsonb(x) order by x.revision), '[]'::jsonb) from prog x) as programa,
       (select coalesce(jsonb_agg(to_jsonb(x) order by x.momento, x.id), '[]'::jsonb) from ev x) as eventos,
       (select coalesce(jsonb_agg(to_jsonb(x) order by x.momento, x.folio, x.entrega_id), '[]'::jsonb) from rec x)
           as recepciones`;

const FROM_COMUN = `
from c cross join obra cross join totales t cross join saldo s cross join otro o cross join rechazos rz cross join rev`;

// Con motor: fase y bandeja vienen de cad_caso_motor y cad_bandeja.
export const SQL_ESTADO_MOTOR = `with ${CTE_COMUNES},
m as (
    select x.fase, x.estado, x.abierto_en, x.cerrado_en, x.motivo_cierre, x.propuesta_evento, x.propuesta_version,
           x.recargo_clp, x.aprobada, x.aprobador_id, x.confirmada, x.rechazada_por, x.viable,
           x.ultimo_momento_cambio, x.desfases_vigentes
    from nexo.cad_caso_motor x where x.caso = $1
), b as (
    select coalesce(jsonb_agg(jsonb_build_object(
               'accion_id', x.accion_id, 'accion', x.accion, 'desfase', x.desfase,
               'contacto_id', x.contacto_id, 'contacto_nombre', x.contacto_nombre, 'contacto_rol', x.contacto_rol,
               'copia_nombre', x.copia_nombre, 'copia_rol', x.copia_rol,
               'aprobador_id', x.aprobador_id, 'aprobador_nombre', x.aprobador_nombre,
               'aprobada', x.aprobada, 'propuesta_version', x.propuesta_version, 'recargo_clp', x.recargo_clp,
               'vence', x.vence, 'vence_texto', x.vence_texto, 'vencida', x.vencida,
               'hechos', x.hechos, 'cifras', x.cifras) order by x.accion_id), '[]'::jsonb) as filas
    from nexo.cad_bandeja x where x.caso = $1
)
${SELECT_COMUN},
       (select to_jsonb(m) from m) as motor,
       (select filas from b) as bandeja
${FROM_COMUN}`;

// Sin motor: solo las 7 vistas aplicadas; el estado sale de cad_estado_caso.
export const SQL_ESTADO_BASE = `with ${CTE_COMUNES},
m as (
    select x.siguiente_actor, x.accion, x.propuesta_version, x.aprobada, x.aprobaciones_caducadas, x.confirmada,
           x.viable, x.ultimo_momento_cambio
    from nexo.cad_estado_caso x where x.caso = $1
)
${SELECT_COMUN},
       (select to_jsonb(m) from m) as estado_caso
${FROM_COMUN}`;

// Llamadas fijas al motor. Bodega siempre es BOD-01 por el canal sistema.
export const LLAMADAS = Object.freeze({
  aprobacion:
    'select nexo.cad_registrar_aprobacion(p_caso => $1, p_version => $2, p_persona_id => $3, p_canal => $4, ' +
    'p_texto => $5, p_clave => $6) as r',
  correccion:
    'select nexo.cad_registrar_rechazo(p_caso => $1, p_version => $2, p_persona_id => $3, p_canal => $4, ' +
    'p_texto => $5, p_clave => $6) as r',
});

// ------------------------------------------------------------------ mapeo

const FASES = {
  sin_desfase: 'confirmada', cerrado: 'confirmada', por_proponer: 'confirmada', por_aprobar: 'oferta',
  por_confirmar: 'aprobada', por_recibir: 'confirmada', por_reponer: 'confirmada', escalado: 'escalada',
};
const PRIORIDAD = ['recibir', 'reponer', 'escalar', 'proponer', 'aprobar', 'pedir_confirmacion'];
const ROLES = { bodega: 'bodega', compras: 'compras', proveedor: 'proveedor', planta: 'proveedor', agente: 'agente' };

const iso = (x) => momento(x)?.iso;
const cuando = (x) => momento(x)?.texto;
const corto = (sku) => /^[A-Z]+-([A-Z]+)\d*$/.exec(sku)?.[1] ?? sku;
const reparto = (lineas, campo = 'cantidad') =>
  enumerar((lineas || []).filter((l) => l[campo] > 0).map((l) => `${l[campo]} ${corto(l.sku)}`));
const entrega = (x) => (x && Number.isSafeInteger(x.cantidad) && x.cantidad > 0 && x.llegada
  ? { cantidad: x.cantidad, llegada: iso(x.llegada) } : null);
const igual = (a, b) => a && b && a.cantidad === b.cantidad && Date.parse(a.llegada) === Date.parse(b.llegada);
const ROL_TEXTO = { oficina_tecnica: 'oficina técnica', administracion: 'administración' };
const conPersona = (nombre, rol) => (nombre ? `${nombre}${rol ? ` (${ROL_TEXTO[rol] || rol})` : ''}` : 'Oficina técnica');

export function textoCaso(caso) {
  return `${caso.oc}/${caso.id}`;
}

// Fase, propuesta vigente y acciones según el motor o, sin motor, según cad_estado_caso.
function situacion(f, motorAplicado) {
  const propuestas = f.propuestas || [];
  if (motorAplicado) {
    const m = f.motor || {};
    const bandeja = f.bandeja || [];
    const vigente = propuestas.find((p) => p.id === m.propuesta_evento) || null;
    const delCiclo = propuestas.filter((p) => !m.abierto_en || Date.parse(p.momento) >= Date.parse(m.abierto_en));
    const principal = PRIORIDAD.map((a) => bandeja.find((b) => b.accion === a)).find(Boolean) || bandeja[0] || null;
    const aprobar = bandeja.find((b) => b.accion === 'aprobar');
    const puedeAprobar = m.fase === 'por_aprobar' && vigente && aprobar && aprobar.aprobador_id === BODEGA && !aprobar.vencida;
    return { fase: FASES[m.fase] || 'escalada', vigente, delCiclo, principal, puedeAprobar, m, bandeja };
  }
  const e = f.estado_caso || {};
  const vigente = propuestas.find((p) => p.version === e.propuesta_version) || null;
  let fase = 'confirmada';
  if (!e.siguiente_actor) fase = 'confirmada';
  else if (e.viable === false || /^(Escalar|Buscar alternativa|Acordar)/.test(e.accion || '')) fase = 'escalada';
  else if (!vigente) fase = 'confirmada';
  else if (!e.aprobada) fase = 'oferta';
  else if (!e.confirmada) fase = 'aprobada';
  return { fase, vigente, delCiclo: propuestas, principal: null, puedeAprobar: false, m: e, bandeja: [] };
}

function elegirCompromiso(tramos) {
  for (const t of ['adelanto', 'base', 'saldo']) {
    const x = (tramos || []).find((y) => y.tramo === t);
    if (x) return x;
  }
  return null;
}

function textoSiguiente(f, s, motorAplicado) {
  const partes = [];
  if (!motorAplicado) {
    const e = s.m;
    partes.push(e.siguiente_actor ? `${e.siguiente_actor}: ${e.accion}.` : `${e.accion || 'Sin acción'}.`);
  } else if (s.principal) {
    const b = s.principal;
    if (b.accion === 'proponer') partes.push(`Despacho debe proponer el cambio a ${conPersona(b.contacto_nombre, b.contacto_rol)}.`);
    partes.push(b.hechos);
    if (b.accion === 'aprobar' && b.aprobador_id && b.aprobador_id !== BODEGA) {
      partes.push(`Esta versión no la aprueba bodega: decide ${conPersona(b.aprobador_nombre, 'compras')}.`);
    }
  } else if (s.m.estado === 'cerrado') {
    partes.push(`Caso cerrado: ${s.m.motivo_cierre || 'ya no hay desfase'}.`);
  } else {
    partes.push('Sin acción: con el programa vigente el material llega a tiempo.');
  }
  const saldo = (f.tramos || []).find((t) => t.tramo === 'saldo');
  if (f.faltan > 0 && !f.primer_dia_sin_material && saldo) {
    partes.push(`Al inicio faltan ${reparto(f.materiales, 'faltante')}, pero no hay día sin material: el saldo ` +
      `(${reparto(saldo.lineas)}) llega el ${cuando(saldo.llegada)}.`);
  }
  if (!motorAplicado) partes.push('Motor de desfases no aplicado en esta base: la pantalla solo lee y no registra decisiones.');
  return partes.filter(Boolean).join(' ');
}

function entradaHistorial(h, f) {
  const total = (x) => `${reparto(x.lineas)} (${x.cantidad} planchas)`;
  switch (h.clase) {
    case 'plan':
      return { id: `plan-${f.oc}`, rol: 'proveedor', tipo: 'confirmacion', datos: entrega(h),
        titulo: 'Entrega del plan',
        detalle: `${f.proveedor} tiene comprometidas ${total(h)} para el ${cuando(h.llegada)} (${f.oc}).` };
    case 'programa':
      return { id: `programa-rev${h.revision}`, rol: 'terreno', tipo: 'programa', datos: { inicio: iso(h.inicio) },
        titulo: `Programa rev ${h.revision}`, ok_caducado: h.ok_caducado || undefined,
        detalle: `${conPersona(h.persona, h.rol)} emite la rev ${h.revision}: ${f.actividad} parte el ${cuando(h.inicio)}` +
          `${h.inicio_antes ? ` (antes ${cuando(h.inicio_antes)})` : ''}. Motivo: ${h.motivo}.` };
    case 'recepcion':
      return { id: `guia-${h.folio}-${h.entrega_id}`, rol: 'bodega', tipo: 'recepcion',
        datos: { cantidad: h.aceptado, guia: String(h.folio) }, titulo: 'Recepción en bodega',
        detalle: `Guía ${h.folio}: ${h.persona} acepta ${h.aceptado} ${corto(h.sku)} de ${h.despachado}` +
          `${h.rechazado ? ` y rechaza ${h.rechazado} (${h.motivo})` : ''}. Solo lo aceptado entra al stock.` };
    default:
      break;
  }
  const persona = conPersona(h.persona, h.rol);
  const v = h.version_ref;
  const datos = entrega(h) || { transporte: h.transporte || h.tipo };
  const base = { id: h.id, rol: ROLES[h.rol] || h.rol, datos };
  switch (h.tipo) {
    case 'solicitud':
      return { ...base, tipo: 'solicitud', titulo: `Propuesta v${v} de Despacho`,
        detalle: `${persona} propone adelantar ${total(h)} al ${cuando(h.llegada)}. Falta el OK de bodega.` };
    case 'contraoferta':
      return { ...base, tipo: 'oferta', titulo: `Contraoferta v${v}`, ok_caducado: h.ok_caducado || undefined,
        detalle: `${persona} ofrece ${total(h)} para el ${cuando(h.llegada)}.` };
    case 'aprobacion':
      return { ...base, tipo: 'aprobacion', titulo: h.rol === 'compras' ? 'OK de compras' : 'OK de bodega',
        detalle: `${persona} aprueba la v${v}: ${total(h)} para el ${cuando(h.llegada)}. Falta que el proveedor confirme.` };
    case 'confirmacion':
      return { ...base, tipo: 'confirmacion', titulo: 'Proveedor confirma',
        detalle: `${persona} confirma la v${v}: ${total(h)} para el ${cuando(h.llegada)}. El stock no cambia hasta recibir la guía.` };
    case 'rechazo':
      return { ...base, tipo: h.rol === 'bodega' || h.rol === 'compras' ? 'correccion' : 'rechazo',
        titulo: h.rol === 'bodega' || h.rol === 'compras' ? 'Corrección solicitada' : 'Proveedor no puede',
        detalle: `${persona} rechaza la v${v}: «${h.texto}». El caso pasa a Compras.` };
    case 'aviso_transporte':
      return { ...base, tipo: 'aviso_transporte', titulo: 'Aviso de transporte',
        detalle: `${persona} informa el camión: ${String(h.transporte).replace('_', ' ')}.` };
    default:
      return { ...base, titulo: 'Actualización', detalle: `${persona}: ${h.tipo}.` };
  }
}

function historial(f) {
  const filas = [];
  if (f.plan) filas.push({ t: -Infinity, k: 0, h: { ...f.plan, clase: 'plan' } });
  for (const p of f.programa || []) filas.push({ t: Date.parse(p.emitida) || -Infinity, k: 1, h: { ...p, clase: 'programa' } });
  for (const e of f.eventos || []) filas.push({ t: Date.parse(e.momento), k: 2, h: { ...e, clase: 'evento' } });
  for (const r of f.recepciones || []) filas.push({ t: Date.parse(r.momento), k: 3, h: { ...r, clase: 'recepcion' } });
  filas.sort((a, b) => a.t - b.t || a.k - b.k);
  return filas.map(({ h }, i) => {
    const e = entradaHistorial(h, f);
    const salida = { id: e.id, caso: textoCaso({ oc: f.oc, id: f.caso_id }), revision: i + 1, rol: e.rol, tipo: e.tipo,
      datos: e.datos || {}, titulo: e.titulo, detalle: e.detalle };
    if (e.ok_caducado) salida.ok_caducado = true;
    return salida;
  });
}

// Fila de SQL_ESTADO_* → estado completo con la forma que valida demo/bodega.
export function armarEstado(f, { motor: motorAplicado }) {
  const s = situacion(f, motorAplicado);
  const tramo = elegirCompromiso(f.tramos);
  const compromiso = entrega(tramo);
  const oferta = entrega(s.vigente) || compromiso || entrega(f.plan);
  const ofertas = [oferta];
  for (const p of s.delCiclo) {
    const x = entrega(p);
    if (x && !ofertas.some((o) => igual(o, x))) ofertas.push(x);
  }
  const acciones = [];
  if (s.puedeAprobar && igual(oferta, entrega(s.vigente))) {
    acciones.push('aprobacion');
    if (ofertas.length > 1) acciones.push('correccion');
  }
  const caso = textoCaso({ oc: f.oc, id: f.caso_id });
  const m = s.m || {};
  return {
    simulado: true,
    caso,
    revision: f.revision,
    obra: `${f.obra} · ${f.comuna}`,
    frente: f.frente,
    proveedor: f.proveedor,
    material: `${f.descripcion.replace(/\s+para\s.*$/i, '')} (${(f.materiales || []).map((x) => corto(x.sku)).join(' + ')})`,
    orden: f.aceptadas + f.saldo,
    aceptadas: f.aceptadas,
    reservadas_otro_frente: f.reservadas_otro_frente,
    reservadas_este_frente: f.reservadas_este_frente,
    necesarias: f.necesarias,
    inicio: iso(f.inicio),
    oferta,
    compromiso,
    plazo_aviso_horas: null,
    contexto: {
      partida: f.partida,
      contratista: f.contratista,
      responsable: f.responsable,
      otro_frente: f.otro_frente,
      guia: f.contado_en ? `Conteo de bodega del ${cuando(f.contado_en)}` : 'Sin conteo de bodega',
      rechazadas: f.rechazadas,
      zona: f.zona_horaria,
      minutos_hasta_uso: f.minutos_hasta_uso,
      ofertas,
      unidad: 'planchas (ST + RH)',
      llegada_limite: momento(f.llegada_limite),
      primer_dia_sin_material: f.primer_dia_sin_material || null,
      materiales: (f.materiales || []).map((x) => ({
        sku: x.sku, requerido: x.requerido, reservado_propio: x.reservado_propio, libre: x.libre,
        libre_asignado: x.libre_asignado, a_tiempo: x.entradas_a_tiempo, faltante: x.faltante,
        primer_dia_sin_material: x.primer_dia_sin_material, fisico: x.fisico, reservado: x.reservado,
        comprometido: x.comprometido,
      })),
      propuesta: s.vigente ? {
        version: s.vigente.version, cantidad: s.vigente.cantidad, llegada: iso(s.vigente.llegada),
        lineas: s.vigente.lineas.map((l) => ({ sku: l.sku, cantidad: l.cantidad, llegada: iso(l.llegada) })),
      } : null,
      compromiso_lineas: tramo ? tramo.lineas.map((l) => ({ sku: l.sku, cantidad: l.cantidad, llegada: iso(l.llegada) })) : [],
      motor: motorAplicado ? {
        aplicado: true, fase: m.fase, estado: m.estado, propuesta_version: m.propuesta_version ?? null,
        aprobada: m.aprobada, confirmada: m.confirmada, viable: m.viable,
        ultimo_momento_cambio: momento(m.ultimo_momento_cambio) || null,
        desfases_vigentes: m.desfases_vigentes || [],
        bandeja: s.bandeja.map((b) => ({ accion: b.accion, contacto: conPersona(b.contacto_nombre, b.contacto_rol),
          vence: b.vence_texto, vencida: b.vencida, hechos: b.hechos })),
      } : { aplicado: false, propuesta_version: m.propuesta_version ?? null, aprobada: m.aprobada,
        confirmada: m.confirmada, viable: m.viable, ultimo_momento_cambio: momento(m.ultimo_momento_cambio) || null },
    },
    fase: s.fase,
    cobertura: { utiles: f.utiles, a_tiempo: f.a_tiempo, faltan: f.faltan, saldo: f.saldo },
    recepcion: null,
    siguiente: textoSiguiente(f, s, motorAplicado),
    acciones,
    historial: historial(f),
  };
}

// ------------------------------------------------------------------ eventos de la pantalla

const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;
export const esquemaEvento = z.object({
  id: z.string().regex(/^[A-Za-z0-9-]{8,64}$/),
  caso: z.string().max(40),
  revision: z.number().int().min(1).max(1_000_000),
  rol: z.literal('bodega'),
  tipo: z.enum(['aprobacion', 'correccion']),
  datos: z.object({
    cantidad: z.number().int().min(1).max(100_000),
    llegada: z.string().max(40).regex(ISO).refine((x) => Number.isFinite(Date.parse(x))),
  }).strict(),
}).strict();

export class Rechazo extends Error {
  constructor(estado, codigo, mensaje, extra = {}) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.extra = extra;
  }
}

// Decide qué llamada al motor corresponde, o lanza un Rechazo (409/400) sin escribir.
export function decidir(estado, ev) {
  if (ev.revision !== estado.revision) {
    throw new Rechazo(409, 'revision_vencida', `La revisión ${ev.revision} ya no es la vigente (${estado.revision}). Actualiza el caso.`,
      { revision: estado.revision });
  }
  if (!estado.acciones.includes(ev.tipo)) {
    throw new Rechazo(409, 'accion_no_disponible', 'Esa decisión no está disponible en esta etapa del caso. Actualiza el caso.');
  }
  const p = estado.contexto.propuesta;
  const version = estado.contexto.motor.propuesta_version;
  if (!p || !version) throw new Rechazo(409, 'sin_propuesta', 'No hay propuesta vigente que decidir.');
  const vigente = `${reparto(p.lineas)} para el ${cuando(p.llegada)}`;
  if (ev.tipo === 'aprobacion') {
    if (!igual(ev.datos, estado.oferta)) {
      throw new Rechazo(409, 'condiciones_cambiaron', 'Las condiciones de la propuesta cambiaron. Actualiza el caso.');
    }
    return { nombre: 'aprobacion', version,
      texto: `Aprobado desde la pantalla de bodega de Despacho: propuesta v${version}, ${vigente}.` };
  }
  const pedida = estado.contexto.ofertas.find((o) => igual(o, ev.datos));
  if (!pedida || igual(pedida, estado.oferta)) {
    throw new Rechazo(400, 'alternativa_invalida', 'Elige una de las otras alternativas del caso.');
  }
  return { nombre: 'correccion', version,
    texto: `Bodega no aprueba la v${version} (${vigente}) desde la pantalla de Despacho y pide ${pedida.cantidad} planchas ` +
      `para el ${cuando(pedida.llegada)}. Compras debe renegociar con el proveedor.` };
}

export const CONFLICTOS_MOTOR = new Set(['version_superada', 'propuesta_obsoleta', 'caso_cerrado', 'caso_sin_desfase',
  'sin_propuesta', 'propuesta_rechazada', 'propuesta_vigente', 'sin_aprobacion_vigente', 'momento_invalido']);
