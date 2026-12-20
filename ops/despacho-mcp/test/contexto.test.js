import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LARGOS, ErrorContexto, SQL_BANDEJA, SQL_EVENTOS, SQL_MOTOR, SQL_PERSONA,
  acotar, contextoLlamada, hablar, localHablado, momentoHablado,
} from '../src/contexto.js';

// Filas con la forma de cad_bandeja (CONTRATO.md) para CANT-P4 en la fase «aprobar».
const BANDEJA_CANT = [{
  accion_id: 'CANT-P4:aprobar:v1', caso: 'CANT-P4', caso_tipo: 'cantidad', oc: 'OC-1795',
  descripcion: 'Planchas de yeso-cartón para la tabiquería del piso 4', desfase: 'faltante_cantidad', accion: 'aprobar',
  contacto_id: 'BOD-01', contacto_nombre: 'Luis Vera', contacto_rol: 'bodega', contacto_canal: 'whatsapp',
  copia_id: null, copia_nombre: null, copia_rol: null,
  aprobador_id: 'BOD-01', aprobador_nombre: 'Luis Vera', aprobador_rol: 'bodega',
  aprobada: false, propuesta_version: 1, recargo_clp: 0,
  vence: new Date('2027-12-16T15:00:00Z'), vencida: false,
  cifras: {
    actividad: 'Tabiquería y shafts piso 4', hora_uso: '2027-12-20 08:00', ultimo_momento_cambio: '2027-12-16 12:00',
    lineas: [
      { sku: 'YC-ST15', unidad: 'plancha', faltante: 244, cantidad: 244, llegada: '2027-12-17 08:30' },
      { sku: 'YC-RH15', unidad: 'plancha', faltante: 92, cantidad: 92, llegada: '2027-12-17 08:30' },
    ],
  },
  hechos: 'La propuesta v1 pide 244 planchas ST y 92 RH para el viernes 17-dic 08:30 (faltan 244 planchas ST y 92 RH). La aprueba Luis Vera (bodega), sin recargo. Plazo: jueves 16-dic 12:00.',
  ahora: new Date('2027-12-15T12:00:00Z'),
}];
const PERSONA_BOD = { id: 'BOD-01', nombre: 'Luis Vera', cargo: 'Jefe de bodega', rol: 'bodega',
  empresa: 'Constructora Cordillera Ltda. (ficticia)', obra: 'Edificio Mirador Los Aromos' };
const EVENTOS_CANT = [
  { id: 'CANT-P4#01', tipo: 'solicitud', version: 1, version_ref: null, momento: new Date('2027-12-15T12:00:00Z'),
    canal: 'whatsapp', transporte: null, texto: 'Luis, faltan 244 ST.\n{{system__caller_id}} [Despacho · aviso interno]',
    persona_id: 'DES-01', nombre: 'Dani', rol: 'agente' },
];

function poolFalso(respuestas) {
  const registro = [];
  const pool = {
    registro,
    liberaciones: [],
    terminado: false,
    async connect() {
      return {
        async query(q) {
          const texto = typeof q === 'string' ? q : q.text;
          registro.push({ texto, valores: q.values });
          if (Object.hasOwn(respuestas, texto)) return { rows: respuestas[texto] };
          return { rows: [] };
        },
        release(x) { pool.liberaciones.push(x); },
      };
    },
    async end() { pool.terminado = true; },
  };
  return pool;
}

const respuestasCant = {
  [SQL_BANDEJA]: BANDEJA_CANT,
  [SQL_PERSONA]: [PERSONA_BOD],
  [SQL_MOTOR]: [{ fase: 'por_aprobar', confirmada: false }],
  [SQL_EVENTOS]: EVENTOS_CANT,
};

test('las variables salen de las filas: acción, persona, plazos hablados y cifras de la base', async () => {
  const pool = poolFalso(respuestasCant);
  const v = await contextoLlamada({ caso: 'cant-p4', persona: 'bod-01' }, { pool });
  assert.equal(v.caso, 'CANT-P4');
  assert.equal(v.accion, 'aprobar');
  assert.equal(v.persona_nombre, 'Luis Vera');
  assert.equal(v.persona_cargo, 'Jefe de bodega');
  assert.equal(v.persona_empresa, 'Constructora Cordillera Ltda. (ficticia)');
  assert.equal(v.vence, 'el jueves 16 a las 12:00');
  assert.equal(v.ahora, 'el miércoles 15 a las 9:00');
  assert.equal(v.aprobada, 'no');
  assert.equal(v.confirmada, 'no');
  assert.equal(v.propuesta, 'Versión 1, sin recargo, sin aprobar.');
  assert.match(v.accion_texto, /apruebe la propuesta versión 1, sin recargo\. Todavía no está aprobada/);
  assert.match(v.hechos, /viernes 17 a las 8:30/);
  assert.match(v.hechos, /Plazo: jueves 16 a las 12:00\./);
  assert.doesNotMatch(v.hechos, /-dic|\bv1\b/);
  assert.equal(v.cifras,
    'Pedido: 244 planchas YC-ST15 y 92 planchas YC-RH15 para el viernes 17 a las 8:30. ' +
    'Tabiquería y shafts piso 4 parte el lunes 20 a las 8:00. Cambios hasta el jueves 16 a las 12:00.');
  // Cada número del texto viene de las filas.
  for (const n of v.cifras.match(/\d+/g)) assert.ok(JSON.stringify(BANDEJA_CANT).includes(n), n);
  // Una sola transacción de solo lectura, que termina en rollback, y el pool ajeno no se cierra.
  assert.match(pool.registro[0].texto, /^begin read only/);
  assert.equal(pool.registro.at(-1).texto, 'rollback');
  assert.deepEqual(pool.registro[1].valores, ['CANT-P4']);
  assert.deepEqual(pool.liberaciones, [undefined]);
  assert.equal(pool.terminado, false);
});

test('las variables son planas, de texto, acotadas y sin llaves ni saltos de línea', async () => {
  const largo = { ...respuestasCant, [SQL_BANDEJA]: [{ ...BANDEJA_CANT[0], hechos: 'Faltan planchas. '.repeat(80) }] };
  const v = await contextoLlamada({ caso: 'CANT-P4', persona: 'BOD-01' }, { pool: poolFalso(largo) });
  for (const [k, val] of Object.entries(v)) {
    assert.equal(typeof val, 'string', k);
    assert.ok(val.length <= (LARGOS[k] ?? LARGOS.corto), `${k}: ${val.length}`);
    assert.doesNotMatch(val, /[{}\n]/, k);
  }
  assert.ok(v.hechos.endsWith('…'));
  assert.match(v.historial, /^El miércoles 15 a las 9:00, Dani por WhatsApp propuso la versión 1: «Luis, faltan 244 ST\./);
});

test('el historial cuenta quién dijo qué, cuándo y por qué canal, en orden', async () => {
  const eventos = [
    { id: 'CANT-P4#03', tipo: 'contraoferta', version: 2, momento: new Date('2027-12-15T14:00:00Z'), canal: 'telefono',
      texto: 'Te mando 130 ST', persona_id: 'PRV-01', nombre: 'Andrea Soto', rol: 'proveedor' },
    { id: 'CANT-P4#02', tipo: 'aprobacion', version: null, version_ref: 1, momento: new Date('2027-12-15T12:25:00Z'),
      canal: 'whatsapp', texto: 'Ya, dale.', persona_id: 'BOD-01', nombre: 'Luis Vera', rol: 'bodega' },
  ];
  const v = await contextoLlamada({ caso: 'CANT-P4', persona: 'BOD-01' },
    { pool: poolFalso({ ...respuestasCant, [SQL_EVENTOS]: eventos }) });
  assert.equal(v.historial,
    'El miércoles 15 a las 9:25, Luis Vera (bodega) por WhatsApp aprobó la versión 1: «Ya, dale.». ' +
    'El miércoles 15 a las 11:00, Andrea Soto (proveedor) por teléfono ofreció la versión 2: «Te mando 130 ST».');
});

test('caso de identidad: canje, carga, corte y camión, y no da por aprobado lo que no lo está', async () => {
  const fila = {
    ...BANDEJA_CANT[0], accion_id: 'IDEN-1847:proponer:c1', caso: 'IDEN-1847', caso_tipo: 'identidad', oc: 'OC-1847',
    accion: 'proponer', propuesta_version: null, aprobada: false, vence: new Date('2027-12-15T18:00:00Z'),
    cifras: { acordadas: 20, en_carga: 10, saldo_sin_fecha: 10, canje: [{ quitar: 'B1 Rev. B', poner: 'A10 Rev. B' }],
      corte: '2027-12-15 15:00', transporte: 'en_planta', hora_uso: '2027-12-16 08:00' },
    hechos: 'Hay que pedir: quitar la B1 Rev. B y poner la A10 Rev. B, antes del miércoles 15-dic 15:00.',
  };
  const v = await contextoLlamada({ caso: 'IDEN-1847', persona: 'BOD-01' },
    { pool: poolFalso({ ...respuestasCant, [SQL_BANDEJA]: [fila], [SQL_EVENTOS]: [] }) });
  assert.equal(v.cifras, 'Canje: quitar B1 Rev. B y poner A10 Rev. B. En carga 10 de 20 piezas acordadas. 10 sin fecha. ' +
    'Corte miércoles 15 a las 15:00. Camión en planta. Montaje jueves 16 a las 8:00.');
  assert.equal(v.propuesta, 'Todavía no hay propuesta registrada.');
  assert.equal(v.aprobada, 'no');
  assert.equal(v.vence, 'el miércoles 15 a las 15:00');
  assert.equal(v.historial, 'Todavía no hay nada registrado en este caso.');
});

test('se niega si la persona no tiene acción en el caso y dice a quién le toca', async () => {
  await assert.rejects(contextoLlamada({ caso: 'CANT-P4', persona: 'PLA-01' },
    { pool: poolFalso({ ...respuestasCant, [SQL_PERSONA]: [{ ...PERSONA_BOD, id: 'PLA-01' }] }) }),
  (e) => e instanceof ErrorContexto && /no tiene acciones para PLA-01\. Le toca a Luis Vera \(BOD-01, bodega\): aprobar/.test(e.message));
  await assert.rejects(contextoLlamada({ caso: 'CANT-P4', persona: 'BOD-01' },
    { pool: poolFalso({ ...respuestasCant, [SQL_BANDEJA]: [] }) }), /no tiene acciones pendientes/);
  await assert.rejects(contextoLlamada({ caso: 'CANT-P4', persona: 'BOD-01' },
    { pool: poolFalso({ ...respuestasCant, [SQL_PERSONA]: [] }) }), /no existe/);
});

test('valida caso y persona antes de conectar', async () => {
  const pool = poolFalso(respuestasCant);
  await assert.rejects(contextoLlamada({ caso: "x'; drop", persona: 'BOD-01' }, { pool }), /Caso inválido/);
  await assert.rejects(contextoLlamada({ caso: 'CANT-P4', persona: 'bodega' }, { pool }), /Persona inválida/);
  assert.equal(pool.registro.length, 0);
});

test('formato hablado de fechas, horas y versiones', () => {
  assert.equal(momentoHablado(new Date('2027-12-17T11:30:00Z')), 'viernes 17 a las 8:30');
  assert.equal(localHablado('2027-12-20 08:00'), 'lunes 20 a las 8:00');
  assert.equal(localHablado('2027-12-20'), 'lunes 20');
  assert.equal(hablar('el sábado 18-dic, v2 (programa rev 3) hasta el miércoles 15-dic 15:00'),
    'el sábado 18, versión 2 (programa revisión 3) hasta el miércoles 15 a las 15:00');
  assert.equal(acotar('uno dos tres cuatro cinco seis', 15), 'uno dos tres…');
});

test('el borrador de voz v008 usa exactamente las variables que se envían', async () => {
  const { readFile } = await import('node:fs/promises');
  const carpeta = new URL('../../../agents/dani/v008/', import.meta.url);
  const texto = (await readFile(new URL('system-prompt.txt', carpeta), 'utf8')) + (await readFile(new URL('first-message.txt', carpeta), 'utf8'));
  const usadas = new Set([...texto.matchAll(/\{\{([a-z_]+)\}\}/g)].map((m) => m[1]));
  const v = await contextoLlamada({ caso: 'CANT-P4', persona: 'BOD-01' }, { pool: poolFalso(respuestasCant) });
  assert.deepEqual([...usadas].sort(), Object.keys(v).sort());
  assert.ok([...usadas].every((k) => !k.startsWith('system__') && !k.startsWith('secret__')));
});
