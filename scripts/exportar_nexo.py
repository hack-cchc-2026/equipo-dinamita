"""Exporta la instantánea de Nexo sin alterar el archivo SQLite de la demo."""
import argparse
import json
import sqlite3
from pathlib import Path


def quote(text):
    return "'" + text.replace("'", "''") + "'"


def literal(value):
    if value is None:
        return "NULL"
    encoded = json.dumps(json.loads(value), ensure_ascii=False, separators=(",", ":"))
    return quote(encoded) + "::jsonb"


def exportar(path):
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    try:
        db.execute("begin")
        if db.execute("pragma integrity_check").fetchall() != [("ok",)]:
            raise ValueError("SQLite no pasó la prueba de integridad")
        [(id_estado, version, data, undo)] = db.execute("select id, version, data, undo from state")
        if id_estado != 1 or type(version) is not int:
            raise ValueError("Se esperaba el estado único de Nexo")
        rows = db.execute("select id, data from drafts order by rowid").fetchall()
    finally:
        db.close()

    sql = [
        "-- Instantánea ficticia de Nexo. Se rechaza una carga sobre datos existentes.",
        "set standard_conforming_strings = on;",
        "insert into nexo.state (id, version, data, undo) values",
        f"(1, {version}, {literal(data)}, {literal(undo)});",
    ]
    for key, draft in rows:
        if json.loads(draft)["id"] != key:
            raise ValueError("Identificador de borrador inconsistente")
        sql.append("insert into nexo.drafts (id, data) values "
                   f"({quote(key)}, {literal(draft)});")
    return "\n".join(sql)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sqlite", type=Path)
    print(exportar(parser.parse_args().sqlite))
