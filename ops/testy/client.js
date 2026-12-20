import { Conversation } from "@elevenlabs/client";
const $ = (id) => document.getElementById(id);
let sound,
  repeat,
  timeout,
  clock,
  active,
  turn = 0;
async function post(path, body = {}) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}
function buttons(...items) {
  $("actions").replaceChildren(
    ...items.map(([text, action, cls = ""]) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.className = cls;
      b.onclick = action;
      return b;
    }),
  );
}
function status(s, pulse = false) {
  $("status").textContent = s;
  $("call").classList.toggle("pulse", pulse);
}
function stopRing() {
  clearInterval(repeat);
  clearTimeout(timeout);
  if (sound) {
    sound.close().catch(() => {});
    sound = null;
  }
}
function finish(label) {
  turn++;
  stopRing();
  clearInterval(clock);
  const old = active;
  active = null;
  old?.endSession().catch(() => {});
  status(label);
  buttons(["Recibir llamada de prueba", ring]);
}
function ring() {
  const id = ++turn;
  $("log").replaceChildren();
  $("empty").hidden = false;
  $("timer").textContent = "00:00";
  sound = new AudioContext();
  sound.resume().catch(() => {});
  const chime = () => {
    for (const [i, f] of [440, 554.37, 659.25, 554.37].entries()) {
      const t = sound.currentTime + i * 0.145;
      const o = sound.createOscillator(),
        g = sound.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g).connect(sound.destination);
      o.start(t);
      o.stop(t + 0.6);
    }
  };
  status("Llamada entrante de Testy", true);
  chime();
  repeat = setInterval(chime, 2850);
  timeout = setTimeout(() => finish("Llamada perdida"), 30000);
  buttons(
    ["Rechazar", () => finish("Llamada rechazada"), "no"],
    ["Contestar", () => answer(id), "yes"],
  );
}
function textTurn({ message, source }) {
  const p = document.createElement("p"),
    name = document.createElement("b");
  name.textContent = source === "user" ? "Tú" : "Testy";
  name.className = source;
  p.append(name, document.createTextNode(message));
  $("empty").hidden = true;
  $("log").append(p);
  $("log").scrollTop = $("log").scrollHeight;
}
async function answer(id) {
  stopRing();
  status("Conectando…");
  const end = () => finish("Llamada finalizada");
  buttons(["Cancelar", end, "no"]);
  try {
    const { token } = await post("/token");
    if (id !== turn) return;
    const session = await Conversation.startSession({
      conversationToken: token,
      connectionType: "webrtc",
      onDisconnect: (details) => {
        if (turn === id)
          finish(
            details.reason === "error"
              ? "Se perdió la conexión"
              : "Llamada finalizada",
          );
      },
      onMessage: (m) => {
        if (turn === id) textTurn(m);
      },
      onModeChange: ({ mode }) => {
        if (turn === id)
          status(
            mode === "speaking" ? "Testy está hablando" : "Te escucha",
            true,
          );
      },
      onError: () => {
        if (turn === id) status("Hubo un problema de audio");
      },
    });
    if (turn !== id) {
      await session.endSession();
      return;
    }
    active = session;
    let muted = false;
    const start = Date.now();
    clock = setInterval(() => {
      $("timer").textContent = new Date(Date.now() - start)
        .toISOString()
        .slice(14, 19);
    }, 500);
    status("En conversación", true);
    buttons(
      [
        "Silenciar",
        (e) => {
          muted = !muted;
          session.setMicMuted(muted);
          e.target.textContent = muted ? "Activar micrófono" : "Silenciar";
        },
        "alt",
      ],
      ["Colgar", end, "no"],
    );
  } catch (e) {
    if (turn === id)
      finish(
        e.name === "NotAllowedError"
          ? "Permite el micrófono en el navegador"
          : "No se pudo conectar. Revisa el micrófono y el acceso a ElevenLabs.",
      );
  }
}
function ready() {
  $("setup").hidden = true;
  $("stage").hidden = false;
  finish("Lista para probar");
}
$("save").onclick = async () => {
  $("save").disabled = true;
  $("result").textContent = "Comprobando acceso a Testy…";
  const key = $("key").value;
  $("key").value = "";
  try {
    await post("/setup", { key });
    ready();
  } catch (e) {
    $("result").textContent =
      "No se guardó la clave. Comprueba los permisos de ElevenAgents. Estado " +
      e.message;
  } finally {
    $("save").disabled = false;
  }
};
window.addEventListener("pagehide", () => finish("Llamada finalizada"));
fetch("/status")
  .then((r) => r.json())
  .then((s) => {
    if (s.ready) ready();
    else $("setup").hidden = false;
  });
