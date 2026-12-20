"""Pruebas de onboarding.py. Ejecutar con: python3 -m unittest -v (desde supabase/cadena)."""
import io
import json
import re
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

import onboarding

AQUI = Path(__file__).resolve().parent
ENTRADA = AQUI / "entrada"


def json_de(sql):
    """Extrae el arreglo p_filas de la sentencia generada."""
    m = re.search(r"p_filas => '(.*?)'::jsonb", sql, re.S)
    assert m, sql
    return json.loads(m.group(1).replace("''", "'"))


class ProgramaValido(unittest.TestCase):
    def test_rev2_trae_las_51_filas_y_la_46_adelantada(self):
        sql = onboarding.sql_programa(ENTRADA / "programa_rev2.csv", "OTE-01", "Segunda cuadrilla", "prog-rev2")
        filas = json_de(sql)
        self.assertEqual(len(filas), 51)
        self.assertEqual(len({f["ID"] for f in filas}), 51)
        f46 = next(f for f in filas if f["ID"] == 46)
        self.assertEqual(f46, {"ID": 46, "Inicio": "2027-12-20", "Fin": "2027-12-31"})
        self.assertTrue(sql.startswith("select nexo.cad_registrar_programa(p_filas => '"))
        self.assertIn("p_emitida_por => 'OTE-01'", sql)
        self.assertIn("p_clave => 'prog-rev2'", sql)
        self.assertIn("p_momento => null", sql)
        self.assertEqual(sql.count(";"), 1)
        self.assertTrue(sql.rstrip().endswith(");"))

    def test_el_tipo_sin_cambios_trae_la_46_original(self):
        filas = json_de(onboarding.sql_programa(ENTRADA / "tipo_programa.csv", "OTE-01", "m", "k"))
        self.assertEqual(next(f for f in filas if f["ID"] == 46),
                         {"ID": 46, "Inicio": "2027-12-28", "Fin": "2028-01-10"})

    def test_vuelta_atras_es_identica_al_tipo(self):
        a = json_de(onboarding.sql_programa(ENTRADA / "tipo_programa.csv", "OTE-01", "m", "k"))
        b = json_de(onboarding.sql_programa(ENTRADA / "programa_vuelta_atras.csv", "OTE-01", "m", "k"))
        self.assertEqual(a, b)

    def test_piso5_adelanta_46_y_51(self):
        filas = {f["ID"]: f for f in json_de(onboarding.sql_programa(ENTRADA / "programa_piso5.csv", "OTE-01", "m", "k"))}
        self.assertEqual(filas[46]["Inicio"], "2027-12-20")
        self.assertEqual(filas[51], {"ID": 51, "Inicio": "2027-12-22", "Fin": "2028-01-04"})

    def test_momento_en_hora_de_santiago(self):
        sql = onboarding.sql_programa(ENTRADA / "programa_rev2.csv", "OTE-01", "m", "k", "2027-12-15 10:00")
        self.assertIn("p_momento => timestamp '2027-12-15 10:00' at time zone 'America/Santiago'", sql)

    def test_escapa_comillas_simples(self):
        sql = onboarding.sql_programa(ENTRADA / "programa_rev2.csv", "OTE-01", "Piso 4 d'Aromos 'urgente'", "cla've")
        self.assertIn("p_motivo => 'Piso 4 d''Aromos ''urgente'''", sql)
        self.assertIn("p_clave => 'cla''ve'", sql)
        # Fuera de los literales no queda ninguna comilla suelta.
        sin_literales = re.sub(r"'(?:[^']|'')*'", "", sql)
        self.assertNotIn("'", sin_literales)

    def test_main_escribe_el_archivo_de_salida(self):
        with tempfile.TemporaryDirectory() as tmp:
            salida = Path(tmp) / "p.sql"
            with redirect_stderr(io.StringIO()):
                codigo = onboarding.main(["programa", str(ENTRADA / "programa_rev2.csv"), "--emitida-por", "OTE-01",
                                          "--motivo", "m", "--clave", "k", "--salida", str(salida)])
            self.assertEqual(codigo, 0)
            self.assertIn("nexo.cad_registrar_programa(", salida.read_text(encoding="utf-8"))

    def test_main_imprime_por_stdout(self):
        out = io.StringIO()
        with redirect_stdout(out):
            codigo = onboarding.main(["programa", str(ENTRADA / "programa_rev2.csv"), "--emitida-por", "OTE-01",
                                      "--motivo", "m", "--clave", "k"])
        self.assertEqual(codigo, 0)
        self.assertIn("select nexo.cad_registrar_programa(", out.getvalue())


class ProgramaRoto(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.lineas = (ENTRADA / "tipo_programa.csv").read_text(encoding="utf-8").splitlines()

    def tearDown(self):
        self.tmp.cleanup()

    def escribir(self, lineas):
        ruta = Path(self.tmp.name) / "programa.csv"
        ruta.write_text("\n".join(lineas) + "\n", encoding="utf-8")
        return ruta

    def cambiar(self, ident, inicio=None, fin=None, nuevo_id=None):
        lineas = list(self.lineas)
        for i, l in enumerate(lineas):
            partes = l.split(";")
            if partes[0] == str(ident):
                if inicio is not None:
                    partes[5] = inicio
                if fin is not None:
                    partes[6] = fin
                if nuevo_id is not None:
                    partes[0] = nuevo_id
                lineas[i] = ";".join(partes)
                return lineas, i + 1
        raise AssertionError(f"no está el ID {ident}")

    def assertRechaza(self, ruta, texto):
        with self.assertRaises(onboarding.ErrorPrograma) as ctx:
            onboarding.sql_programa(ruta, "OTE-01", "m", "k")
        self.assertTrue(any(texto in e for e in ctx.exception.errores),
                        f"se esperaba «{texto}» en {ctx.exception.errores}")
        return ctx.exception.errores

    def test_fecha_mal_formada(self):
        lineas, n = self.cambiar(46, inicio="20-12-2027")
        self.assertRechaza(self.escribir(lineas), f"programa.csv:{n}: «Inicio» = «20-12-2027» debe ser una fecha")

    def test_fecha_imposible(self):
        lineas, n = self.cambiar(46, fin="2027-02-30")
        self.assertRechaza(self.escribir(lineas), f"programa.csv:{n}: «Fin» = «2027-02-30»")

    def test_fin_anterior_al_inicio(self):
        lineas, n = self.cambiar(46, inicio="2027-12-20", fin="2027-12-17")
        self.assertRechaza(self.escribir(lineas), f"programa.csv:{n}: el fin (2027-12-17) es anterior al inicio")

    def test_id_repetido(self):
        lineas, n = self.cambiar(51, nuevo_id="46")
        self.assertRechaza(self.escribir(lineas), f"programa.csv:{n}: el ID 46 ya aparece en la línea 33")

    def test_id_no_entero(self):
        lineas, n = self.cambiar(46, nuevo_id="46a")
        self.assertRechaza(self.escribir(lineas), f"programa.csv:{n}: «ID» = «46a» debe ser un número entero")

    def test_cabecera_faltante(self):
        lineas = list(self.lineas)
        lineas[0] = lineas[0].replace("Inicio", "Comienzo")
        self.assertRechaza(self.escribir(lineas), "programa.csv:1: faltan las columnas Inicio")

    def test_separador_equivocado(self):
        lineas = [l.replace(";", ",") for l in self.lineas]
        self.assertRechaza(self.escribir(lineas), "faltan las columnas ID, Inicio, Fin")

    def test_junta_todos_los_errores(self):
        lineas, _ = self.cambiar(46, inicio="mal")
        self.lineas = lineas
        lineas, _ = self.cambiar(51, fin="2028-13-01")
        errores = self.assertRechaza(self.escribir(lineas), "«Inicio» = «mal»")
        self.assertTrue(any("«Fin» = «2028-13-01»" in e for e in errores))

    def test_momento_mal_formado(self):
        with self.assertRaises(onboarding.ErrorPrograma):
            onboarding.sql_programa(ENTRADA / "programa_rev2.csv", "OTE-01", "m", "k", "2027-12-15T10:00")

    def test_main_rechaza_sin_escribir(self):
        lineas, _ = self.cambiar(46, inicio="2027-12-32")
        ruta = self.escribir(lineas)
        salida = Path(self.tmp.name) / "salida.sql"
        with redirect_stderr(io.StringIO()) as err:
            codigo = onboarding.main(["programa", str(ruta), "--emitida-por", "OTE-01", "--motivo", "m",
                                      "--clave", "k", "--salida", str(salida)])
        self.assertEqual(codigo, 1)
        self.assertFalse(salida.exists())
        self.assertIn("2027-12-32", err.getvalue())


if __name__ == "__main__":
    unittest.main()
