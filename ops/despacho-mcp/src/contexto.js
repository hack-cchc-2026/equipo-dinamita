// Contexto de una llamada saliente de Dani. Lee de la base, en una transacción
// de solo lectura, lo que la Dani de voz tiene que saber antes de marcar: la
// acción pendiente de esa persona en el caso, quién es y lo último que quedó
// registrado en el caso por cualquier canal. Devuelve un objeto plano de textos
// cortos pensado como dynamic variables de ElevenLabs. Ningún número se calcula
// aquí: todos salen de cad_bandeja, cad_caso_motor y cad_evento.
import { cargarConexion } from './config.js';
import { crearPool, leerSoloLectura } from './db.js';
import { ZONA } from './formato.js';
import { pathToFileURL } from 'node:url';

export class ErrorContexto extends Error {}

// Largo máximo de cada variable. El prompt de voz las lee completas en cada turno.
export const LARGOS = {
  corto: 80,
  descripcion: 160,
  accion_texto: 220,
  cifras: 360,
  hechos: 420,
  historial: 600,
};
const EVENTOS = 3;

const CASO = /^[A-Z]{3,5}-[A-Z0-9-]{1,12}$/;
const PERSONA = /^[A-Z]{3}-\d{2}$/;

export const SQL_BANDEJA = `
select b.accion_id, b.caso, b.caso_tipo, b.oc, b.descripcion, b.desfase, b.accion,
       b.contacto_id, b.contacto_nombre, b.contacto_rol, b.contacto_canal,
       b.copia_id, b.copia_nombre, b.copia_rol, b.aprobador_id, b.aprobador_nombre, b.aprobador_rol,
       b.aprobada, b.propuesta_version, b.recargo_clp, b.vence, b.vencida, b.cifras, b.hechos, b.ahora
from nexo.cad_bandeja b
where b.caso = $1
order by b.vence nulls last, b.accion_id`;

export const SQL_PERSONA = `
select p.id, p.nombre, p.cargo, p.rol, e.razon_social as empresa,
       (select o.nombre from nexo.cad_obra o order by o.id limit 1) as obra
from nexo.cad_persona p
left join nexo.cad_empresa e on e.rut = p.empresa_rut
where p.id = $1`;

export const SQL_MOTOR = `
select m.fase, m.confirmada from nexo.cad_caso_motor m where m.caso = $1`;

// Lo último registrado en el caso. cad_evento guarda solo lo aceptado por el
// motor (los intentos rechazados quedan en cad_registro, sin persona ni canal).
export const SQL_EVENTOS = `
select e.id, e.tipo, e.version, r.version as version_ref, e.momento, e.canal, e.transporte, e.texto,
       e.persona_id, p.nombre, p.rol
from nexo.cad_evento e
join nexo.cad_persona p on p.id = e.persona_id
left join nexo.cad_evento r on r.id = e.ref
where e.caso = $1 and e.tipo <> 'reloj'
order by e.momento desc, e.id desc
limit ${EVENTOS}`;

// ---------------------------------------------------------------- texto hablado
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_EN = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const MESES = 'ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic';

const hora = (hh, mm) => `${Number(hh)}:${mm}`;

// timestamptz → «jueves 16 a las 12:00» en hora de Santiago.
export function momentoHablado(valor) {
  if (valor === null || valor === undefined) return '';
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '';
  const p = {};
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA, weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  for (const { type, value } of fmt.formatToParts(fecha)) p[type] = value;
  return `${DIAS[DIAS_EN[p.weekday]]} ${Number(p.day)} a las ${hora(p.hour, p.minute)}`;
}

// Hora local de las cifras («2027-12-17 08:30», ya en hora de Santiago) → «viernes 17 a las 8:30».
export function localHablado(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(texto ?? ''));
  if (!m) return '';
  const dia = DIAS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)).getUTCDay()];
  return m[4] ? `${dia} ${+m[3]} a las ${hora(m[4], m[5])}` : `${dia} ${+m[3]}`;
}

// Los textos del motor dicen «jueves 16-dic 12:00» y «v1». Se pasan a habla.
export function hablar(texto) {
  return String(texto ?? '')
    .replace(new RegExp(`\\b(\\p{L}+) (\\d{1,2})-(?:${MESES}) (\\d{2}):(\\d{2})`, 'gu'), (_, d, n, hh, mm) => `${d} ${n} a las ${hora(hh, mm)}`)
    .replace(new RegExp(`\\b(\\p{L}+) (\\d{1,2})-(?:${MESES})\\b`, 'gu'), '$1 $2')
    .replace(/\bv(\d+)\b/g, 'versión $1')
    .replace(/\brev (\d+)\b/g, 'revisión $1');
}

// Un texto de la base no puede abrir otra variable ni romper el prompt: una línea,
// sin llaves ni caracteres de control, y acotado en una frontera de palabra.
export function acotar(texto, largo) {
  const limpio = String(texto ?? '')
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (limpio.length <= largo) return limpio;
  const corte = limpio.slice(0, largo - 1);
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > largo * 0.6 ? corte.slice(0, espacio) : corte).replace(/[\s,;.:]+$/, '')}…`;
}

const plural = (u) => (!u ? '' : /[aeiou]$/i.test(u) ? `${u}s` : `${u}es`);
const unir = (items) => {
  const l = items.filter(Boolean);
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
};
const pesos = (n) => `$${new Intl.NumberFormat('es-CL').format(Number(n))}`;
const siNo = (b) => (b ? 'sí' : 'no');
const TRANSPORTE = { programado: 'programado', en_planta: 'en planta', en_ruta: 'en ruta', entregado: 'entregado' };
const CANAL = { whatsapp: 'por WhatsApp', telefono: 'por teléfono', correo: 'por correo', sistema: 'en el sistema' };

// cifras (jsonb del motor) → una o dos frases con los mismos números.
export function cifrasHabladas(accion, tipo, c = {}) {
  const lineas = Array.isArray(c.lineas) ? c.lineas : [];
  if (accion === 'recibir') {
    return unir(lineas.map((l) => `${l.cantidad} ${l.sku} el ${localHablado(l.llegada)}`)) + (c.total != null ? `. Total ${c.total}.` : '.');
  }
  if (accion === 'reponer') {
    return unir(lineas.map((l) => `${l.por_reponer} ${l.sku} de la guía ${l.folio}${l.motivo ? `, ${l.motivo}` : ''}`)) + '.';
  }
  if (tipo === 'identidad') {
    const canje = Array.isArray(c.canje) ? c.canje : [];
    const partes = [
      canje.length ? `Canje: ${unir(canje.map((x) => `quitar ${x.quitar} y poner ${x.poner}`))}` : '',
      c.en_carga != null ? `En carga ${c.en_carga} de ${c.acordadas} piezas acordadas` : '',
      c.saldo_sin_fecha ? `${c.saldo_sin_fecha} sin fecha` : '',
      c.corte ? `Corte ${localHablado(c.corte)}` : '',
      c.transporte ? `Camión ${TRANSPORTE[c.transporte] ?? c.transporte}` : '',
      c.hora_uso ? `Montaje ${localHablado(c.hora_uso)}` : '',
      c.motivo ? `Motivo: ${c.motivo}` : '',
    ];
    return partes.filter(Boolean).join('. ') + '.';
  }
  // Si todas las líneas llegan a la misma hora, la hora se dice una vez al final.
  const llegadas = new Set(lineas.map((l) => l.llegada ?? ''));
  const unaLlegada = llegadas.size === 1 && lineas[0]?.llegada ? lineas[0].llegada : null;
  const pedido =
    unir(
      lineas.map((l) => {
        const llegada = !unaLlegada && l.llegada ? ` para el ${localHablado(l.llegada)}` : '';
        const falta = l.faltante != null && l.faltante !== l.cantidad ? ` (faltan ${l.faltante})` : '';
        return `${l.cantidad} ${plural(l.unidad)} ${l.sku}${llegada}${falta}`;
      }),
    ) + (unaLlegada && lineas.length ? ` para el ${localHablado(unaLlegada)}` : '');
  const partes = [
    pedido ? `Pedido: ${pedido}` : '',
    c.actividad && c.hora_uso ? `${c.actividad} parte el ${localHablado(c.hora_uso)}` : '',
    c.ultimo_momento_cambio ? `Cambios hasta el ${localHablado(c.ultimo_momento_cambio)}` : '',
    c.motivo ? `Motivo: ${c.motivo}` : '',
  ];
  return partes.filter(Boolean).join('. ') + '.';
}

function accionHablada(f, aprobador) {
  const v = f.propuesta_version;
  const recargo = f.recargo_clp > 0 ? `con recargo de ${pesos(f.recargo_clp)}` : 'sin recargo';
  switch (f.accion) {
    case 'proponer':
      return 'Plantearle el cambio que indican los hechos y pedirle su OK para pedirlo. Todavía no hay propuesta registrada.';
    case 'aprobar':
      return `Pedirle que apruebe la propuesta versión ${v}, ${recargo}. Todavía no está aprobada.`;
    case 'pedir_confirmacion':
      return `Pedirle que confirme la propuesta versión ${v}, que ya aprobó ${aprobador}. Todavía no está confirmada.`;
    case 'recibir':
      return 'Preguntarle si llegó el material y con qué guía. Solo cuenta como recibido lo que bodega verifica contra la guía.';
    case 'reponer':
      return 'Pedirle que reponga las unidades rechazadas en la guía y preguntarle cuándo.';
    case 'escalar':
      return 'Contarle que el cambio ya no alcanza por la vía normal y pedirle que decida qué hacer.';
    default:
      return `Acción ${f.accion}.`;
  }
}

function eventoHablado(e) {
  const quien = e.rol === 'agente' ? 'Dani' : `${e.nombre} (${e.rol})`;
  const v = e.version ?? e.version_ref;
  const que = {
    solicitud: `propuso la versión ${v}`,
    contraoferta: `ofreció la versión ${v}`,
    aprobacion: `aprobó la versión ${v}`,
    confirmacion: `confirmó la versión ${v}`,
    rechazo: `rechazó la versión ${v}`,
    aviso_transporte: `avisó que el camión está ${TRANSPORTE[e.transporte] ?? e.transporte}`,
  }[e.tipo] ?? e.tipo;
  const dicho = acotar(e.texto, 90);
  return `El ${momentoHablado(e.momento)}, ${quien} ${CANAL[e.canal] ?? e.canal} ${que}${dicho ? `: «${dicho}»` : ''}.`;
}

// Arma las variables a partir de las filas. Función pura: la usan las pruebas.
export function armarVariables({ caso, persona, bandeja, personaFila, motor, eventos }) {
  if (!personaFila) throw new ErrorContexto(`La persona ${persona} no existe en la base.`);
  if (!bandeja.length) throw new ErrorContexto(`El caso ${caso} no tiene acciones pendientes en la bandeja. No hay nada que pedir por teléfono.`);
  const propias = bandeja.filter((f) => f.contacto_id === persona);
  if (!propias.length) {
    const otros = unir([...new Set(bandeja.map((f) => `${f.contacto_nombre} (${f.contacto_id}, ${f.contacto_rol}): ${f.accion}`))]);
    throw new ErrorContexto(`En la bandeja, ${caso} no tiene acciones para ${persona}. Le toca a ${otros}.`);
  }
  const f = propias[0];
  const aprobador = f.aprobador_nombre ? `${f.aprobador_nombre} (${f.aprobador_rol})` : 'nadie';
  const confirmada = Boolean(motor?.confirmada);
  let propuesta = 'Todavía no hay propuesta registrada.';
  if (f.propuesta_version) {
    const estado = confirmada ? 'aprobada y confirmada' : f.aprobada ? `aprobada por ${aprobador}, sin confirmar` : 'sin aprobar';
    propuesta = `Versión ${f.propuesta_version}, ${f.recargo_clp > 0 ? `con recargo de ${pesos(f.recargo_clp)}` : 'sin recargo'}, ${estado}.`;
  }
  const historial = eventos.length
    ? eventos.slice(0, EVENTOS).reverse().map(eventoHablado).join(' ')
    : 'Todavía no hay nada registrado en este caso.';
  const variables = {
    caso: f.caso,
    caso_tipo: f.caso_tipo,
    oc: f.oc,
    obra: personaFila.obra,
    descripcion: f.descripcion,
    persona_id: personaFila.id,
    persona_nombre: personaFila.nombre,
    persona_cargo: personaFila.cargo,
    persona_rol: personaFila.rol,
    persona_empresa: personaFila.empresa ?? 'Despacho',
    accion: f.accion,
    accion_texto: accionHablada(f, aprobador),
    hechos: hablar(f.hechos),
    cifras: cifrasHabladas(f.accion, f.caso_tipo, f.cifras ?? {}),
    propuesta,
    aprobada: siNo(f.aprobada),
    confirmada: siNo(confirmada),
    aprobador,
    vence: f.vence ? `el ${momentoHablado(f.vence)}` : 'sin plazo',
    vencida: siNo(f.vencida),
    ahora: `el ${momentoHablado(f.ahora)}`,
    historial,
  };
  const largo = (k) => LARGOS[k] ?? LARGOS.corto;
  return Object.fromEntries(Object.entries(variables).map(([k, val]) => [k, acotar(val ?? '', largo(k))]));
}

// contextoLlamada({ caso, persona }, { pool }) → variables. Sin pool abre uno con
// cargarConexion(), usa una sola conexión y la cierra al terminar.
export async function contextoLlamada({ caso, persona } = {}, { pool, entorno = process.env } = {}) {
  const c = String(caso ?? '').trim().toUpperCase();
  const p = String(persona ?? '').trim().toUpperCase();
  if (!CASO.test(c)) throw new ErrorContexto('Caso inválido. Ejemplo: CANT-P4 o IDEN-1847.');
  if (!PERSONA.test(p)) throw new ErrorContexto('Persona inválida. Ejemplo: BOD-01.');
  const propio = !pool;
  const usar = pool ?? crearPool(cargarConexion(entorno));
  try {
    const filas = await leerSoloLectura(usar, async (leer) => ({
      bandeja: await leer(SQL_BANDEJA, [c]),
      personaFila: (await leer(SQL_PERSONA, [p]))[0],
      motor: (await leer(SQL_MOTOR, [c]))[0],
      eventos: await leer(SQL_EVENTOS, [c]),
    }));
    return armarVariables({ caso: c, persona: p, ...filas });
  } finally {
    if (propio) await usar.end();
  }
}

// node src/contexto.js CANT-P4 BOD-01 → imprime las variables (solo lectura).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [caso, persona] = process.argv.slice(2);
  contextoLlamada({ caso, persona })
    .then((v) => console.log(JSON.stringify(v, null, 2)))
    .catch((e) => {
      console.error(e instanceof ErrorContexto ? e.message : `No pude leer el contexto (${e.code ?? e.name}).`);
      process.exit(1);
    });
}
