import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const code = (
  await readFile(new URL("./client.js", import.meta.url), "utf8")
).replace(/^import .*;\n/, "");
async function harness() {
  const make = () => ({
    classList: { toggle() {} },
    replaceChildren(...elements) {
      this.children = elements;
    },
    append(...nodes) {
      this.nodes = nodes;
    },
  });
  const nodes = {};
  const el = (id) => (nodes[id] ??= make());
  const session = {
    setMicMuted(v) {
      this.muted = v;
    },
    async endSession() {
      this.ended = true;
    },
  };
  class Sound {
    close() {
      return Promise.resolve();
    }
    resume() {
      return Promise.resolve();
    }
    createOscillator() {
      return {
        frequency: {},
        connect() {
          return { connect() {} };
        },
        start() {},
        stop() {},
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
      };
    }
  }
  let requests = [];
  const context = {
    window: { addEventListener() {} },
    document: {
      getElementById: el,
      createElement: make,
      createTextNode: (v) => v,
    },
    AudioContext: Sound,
    setInterval() {},
    clearInterval() {},
    setTimeout() {},
    clearTimeout() {},
    fetch: async (path) => {
      requests.push(path);
      return {
        ok: true,
        json: async () => ({ ready: true, token: "fixture" }),
      };
    },
    Conversation: {
      async startSession(o) {
        session.options = o;
        return session;
      },
    },
  };
  vm.runInNewContext(code, context);
  await new Promise((resolve) => setImmediate(resolve));
  const click = (label) => {
    const button = el("actions").children.find((e) => e.textContent === label);
    return button.onclick({ target: button });
  };
  click("Recibir llamada de prueba");
  return { session, click, requests, el };
}
test("Rechazar no solicita token ni inicia una conversación", async () => {
  const { click, requests, session } = await harness();
  click("Rechazar");
  assert.deepEqual(requests, ["/status"]);
  assert.equal(session.options, undefined);
});
test("Contestar inicia WebRTC, distingue al hablante y permite silenciar y colgar", async () => {
  const { click, requests, session, el } = await harness();
  await click("Contestar");
  assert.deepEqual(requests, ["/status", "/token"]);
  assert.equal(session.options.connectionType, "webrtc");
  session.options.onMessage({ source: "ai", message: "Hola" });
  assert.equal(el("log").nodes[0].nodes[0].textContent, "Testy");
  session.options.onMessage({ source: "user", message: "Buenas" });
  assert.equal(el("log").nodes[0].nodes[0].textContent, "Tú");
  click("Silenciar");
  assert.equal(session.muted, true);
  click("Activar micrófono");
  assert.equal(session.muted, false);
  click("Colgar");
  assert.ok(session.ended);
});
