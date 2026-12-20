// Herramientas de escritura para Dani: envoltorios 1:1 de las funciones
// nexo.cad_registrar_* de supabase/cadena/CONTRATO.md. Solo se registran con
// DESPACHO_ESCRITURA=1. Cada una ejecuta una llamada fija con parámetros
// enlazados; el motor valida facultad, versión, vigencia e idempotencia y
// responde jsonb con ok, codigo, mensaje y siguiente. No se exponen recepción,
// reloj, programa ni reinicio. Por WhatsApp, antes de llamar al motor, mcp.js
// exige que remitente (el número del canal) sea de esa persona en el directorio
// de contactos (directorio.js); remitente nunca se envía a la base.
import { z } from 'zod';

const AVISO =
  'Escribe en la simulación (datos ficticios). Pasa el texto que dijo o escuchó la persona, nunca cifras propias: ' +
  'el motor calcula los números. Usa como clave el id del mensaje o de la llamada; repetir la clave no duplica nada. ' +
  'Revisa ok y codigo en la respuesta: un rechazo (ok=false) es una respuesta normal, no la reintentes igual.';

const v = {
  caso: z.string().trim().regex(/^(CANT|IDEN)-[A-Z0-9-]{1,12}$/, 'Formato de caso: CANT-P4 o IDEN-1847'),
  version: z.number().int().min(1).max(99),
  persona: z.string().trim().regex(/^[A-Z]{3}-\d{2}$/, 'Id de persona: BOD-01, PRV-01, DES-01…'),
  canal: z.enum(['whatsapp', 'telefono', 'correo', 'sistema']),
  texto: z.string().trim().min(1).max(2000),
  remitente: z.string().trim().min(3).max(80),
  clave: z.string().trim().min(1).max(120).regex(/^[A-Za-z0-9._:#-]+$/, 'Clave: letras, números y . _ : # -'),
  hora: z.string().regex(/^\d{4}-\d\d-\d\d \d\d:\d\d$/, 'Hora AAAA-MM-DD HH:MM en hora de Santiago'),
};
const comunes = {
  persona_id: v.persona.describe('Quién lo dijo o decidió: id de nexo.cad_persona'),
  canal: v.canal.describe('Por dónde llegó: whatsapp, telefono, correo o sistema'),
  remitente: v.remitente.optional().describe('Número del canal del que llegó el mensaje, tal como lo trae el mensaje; no lo que ' +
    'la persona diga. Obligatorio por WhatsApp para registrar a nombre de una persona'),
  texto: v.texto.describe('Texto del mensaje o resumen fiel de lo dicho en la llamada'),
  clave: v.clave.describe('Clave de idempotencia: id del mensaje o llamada-<id>-<turno>'),
};
const caso = v.caso.describe('Caso, por ejemplo CANT-P4 o IDEN-1847');
const version = v.version.describe('Versión de la propuesta (propuesta_version de la bandeja)');
const base = (a) => [a.caso, a.persona_id, a.canal, a.texto, a.clave];

export const ESCRITURAS = [
  {
    nombre: 'registrar_solicitud',
    titulo: 'Registrar la propuesta de Dani',
    descripcion: 'Registra la propuesta de Despacho para un caso con acción «proponer» en la bandeja. No recibe cifras: ' +
      'el motor copia las de la bandeja y crea la versión siguiente. ' + AVISO,
    entrada: { caso, ...comunes },
    sql: 'select nexo.cad_registrar_solicitud(p_caso => $1, p_persona_id => $2, p_canal => $3, p_texto => $4, p_clave => $5) as r',
    parametros: base,
  },
  {
    nombre: 'registrar_aprobacion',
    titulo: 'Registrar una aprobación',
    descripcion: 'Registra que bodega (sin recargo) o compras (con recargo, hasta su tope) aprobó una versión concreta de la propuesta. ' +
      'Úsala solo cuando esa persona lo dijo explícitamente. ' + AVISO,
    entrada: { caso, version, ...comunes },
    sql: 'select nexo.cad_registrar_aprobacion(p_caso => $1, p_version => $2, p_persona_id => $3, p_canal => $4, p_texto => $5, p_clave => $6) as r',
    parametros: (a) => [a.caso, a.version, a.persona_id, a.canal, a.texto, a.clave],
  },
  {
    nombre: 'registrar_contraoferta',
    titulo: 'Registrar una contraoferta del proveedor',
    descripcion: 'Registra lo que ofrece el proveedor de la OC. Crea la versión siguiente y caduca la aprobación anterior. ' +
      'En un caso de cantidad las líneas son obligatorias y vienen de lo que dijo el proveedor. En identidad van vacías: la oferta ' +
      'queda solo en el texto y las cifras de la versión nueva repiten el canje anterior. No la uses para un atraso del camión. ' + AVISO,
    entrada: {
      caso, ...comunes,
      lineas: z.array(z.object({
        sku: z.string().regex(/^[A-Z]{2,4}-[A-Z0-9]{2,8}$/).optional()
          .describe('Código del material, por ejemplo YC-ST15. En planchas va este y no entrega_id'),
        entrega_id: z.string().regex(/^E-[A-Z0-9-]{2,20}$/).optional()
          .describe('Solo sin sku: id de la entrega (E-…)'),
        cantidad: z.number().int().min(1).max(100000).describe('Cantidad que dijo el proveedor'),
        llegada: v.hora.describe('Llegada ofrecida, AAAA-MM-DD HH:MM en hora de Santiago'),
      }).strict().refine((l) => Boolean(l.sku) !== Boolean(l.entrega_id),
        'Cada línea lleva sku o entrega_id, uno solo: en planchas pasa solo sku'))
        .min(1).max(10).optional().describe('Lo que ofrece el proveedor, una línea por material: [{sku, cantidad, llegada}]. ' +
          'Cada línea lleva sku o entrega_id, nunca los dos, aunque la bandeja traiga ambos. Un mismo material no se repite: ' +
          'la línea es lo que llega en la fecha que cambia, no el resto que llega después'),
      recargo_clp: z.number().int().min(0).max(100000000).optional().describe('Recargo informado por el proveedor, en pesos'),
    },
    sql: 'select nexo.cad_registrar_contraoferta(p_caso => $1, p_persona_id => $2, p_canal => $3, p_texto => $4, p_clave => $5, ' +
      'p_lineas => $6::jsonb, p_recargo_clp => $7) as r',
    parametros: (a) => [...base(a), a.lineas ? JSON.stringify(a.lineas) : null, a.recargo_clp ?? 0],
  },
  {
    nombre: 'registrar_confirmacion',
    titulo: 'Registrar la confirmación del proveedor',
    descripcion: 'Registra que el proveedor de la OC confirmó la versión vigente, que debe estar aprobada. En identidad la carga ' +
      'corregida es obligatoria (["A1 Rev. B", …]). Confirmar no suma stock. ' + AVISO,
    entrada: {
      caso, version, ...comunes,
      carga: z.array(z.union([
        z.string().regex(/^[A-Z]\d{1,2} Rev\. [A-Z]$/),
        z.object({ pieza: z.string().regex(/^[A-Z]\d{1,2}$/), revision: z.string().regex(/^[A-Z]$/) }).strict(),
      ])).min(1).max(200).optional().describe('Solo identidad: lista de la carga corregida'),
    },
    sql: 'select nexo.cad_registrar_confirmacion(p_caso => $1, p_version => $2, p_persona_id => $3, p_canal => $4, p_texto => $5, ' +
      'p_clave => $6, p_carga => $7::jsonb) as r',
    parametros: (a) => [a.caso, a.version, a.persona_id, a.canal, a.texto, a.clave, a.carga ? JSON.stringify(a.carga) : null],
  },
  {
    nombre: 'registrar_rechazo',
    titulo: 'Registrar un rechazo',
    descripcion: 'Registra que el proveedor no puede («no puedo») o que quien debía aprobar no aprueba («no lo pidas»). ' +
      'El caso pasa a escalar. ' + AVISO,
    entrada: { caso, version, ...comunes },
    sql: 'select nexo.cad_registrar_rechazo(p_caso => $1, p_version => $2, p_persona_id => $3, p_canal => $4, p_texto => $5, p_clave => $6) as r',
    parametros: (a) => [a.caso, a.version, a.persona_id, a.canal, a.texto, a.clave],
  },
  {
    nombre: 'registrar_aviso_transporte',
    titulo: 'Registrar un aviso de transporte',
    descripcion: 'Registra lo que informa el proveedor o la planta sobre el camión: en_planta, en_ruta o entregado. ' +
      'Con en_ruta el cambio de carga deja de ser viable. Un atraso en ruta es en_ruta: la hora queda solo en el texto y no cambia ' +
      'la llegada comprometida. Repetir el estado vigente devuelve repetido=true y no anota un evento nuevo. ' + AVISO,
    entrada: { caso, transporte: z.enum(['en_planta', 'en_ruta', 'entregado']).describe('Estado del camión'), ...comunes },
    sql: 'select nexo.cad_registrar_aviso_transporte(p_caso => $1, p_transporte => $2, p_persona_id => $3, p_canal => $4, ' +
      'p_texto => $5, p_clave => $6) as r',
    parametros: (a) => [a.caso, a.transporte, a.persona_id, a.canal, a.texto, a.clave],
  },
].map((h) => ({ modo: 'escritura', ...h }));

export const escrituraHabilitada = (entorno = process.env) => entorno.DESPACHO_ESCRITURA === '1';
