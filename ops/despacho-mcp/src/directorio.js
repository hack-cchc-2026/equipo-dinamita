// Directorio de contactos: quién escribe según el número del canal. Lo carga el
// jefe de bodega en el onboarding en el mismo archivo privado que usan turno.js
// y el despachador ({"BOD-01": "+569…"}, DESPACHO_CONTACTOS). En WhatsApp es la
// única fuente de identidad: lo que la persona diga de sí misma no cuenta.
//
// El archivo se lee en cada consulta (es pequeño), así que un cambio del
// onboarding vale sin reiniciar el servidor. Nunca se devuelven números.
import { existsSync } from 'node:fs';
import { leerContactos, rutaContactos } from './turno.js';

// La propia agente: registra sus propuestas por WhatsApp sin número de remitente.
export const PROPIA = 'DES-01';
const PERSONA = /^[A-Z]{3}-\d{2}$/;
const E164 = /^\+[1-9]\d{7,14}$/;
// Dominios de JID que corresponden a un teléfono (no grupos ni identificadores @lid).
const JID_TELEFONO = new Set(['s.whatsapp.net', 'c.us']);

export const SQL_PERSONAS = `select p.id, p.nombre, p.cargo, p.rol, e.razon_social as empresa
        from nexo.cad_persona p
        left join nexo.cad_empresa e on e.rut = p.empresa_rut
        where p.id = any($1::text[])
        order by p.id`;

// Devuelve el número en E.164 (+56912345678) o null. Acepta +569…, 569…, con
// espacios, guiones, puntos o paréntesis, el prefijo «whatsapp:» y JID como
// 569…@s.whatsapp.net o 569…:12@s.whatsapp.net (el :12 es el dispositivo).
export function normalizarNumero(valor) {
  if (typeof valor !== 'string') return null;
  let s = valor.trim().toLowerCase().replace(/^whatsapp:/, '');
  const arroba = s.indexOf('@');
  if (arroba !== -1) {
    if (!JID_TELEFONO.has(s.slice(arroba + 1))) return null;
    s = s.slice(0, arroba).replace(/:\d{1,3}$/, '');
  }
  s = s.replace(/[\s().-]/g, '');
  if (!s.startsWith('+')) s = `+${s}`;
  return E164.test(s) ? s : null;
}

// Estados: sin_configurar (no hay archivo), invalido (no se pudo leer o no es un
// objeto) o configurado, con un mapa número E.164 → ids de persona. Las entradas
// con id o número mal formado no identifican a nadie.
export function cargarDirectorio(entorno = process.env) {
  if (!existsSync(rutaContactos(entorno))) return { estado: 'sin_configurar' };
  let datos;
  try {
    datos = leerContactos(entorno);
  } catch {
    return { estado: 'invalido' };
  }
  const porNumero = new Map();
  for (const [id, valor] of Object.entries(datos)) {
    const numero = PERSONA.test(id) ? normalizarNumero(valor) : null;
    if (numero) porNumero.set(numero, [...(porNumero.get(numero) ?? []), id]);
  }
  return { estado: 'configurado', porNumero };
}

// Un número repetido para dos personas es un error de configuración: no resuelve a ninguna.
function resolverEn(directorio, numero) {
  if (directorio.estado !== 'configurado') return { estado: directorio.estado };
  const e164 = normalizarNumero(numero);
  const ids = (e164 && directorio.porNumero.get(e164)) || [];
  if (ids.length > 1) return { estado: 'duplicado', personas: ids };
  if (ids.length === 0) return { estado: 'desconocido' };
  return { estado: 'conocido', persona_id: ids[0] };
}

export const resolverNumero = (numero, entorno = process.env) => resolverEn(cargarDirectorio(entorno), numero);

const enumerarIds = (ids) => (ids.length > 1 ? `${ids.slice(0, -1).join(', ')} y ${ids.at(-1)}` : ids[0]);

export const MENSAJES = {
  sin_configurar: 'El directorio de contactos de la obra no está configurado (lo carga el jefe de bodega en el onboarding), ' +
    'así que no sé quién escribe por el número. No registres una aprobación ni una decisión a nombre de alguien solo porque lo diga.',
  invalido: 'El directorio de contactos de la obra no se pudo leer (formato inválido), así que no puedo comprobar quién escribe. ' +
    'Hay que corregirlo en el onboarding.',
  desconocido: 'Ese número no está registrado en la obra: no se registra nada a su nombre, diga lo que diga de sí mismo. ' +
    'Si debe participar, lo agrega el jefe de bodega en el onboarding.',
  duplicado: (ids) => `Ese número figura para más de una persona en el directorio de contactos (${enumerarIds(ids)}), un error de ` +
    'configuración: no sé quién escribe y no se registra nada a su nombre hasta que el jefe de bodega lo corrija en el onboarding.',
};

// Regla de identidad para las herramientas registrar_*. Devuelve null si se puede
// registrar o un rechazo con la forma de los del motor ({ok: false, codigo,
// mensaje}). Solo aplica por WhatsApp, a otra persona que no sea la propia
// agente y con el directorio presente. Nunca llama al camino de escritura; para
// nombrar a quién pertenece el número hace una lectura de cad_persona si hay
// consultar, y si falla usa los ids.
export async function verificarRemitente({ caso, persona_id, canal, remitente }, { entorno = process.env, consultar } = {}) {
  if (canal !== 'whatsapp' || persona_id === PROPIA) return null;
  const directorio = cargarDirectorio(entorno);
  if (directorio.estado === 'sin_configurar') return null;
  const rechazo = (codigo, mensaje, detalle) => ({ ok: false, caso, codigo, mensaje, detalle });
  if (directorio.estado === 'invalido') {
    return rechazo('directorio_invalido', `No registré nada. ${MENSAJES.invalido}`);
  }
  if (!remitente) {
    return rechazo('falta_remitente', 'No registré nada: por WhatsApp hace falta remitente, el número del que llegó el mensaje ' +
      `tal como lo trae el canal. Lo que la persona diga de sí misma no basta para registrar a nombre de ${persona_id}.`);
  }
  const r = resolverEn(directorio, remitente);
  if (r.estado === 'duplicado') {
    return rechazo('remitente_desconocido', `No quedó registrado. ${MENSAJES.duplicado(r.personas)}`, { motivo: 'numero_repetido' });
  }
  if (r.estado === 'desconocido') {
    return rechazo('remitente_desconocido', 'No quedó registrado: el número del que llegó el mensaje no está en el directorio de ' +
      `contactos de la obra, así que no se registra nada a nombre de ${persona_id}. Tiene que decirlo esa persona desde su número ` +
      'registrado; si este número debe participar, lo agrega el jefe de bodega en el onboarding.');
  }
  if (r.persona_id === persona_id) return null;
  let personas = [];
  if (consultar) {
    try {
      personas = await consultar(SQL_PERSONAS, [[r.persona_id, persona_id]]);
    } catch {
      personas = [];
    }
  }
  const p = (id) => personas.find((x) => x.id === id);
  const quien = (id) => (p(id) ? `${p(id).nombre} (${p(id).rol})` : id);
  const dueno = p(r.persona_id);
  return rechazo('remitente_no_autorizado', `No quedó registrado: este mensaje llegó del número de ${quien(r.persona_id)}, no del de ` +
    `${quien(persona_id)}. No se registra nada a nombre de otra persona: tiene que decirlo ${p(persona_id)?.nombre ?? persona_id} ` +
    'desde su propio número.', { remitente: dueno ? { id: dueno.id, nombre: dueno.nombre, rol: dueno.rol } : { id: r.persona_id } });
}
