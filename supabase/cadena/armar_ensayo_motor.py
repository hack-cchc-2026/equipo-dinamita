"""Arma en un solo archivo el ensayo completo del motor de desfases.

Uso:
    python3 armar_ensayo_motor.py /ruta/fuera/del/repo/ensayo_motor.sql [--solo NN] [--con-nexo]
    cd ~/.config/nexo-handoff && .venv/bin/python nexo.py ensayar /ruta/fuera/del/repo/ensayo_motor.sql

Orden: cambio del motor, cambio otra vez (idempotencia), verificar_cadena.sql,
verificar_motor.sql, pruebas/00_preludio.sql; por cada escenario de
sql/pruebas/NN_*.sql, el escenario, verificar_cadena.sql y verificar_motor.sql;
pruebas/99_cierre.sql (lanza excepción si alguna comprobación falló);
cad_reiniciar(); verificar_cadena.sql; supabase/verificar_nexo.sql (solo con
--con-nexo); revertir_motor.sql; verificar_cadena.sql; y una comprobación final
de que no queda ningún objeto del motor y siguen las 19 tablas y 7 vistas cad_.
El archivo no lleva BEGIN/COMMIT: nexo.py ensayar lo envuelve en una transacción
que termina en ROLLBACK.

Marcadores que se reemplazan dentro de los archivos de prueba (una línea cada uno):

    -- @programa <archivo.csv> <emitida_por> <clave> <momento|-> <motivo…>
        Se reemplaza por «select nexo.cad_registrar_programa(...);», generado con
        onboarding.sql_programa a partir del archivo (ruta relativa a
        supabase/cadena). <momento> es «AAAA-MM-DD HH:MM» en hora de Santiago o «-»
        para usar el reloj de la simulación. El motivo es el resto de la línea.

    -- @programa:<var> <archivo.csv> <emitida_por> <clave> <momento|-> <motivo…>
        Igual, pero emite «<var> := nexo.cad_registrar_programa(...);» para usarlo
        dentro de un bloque do $$ declare <var> jsonb; ... $$.

    -- @verificar
        Se reemplaza por verificar_cadena.sql y verificar_motor.sql (por ejemplo,
        antes de borrar datos maestros que el archivo agregó).
"""
import argparse
import re
import sys
from pathlib import Path

import onboarding

AQUI = Path(__file__).resolve().parent
SQL = AQUI / "sql"
PRUEBAS = SQL / "pruebas"
CAMBIO_MOTOR = SQL / "20261220150000_motor_desfases.sql"
REVERTIR_MOTOR = SQL / "revertir_motor.sql"
VERIFICAR_CADENA = SQL / "verificar_cadena.sql"
VERIFICAR_MOTOR = SQL / "verificar_motor.sql"
VERIFICAR_NEXO = AQUI.parent / "verificar_nexo.sql"

MARCA_PROGRAMA = re.compile(
    r"^(?P<sangria>\s*)--\s*@programa(?::(?P<var>[a-z_][a-z0-9_]*))?\s+(?P<archivo>\S+)\s+(?P<emitida>\S+)\s+"
    r"(?P<clave>\S+)\s+(?P<momento>\d{4}-\d{2}-\d{2} \d{2}:\d{2}|-)\s+(?P<motivo>.+?)\s*$")
MARCA_VERIFICAR = re.compile(r"^\s*--\s*@verificar\s*$")

COMPROBACION_FINAL = r"""
-- No queda ningún objeto del motor y la cadena conserva sus 19 tablas y 7 vistas.
do $ensayo_motor_final$
declare
    t text;
begin
    select string_agg(c.relname || ' (' || c.relkind::text || ')', ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo'
      and c.relname in ('cad_desfase', 'cad_propuesta', 'cad_registro', 'cad_bandeja', 'cad_caso_motor');
    if t is not null then raise exception 'Quedan tablas o vistas del motor: %', t; end if;
    select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ') into t
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'nexo' and p.proname like 'cad\_%';
    if t is not null then raise exception 'Quedan funciones nexo.cad_%%: %', t; end if;
    select string_agg(a.attname, ', ') into t
    from pg_attribute a
    where a.attrelid = 'nexo.cad_caso'::regclass and a.attnum > 0 and not a.attisdropped
      and a.attname in ('estado', 'ciclo', 'creado_por', 'abierto_en', 'cerrado_en', 'motivo_cierre',
                        'revision_cierre');
    if t is not null then raise exception 'Quedan columnas del motor en cad_caso: %', t; end if;
    select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'nexo' and c.relname like 'prueba\_motor%';
    if t is not null then raise exception 'Quedan auxiliares de prueba: %', t; end if;
end
$ensayo_motor_final$;

select (select count(*) from pg_class c join pg_namespace s on s.oid = c.relnamespace
        where s.nspname = 'nexo' and c.relname like 'cad\_%' and c.relkind = 'r') as tablas_cad,
       (select count(*) from pg_class c join pg_namespace s on s.oid = c.relnamespace
        where s.nspname = 'nexo' and c.relname like 'cad\_%' and c.relkind = 'v') as vistas_cad,
       'ensayo del motor: OK' as resultado;
"""


def leer(ruta):
    return Path(ruta).read_text(encoding="utf-8")


def expandir(ruta):
    """Texto del archivo de prueba con los marcadores reemplazados."""
    salida = []
    for n, linea in enumerate(leer(ruta).splitlines(keepends=True), start=1):
        if "@programa" in linea and linea.lstrip().startswith("--"):
            m = MARCA_PROGRAMA.match(linea)
            if not m:
                raise SystemExit(f"{ruta.name}:{n}: marcador @programa mal formado: {linea.strip()}")
            momento = None if m["momento"] == "-" else m["momento"]
            try:
                expr = onboarding.expr_programa(AQUI / m["archivo"], m["emitida"], m["motivo"], m["clave"], momento)
            except onboarding.ErrorPrograma as e:
                raise SystemExit(f"{ruta.name}:{n}: " + "; ".join(e.errores))
            sangria = m["sangria"]
            salida.append(f"{sangria}-- (onboarding.py) {m['archivo']} -> cad_registrar_programa, clave {m['clave']}\n")
            if m["var"]:
                salida.append(f"{sangria}{m['var']} := {expr};\n")
            else:
                salida.append(f"{sangria}select {expr};\n")
        elif MARCA_VERIFICAR.match(linea):
            salida.append(leer(VERIFICAR_CADENA) + "\n" + leer(VERIFICAR_MOTOR) + "\n")
        else:
            salida.append(linea)
    return "".join(salida)


def escenarios(solo=None):
    archivos = sorted(p for p in PRUEBAS.glob("[0-9][0-9]_*.sql") if p.name[:2] not in ("00", "99"))
    if solo:
        archivos = [p for p in archivos if p.name[:2] == solo.zfill(2)]
        if not archivos:
            raise SystemExit(f"No hay escenario {solo} en {PRUEBAS}")
    return archivos


def armar(solo=None, con_nexo=False):
    for ruta in (CAMBIO_MOTOR, REVERTIR_MOTOR, VERIFICAR_CADENA, VERIFICAR_MOTOR):
        if not ruta.exists():
            raise SystemExit(f"Falta {ruta}")
    partes = []

    def paso(titulo, texto):
        partes.append(f"\n-- ===== {titulo} =====\n")
        partes.append(texto if texto.endswith("\n") else texto + "\n")

    paso("cambio del motor", leer(CAMBIO_MOTOR))
    paso("cambio del motor otra vez (idempotencia)", leer(CAMBIO_MOTOR))
    paso("verificar_cadena tras instalar", leer(VERIFICAR_CADENA))
    paso("verificar_motor tras instalar", leer(VERIFICAR_MOTOR))
    paso("preludio de pruebas", leer(PRUEBAS / "00_preludio.sql"))
    for ruta in escenarios(solo):
        nombre = ruta.stem
        paso(f"escenario {nombre}", f"select '=== {nombre} ===' as escenario;\n" + expandir(ruta))
        paso(f"verificar_cadena tras {nombre}", leer(VERIFICAR_CADENA))
        paso(f"verificar_motor tras {nombre}", leer(VERIFICAR_MOTOR))
    paso("cierre de pruebas", leer(PRUEBAS / "99_cierre.sql"))
    paso("reinicio", "select nexo.cad_reiniciar();\n")
    paso("verificar_cadena tras reiniciar", leer(VERIFICAR_CADENA))
    if con_nexo:
        paso("verificar_nexo", leer(VERIFICAR_NEXO))
    paso("reversión del motor", leer(REVERTIR_MOTOR))
    paso("verificar_cadena tras revertir", leer(VERIFICAR_CADENA))
    paso("comprobación final", COMPROBACION_FINAL)
    return "".join(partes)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("salida", type=Path, help="archivo .sql de salida (fuera del repo)")
    parser.add_argument("--solo", help="arma un solo escenario, por su número (por ejemplo 05)")
    parser.add_argument("--con-nexo", action="store_true", help="incluye supabase/verificar_nexo.sql (base compartida)")
    args = parser.parse_args(argv)
    try:
        args.salida.resolve().relative_to(AQUI.parent.parent)
        print(f"Aviso: {args.salida} queda dentro del repositorio", file=sys.stderr)
    except ValueError:
        pass
    texto = armar(args.solo, args.con_nexo)
    args.salida.write_text(texto, encoding="utf-8")
    print(f"Escrito {args.salida}: {len(escenarios(args.solo))} escenario(s), {texto.count(chr(10))} líneas")
    return 0


if __name__ == "__main__":
    sys.exit(main())
