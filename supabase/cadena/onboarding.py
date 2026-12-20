"""Onboarding de una revisión del programa de obra desde un archivo.

Lee un CSV con el formato de entrada/tipo_programa.csv (UTF-8, separador «;»,
fechas AAAA-MM-DD), lo valida y escribe una sola sentencia SQL que llama al
motor de desfases:

    select nexo.cad_registrar_programa(p_filas => '<json>'::jsonb, p_emitida_por => ...,
                                       p_motivo => ..., p_clave => ..., p_momento => ...);

Del archivo solo se usan las columnas ID, Inicio y Fin; el resto se ignora. El
motor compara con el programa vigente, crea una revisión solo con las
actividades que cambiaron y dispara la detección. Este programa no se conecta a
ninguna base: el SQL se ensaya o aplica con nexo.py.

Uso:
    python3 onboarding.py programa entrada/programa_rev2.csv --emitida-por OTE-01 \\
        --motivo "Segunda cuadrilla de tabiquería" --clave prog-rev2 \\
        [--momento "2027-12-15 09:00"] [--salida /ruta/fuera/del/repo/programa.sql]
"""
import argparse
import csv
import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

ZONA = "America/Santiago"
CABECERAS = ("ID", "Inicio", "Fin")
FECHA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MOMENTO = re.compile(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$")
ENTERO = re.compile(r"^\d+$")


class ErrorPrograma(ValueError):
    """El archivo de programa no es válido. `errores` trae un mensaje por problema."""

    def __init__(self, errores):
        self.errores = list(errores)
        super().__init__("\n".join(self.errores))


def _fecha(texto):
    if not FECHA.match(texto):
        return None
    try:
        return date.fromisoformat(texto)
    except ValueError:
        return None


def leer_programa(ruta):
    """Devuelve la lista de filas {"ID": int, "Inicio": "AAAA-MM-DD", "Fin": "AAAA-MM-DD"}.

    Lanza ErrorPrograma con todos los errores encontrados (archivo:línea: motivo).
    """
    ruta = Path(ruta)
    nombre = ruta.name
    errores = []
    filas = []
    vistos = {}
    try:
        texto = ruta.read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        raise ErrorPrograma([f"{nombre}: el archivo no existe"])
    except UnicodeDecodeError:
        raise ErrorPrograma([f"{nombre}: el archivo no está en UTF-8"])
    lector = csv.DictReader(texto.splitlines(), delimiter=";")
    cabeceras = [c.strip() for c in (lector.fieldnames or [])]
    faltan = [c for c in CABECERAS if c not in cabeceras]
    if faltan:
        raise ErrorPrograma([f"{nombre}:1: faltan las columnas {', '.join(faltan)} "
                             f"(se esperan las cabeceras de tipo_programa.csv, separadas por «;»)"])
    for linea, crudo in enumerate(lector, start=2):
        fila = {(k or "").strip(): (v or "").strip() for k, v in crudo.items() if k is not None}
        if not any(fila.values()):
            continue
        donde = f"{nombre}:{linea}"
        ident = fila.get("ID", "")
        inicio_txt, fin_txt = fila.get("Inicio", ""), fila.get("Fin", "")
        ok = True
        if not ENTERO.match(ident):
            errores.append(f"{donde}: «ID» = «{ident}» debe ser un número entero")
            ok = False
        inicio, fin = _fecha(inicio_txt), _fecha(fin_txt)
        if inicio is None:
            errores.append(f"{donde}: «Inicio» = «{inicio_txt}» debe ser una fecha AAAA-MM-DD")
            ok = False
        if fin is None:
            errores.append(f"{donde}: «Fin» = «{fin_txt}» debe ser una fecha AAAA-MM-DD")
            ok = False
        if inicio and fin and fin < inicio:
            errores.append(f"{donde}: el fin ({fin_txt}) es anterior al inicio ({inicio_txt})")
            ok = False
        if ENTERO.match(ident):
            n = int(ident)
            if n in vistos:
                errores.append(f"{donde}: el ID {n} ya aparece en la línea {vistos[n]}")
                ok = False
            else:
                vistos[n] = linea
        if ok:
            filas.append({"ID": int(ident), "Inicio": inicio_txt, "Fin": fin_txt})
    if not filas and not errores:
        errores.append(f"{nombre}: el archivo no trae actividades")
    if errores:
        raise ErrorPrograma(errores)
    return filas


def literal(texto):
    """Literal SQL entre comillas simples, o null."""
    if texto is None:
        return "null"
    return "'" + str(texto).replace("'", "''") + "'"


def momento_sql(momento):
    """«AAAA-MM-DD HH:MM» (hora de Santiago) -> expresión timestamptz, o null."""
    if momento is None or momento == "" or momento == "-":
        return "null"
    if not MOMENTO.match(momento):
        raise ErrorPrograma([f"--momento «{momento}» debe tener la forma AAAA-MM-DD HH:MM"])
    try:
        datetime.strptime(momento, "%Y-%m-%d %H:%M")
    except ValueError:
        raise ErrorPrograma([f"--momento «{momento}» no es una fecha y hora válida"])
    return f"timestamp '{momento}' at time zone '{ZONA}'"


def expr_programa(ruta, emitida_por, motivo, clave, momento=None):
    """La llamada a nexo.cad_registrar_programa, sin «select» ni punto y coma."""
    filas = leer_programa(ruta)
    for campo, valor in (("--emitida-por", emitida_por), ("--motivo", motivo), ("--clave", clave)):
        if valor is None or str(valor).strip() == "":
            raise ErrorPrograma([f"falta {campo}"])
    datos = json.dumps(filas, ensure_ascii=False, separators=(", ", ": "))
    return (f"nexo.cad_registrar_programa(p_filas => {literal(datos)}::jsonb, "
            f"p_emitida_por => {literal(emitida_por)}, p_motivo => {literal(motivo)}, "
            f"p_clave => {literal(clave)}, p_momento => {momento_sql(momento)})")


def sql_programa(ruta, emitida_por, motivo, clave, momento=None):
    """Una sentencia SQL completa que registra el programa del archivo."""
    return f"select {expr_programa(ruta, emitida_por, motivo, clave, momento)};\n"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="comando", required=True)
    p = sub.add_parser("programa", help="registra una revisión del programa desde un CSV")
    p.add_argument("archivo", type=Path)
    p.add_argument("--emitida-por", required=True, help="id de cad_persona (oficina técnica o administración)")
    p.add_argument("--motivo", required=True)
    p.add_argument("--clave", required=True, help="clave de idempotencia de esta emisión")
    p.add_argument("--momento", help="AAAA-MM-DD HH:MM en hora de Santiago; sin él, el reloj de la simulación")
    p.add_argument("--salida", type=Path, help="archivo .sql de salida; sin él, stdout")
    args = parser.parse_args(argv)
    try:
        sql = sql_programa(args.archivo, args.emitida_por, args.motivo, args.clave, args.momento)
    except ErrorPrograma as e:
        print(f"El programa tiene {len(e.errores)} error(es):", file=sys.stderr)
        for err in e.errores:
            print("  - " + err, file=sys.stderr)
        return 1
    encabezado = (f"-- Programa desde {args.archivo.name}. Generado por onboarding.py. "
                  f"Ensayar con nexo.py ensayar.\n")
    if args.salida:
        args.salida.write_text(encabezado + sql, encoding="utf-8")
        print(f"Escrito {args.salida}", file=sys.stderr)
    else:
        sys.stdout.write(encabezado + sql)
    return 0


if __name__ == "__main__":
    sys.exit(main())
