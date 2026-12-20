"""Preparar una instalación nueva después de instalar el complemento de WhatsApp."""

import json
import secrets
from pathlib import Path

p = Path("home/.openclaw/openclaw.json")
c = json.loads(p.read_text())
if set(c) - {"plugins", "meta"}:
    raise SystemExit("Hay una configuración previa. Revisar antes de continuar.")

plugins = c["plugins"]
if "whatsapp" not in plugins.get("entries", {}):
    raise SystemExit("Primero instala @openclaw/whatsapp.")
plugins["allow"] = ["openai", "codex", "whatsapp", "elevenlabs"]
for plugin in plugins["allow"]:
    plugins.setdefault("entries", {}).setdefault(plugin, {})["enabled"] = True
plugins["entries"].pop("anthropic", None)
model = "openai/gpt-6-astra"
c.update({
    "gateway": {
        "mode": "local",
        "bind": "loopback",
        "port": 18789,
        "auth": {"mode": "token", "token": secrets.token_hex(32)},
    },
    "agents": {
        "defaults": {
            "workspace": "/home/node/.openclaw/workspace",
            "skipBootstrap": True,
            "model": {"primary": model},
            "models": {model: {"agentRuntime": {"id": "openclaw"}}},
        },
    },
    "tools": {
        # Lista cerrada: Dani solo ve las herramientas de ops/despacho-mcp, las nueve de
        # consulta y las seis de registro.
        # Con una lista finita, el arnés deja fuera la terminal y los archivos.
        "allow": ["despacho__*"],
        "deny": [],
        "codeMode": {"executor": "quickjs"},
        "media": {
            "models": [{"provider": "elevenlabs", "model": "scribe_v2", "capabilities": ["audio"]}],
            "audio": {"enabled": True, "preferredModel": "elevenlabs/scribe_v2", "language": "es"},
        },
    },
    "mcp": {
        "servers": {
            "despacho": {
                "command": "node",
                "args": ["/home/node/despacho-mcp/src/servidor.js"],
                "cwd": "/home/node/despacho-mcp",
                "requestTimeoutMs": 20000,
                # Sin esta variable el servidor no registra las herramientas de escritura.
                "env": {"DESPACHO_ESCRITURA": "1"},
                "toolFilter": {
                    "include": ["bandeja", "faltante", "viabilidad", "piezas", "stock",
                                "entregas", "programa", "contactos", "reloj",
                                "registrar_solicitud", "registrar_aprobacion", "registrar_contraoferta",
                                "registrar_confirmacion", "registrar_rechazo", "registrar_aviso_transporte"],
                },
            },
        },
    },
    "messages": {"inbound": {"byChannel": {"whatsapp": 2500}}},
    "commands": {"text": False, "native": False, "nativeSkills": False, "restart": False},
    "session": {"dmScope": "per-channel-peer"},
    "channels": {
        "whatsapp": {
            "enabled": False,
            "dmPolicy": "disabled",
            "allowFrom": [],
            "groupPolicy": "disabled",
            "sendReadReceipts": True,
        },
    },
})
temp = p.with_suffix(".new")
with temp.open("x") as output:
    temp.chmod(0o600)
    json.dump(c, output, indent=2)
    output.write("\n")
temp.replace(p)
