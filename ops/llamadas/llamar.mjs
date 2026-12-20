import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const agente = "agent_9001ma8ggv75f0jryeybm32ypszw"; // Dani · Despacho
const rama = "agtbrch_6001ma8y52nnejesb7t2xv9df6kx"; // salientes
const linea = "phnum_0401ma8r5r85ek2s6arhsec183qb"; // Dani · Despacho US · Entrantes
const archivoLista = new URL("lista.txt", import.meta.url);
const archivoClave = join(
  homedir(),
  ".config",
  "dani-llamadas",
  "elevenlabs.key",
);

export const normalizar = (numero) => numero.replace(/[\s().-]/g, "");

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

export async function llamar(numero, clave, pedir = fetch) {
  const r = await pedir(
    "https://api.elevenlabs.io/v1/convai/twilio/outbound-call",
    {
      method: "POST",
      headers: { "xi-api-key": clave, "Content-Type": "application/json" },
      body: JSON.stringify({
        agent_id: agente,
        agent_phone_number_id: linea,
        to_number: numero,
        conversation_initiation_client_data: { branch_id: rama },
      }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    },
  );
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok || !cuerpo.success) {
    const detalle = cuerpo.detail?.message ?? cuerpo.message ?? "";
    throw new Error(("ElevenLabs " + r.status + " " + detalle).trim());
  }
  return cuerpo;
}

async function clave() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  try {
    return (await readFile(archivoClave, "utf8")).trim();
  } catch (e) {
    if (e.code === "ENOENT") return "";
    throw e;
  }
}

async function principal(args) {
  const ensayo = args.includes("--ensayo");
  const [pedido] = args.filter((a) => a !== "--ensayo");
  let lista;
  try {
    lista = leerLista(await readFile(archivoLista, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    throw new Error("Falta lista.txt. Copiar lista.ejemplo.txt y editarla.");
  }
  if (!pedido) {
    for (const [numero, nombre] of lista) console.log(numero, nombre);
    console.log("\nUso: node llamar.mjs [--ensayo] +569XXXXXXXX");
    return;
  }
  const numero = normalizar(pedido);
  if (!lista.has(numero))
    throw new Error("Ese número no figura en lista.txt. No se llama.");
  const quien = lista.get(numero) || numero;
  if (ensayo) return console.log("Ensayo. Dani llamaría a " + quien + ".");
  const llave = await clave();
  if (!llave)
    throw new Error(
      "Falta la clave. Usar ELEVENLABS_API_KEY o " + archivoClave + ".",
    );
  const { conversation_id, callSid } = await llamar(numero, llave);
  console.log("Dani está llamando a " + quien + ".");
  console.log("Conversación " + conversation_id + " · Twilio " + callSid);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  principal(process.argv.slice(2)).catch((e) => {
    console.error(
      e.name === "TimeoutError"
        ? "ElevenLabs no respondió. Revisar Conversations antes de reintentar, la llamada pudo salir."
        : e.message,
    );
    process.exit(1);
  });
