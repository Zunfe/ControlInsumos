import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  AccesoDenegadoError, AlertaService, CredencialesInvalidasError, DatosInsuficientesError,
  InventarioService, Lote, Perfil, PrediccionService, Producto, RelojFijo, RepositorioNegocios,
  SecuenciaIds, StockInsuficienteError, TipoAlerta, TipoMovimiento, ValidacionError,
  AlmacenEnMemoria, construirKardex, fechaISO, sumarDias,
} from "../dist/index.js";
import { crearEscenarioDemo } from "../dist/app/datosDemo.js";

const HOY = fechaISO("2026-12-13");

/** Escenario mínimo: un producto perecedero con dos lotes y un administrador. */
function escenario() {
  const reloj = new RelojFijo(HOY);
  const ids = new SecuenciaIds();
  const repo = new RepositorioNegocios();
  const admin = repo.registrarUsuario("a", "a@x.co", "Admin", Perfil.ADMINISTRADOR, "n1", "clave");
  const odo = repo.registrarUsuario("o", "o@x.co", "Odo", Perfil.ODONTOLOGO, "n1", "clave");
  const almacen = repo.abrir(admin);
  const p = new Producto("p1", "Lidocaína", "Anestésicos", "tubos", 5, true, 1000);
  p.agregarLote(new Lote("l-tarde", "T", fechaISO("2027-06-01"), 10, 1000));
  p.agregarLote(new Lote("l-pronto", "P", fechaISO("2026-12-20"), 10, 1000));
  p.agregarLote(new Lote("l-vencido", "V", fechaISO("2026-12-01"), 7, 1000));
  almacen.guardarProducto(p);
  const inv = new InventarioService(almacen, reloj, ids);
  return { reloj, ids, repo, admin, odo, almacen, p, inv };
}

describe("Lotes y regla FEFO (9)", () => {
  test("1. sale primero el lote que vence antes", () => {
    const { inv, admin, p } = escenario();
    inv.registrarConsumo(admin, [{ productoId: "p1", cantidad: 4 }]);
    assert.equal(p.buscarLote("l-pronto").cantidad, 6);
    assert.equal(p.buscarLote("l-tarde").cantidad, 10);
  });
  test("2. una salida grande consume varios lotes en orden de vencimiento", () => {
    const { inv, admin, p } = escenario();
    const mov = inv.registrarConsumo(admin, [{ productoId: "p1", cantidad: 15 }]);
    assert.equal(p.buscarLote("l-pronto").cantidad, 0);
    assert.equal(p.buscarLote("l-tarde").cantidad, 5);
    assert.equal(mov.items.length, 2);
  });
  test("3. los lotes vencidos no cuentan como disponibles", () => {
    const { p } = escenario();
    assert.equal(p.stockDisponible(HOY), 20);
    assert.equal(p.stockTotal(), 27);
  });
  test("4. no se puede sacar un lote vencido aunque falte stock", () => {
    const { inv, admin, p } = escenario();
    assert.throws(() => inv.registrarConsumo(admin, [{ productoId: "p1", cantidad: 21 }]), StockInsuficienteError);
    assert.equal(p.buscarLote("l-vencido").cantidad, 7);
  });
  test("5. nunca hay stock negativo", () => {
    const { inv, admin, p } = escenario();
    assert.throws(() => inv.registrarConsumo(admin, [{ productoId: "p1", cantidad: 500 }]), StockInsuficienteError);
    assert.ok(p.stockTotal() >= 0);
  });
  test("6. la salida es atómica: si un ítem falla no se descuenta ninguno", () => {
    const { inv, admin, p, almacen } = escenario();
    const q = new Producto("p2", "Gasa", "Curación", "paq", 1, false, 100);
    q.agregarLote(new Lote("g1", "G", null, 3, 100));
    almacen.guardarProducto(q);
    assert.throws(() => inv.registrarConsumo(admin, [
      { productoId: "p1", cantidad: 5 }, { productoId: "p2", cantidad: 99 },
    ]), StockInsuficienteError);
    assert.equal(p.stockDisponible(HOY), 20);
    assert.equal(almacen.listarMovimientos().length, 0);
  });
  test("7. la entrada de un perecedero exige fecha de vencimiento", () => {
    const { inv, admin } = escenario();
    assert.throws(() => inv.registrarEntrada(admin, {
      productoId: "p1", codigoLote: "X", vencimiento: null, cantidad: 5, costoUnitario: 1,
    }), ValidacionError);
  });
  test("8. la entrada válida crea el lote y suma al saldo", () => {
    const { inv, admin, p } = escenario();
    const mov = inv.registrarEntrada(admin, {
      productoId: "p1", codigoLote: "N", vencimiento: fechaISO("2027-09-01"), cantidad: 5, costoUnitario: 1,
    });
    assert.equal(p.stockTotal(), 32);
    assert.equal(mov.items[0].saldoDespues, 32);
  });
  test("9. el kárdex cuadra con los lotes", () => {
    const { inv, admin, p, almacen } = escenario();
    inv.registrarConsumo(admin, [{ productoId: "p1", cantidad: 3 }]);
    inv.registrarConsumo(admin, [{ productoId: "p1", cantidad: 2 }]);
    const filas = construirKardex(almacen.listarMovimientos(), "p1");
    assert.equal(filas.at(-1).saldo, p.stockTotal());
    assert.equal(filas.at(-1).saldo, 22);
  });
});

describe("Ajustes y permisos (3)", () => {
  test("10. el ajuste exige motivo", () => {
    const { inv, admin } = escenario();
    assert.throws(() => inv.ajustarPorConteo(admin, "p1", "l-tarde", 8, "  "), ValidacionError);
  });
  test("11. el ajuste fija la cantidad contada y registra la diferencia", () => {
    const { inv, admin, p } = escenario();
    const mov = inv.ajustarPorConteo(admin, "p1", "l-tarde", 8, "Conteo físico mensual");
    assert.equal(p.buscarLote("l-tarde").cantidad, 8);
    assert.equal(mov.items[0].delta, -2);
    assert.equal(mov.tipo, TipoMovimiento.AJUSTE);
  });
  test("12. el odontólogo solo registra consumos: no entradas ni ajustes", () => {
    const { inv, odo } = escenario();
    assert.throws(() => inv.registrarEntrada(odo, {
      productoId: "p1", codigoLote: "X", vencimiento: HOY, cantidad: 1, costoUnitario: 1,
    }), AccesoDenegadoError);
    assert.throws(() => inv.ajustarPorConteo(odo, "p1", "l-tarde", 1, "m"), AccesoDenegadoError);
    assert.doesNotThrow(() => inv.registrarConsumo(odo, [{ productoId: "p1", cantidad: 1 }]));
  });
});

describe("Alertas (2)", () => {
  test("13. se generan las tres alertas (stock mínimo, por vencer y vencido)", () => {
    const { almacen } = escenario();
    const q = new Producto("p2", "Resina", "Rest.", "jer", 50, false, 1);
    q.agregarLote(new Lote("r1", "R", null, 4, 1));
    almacen.guardarProducto(q);
    const alertas = new AlertaService(30).generar(almacen.listarProductos(), HOY);
    const tipos = new Set(alertas.map((a) => a.tipo));
    assert.ok(tipos.has(TipoAlerta.STOCK_MINIMO));
    assert.ok(tipos.has(TipoAlerta.POR_VENCER));
    assert.ok(tipos.has(TipoAlerta.VENCIDO));
  });
  test("14. alerta cuando el stock es igual al mínimo", () => {
    const p = new Producto("p3", "Gasa", "C", "paq", 5, false, 1);
    p.agregarLote(new Lote("g", "G", null, 5, 1));
    const alertas = new AlertaService().generar([p], HOY);
    assert.equal(alertas.filter((a) => a.tipo === TipoAlerta.STOCK_MINIMO).length, 1);
  });
});

describe("Predicción (4)", () => {
  /** Registra un consumo por semana durante `semanas` semanas hacia atrás. */
  function conHistorial(semanas, cantidadPorSemana) {
    const base = escenario();
    const big = new Producto("p9", "Guantes", "Prot.", "cajas", 10, false, 1);
    big.agregarLote(new Lote("gg", "GG", null, 10_000, 1));
    base.almacen.guardarProducto(big);
    for (let s = semanas - 1; s >= 0; s--) {
      base.reloj.avanzarA(sumarDias(HOY, -s * 7));
      base.inv.registrarConsumo(base.admin, [{ productoId: "p9", cantidad: cantidadPorSemana(semanas - 1 - s) }]);
    }
    base.reloj.avanzarA(HOY);
    return { ...base, big };
  }
  test("15. no pronostica con menos de 8 semanas de datos", () => {
    const { almacen, big } = conHistorial(7, () => 10);
    assert.throws(() => new PrediccionService().predecir(big, almacen.listarMovimientos(), HOY), DatosInsuficientesError);
  });
  test("16. el promedio móvil usa las últimas 4 semanas", () => {
    const { almacen, big } = conHistorial(10, (i) => (i < 6 ? 100 : 10 + (i - 6)));
    const r = new PrediccionService().predecir(big, almacen.listarMovimientos(), HOY);
    assert.equal(r.pronosticoMediaMovil, (10 + 11 + 12 + 13) / 4);
    assert.equal(r.semanasConDatos, 10);
  });
  test("17. compara el error de ambos métodos y propone una sugerencia de compra", () => {
    const { almacen, big } = conHistorial(12, (i) => 20 + (i % 2) * 6);
    const r = new PrediccionService().predecir(big, almacen.listarMovimientos(), HOY);
    assert.ok(r.maeMediaMovil >= 0 && r.maeIngenuo >= 0);
    assert.ok(["MEDIA_MOVIL", "INGENUO"].includes(r.mejorMetodo));
    assert.ok(Number.isInteger(r.sugerenciaCompra) && r.sugerenciaCompra >= 0);
  });
  test("18. solo cuenta ventas y consumos (no entradas ni ajustes)", () => {
    const { almacen, inv, admin } = conHistorial(9, () => 5);
    inv.registrarEntrada(admin, { productoId: "p9", codigoLote: "E", vencimiento: null, cantidad: 500, costoUnitario: 1 });
    inv.ajustarPorConteo(admin, "p9", "gg", 9_000, "Conteo");
    const serie = new PrediccionService().construirSerie(almacen.listarMovimientos(), "p9", HOY);
    assert.deepEqual(serie, Array(9).fill(5));
  });
});

describe("Datos de demostración (1)", () => {
  test("19. el inventario demo es coherente y contiene los tres tipos de alerta", () => {
    const { almacenClinica, reloj } = crearEscenarioDemo();
    const productos = almacenClinica.listarProductos();
    assert.equal(productos.length, 4);
    for (const p of productos) assert.ok(p.stockTotal() >= p.stockDisponible(reloj.hoy()));
    const tipos = new Set(new AlertaService(30).generar(productos, reloj.hoy()).map((a) => a.tipo));
    assert.equal(tipos.size, 3);
  });
});

describe("Aislamiento entre negocios (5)", () => {
  test("20. credenciales incorrectas son rechazadas", () => {
    const { repositorio } = crearEscenarioDemo();
    assert.throws(() => repositorio.iniciarSesion("admin@casteldent.demo", "mala"), CredencialesInvalidasError);
    assert.throws(() => repositorio.iniciarSesion("nadie@x.co", "demo123"), CredencialesInvalidasError);
  });
  test("21. cada usuario lee el almacén de su propio negocio", () => {
    const { repositorio } = crearEscenarioDemo();
    const u = repositorio.iniciarSesion("admin@tienda.demo", "demo123");
    assert.equal(repositorio.abrir(u).negocioId, "tienda");
  });
  test("22. no puede leer el negocio de otro", () => {
    const { repositorio } = crearEscenarioDemo();
    const u = repositorio.iniciarSesion("admin@tienda.demo", "demo123");
    assert.throws(() => repositorio.abrir(u, "casteldent"), AccesoDenegadoError);
  });
  test("23. no puede escribir en el negocio de otro", () => {
    const { repositorio } = crearEscenarioDemo();
    const u = repositorio.iniciarSesion("admin@tienda.demo", "demo123");
    assert.throws(() => repositorio.abrir(u, "casteldent").guardarProducto(
      new Producto("x", "Intruso", "c", "u", 0, false, 0)), AccesoDenegadoError);
  });
  test("24. los datos de la tienda no aparecen en el negocio de la clínica", () => {
    const { repositorio, almacenClinica } = crearEscenarioDemo();
    const tienda = repositorio.abrir(repositorio.iniciarSesion("admin@tienda.demo", "demo123"));
    tienda.guardarProducto(new Producto("camiseta", "Camiseta", "Ropa", "un", 2, false, 20000));
    assert.ok(!almacenClinica.listarProductos().some((p) => p.id === "camiseta"));
    assert.ok(tienda instanceof AlmacenEnMemoria);
  });
});
