"""Pruebas de cargar.py. Ejecutar con: python -m unittest -v (desde supabase/cadena)."""
import shutil
import tempfile
import unittest
from pathlib import Path

import cargar


def fila(datos, archivo, **filtro):
    for f in datos[archivo]:
        if all(f.get(k) == v for k, v in filtro.items()):
            return f
    raise AssertionError(f"no hay fila {filtro} en {archivo}")


class EntradaValida(unittest.TestCase):
    def setUp(self):
        self.datos = cargar.leer_entrada()
        self.modelo, self.errores = cargar.validar(self.datos)

    def test_la_entrada_entregada_es_valida(self):
        self.assertEqual(self.errores, [])

    def test_la_semilla_es_determinista(self):
        self.assertEqual(cargar.generar_sql(self.modelo), cargar.generar_sql(self.modelo))

    def test_cubicacion_sale_del_criterio_del_paquete(self):
        self.assertAlmostEqual(self.modelo["cubicacion"][46]["m2"], 488.8)   # tab*2.35*1
        self.assertAlmostEqual(self.modelo["cubicacion"][31]["m2"], 244.4)   # piso 1 = medio piso tipo

    def test_rendimiento_y_precio_salen_del_apu(self):
        st = self.modelo["materiales"]["YC-ST15"]
        self.assertEqual(st["rendimiento"], 2.1)
        self.assertEqual(st["precio"], 10368)                                # 3.600 $/m2 x 2,88 m2
        rh = self.modelo["materiales"]["YC-RH15"]
        self.assertAlmostEqual(st["fraccion"] + rh["fraccion"], 1.0)

    def test_oc_1847_conserva_los_hechos_de_dani(self):
        entrega = self.modelo["entregas"]["E-1847-1"]
        self.assertEqual(entrega["cantidad"], 20)
        self.assertEqual(entrega["transporte"], "en_planta")
        self.assertEqual(f"{entrega['corte_cambio']:%Y-%m-%d %H:%M}", "2027-12-15 15:00")
        carga = sorted(c["pieza"] for c in self.modelo["carga"] if c["entrega_id"] == "E-1847-1")
        self.assertEqual(carga, sorted([f"A{i}" for i in range(1, 10)] + ["B1"]))


class EntradaRota(unittest.TestCase):
    def setUp(self):
        self.datos = cargar.leer_entrada()

    def errores(self):
        return cargar.validar(self.datos)[1]

    def assertRechaza(self, texto):
        errores = self.errores()
        self.assertTrue(any(texto in e for e in errores), f"se esperaba «{texto}» en {errores}")

    def test_entrega_en_feriado(self):
        fila(self.datos, "plan_abastecimiento_entregas", entrega="E-1795-P5-ST")["llegada"] = "2027-12-25 08:30"
        self.assertRechaza("día no hábil (2027-12-25, feriado)")

    def test_pieza_repetida_en_la_carga(self):
        extra = cargar.Fila(fila(self.datos, "carga_planta", entrega="E-1847-1", pieza="A3"))
        extra.archivo, extra.linea = "carga_planta.csv", 99
        self.datos["carga_planta"].append(extra)
        self.assertRechaza("aparece dos veces en la carga E-1847-1")

    def test_pieza_de_otro_frente(self):
        fila(self.datos, "piezas_por_frente", oc="OC-1847", pieza="A10")["frente"] = "B"
        self.assertRechaza("no pertenece al frente B")

    def test_pieza_desconocida_en_la_carga(self):
        fila(self.datos, "carga_planta", entrega="E-1847-1", pieza="B1")["pieza"] = "Z9"
        self.assertRechaza("la pieza Z9 no figura en la lista de OC-1847")

    def test_referencia_a_actividad_inexistente(self):
        fila(self.datos, "reservas", reserva="RES-0412")["actividad_id"] = "999"
        self.assertRechaza("la actividad 999 no está en tipo_programa.csv")

    def test_rut_con_digito_incorrecto(self):
        fila(self.datos, "empresas", rut="76.552.871-2")["rut"] = "76.552.871-3"
        self.assertRechaza("el dígito verificador no corresponde")

    def test_telefono_no_marcado_como_ficticio(self):
        fila(self.datos, "contactos", id="BOD-01")["telefono_ficticio"] = "no"
        self.assertRechaza("debe ser ficticio")

    def test_entregas_no_cuadran_con_la_oc(self):
        fila(self.datos, "plan_abastecimiento_oc", oc="OC-1795", linea="1")["cantidad"] = "1800"
        self.assertRechaza("suman 1703 y la OC dice 1800")

    def test_reserva_mayor_que_el_conteo(self):
        fila(self.datos, "reservas", reserva="RES-0412")["cantidad"] = "300"
        self.assertRechaza("se reservan 300 de YC-ST15 y solo hay 280")

    def test_cantidad_con_decimales(self):
        fila(self.datos, "inventario", sku="YC-RH15", ubicacion="Bodega subterráneo -1, sector B")["fisico_util"] = "4,5"
        self.assertRechaza("debe ser un número entero")

    def test_programa_que_no_respeta_el_calendario(self):
        fila(self.datos, "tipo_programa", ID="46")["Fin"] = "2028-01-11"
        self.assertRechaza("el fin es 2028-01-10")

    def test_main_rechaza_una_carpeta_rota_sin_escribir(self):
        with tempfile.TemporaryDirectory() as tmp:
            destino = Path(tmp) / "entrada"
            shutil.copytree(cargar.ENTRADA, destino)
            ruta = destino / "reservas.csv"
            ruta.write_text(ruta.read_text(encoding="utf-8").replace(";262;", ";262,5;"), encoding="utf-8")
            semilla = cargar.SQL / "semilla.sql"
            antes = semilla.read_bytes() if semilla.exists() else None
            self.assertEqual(cargar.main(["--entrada", str(destino)]), 1)
            self.assertEqual(semilla.read_bytes() if semilla.exists() else None, antes)


if __name__ == "__main__":
    unittest.main()
