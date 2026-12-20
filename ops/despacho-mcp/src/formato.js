// Formato para leer en voz alta o pegar en WhatsApp: horas de Santiago como
// texto («jue 16-dic 12:00») junto al ISO, números con punto de miles.
export const ZONA = 'America/Santiago';
const DIAS = { Mon: 'lun', Tue: 'mar', Wed: 'mié', Thu: 'jue', Fri: 'vie', Sat: 'sáb', Sun: 'dom' };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const partesFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA,
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function partes(fecha) {
  const p = {};
  for (const { type, value } of partesFmt.formatToParts(fecha)) p[type] = value;
  return p;
}

function desfase(fecha, p) {
  const comoUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const min = Math.round((comoUtc - Math.floor(fecha.getTime() / 1000) * 1000) / 60000);
  const signo = min < 0 ? '-' : '+';
  const abs = Math.abs(min);
  return `${signo}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

// Fecha y hora (timestamptz) → { texto, iso } en hora de Santiago.
export function momento(valor) {
  if (valor === null || valor === undefined) return undefined;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) return undefined;
  const p = partes(fecha);
  return {
    texto: `${DIAS[p.weekday]} ${+p.day}-${MESES[+p.month - 1]} ${p.hour}:${p.minute}`,
    iso: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${desfase(fecha, p)}`,
  };
}

// Fecha sin hora (date, llega como 'AAAA-MM-DD') → { texto, iso }.
export function dia(valor) {
  if (valor === null || valor === undefined) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(valor));
  if (!m) return undefined;
  const fecha = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  const nombre = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(fecha);
  return { texto: `${DIAS[nombre]} ${+m[3]}-${MESES[+m[2] - 1]}`, iso: `${m[1]}-${m[2]}-${m[3]}` };
}

export function numero(n) {
  if (n === null || n === undefined) return '';
  return new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 }).format(Number(n));
}

export function pesos(n) {
  return `$${numero(n)}`;
}

// Duración en minutos → «6 h 30 min», «45 min».
export function duracion(minutos) {
  const total = Math.abs(Math.round(Number(minutos)));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  return `${m} min`;
}

// Quita null, undefined y textos vacíos para no meter ruido en la respuesta.
export function compactar(valor) {
  if (Array.isArray(valor)) return valor.map(compactar);
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) {
    const salida = {};
    for (const [k, v] of Object.entries(valor)) {
      if (v === null || v === undefined || v === '') continue;
      salida[k] = compactar(v);
    }
    return salida;
  }
  return valor;
}

// Une una lista en español: «a, b y c».
export function enumerar(items) {
  const lista = items.filter(Boolean);
  if (lista.length <= 1) return lista.join('');
  return `${lista.slice(0, -1).join(', ')} y ${lista.at(-1)}`;
}
