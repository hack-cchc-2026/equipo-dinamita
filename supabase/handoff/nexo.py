"""Herramientas de Nexo. Uso con archivos SQL de confianza revisados por el equipo."""
import argparse
import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

BASE = Path(__file__).resolve().parent
settings = {}
for line in (BASE / "credenciales.env").read_text(encoding="utf-8").splitlines():
    if line.startswith("PG"):
        key, value = line.split("=", 1)
        if key != "PGSCHEMA":
            settings[key] = value
settings["PGSSLROOTCERT"] = str(BASE / "prod-ca-2021.crt")
settings["PGCONNECT_TIMEOUT"] = "15"


def connect():
    return psycopg.connect(host=settings["PGHOST"], port=settings["PGPORT"],
        dbname=settings["PGDATABASE"], user=settings["PGUSER"], password=settings["PGPASSWORD"],
        sslmode="verify-full", sslrootcert=settings["PGSSLROOTCERT"], connect_timeout=15,
        application_name="nexo_handoff", row_factory=dict_row)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("accion", choices=["fetch", "consultar", "ensayar", "aplicar", "respaldo", "psql"])
    parser.add_argument("archivo", nargs="?", type=Path)
    args = parser.parse_args()
    action = args.accion
    if action in ("psql", "respaldo"):
        command = ["psql", "-X", "-v", "ON_ERROR_STOP=1"]
        if action == "respaldo":
            path = BASE / datetime.now(timezone.utc).strftime("nexo-%Y%m%dT%H%M%S%fZ.dump")
            command = ["pg_dump", "--schema=nexo", "--no-owner", "--no-acl", "-Fc", "-f", str(path)]
        subprocess.run(command, env={**os.environ, **settings}, check=True)
        if action == "respaldo":
            print("Respaldo guardado en", path)
        return
    if action == "fetch":
        sql = (BASE / "consulta.sql").read_text(encoding="utf-8")
    elif args.archivo:
        sql = args.archivo.read_text(encoding="utf-8-sig")
    else:
        parser.error("Falta el archivo SQL.")
    if action == "aplicar" and args.archivo.resolve() == BASE / "ensayo.sql":
        parser.error("El ejemplo solo se utiliza con ensayar.")
    with connect() as db:
        if action in ("consultar", "fetch"):
            db.execute("set transaction read only")
        else:
            db.execute("set local role nexo_owner")
        db.execute("set local lock_timeout='3s'")
        db.execute("set local search_path=pg_catalog,nexo")
        cursor = db.execute(sql)
        while True:
            if cursor.description:
                print(json.dumps(cursor.fetchall(), ensure_ascii=False, default=str, indent=2))
            else:
                print(cursor.statusmessage)
            if not cursor.nextset():
                break
        if action == "aplicar":
            db.commit()
            print("Cambio confirmado en Supabase.")
        else:
            db.rollback()
            if action == "ensayar":
                print("ROLLBACK completado.")


if __name__ == "__main__":
    os.umask(0o077)
    run()
