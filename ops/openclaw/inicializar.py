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
plugins["allow"] = ["openai", "codex", "whatsapp"]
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
    "tools": {"deny": ["*"]},
    "commands": {"text": False, "native": False, "nativeSkills": False, "restart": False},
    "session": {"dmScope": "per-channel-peer"},
    "channels": {
        "whatsapp": {
            "enabled": False,
            "dmPolicy": "disabled",
            "allowFrom": [],
            "groupPolicy": "disabled",
            "sendReadReceipts": False,
        },
    },
})
temp = p.with_suffix(".new")
with temp.open("x") as output:
    temp.chmod(0o600)
    json.dump(c, output, indent=2)
    output.write("\n")
temp.replace(p)
