"""Extrae la capa «documentación tipo» desde los libros de los organizadores.

Lee el proyecto A (Edificio Mirador Los Aromos) del paquete Hack 2026 CChC y
escribe los CSV entrada/tipo_*.csv. Cada fila lleva en «origen» el archivo, la
hoja y la fila del libro. No inventa valores: copia celdas tal como están.

Uso:
    python extraer_tipo.py /ruta/a/A_Edificio_Mirador_Los_Aromos_14p

Requiere openpyxl (solo este script; cargar.py usa la biblioteca estándar).
"""
import csv
import sys
from datetime import date, datetime
from pathlib import Path

import openpyxl

AQUI = Path(__file__).resolve().parent
SALIDA = AQUI / "entrada"
GANTT = "02_Carta_Gantt_A_Edificio_Mirador_Los_Aromos.xlsx"
PRESUPUESTO = "01_Presupuesto_A_Edificio_Mirador_Los_Aromos.xlsx"

# Obra gruesa pisos 1 a 14 y losa cubierta (15-30) y terminaciones pisos 1 a 7 (31-65).
IDS_PROGRAMA = set(range(15, 66))
PARTIDAS = {"4.1"}
APUS = {"TB"}


def texto(valor):
    """Convierte una celda a texto CSV: fecha ISO y coma decimal."""
    if valor is None:
        return ""
    if isinstance(valor, datetime):
        return valor.date().isoformat()
    if isinstance(valor, date):
        return valor.isoformat()
    if isinstance(valor, float):
        if valor.is_integer():
            return str(int(valor))
        return repr(valor).replace(".", ",")
    return str(valor).strip()


def escribir(nombre, cabecera, filas):
    ruta = SALIDA / nombre
    with ruta.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(cabecera)
        w.writerows(filas)
    print(f"{ruta.name}: {len(filas)} filas")


def origen(archivo, hoja, fila):
    return f"{archivo} · {hoja} · fila {fila}"


def extraer(carpeta: Path):
    gantt = openpyxl.load_workbook(carpeta / GANTT, data_only=True)
    presu = openpyxl.load_workbook(carpeta / PRESUPUESTO, data_only=True)

    # Programa: encabezado en la fila 7, datos desde la 8, columnas A..O.
    ws = gantt["Programa"]
    cabecera = [texto(ws.cell(7, c).value) for c in range(1, 16)]
    if cabecera[0] != "ID" or cabecera[14] != "Costo (UF)":
        raise SystemExit("El libro de la carta Gantt no tiene el formato esperado")
    filas = []
    for r in range(8, ws.max_row + 1):
        ident = ws.cell(r, 1).value
        if isinstance(ident, int) and ident in IDS_PROGRAMA:
            filas.append([texto(ws.cell(r, c).value) for c in range(1, 16)]
                         + [origen(GANTT, "Programa", r)])
    escribir("tipo_programa.csv", cabecera + ["origen"], filas)

    obra = [
        ["nombre_y_ubicacion", texto(ws.cell(2, 1).value), origen(GANTT, "Programa", 2)],
        ["inicio_obra", texto(ws.cell(5, 3).value), origen(GANTT, "Programa", 5) + " · C5"],
        ["fecha_corte", texto(ws.cell(5, 6).value), origen(GANTT, "Programa", 5) + " · F5"],
        ["termino_programado", texto(ws.cell(5, 9).value), origen(GANTT, "Programa", 5) + " · I5"],
        ["calendario", texto(ws.cell(3, 1).value), origen(GANTT, "Programa", 3)],
    ]
    escribir("tipo_obra.csv", ["campo", "valor", "origen"], obra)

    ws = gantt["Feriados"]
    feriados = [[texto(ws.cell(r, 1).value), origen(GANTT, "Feriados", r)]
                for r in range(2, ws.max_row + 1) if ws.cell(r, 1).value is not None]
    escribir("tipo_feriados.csv", ["fecha", "origen"], feriados)

    ws = presu["Parámetros"]
    cab = [texto(ws.cell(6, c).value) for c in range(1, 6)]
    params = [[texto(ws.cell(r, c).value) for c in range(1, 6)] + [origen(PRESUPUESTO, "Parámetros", r)]
              for r in range(7, ws.max_row + 1) if ws.cell(r, 1).value]
    escribir("tipo_parametros.csv", cab + ["origen"], params)

    # Partida: presupuesto (cantidad, P.U.) y cubicación (criterio) de la misma fila de ítem.
    ws_p, ws_c = presu["Presupuesto"], presu["Cubicaciones"]
    criterios = {texto(ws_c.cell(r, 1).value): (texto(ws_c.cell(r, 4).value), r)
                 for r in range(7, ws_c.max_row + 1)}
    partidas = []
    for r in range(7, ws_p.max_row + 1):
        item = texto(ws_p.cell(r, 1).value)
        if item in PARTIDAS:
            criterio, rc = criterios[item]
            partidas.append([item] + [texto(ws_p.cell(r, c).value) for c in (2, 3, 4, 5, 6, 9)]
                            + [criterio, origen(PRESUPUESTO, "Presupuesto", r) + "; "
                               + origen(PRESUPUESTO, "Cubicaciones", rc)])
    escribir("tipo_partidas.csv", ["Ítem", "Descripción", "Unidad", "Cantidad", "P.U. (UF)",
                                   "Total (UF)", "Nota", "Criterio de cubicación", "origen"], partidas)

    ws = presu["APU"]
    apu, actual, titulo = [], None, None
    for r in range(1, ws.max_row + 1):
        a, b = ws.cell(r, 1).value, ws.cell(r, 2).value
        if a:
            actual, titulo = texto(a), texto(b)
            continue
        if actual in APUS and b and b != "Recurso" and ws.cell(r, 3).value:
            apu.append([actual, titulo] + [texto(ws.cell(r, c).value) for c in range(2, 7)]
                       + [origen(PRESUPUESTO, "APU", r)])
    escribir("tipo_apu.csv", ["APU", "Título", "Recurso", "Unidad", "Cantidad", "Precio unit. $",
                              "Subtotal $", "origen"], apu)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    extraer(Path(sys.argv[1]))
