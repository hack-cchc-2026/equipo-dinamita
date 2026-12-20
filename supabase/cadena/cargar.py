"""Valida la carpeta entrada/ y escribe la semilla SQL de la cadena de valor.

Uso:
    python cargar.py                 valida y escribe sql/semilla.sql y el cambio
    python cargar.py --ensayo RUTA   además arma un archivo de ensayo completo

Formato de entrada: CSV UTF-8 separado por «;», coma decimal, fechas AAAA-MM-DD
y horas AAAA-MM-DD HH:MM en hora de Santiago. Solo biblioteca estándar.
"""
import argparse
import ast
import csv
import math
import re
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path

AQUI = Path(__file__).resolve().parent
ENTRADA = AQUI / "entrada"
SQL = AQUI / "sql"
CAMBIO = "20261220120000_cadena_mirador.sql"
ZONA = "America/Santiago"

ARCHIVOS = [
    "tipo_obra", "tipo_feriados", "tipo_parametros", "tipo_partidas", "tipo_apu", "tipo_programa",
    "obra", "empresas", "contactos", "materiales", "cubicacion_frentes", "plan_abastecimiento_oc",
    "plan_abastecimiento_entregas", "recepciones_previas", "inventario", "reservas",
    "piezas_por_frente", "carga_planta", "casos",
]
ROLES = {"bodega", "terreno", "compras", "oficina_tecnica", "administracion", "proveedor", "planta",
         "subcontrato", "agente"}
TIPOS_EMPRESA = {"mandante", "constructora", "proveedor", "planta", "subcontrato"}
TRANSPORTES = {"programado", "en_planta", "en_ruta", "entregado"}
PIEZA = re.compile(r"^[A-Z][0-9]{1,2}$")
REVISION = re.compile(r"^[A-Z]$")
RUT = re.compile(r"^(\d{1,2})\.(\d{3})\.(\d{3})-([0-9K])$")
TELEFONO = re.compile(r"^\+56 9 0000 \d{4}$")


class Fila(dict):
    """Fila de CSV que recuerda su archivo y número de línea."""
    archivo = ""
    linea = 0

    def donde(self):
        return f"{self.archivo}:{self.linea}"


def leer_entrada(carpeta=ENTRADA):
    datos = {}
    for nombre in ARCHIVOS:
        ruta = Path(carpeta) / f"{nombre}.csv"
        if not ruta.exists():
            raise SystemExit(f"Falta el archivo {ruta.name} en {carpeta}")
        with ruta.open(encoding="utf-8", newline="") as f:
            lector = csv.DictReader(f, delimiter=";")
            filas = []
            for i, crudo in enumerate(lector, start=2):
                fila = Fila({k.strip(): (v or "").strip() for k, v in crudo.items() if k is not None})
                fila.archivo, fila.linea = ruta.name, i
                if None in crudo:
                    fila["__sobrante"] = "sí"
                filas.append(fila)
        datos[nombre] = filas
    return datos


# --- Conversión de campos -------------------------------------------------------------------

class Validador:
    def __init__(self):
        self.errores = []

    def error(self, fila, mensaje=None):
        """Registra un error de una fila, o un error de archivo si solo llega el mensaje."""
        if mensaje is None:
            self.errores.append(fila)
        else:
            self.errores.append(f"{fila.donde()}: {mensaje}")

    def requerido(self, fila, campo):
        valor = fila.get(campo, "")
        if valor == "":
            self.error(fila, f"falta el valor de «{campo}»")
        return valor

    def entero(self, fila, campo, minimo=None, opcional=False):
        valor = fila.get(campo, "")
        if valor == "" and opcional:
            return None
        if not re.fullmatch(r"-?\d+", valor):
            self.error(fila, f"«{campo}» debe ser un número entero y dice «{valor}»")
            return None
        n = int(valor)
        if minimo is not None and n < minimo:
            self.error(fila, f"«{campo}» debe ser al menos {minimo} y dice {n}")
        return n

    def decimal(self, fila, campo, opcional=False):
        valor = fila.get(campo, "")
        if valor == "" and opcional:
            return None
        try:
            return float(valor.replace(".", "").replace(",", ".")) if "," in valor else float(valor)
        except ValueError:
            self.error(fila, f"«{campo}» debe ser un número con coma decimal y dice «{valor}»")
            return None

    def fecha(self, fila, campo, opcional=False):
        valor = fila.get(campo, "")
        if valor == "" and opcional:
            return None
        try:
            return date.fromisoformat(valor)
        except ValueError:
            self.error(fila, f"«{campo}» debe ser una fecha AAAA-MM-DD y dice «{valor}»")
            return None

    def fecha_hora(self, fila, campo, opcional=False):
        valor = fila.get(campo, "")
        if valor == "" and opcional:
            return None
        try:
            return datetime.strptime(valor, "%Y-%m-%d %H:%M")
        except ValueError:
            self.error(fila, f"«{campo}» debe ser AAAA-MM-DD HH:MM (hora de Santiago) y dice «{valor}»")
            return None

    def hora(self, fila, campo, opcional=False):
        valor = fila.get(campo, "")
        if valor == "" and opcional:
            return None
        try:
            return time.fromisoformat(valor)
        except ValueError:
            self.error(fila, f"«{campo}» debe ser una hora HH:MM y dice «{valor}»")
            return None

    def si_no(self, fila, campo):
        valor = fila.get(campo, "").lower()
        if valor not in ("sí", "si", "no"):
            self.error(fila, f"«{campo}» debe ser sí o no y dice «{fila.get(campo, '')}»")
        return valor in ("sí", "si")


def digito_rut(cuerpo):
    suma, factor = 0, 2
    for c in reversed(str(cuerpo)):
        suma += int(c) * factor
        factor = 2 if factor == 7 else factor + 1
    resto = 11 - suma % 11
    return {11: "0", 10: "K"}.get(resto, str(resto))


def evaluar(expresion, variables):
    """Evalúa un criterio de cubicación del paquete (solo + - * / y códigos de parámetros)."""
    def ev(nodo):
        if isinstance(nodo, ast.Expression):
            return ev(nodo.body)
        if isinstance(nodo, ast.Constant) and isinstance(nodo.value, (int, float)):
            return float(nodo.value)
        if isinstance(nodo, ast.Name):
            if nodo.id not in variables:
                raise ValueError(f"el parámetro «{nodo.id}» no existe en tipo_parametros.csv")
            return variables[nodo.id]
        if isinstance(nodo, ast.UnaryOp) and isinstance(nodo.op, ast.USub):
            return -ev(nodo.operand)
        if isinstance(nodo, ast.BinOp) and isinstance(nodo.op, (ast.Add, ast.Sub, ast.Mult, ast.Div)):
            a, b = ev(nodo.left), ev(nodo.right)
            return {ast.Add: a + b, ast.Sub: a - b, ast.Mult: a * b}.get(type(nodo.op), a / b if b else math.inf)
        raise ValueError(f"expresión no permitida: «{expresion}»")
    return ev(ast.parse(expresion, mode="eval"))


def duracion(t):
    return None if t is None else timedelta(hours=t.hour, minutes=t.minute)


def dia_habil(d, feriados):
    return d.weekday() < 5 and d not in feriados


def sumar_habiles(d, n, feriados):
    while n > 0:
        d += timedelta(days=1)
        if dia_habil(d, feriados):
            n -= 1
    return d


# --- Validación -----------------------------------------------------------------------------

def validar(datos):
    """Devuelve (modelo, errores). El modelo solo es usable si no hay errores."""
    v = Validador()
    m = {}

    for nombre, filas in datos.items():
        for f in filas:
            if "__sobrante" in f:
                v.error(f, "la fila tiene más columnas que la cabecera; revisar separadores «;»")

    # Obra: valores del paquete y parámetros propios.
    tipo_obra = {f["campo"]: f for f in datos["tipo_obra"]}
    obra = {f["campo"]: f for f in datos["obra"]}
    for campo in ("nombre_y_ubicacion", "inicio_obra", "fecha_corte", "termino_programado"):
        if campo not in tipo_obra:
            v.error(f"tipo_obra.csv: falta el campo {campo}")
    for campo in ("id", "direccion", "mandante", "constructora", "zona_horaria", "ahora", "jornada_inicio",
                  "recepcion_desde", "recepcion_hasta", "traslado_a_piso"):
        if campo not in obra:
            v.error(f"obra.csv: falta el campo {campo}")
    if v.errores:
        return None, v.errores
    nombre_ubic = tipo_obra["nombre_y_ubicacion"]["valor"]
    partes = re.match(r"^(.+?) – (.+?), (.+)$", nombre_ubic)
    if not partes:
        v.error(tipo_obra["nombre_y_ubicacion"], f"no se reconoce «nombre – comuna, región» en «{nombre_ubic}»")
        return None, v.errores
    ahora = v.fecha_hora(obra["ahora"], "valor")
    corte = v.fecha(tipo_obra["fecha_corte"], "valor")
    if ahora and corte and ahora.date() != corte:
        v.error(obra["ahora"], f"el reloj ({ahora.date()}) debe ser la fecha de corte del paquete ({corte})")
    if obra["zona_horaria"]["valor"] != ZONA:
        v.error(obra["zona_horaria"], f"la zona horaria debe ser {ZONA}")
    m["obra"] = {
        "id": obra["id"]["valor"], "nombre": partes.group(1), "comuna": partes.group(2),
        "region": partes.group(3), "direccion": obra["direccion"]["valor"],
        "mandante": obra["mandante"]["valor"], "constructora": obra["constructora"]["valor"],
        "zona_horaria": ZONA, "inicio_obra": v.fecha(tipo_obra["inicio_obra"], "valor"),
        "fecha_corte": corte, "termino_programado": v.fecha(tipo_obra["termino_programado"], "valor"),
        "ahora": ahora, "jornada_inicio": v.hora(obra["jornada_inicio"], "valor"),
        "recepcion_desde": v.hora(obra["recepcion_desde"], "valor"),
        "recepcion_hasta": v.hora(obra["recepcion_hasta"], "valor"),
        "traslado_a_piso": duracion(v.hora(obra["traslado_a_piso"], "valor")),
        "origen": "; ".join(f"{f['campo']}: {f['origen']}" for f in datos["tipo_obra"] + datos["obra"]),
    }

    # Calendario.
    feriados = {}
    for f in datos["tipo_feriados"]:
        d = v.fecha(f, "fecha")
        if d in feriados:
            v.error(f, f"feriado repetido {d}")
        elif d:
            feriados[d] = f["origen"]
    m["feriados"] = feriados

    def habil(fila, campo, valor):
        if valor is None:
            return
        d = valor.date() if isinstance(valor, datetime) else valor
        if not dia_habil(d, feriados):
            motivo = "feriado" if d in feriados else "fin de semana"
            v.error(fila, f"«{campo}» cae en día no hábil ({d}, {motivo})")

    # Parámetros, partida y APU del paquete.
    params = {}
    for f in datos["tipo_parametros"]:
        valor = v.decimal(f, "Valor")
        if f["Código"] in params:
            v.error(f, f"parámetro repetido {f['Código']}")
        params[f["Código"]] = valor
    partidas = {}
    for f in datos["tipo_partidas"]:
        cantidad = v.decimal(f, "Cantidad")
        try:
            total = evaluar(f["Criterio de cubicación"], params)
            if cantidad is not None and abs(total - cantidad) > 0.01:
                v.error(f, f"el criterio {f['Criterio de cubicación']} da {total:.2f} y la partida dice {cantidad}")
        except ValueError as e:
            v.error(f, str(e))
        partidas[f["Ítem"]] = f
    apu = {}
    for f in datos["tipo_apu"]:
        apu[(f["APU"], f["Recurso"])] = (v.decimal(f, "Cantidad"), v.decimal(f, "Precio unit. $"), f)

    # Programa (línea base del paquete). Se comprueba que Fin = WORKDAY(Inicio, Dur-1).
    actividades = {}
    for f in datos["tipo_programa"]:
        ident = v.entero(f, "ID", minimo=1)
        inicio, fin = v.fecha(f, "Inicio"), v.fecha(f, "Fin")
        dur = v.entero(f, "Dur. (dh)", minimo=0)
        if ident in actividades:
            v.error(f, f"actividad repetida ID {ident}")
            continue
        habil(f, "Inicio", inicio)
        habil(f, "Fin", fin)
        if inicio and fin and dur:
            esperado = sumar_habiles(inicio, dur - 1, feriados)
            if esperado != fin:
                v.error(f, f"con {dur} dh desde {inicio} el fin es {esperado} y el programa dice {fin}")
        if f["Crítica"] not in ("Sí", "No"):
            v.error(f, f"«Crítica» debe ser Sí o No y dice «{f['Crítica']}»")
        actividades[ident] = {
            "id": ident, "edt": v.requerido(f, "EDT"), "nombre": v.requerido(f, "Actividad"), "dur_dh": dur,
            "predecesoras": f["Predecesoras"] or None, "inicio": inicio, "fin": fin,
            "holgura_dh": v.entero(f, "Holgura (dh)"), "critica": f["Crítica"] == "Sí",
            "costo_uf": v.decimal(f, "Costo (UF)", opcional=True), "origen": v.requerido(f, "origen"),
        }
    m["actividades"] = actividades

    # Empresas y contactos.
    empresas = {}
    for f in datos["empresas"]:
        rut = f["rut"]
        g = RUT.match(rut)
        if not g:
            v.error(f, f"RUT «{rut}» no tiene el formato 12.345.678-9")
        elif digito_rut(g.group(1) + g.group(2) + g.group(3)) != g.group(4):
            v.error(f, f"RUT «{rut}»: el dígito verificador no corresponde")
        if rut in empresas:
            v.error(f, f"RUT repetido {rut}")
        if f["tipo"] not in TIPOS_EMPRESA:
            v.error(f, f"tipo de empresa desconocido «{f['tipo']}»")
        if not v.si_no(f, "rut_ficticio"):
            v.error(f, "solo se aceptan RUT marcados como ficticios")
        if "(ficticia)" not in f["razon_social"]:
            v.error(f, "la razón social debe llevar la marca «(ficticia)»")
        if f["capa"] not in ("tipo", "dinamita"):
            v.error(f, f"capa desconocida «{f['capa']}»")
        empresas[rut] = f
    m["empresas"] = empresas
    personas = {}
    for f in datos["contactos"]:
        if f["id"] in personas:
            v.error(f, f"contacto repetido {f['id']}")
        if f["rol"] not in ROLES:
            v.error(f, f"rol desconocido «{f['rol']}»")
        if f["empresa_rut"] and f["empresa_rut"] not in empresas:
            v.error(f, f"la empresa {f['empresa_rut']} no está en empresas.csv")
        ficticio = v.si_no(f, "telefono_ficticio")
        if f["telefono"]:
            if not ficticio or not TELEFONO.match(f["telefono"]):
                v.error(f, f"el teléfono «{f['telefono']}» debe ser ficticio, con la forma +56 9 0000 NNNN")
        personas[f["id"]] = {**f, "telefono_ficticio": ficticio,
                             "tope": v.entero(f, "tope_recargo_clp", minimo=0, opcional=True)}
    m["personas"] = personas

    def persona(fila, campo):
        if fila.get(campo) not in personas:
            v.error(fila, f"«{campo}» = «{fila.get(campo)}» no está en contactos.csv")

    # Materiales: rendimiento y precio salen del APU; el reparto ST/RH del criterio.
    materiales = {}
    for f in datos["materiales"]:
        sku = f["sku"]
        if sku in materiales:
            v.error(f, f"material repetido {sku}")
        item = {"sku": sku, "descripcion": v.requerido(f, "descripcion"), "unidad": v.requerido(f, "unidad"),
                "partida": f["partida"] or None, "rendimiento": None, "contenido_m2": None, "fraccion": None,
                "precio": v.entero(f, "precio_unit_clp", minimo=1, opcional=True), "origen": f["origen"]}
        if f["partida"]:
            if f["partida"] not in partidas:
                v.error(f, f"la partida {f['partida']} no está en tipo_partidas.csv")
            clave = (f["apu"], f["recurso_apu"])
            if clave not in apu:
                v.error(f, f"el recurso «{f['recurso_apu']}» del APU {f['apu']} no está en tipo_apu.csv")
            else:
                rendimiento, precio_m2, _ = apu[clave]
                contenido = v.decimal(f, "contenido_m2")
                try:
                    fraccion = round(evaluar(f["fraccion_criterio"], params), 6)
                except ValueError as e:
                    v.error(f, str(e))
                    fraccion = None
                if fraccion is not None and not 0 < fraccion <= 1:
                    v.error(f, f"el reparto {f['fraccion_criterio']} da {fraccion}, fuera de (0, 1]")
                item.update(rendimiento=rendimiento, contenido_m2=contenido, fraccion=fraccion)
                if contenido and precio_m2:
                    item["precio"] = round(precio_m2 * contenido)
        if item["precio"] is None:
            v.error(f, "falta el precio: indicar precio_unit_clp o un recurso del APU")
        materiales[sku] = item
    fracciones = {}
    for it in materiales.values():
        if it["partida"]:
            fracciones[it["partida"]] = fracciones.get(it["partida"], 0) + (it["fraccion"] or 0)
    for partida, suma in fracciones.items():
        if abs(suma - 1) > 1e-6:
            v.error(f"materiales.csv: los repartos de la partida {partida} suman {suma}, no 1")
    m["materiales"] = materiales

    # Cubicación por frente: criterio del paquete con pis_eq = factor del piso.
    cubicacion = {}
    for f in datos["cubicacion_frentes"]:
        ident = v.entero(f, "actividad_id")
        if ident not in actividades:
            v.error(f, f"la actividad {ident} no está en tipo_programa.csv")
        if ident in cubicacion:
            v.error(f, f"actividad repetida {ident}")
        partida = partidas.get(f["partida"])
        if not partida:
            v.error(f, f"la partida {f['partida']} no está en tipo_partidas.csv")
            continue
        factor, avance = v.decimal(f, "factor_piso"), v.decimal(f, "avance")
        if avance is not None and not 0 <= avance <= 1:
            v.error(f, f"el avance debe estar entre 0 y 1 y dice {avance}")
        criterio = partida["Criterio de cubicación"]
        m2 = round(evaluar(criterio, {**params, "pis_eq": factor}), 4) if factor else None
        cubicacion[ident] = {"actividad_id": ident, "partida": f["partida"], "m2": m2, "avance": avance,
                             "criterio": f"{criterio} con pis_eq = {f['factor_piso']}",
                             "origen": partida["origen"] + "; avance: " + f["origen_avance"]}
    m["cubicacion"] = cubicacion

    # Órdenes de compra.
    ocs, lineas = {}, {}
    for f in datos["plan_abastecimiento_oc"]:
        clave = (f["oc"], v.entero(f, "linea", minimo=1))
        if clave in lineas:
            v.error(f, f"línea repetida {clave[0]} línea {clave[1]}")
        if not re.fullmatch(r"OC-\d{4}", f["oc"]):
            v.error(f, f"el código de OC «{f['oc']}» debe tener la forma OC-1234")
        if f["proveedor_rut"] not in empresas:
            v.error(f, f"el proveedor {f['proveedor_rut']} no está en empresas.csv")
        elif empresas[f["proveedor_rut"]]["tipo"] not in ("proveedor", "planta"):
            v.error(f, f"{f['proveedor_rut']} no es proveedor ni planta")
        persona(f, "comprador_id")
        if f["sku"] not in materiales:
            v.error(f, f"el material {f['sku']} no está en materiales.csv")
        cabecera = {k: f[k] for k in ("proveedor_rut", "comprador_id", "emitida", "condicion_pago",
                                      "lugar_entrega", "hora_corte_cambio", "regla_aviso", "lead_time_dh")}
        if f["oc"] in ocs and ocs[f["oc"]]["crudo"] != cabecera:
            v.error(f, f"la cabecera de {f['oc']} no coincide con su primera línea")
        if f["oc"] not in ocs:
            emitida = v.fecha(f, "emitida")
            habil(f, "emitida", emitida)
            ocs[f["oc"]] = {"codigo": f["oc"], "crudo": cabecera, "emitida": emitida,
                            "hora_corte": v.hora(f, "hora_corte_cambio", opcional=True),
                            "lead": v.entero(f, "lead_time_dh", minimo=1), **cabecera}
        lineas[clave] = {"oc": f["oc"], "linea": clave[1], "sku": f["sku"],
                         "cantidad": v.entero(f, "cantidad", minimo=1),
                         "precio": v.entero(f, "precio_unit_clp", minimo=1)}
    m["ocs"], m["lineas"] = ocs, lineas

    entregas = {}
    for f in datos["plan_abastecimiento_entregas"]:
        ident = f["entrega"]
        if ident in entregas:
            v.error(f, f"entrega repetida {ident}")
        clave = (f["oc"], v.entero(f, "linea", minimo=1))
        if clave not in lineas:
            v.error(f, f"la línea {clave[1]} de {clave[0]} no está en plan_abastecimiento_oc.csv")
        llegada = v.fecha_hora(f, "llegada")
        habil(f, "llegada", llegada)
        corte_cambio = v.fecha_hora(f, "corte_cambio", opcional=True)
        hora_uso = v.fecha_hora(f, "hora_uso", opcional=True)
        habil(f, "hora_uso", hora_uso)
        if corte_cambio and llegada and corte_cambio >= llegada:
            v.error(f, "el corte para cambiar la carga debe ser anterior a la llegada")
        if hora_uso and llegada and hora_uso <= llegada:
            v.error(f, "la hora de uso debe ser posterior a la llegada")
        actividad = v.entero(f, "actividad_id", opcional=True)
        if actividad is not None and actividad not in actividades:
            v.error(f, f"la actividad {actividad} no está en tipo_programa.csv")
        if f["transporte"] not in TRANSPORTES:
            v.error(f, f"estado de transporte desconocido «{f['transporte']}»")
        if clave[0] in ocs and ocs[clave[0]]["hora_corte"] is None and corte_cambio is None:
            v.error(f, "sin hora de corte en la OC, la entrega debe indicar corte_cambio")
        entregas[ident] = {"id": ident, "oc": clave[0], "linea": clave[1],
                           "cantidad": v.entero(f, "cantidad", minimo=1), "llegada": llegada,
                           "actividad_id": actividad, "frente": f["frente"] or None,
                           "corte_cambio": corte_cambio, "hora_uso": hora_uso, "transporte": f["transporte"]}
    for clave, linea in lineas.items():
        total = sum(e["cantidad"] or 0 for e in entregas.values() if (e["oc"], e["linea"]) == clave)
        if linea["cantidad"] is not None and total != linea["cantidad"]:
            v.error(f"plan_abastecimiento_entregas.csv: las entregas de {clave[0]} línea {clave[1]} suman "
                    f"{total} y la OC dice {linea['cantidad']}")
    m["entregas"] = entregas

    recepciones = []
    vistas = set()
    for f in datos["recepciones_previas"]:
        clave = (f["proveedor_rut"], f["folio"], f["entrega"])
        if clave in vistas:
            v.error(f, f"la guía {f['folio']} ya se registró para {f['entrega']}")
        vistas.add(clave)
        e = entregas.get(f["entrega"])
        if not e:
            v.error(f, f"la entrega {f['entrega']} no está en plan_abastecimiento_entregas.csv")
            continue
        if ocs.get(e["oc"], {}).get("proveedor_rut") != f["proveedor_rut"]:
            v.error(f, f"la guía {f['folio']} no es del proveedor de {e['oc']}")
        if f["tramo"] not in ("base", "adelanto", "saldo"):
            v.error(f, f"tramo desconocido «{f['tramo']}»; se espera base, adelanto o saldo")
        despachado = v.entero(f, "despachado", minimo=1)
        aceptado = v.entero(f, "aceptado", minimo=0)
        rechazado = v.entero(f, "rechazado", minimo=0)
        if None not in (despachado, aceptado, rechazado) and aceptado + rechazado > despachado:
            v.error(f, "aceptado + rechazado supera lo despachado")
        if rechazado and not f["motivo"]:
            v.error(f, "un rechazo necesita motivo")
        momento = v.fecha_hora(f, "momento")
        habil(f, "momento", momento)
        if momento and ahora and momento > ahora:
            v.error(f, "una recepción previa no puede ser posterior al reloj de la simulación")
        persona(f, "recibe_id")
        recepciones.append({"proveedor_rut": f["proveedor_rut"], "folio": v.entero(f, "folio", minimo=1),
                            "entrega_id": f["entrega"], "tramo": f["tramo"], "despachado": despachado,
                            "aceptado": aceptado, "rechazado": rechazado, "motivo": f["motivo"] or None,
                            "momento": momento, "recibe_id": f["recibe_id"], "evidencia": f["evidencia"]})
    for e in entregas.values():
        aceptado = sum(r["aceptado"] or 0 for r in recepciones if r["entrega_id"] == e["id"])
        if e["cantidad"] and aceptado > e["cantidad"]:
            v.error(f"recepciones_previas.csv: {e['id']} recibe {aceptado} y la entrega es de {e['cantidad']}")
    m["recepciones"] = recepciones

    stock, ubicaciones = [], set()
    for f in datos["inventario"]:
        if f["sku"] not in materiales:
            v.error(f, f"el material {f['sku']} no está en materiales.csv")
        if (f["sku"], f["ubicacion"]) in ubicaciones:
            v.error(f, f"{f['sku']} se contó dos veces en «{f['ubicacion']}»")
        ubicaciones.add((f["sku"], f["ubicacion"]))
        contado = v.fecha_hora(f, "contado_en")
        if contado and ahora and contado > ahora:
            v.error(f, "el conteo no puede ser posterior al reloj de la simulación")
        persona(f, "contado_por")
        stock.append({"sku": f["sku"], "ubicacion": f["ubicacion"],
                      "fisico_util": v.entero(f, "fisico_util", minimo=0),
                      "bloqueado": v.entero(f, "bloqueado", minimo=0), "contado_en": contado,
                      "contado_por": f["contado_por"]})
    m["stock"] = stock

    reservas, ids = [], set()
    for f in datos["reservas"]:
        if f["reserva"] in ids:
            v.error(f, f"reserva repetida {f['reserva']}")
        ids.add(f["reserva"])
        actividad = v.entero(f, "actividad_id")
        if actividad not in actividades:
            v.error(f, f"la actividad {actividad} no está en tipo_programa.csv")
        if f["sku"] not in materiales:
            v.error(f, f"el material {f['sku']} no está en materiales.csv")
        persona(f, "creada_por")
        reservas.append({"id": f["reserva"], "actividad_id": actividad, "sku": f["sku"],
                         "cantidad": v.entero(f, "cantidad", minimo=1), "creada": v.fecha_hora(f, "creada"),
                         "creada_por": f["creada_por"], "motivo": v.requerido(f, "motivo")})
    for sku in materiales:
        fisico = sum(s["fisico_util"] or 0 for s in stock if s["sku"] == sku)
        reservado = sum(r["cantidad"] or 0 for r in reservas if r["sku"] == sku)
        if reservado > fisico:
            v.error(f"reservas.csv: se reservan {reservado} de {sku} y solo hay {fisico} útiles en el conteo")
    m["reservas"] = reservas

    # Identidad de piezas: código, frente y revisión.
    piezas = {}
    for f in datos["piezas_por_frente"]:
        clave = (f["oc"], f["pieza"])
        if f["oc"] not in ocs:
            v.error(f, f"la OC {f['oc']} no está en plan_abastecimiento_oc.csv")
        if not PIEZA.match(f["pieza"]):
            v.error(f, f"código de pieza «{f['pieza']}» no válido; se espera letra de frente y número, p. ej. A10")
        elif f["pieza"][0] != f["frente"]:
            v.error(f, f"la pieza {f['pieza']} no pertenece al frente {f['frente']}")
        if not REVISION.match(f["revision"]):
            v.error(f, f"revisión «{f['revision']}» no válida; se espera una letra")
        if clave in piezas:
            v.error(f, f"la pieza {f['pieza']} aparece dos veces en {f['oc']}")
        piezas[clave] = {"oc": f["oc"], "pieza": f["pieza"], "frente": f["frente"],
                         "frente_descripcion": f["frente_descripcion"], "revision": f["revision"],
                         "plano": f["plano"], "descripcion": f["descripcion"],
                         "peso_kg": v.entero(f, "peso_kg", minimo=1)}
    for oc in {p["oc"] for p in piezas.values()}:
        total = sum(l["cantidad"] or 0 for (o, _), l in lineas.items() if o == oc)
        n = sum(1 for p in piezas.values() if p["oc"] == oc)
        if n != total:
            v.error(f"piezas_por_frente.csv: {oc} lista {n} piezas y la OC es por {total}")
    m["piezas"] = piezas

    carga, vistas = [], set()
    for f in datos["carga_planta"]:
        e = entregas.get(f["entrega"])
        version = v.entero(f, "version", minimo=1)
        if not e:
            v.error(f, f"la entrega {f['entrega']} no está en plan_abastecimiento_entregas.csv")
            continue
        if not PIEZA.match(f["pieza"]) or not REVISION.match(f["revision"]):
            v.error(f, f"pieza «{f['pieza']}» o revisión «{f['revision']}» con formato no válido")
        if (f["entrega"], version, f["pieza"]) in vistas:
            v.error(f, f"la pieza {f['pieza']} aparece dos veces en la carga {f['entrega']} v{version}")
        vistas.add((f["entrega"], version, f["pieza"]))
        if (e["oc"], f["pieza"]) not in piezas:
            v.error(f, f"la pieza {f['pieza']} no figura en la lista de {e['oc']}")
        carga.append({"entrega_id": f["entrega"], "version": version, "pieza": f["pieza"],
                      "revision": f["revision"]})
    for (entrega, version) in {(c["entrega_id"], c["version"]) for c in carga}:
        n = sum(1 for c in carga if (c["entrega_id"], c["version"]) == (entrega, version))
        if entregas[entrega]["cantidad"] and n > entregas[entrega]["cantidad"]:
            v.error(f"carga_planta.csv: la carga {entrega} v{version} trae {n} piezas y se acordaron "
                    f"{entregas[entrega]['cantidad']}")
    m["carga"] = carga

    casos = {}
    for f in datos["casos"]:
        if f["caso"] in casos:
            v.error(f, f"caso repetido {f['caso']}")
        if f["tipo"] not in ("cantidad", "identidad"):
            v.error(f, f"tipo de caso desconocido «{f['tipo']}»")
        if f["oc"] not in ocs:
            v.error(f, f"la OC {f['oc']} no está en plan_abastecimiento_oc.csv")
        actividad = v.entero(f, "actividad_id", opcional=True)
        if f["tipo"] == "cantidad" and actividad not in cubicacion:
            v.error(f, "un caso de cantidad necesita una actividad con cubicación")
        if f["tipo"] == "identidad":
            if f["entrega"] not in entregas:
                v.error(f, f"la entrega {f['entrega']} no está en plan_abastecimiento_entregas.csv")
            if not any(p["oc"] == f["oc"] and p["frente"] == f["frente"] for p in piezas.values()):
                v.error(f, f"no hay piezas del frente {f['frente']} en {f['oc']}")
        casos[f["caso"]] = {"id": f["caso"], "tipo": f["tipo"], "oc": f["oc"], "entrega_id": f["entrega"] or None,
                            "actividad_id": actividad, "frente": f["frente"] or None,
                            "descripcion": f["descripcion"]}
    m["casos"] = casos
    return m, v.errores


# --- Generación de SQL ----------------------------------------------------------------------

def q(valor):
    if valor is None:
        return "null"
    if isinstance(valor, bool):
        return "true" if valor else "false"
    if isinstance(valor, int):
        return str(valor)
    if isinstance(valor, float):
        return repr(round(valor, 6))
    if isinstance(valor, timedelta):
        return f"interval '{int(valor.total_seconds() // 60)} minutes'"
    if isinstance(valor, datetime):
        return f"(timestamp '{valor:%Y-%m-%d %H:%M}' at time zone '{ZONA}')"
    if isinstance(valor, date):
        return f"date '{valor.isoformat()}'"
    if isinstance(valor, time):
        return f"time '{valor:%H:%M}'"
    return "'" + str(valor).replace("'", "''") + "'"


def insertar(tabla, columnas, filas):
    if not filas:
        return ""
    cuerpo = ",\n".join("    (" + ", ".join(q(c) for c in fila) + ")" for fila in filas)
    return f"insert into nexo.{tabla} ({', '.join(columnas)}) values\n{cuerpo};\n"


TABLAS_BORRADO = ["cad_recepcion", "cad_evento_linea", "cad_evento", "cad_caso", "cad_carga_pieza", "cad_pieza",
                  "cad_reserva", "cad_stock", "cad_entrega", "cad_oc_linea", "cad_oc", "cad_material",
                  "cad_cubicacion", "cad_programa", "cad_actividad", "cad_persona", "cad_empresa",
                  "cad_feriado", "cad_obra"]


def generar_sql(m):
    o = m["obra"]
    partes = ["-- Semilla de la cadena de valor. Generado por cargar.py desde entrada/. No editar a mano.\n"
              "-- Borra y vuelve a cargar todas las filas cad_, incluidas las de escenarios: sirve de reinicio.\n"]
    partes += [f"delete from nexo.{t};\n" for t in TABLAS_BORRADO]
    partes.append(insertar("cad_obra", ["id", "nombre", "comuna", "region", "direccion", "mandante", "constructora",
                                        "zona_horaria", "inicio_obra", "fecha_corte", "termino_programado", "ahora",
                                        "jornada_inicio", "recepcion_desde", "recepcion_hasta", "traslado_a_piso",
                                        "origen"],
        [[o["id"], o["nombre"], o["comuna"], o["region"], o["direccion"], o["mandante"], o["constructora"],
          o["zona_horaria"], o["inicio_obra"], o["fecha_corte"], o["termino_programado"], o["ahora"],
          o["jornada_inicio"], o["recepcion_desde"], o["recepcion_hasta"], o["traslado_a_piso"],
          o["origen"]]]))
    partes.append(insertar("cad_feriado", ["fecha", "origen"], [[d, src] for d, src in sorted(m["feriados"].items())]))
    partes.append(insertar("cad_empresa", ["rut", "razon_social", "tipo", "giro", "direccion", "rut_ficticio", "capa",
                                           "origen"],
        [[e["rut"], e["razon_social"], e["tipo"], e["giro"], e["direccion"], True, e["capa"], e["origen"]]
         for e in m["empresas"].values()]))
    partes.append(insertar("cad_persona", ["id", "nombre", "cargo", "rol", "empresa_rut", "telefono",
                                           "telefono_ficticio", "facultad", "tope_recargo_clp"],
        [[p["id"], p["nombre"], p["cargo"], p["rol"], p["empresa_rut"] or None, p["telefono"] or None,
          p["telefono_ficticio"], p["facultad"], p["tope"]] for p in m["personas"].values()]))
    acts = [m["actividades"][k] for k in sorted(m["actividades"])]
    partes.append(insertar("cad_actividad", ["id", "edt", "nombre", "dur_dh", "predecesoras", "inicio", "fin",
                                             "holgura_dh", "critica", "costo_uf", "origen"],
        [[a["id"], a["edt"], a["nombre"], a["dur_dh"], a["predecesoras"], a["inicio"], a["fin"], a["holgura_dh"],
          a["critica"], a["costo_uf"], a["origen"]] for a in acts]))
    partes.append(insertar("cad_programa", ["revision", "actividad_id", "inicio", "fin", "motivo", "capa"],
        [[1, a["id"], datetime.combine(a["inicio"], o["jornada_inicio"]), a["fin"],
          "Línea base de la documentación tipo", "tipo"] for a in acts]))
    partes.append(insertar("cad_cubicacion", ["actividad_id", "partida", "m2", "avance", "criterio", "origen"],
        [[c["actividad_id"], c["partida"], c["m2"], c["avance"], c["criterio"], c["origen"]]
         for _, c in sorted(m["cubicacion"].items())]))
    partes.append(insertar("cad_material", ["sku", "descripcion", "unidad", "partida", "rendimiento", "contenido_m2",
                                            "fraccion", "precio_unit_clp", "origen"],
        [[x["sku"], x["descripcion"], x["unidad"], x["partida"], x["rendimiento"], x["contenido_m2"], x["fraccion"],
          x["precio"], x["origen"]] for x in m["materiales"].values()]))
    partes.append(insertar("cad_oc", ["codigo", "obra_id", "proveedor_rut", "comprador_id", "emitida",
                                      "condicion_pago", "lugar_entrega", "hora_corte_cambio", "regla_aviso",
                                      "lead_time_dh"],
        [[c["codigo"], o["id"], c["proveedor_rut"], c["comprador_id"], c["emitida"], c["condicion_pago"],
          c["lugar_entrega"], c["hora_corte"], c["regla_aviso"], c["lead"]] for c in m["ocs"].values()]))
    partes.append(insertar("cad_oc_linea", ["oc", "linea", "sku", "cantidad", "precio_unit_clp"],
        [[l["oc"], l["linea"], l["sku"], l["cantidad"], l["precio"]] for l in m["lineas"].values()]))
    partes.append(insertar("cad_entrega", ["id", "oc", "linea", "cantidad", "llegada", "actividad_id", "frente",
                                           "corte_cambio", "hora_uso", "transporte"],
        [[e["id"], e["oc"], e["linea"], e["cantidad"], e["llegada"], e["actividad_id"], e["frente"],
          e["corte_cambio"], e["hora_uso"], e["transporte"]] for e in m["entregas"].values()]))
    partes.append(insertar("cad_stock", ["sku", "ubicacion", "fisico_util", "bloqueado", "contado_en", "contado_por"],
        [[s["sku"], s["ubicacion"], s["fisico_util"], s["bloqueado"], s["contado_en"], s["contado_por"]]
         for s in m["stock"]]))
    partes.append(insertar("cad_reserva", ["id", "actividad_id", "sku", "cantidad", "creada", "creada_por", "motivo"],
        [[r["id"], r["actividad_id"], r["sku"], r["cantidad"], r["creada"], r["creada_por"], r["motivo"]]
         for r in m["reservas"]]))
    partes.append(insertar("cad_pieza", ["oc", "pieza", "frente", "frente_descripcion", "revision", "plano",
                                         "descripcion", "peso_kg"],
        [[p["oc"], p["pieza"], p["frente"], p["frente_descripcion"], p["revision"], p["plano"], p["descripcion"],
          p["peso_kg"]] for p in m["piezas"].values()]))
    partes.append(insertar("cad_carga_pieza", ["entrega_id", "version", "pieza", "revision", "capa"],
        [[c["entrega_id"], c["version"], c["pieza"], c["revision"], "dinamita"] for c in m["carga"]]))
    partes.append(insertar("cad_caso", ["id", "tipo", "oc", "entrega_id", "actividad_id", "frente", "descripcion"],
        [[c["id"], c["tipo"], c["oc"], c["entrega_id"], c["actividad_id"], c["frente"], c["descripcion"]]
         for c in m["casos"].values()]))
    partes.append(insertar("cad_recepcion", ["proveedor_rut", "folio", "entrega_id", "tramo", "despachado",
                                             "aceptado", "rechazado", "motivo", "momento", "recibe_id", "evidencia",
                                             "capa"],
        [[r["proveedor_rut"], r["folio"], r["entrega_id"], r["tramo"], r["despachado"], r["aceptado"],
          r["rechazado"], r["motivo"], r["momento"], r["recibe_id"], r["evidencia"], "dinamita"]
         for r in m["recepciones"]]))
    return "".join(partes)


ESCENARIOS = [
    ("Base", []),
    ("C1 adelanto del piso 4", ["c1_adelanto_piso4.sql"]),
    ("C2 solicitud, aprobación v1 y contraoferta", ["c2_contraoferta.sql"]),
    ("C3 aprobación v2 y confirmación", ["c3_confirmacion.sql"]),
    ("C4 recepción con rechazo y guía repetida", ["c4_recepcion.sql"]),
    ("C5 silencio del proveedor", ["limpiar.sql", "c1_adelanto_piso4.sql", "c5_silencio.sql"]),
    ("I1 canje confirmado antes del corte", ["limpiar.sql", "i1_canje.sql"]),
    ("I2 el camión salió", ["limpiar.sql", "i2_camion_salio.sql"]),
]


def armar_ensayo():
    esc = SQL / "escenarios"
    consultas = (esc / "consultas.sql").read_text(encoding="utf-8")
    partes = [(SQL / CAMBIO).read_text(encoding="utf-8"), "\n-- Verificación tras la carga\n",
              (SQL / "verificar_cadena.sql").read_text(encoding="utf-8")]
    for titulo, archivos in ESCENARIOS:
        partes.append(f"\nselect '=== {titulo} ===' as escenario;\n")
        for a in archivos:
            partes.append((esc / a).read_text(encoding="utf-8"))
        partes.append(consultas)
        partes.append((SQL / "verificar_cadena.sql").read_text(encoding="utf-8"))
    partes.append("\n-- Reinicio con la semilla y reversión en la misma transacción\n")
    partes.append((SQL / "semilla.sql").read_text(encoding="utf-8"))
    partes.append((SQL / "verificar_cadena.sql").read_text(encoding="utf-8"))
    # El motor de desfases depende de las tablas cad_: se revierte antes. Su
    # reversión no falla si el motor no está instalado.
    if (SQL / "revertir_motor.sql").exists():
        partes.append((SQL / "revertir_motor.sql").read_text(encoding="utf-8"))
    partes.append((SQL / "revertir_cadena.sql").read_text(encoding="utf-8"))
    partes.append("select count(*) as objetos_cad_restantes from pg_class c join pg_namespace n "
                  "on n.oid = c.relnamespace where n.nspname = 'nexo' and c.relname like 'cad\\_%';\n")
    return "".join(partes)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--entrada", type=Path, default=ENTRADA)
    parser.add_argument("--ensayo", type=Path, help="escribe un archivo de ensayo completo en esta ruta")
    args = parser.parse_args(argv)
    modelo, errores = validar(leer_entrada(args.entrada))
    if errores:
        print(f"La entrada tiene {len(errores)} error(es):", file=sys.stderr)
        for e in errores:
            print("  - " + e, file=sys.stderr)
        return 1
    semilla = generar_sql(modelo)
    (SQL / "semilla.sql").write_text(semilla, encoding="utf-8")
    esquema = (SQL / "esquema.sql").read_text(encoding="utf-8")
    cambio = ("-- Cambio: cadena de valor ficticia (esquema + semilla). Generado por cargar.py.\n"
              "-- Reversión: revertir_cadena.sql. Verificación: verificar_cadena.sql.\n\n" + esquema + "\n" + semilla)
    (SQL / CAMBIO).write_text(cambio, encoding="utf-8")
    n = {k: len(modelo[k]) for k in ("actividades", "feriados", "empresas", "personas", "materiales", "entregas",
                                     "piezas", "carga", "casos")}
    print("Entrada válida: " + ", ".join(f"{v} {k}" for k, v in n.items()))
    print(f"Escrito sql/semilla.sql y sql/{CAMBIO}")
    if args.ensayo:
        args.ensayo.write_text(armar_ensayo(), encoding="utf-8")
        print(f"Escrito el ensayo en {args.ensayo}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
