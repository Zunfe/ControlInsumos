import { AlmacenNegocio } from "../data/AlmacenNegocio.js";
import { RepositorioNegocios } from "../data/RepositorioNegocios.js";
import { fechaISO } from "../domain/fechas.js";
import { InventarioService } from "../domain/InventarioService.js";
import { Lote } from "../domain/Lote.js";
import { Producto } from "../domain/Producto.js";
import { Perfil } from "../domain/tipos.js";
import { RelojFijo, SecuenciaIds } from "./utilidades.js";

/** Contenedor con todo lo necesario para ejecutar el prototipo o las pruebas. */
export interface EscenarioDemo {
  repositorio: RepositorioNegocios;
  reloj: RelojFijo;
  ids: SecuenciaIds;
  almacenClinica: AlmacenNegocio;
  inventario: InventarioService;
}

/**
 * Siembra datos de DEMOSTRACIÓN (no reales) de la clínica Casteldent con los
 * tres tipos de alerta: stock mínimo, por vencer y vencido. Fecha simulada: 2026-12-13.
 */
export function crearEscenarioDemo(): EscenarioDemo {
  const reloj = new RelojFijo(fechaISO("2026-12-13"));
  const ids = new SecuenciaIds();
  const repositorio = new RepositorioNegocios();

  repositorio.registrarUsuario("u1", "admin@casteldent.demo", "Administrador", Perfil.ADMINISTRADOR, "casteldent", "demo123");
  repositorio.registrarUsuario("u2", "auxiliar@casteldent.demo", "Auxiliar", Perfil.AUXILIAR, "casteldent", "demo123");
  repositorio.registrarUsuario("u3", "odontologo@casteldent.demo", "Odontólogo", Perfil.ODONTOLOGO, "casteldent", "demo123");
  repositorio.registrarUsuario("u4", "admin@tienda.demo", "Administrador tienda", Perfil.ADMINISTRADOR, "tienda", "demo123");

  const admin = repositorio.iniciarSesion("admin@casteldent.demo", "demo123");
  const almacenClinica = repositorio.abrir(admin);

  const catalogo: Array<[Producto, Array<[string, string | null, number]>]> = [
    [new Producto("p-lidocaina", "Lidocaína 2 %", "Anestésicos", "tubos", 10, true, 4500, "prov-1"),
      [["L-2611", "2026-12-29", 6], ["L-2703", "2027-03-15", 30]]],
    [new Producto("p-resina", "Resina A2", "Restauración", "jeringas", 5, true, 38000, "prov-1"),
      [["R-2701", "2027-01-20", 4]]],
    [new Producto("p-guantes", "Guantes de nitrilo M", "Protección", "cajas", 8, false, 21000, "prov-2"),
      [["G-001", null, 40]]],
    [new Producto("p-gasa", "Gasa estéril", "Curación", "paquetes", 20, true, 3200, "prov-2"),
      [["GA-2610", "2026-12-01", 15], ["GA-2705", "2027-05-30", 60]]],
  ];
  for (const [producto, lotes] of catalogo) {
    for (const [codigo, vence, cantidad] of lotes) {
      producto.agregarLote(
        new Lote(ids.siguiente("lote"), codigo, vence ? fechaISO(vence) : null, cantidad, producto.costo),
      );
    }
    almacenClinica.guardarProducto(producto);
  }

  const inventario = new InventarioService(almacenClinica, reloj, ids);
  return { repositorio, reloj, ids, almacenClinica, inventario };
}
