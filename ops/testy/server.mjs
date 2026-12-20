import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";

const host = "127.0.0.1";
const port = 41783;
const origin = "http://" + host + ":" + port;
const agent = "agent_3301ma8rgt6getss0wx18q44ws5b";
const secretDir = join(homedir(), ".config", "testy-local");
const secretFile = join(secretDir, "elevenlabs.key");
const { outputFiles } = await build({
  entryPoints: [join(import.meta.dirname, "client.js")],
  bundle: true,
  write: false,
  platform: "browser",
  format: "esm",
  minify: true,
});
const html = await readFile(new URL("index.html", import.meta.url));
async function credential() {
  try {
    return (await readFile(secretFile, "utf8")).trim();
  } catch (e) {
    if (e.code === "ENOENT") return "";
    throw e;
  }
}
async function token(key) {
  const url = new URL("https://api.elevenlabs.io/v1/convai/conversation/token");
  url.searchParams.set("agent_id", agent);
  const r = await fetch(url, {
    headers: { "xi-api-key": key },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) {
    const error = await r.text();
    const hints = error.match(
      /(?:missing_permissions|convai_[a-z]+|conversational_ai_[a-z]+|invalid_api_key|quota_exceeded|insufficient_permissions|agent_not_found|agent_access_denied|needs_[a-z_]+|unauthorized|user_not_found|api_key_disabled|subscription_required|workspace_access_denied)/gi,
    );
    console.warn("ElevenLabs", r.status, [...new Set(hints || [])].join(", "));
    return { status: r.status };
  }
  const body = await r.json();
  return typeof body.token === "string" && body.token
    ? { status: 200, token: body.token }
    : { status: 502 };
}
let last = 0;
const server = createServer(async (req, res) => {
  const send = (code, value, type = "application/json") => {
    res.writeHead(code, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.elevenlabs.io wss://*.elevenlabs.io https://*.livekit.cloud wss://*.livekit.cloud https://*.livekit.io wss://*.livekit.io; media-src 'self' blob:; worker-src 'self' blob:; script-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    res.end(type === "application/json" ? JSON.stringify(value) : value);
  };
  try {
    if (
      req.headers.host !== host + ":" + port ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return send(403, {});
    if (req.method === "GET") {
      if (req.url === "/") return send(200, html, "text/html; charset=utf-8");
      if (req.url === "/client.js")
        return send(
          200,
          outputFiles[0].contents,
          "text/javascript; charset=utf-8",
        );
      if (req.url === "/status")
        return send(200, { ready: Boolean(await credential()) });
      return send(404, {});
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      req.headers["content-type"] !== "application/json"
    )
      return send(403, {});
    if (!["/setup", "/token", "/check"].includes(req.url)) return send(404, {});
    if (Date.now() - last < 1200) return send(429, {});
    last = Date.now();
    let key = await credential();
    if (req.url === "/setup") {
      if (key) return send(409, {});
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1024) return send(413, {});
      }
      key = JSON.parse(body).key?.trim();
      if (!key || !/^[A-Za-z0-9_-]{20,256}$/.test(key)) return send(400, {});
    }
    if (!key) return send(401, {});
    const result = await token(key);
    if (result.status !== 200) return send(result.status, { ready: false });
    if (req.url === "/setup") {
      await mkdir(secretDir, { recursive: true, mode: 0o700 });
      await writeFile(secretFile, key, { flag: "wx", mode: 0o600 });
    }
    return send(
      200,
      req.url === "/token" ? { token: result.token } : { ready: true },
    );
  } catch {
    return send(500, { ready: false });
  }
});
server.listen(port, host, () => console.log("Testy en " + origin));
