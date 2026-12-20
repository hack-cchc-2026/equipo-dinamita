import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const agente = "agent_9001ma8ggv75f0jryeybm32ypszw"; // Dani · Despacho
export const rama = "agtbrch_6001ma8y52nnejesb7t2xv9df6kx"; // salientes
// Llamadas con el caso leído de la base (guion v008, que usa las variables).
export const ramaContexto = "agtbrch_5901ma9dzf6ge6baprg328j7wh72"; // salientes-contexto
const linea = "phnum_0401ma8r5r85ek2s6arhsec183qb"; // Dani · Despacho US · Entrantes
const archivoLista = new URL("lista.txt", import.meta.url);
export const archivoClave = join(
  homedir(),
  ".config",
  "dani-llamadas",
  "elevenlabs.key",
);

export const normalizar = (numero) => numero.replace(/[\s().-]/g, "");

// +56911112222 → +56*******22. Para mostrar un número sin revelarlo.
export const enmascarar = (numero) =>
  numero.slice(0, 3) + "*".repeat(Math.max(numero.length - 5, 0)) + numero.slice(-2);

export function leerLista(texto) {
  const lista = new Map();
  texto.split(/\r?\n/).forEach((fila, i) => {
    const [numero, ...nombre] = fila.replace(/#.*/, "").trim().split(/\s+/);
    if (!numero) return;
    if (!/^\+56\d{9}$/.test(numero))
      throw new Error(
        "lista.txt, línea " + (i + 1) + ": se espera +56 y nueve dígitos.",
      );
    lista.set(numero, nombre.join(" "));
  });
  return lista;
}

// Cuerpo del POST. Sin variables es el mismo de siempre: solo la rama salientes.
// Con variables va a la rama salientes-contexto, cuyo guion las usa.
export function cuerpo(numero, variables) {
  const datos = { branch_id: variables ? ramaContexto : rama };
  if (variables) datos.dynamic_variables = variables;
  return {
    agent_id: agente,
    agent_phone_number_id: linea,
    to_number: numero,
    conversation_initiation_client_data: datos,
  };
}

export async function llamar(numero, clave, pedir = fetch, variables) {
  const r = await pedir(
    "https://api.elevenlabs.io/v1/convai/twilio/outbound-call",
    {
      method: "POST",
      headers: { "xi-api-key": clave, "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo(numero, variables)),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    },
  );
  const cuerpoRespuesta = await r.json().catch(() => ({}));
  if (!r.ok || !cuerpoRespuesta.success) {
    const detalle =
      cuerpoRespuesta.detail?.message ?? cuerpoRespuesta.message ?? "";
    throw new Error(("ElevenLabs " + r.status + " " + detalle).trim());
  }
  return cuerpoRespuesta;
}

export async function leerClave() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  try {
    return (await readFile(archivoClave, "utf8")).trim();
  } catch (e) {
    if (e.code === "ENOENT") return "";
    throw e;
  }
}

export async function leerArchivoLista() {
  try {
    return leerLista(await readFile(archivoLista, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    throw new Error("Falta lista.txt. Copiar lista.ejemplo.txt y editarla.");
  }
}

// Separa --ensayo, --caso <id>, --persona <id> y el resto (posicionales).
export function leerArgs(args) {
  const salida = { ensayo: false, resto: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--ensayo") salida.ensayo = true;
    else if (a === "--caso" || a === "--persona") {
      const valor = args[++i];
      if (!valor || valor.startsWith("--"))
        throw new Error("Falta el valor de " + a + ".");
      salida[a.slice(2)] = valor.toUpperCase();
    } else salida.resto.push(a);
  }
  if (Boolean(salida.caso) !== Boolean(salida.persona))
    throw new Error("--caso y --persona van juntos.");
  return salida;
}

async function contextoPorDefecto(pedido) {
  let modulo;
  try {
    modulo = await import("../despacho-mcp/src/contexto.js");
  } catch (e) {
    throw new Error(
      "No pude cargar ops/despacho-mcp/src/contexto.js (" +
        (e.code ?? e.name) +
        "). Ejecutar npm ci en ops/despacho-mcp.",
    );
  }
  return modulo.contextoLlamada(pedido);
}

export async function principal(args, dep = {}) {
  const {
    lista: cargarLista = leerArchivoLista,
    contexto = contextoPorDefecto,
    clave = leerClave,
    pedir = fetch,
    log = console.log,
  } = dep;
  const opciones = leerArgs(args);
  const { ensayo } = opciones;
  const [pedido] = opciones.resto;
  const lista = await cargarLista();
  if (!pedido) {
    for (const [numero, nombre] of lista) log(numero, nombre);
    log("\nUso: node llamar.mjs [--ensayo] +569XXXXXXXX");
    return;
  }
  const numero = normalizar(pedido);
  if (!lista.has(numero))
    throw new Error("Ese número no figura en lista.txt. No se llama.");
  const quien = lista.get(numero) || numero;
  let variables;
  if (opciones.caso) {
    variables = await contexto({
      caso: opciones.caso,
      persona: opciones.persona,
    });
  }
  if (ensayo) {
    if (!variables) return log("Ensayo. Dani llamaría a " + quien + ".");
    log(
      "Ensayo. Dani llamaría a " +
        enmascarar(numero) +
        " por " +
        opciones.caso +
        " con " +
        variables.persona_nombre +
        " (" +
        opciones.persona +
        "). Cuerpo:",
    );
    const vista = cuerpo(enmascarar(numero), variables);
    return log(JSON.stringify(vista, null, 2));
  }
  const llave = await clave();
  if (!llave)
    throw new Error(
      "Falta la clave. Usar ELEVENLABS_API_KEY o " + archivoClave + ".",
    );
  const { conversation_id, callSid } = await llamar(
    numero,
    llave,
    pedir,
    variables,
  );
  log("Dani está llamando a " + quien + ".");
  log("Conversación " + conversation_id + " · Twilio " + callSid);
  if (variables)
    log(
      "Al terminar: node cerrar.mjs " +
        conversation_id +
        " --caso " +
        opciones.caso +
        " --persona " +
        opciones.persona +
        " --ensayo",
    );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  principal(process.argv.slice(2)).catch((e) => {
    console.error(
      e.name === "TimeoutError"
        ? "ElevenLabs no respondió. Revisar Conversations antes de reintentar, la llamada pudo salir."
        : e.message,
    );
    process.exit(1);
  });
