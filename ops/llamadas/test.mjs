import test from "node:test";
import assert from "node:assert/strict";
import { leerLista, llamar, normalizar } from "./llamar.mjs";

test("la lista acepta nombres, comentarios y líneas vacías", () => {
  const lista = leerLista(
    "# demo\n+56911112222 Ana Planta\n\n+56222223333 # bodega\r\n",
  );
  assert.deepEqual(
    [...lista],
    [
      ["+56911112222", "Ana Planta"],
      ["+56222223333", ""],
    ],
  );
});

test("la lista rechaza números que no son chilenos en E.164", () => {
  assert.throws(() => leerLista("+56911112222\n+12025550123\n"), /línea 2/);
  assert.throws(() => leerLista("911112222\n"), /línea 1/);
});

test("normalizar quita espacios y guiones", () => {
  assert.equal(normalizar("+56 9 1111-2222"), "+56911112222");
});

test("llamar envía a Dani, la rama de salientes, la línea y el número, y devuelve los identificadores", async () => {
  let visto;
  const pedir = async (url, opciones) => {
    visto = { url, opciones };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        conversation_id: "conv_x",
        callSid: "CA_x",
      }),
    };
  };
  const r = await llamar("+56911112222", "clave", pedir);
  assert.equal(r.conversation_id, "conv_x");
  assert.equal(
    visto.url,
    "https://api.elevenlabs.io/v1/convai/twilio/outbound-call",
  );
  assert.equal(visto.opciones.headers["xi-api-key"], "clave");
  assert.deepEqual(JSON.parse(visto.opciones.body), {
    agent_id: "agent_9001ma8ggv75f0jryeybm32ypszw",
    agent_phone_number_id: "phnum_0401ma8r5r85ek2s6arhsec183qb",
    to_number: "+56911112222",
    conversation_initiation_client_data: {
      branch_id: "agtbrch_6001ma8y52nnejesb7t2xv9df6kx",
    },
  });
});

test("llamar falla con el motivo de ElevenLabs y sin la clave", async () => {
  const rechazo = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ detail: { message: "missing_permissions" } }),
  });
  await assert.rejects(llamar("+56911112222", "clave-secreta", rechazo), (e) => {
    assert.match(e.message, /401 missing_permissions/);
    assert.doesNotMatch(e.message, /clave-secreta/);
    return true;
  });
  const sinExito = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ success: false, message: "Twilio rechazó la llamada" }),
  });
  await assert.rejects(llamar("+56911112222", "c", sinExito), /Twilio rechazó/);
});
