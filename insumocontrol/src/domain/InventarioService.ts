import { AlmacenNegocio } from "../data/AlmacenNegocio.js";
import { ValidacionError } from "./errores.js";
import { Lote } from "./Lote.js";
import { ItemMovimiento, Movimiento } from "./Movimiento.js";
import { PoliticaAcceso } from "./PoliticaAcceso.js";
import { Accion, Actor, GeneradorId, Reloj, TipoMovimiento } from "./tipos.js";
import { AsignacionLote } from "./Producto.js";

export interface DatosEntrada {
  productoId: string;
  codigoLote: string;
  /** Obligatorio si el producto es perecedero (RF05). */
  vencimiento: Date | null;
  cantidad: number;
  costoUnitario: number;
}

export interface SolicitudSalida {
  productoId: string;
  cantidad: number;
}

/**
 * InventarioService: orquesta los casos de uso que cambian el stock.
 * Reglas que garantiza: permisos por perfil, FEFO, sin stock negativo,
 * salida atómica, vencimiento obligatorio y ajuste con motivo.
 */
export class InventarioService {
  constructor(
    private readonly almacen: AlmacenNegocio,
    private readonly reloj: Reloj,
    private readonly ids: GeneradorId,
  ) {}

  /** RF05: entrada por compra con lote, vencimiento, cantidad y costo. */
  registrarEntrada(actor: Actor, datos: DatosEntrada): Movimiento {
    PoliticaAcceso.exigir(actor, Accion.REGISTRAR_ENTRADA);
    if (!Number.isFinite(datos.cantidad) || datos.cantidad <= 0) {
      throw new ValidacionError("La cantidad de la entrada debe ser mayor que cero.");
    }
    if (!datos.codigoLote.trim()) {
      throw new ValidacionError("La entrada debe indicar el código del lote.");
    }
    const producto = this.almacen.obtenerProducto(datos.productoId);
    const lote = new Lote(
      this.ids.siguiente("lote"),
      datos.codigoLote,
      datos.vencimiento,
      datos.cantidad,
      datos.costoUnitario,
    );
    producto.agregarLote(lote); // valida vencimiento si es perecedero
    const item: ItemMovimiento = {
      productoId: producto.id,
      loteId: lote.id,
      delta: datos.cantidad,
      saldoDespues: producto.stockTotal(),
    };
    return this.registrar(TipoMovimiento.ENTRADA_COMPRA, actor, [item], null);
  }

  /** RF06/RF08: consumo clínico (descuenta por FEFO). */
  registrarConsumo(actor: Actor, items: readonly SolicitudSalida[]): Movimiento {
    PoliticaAcceso.exigir(actor, Accion.REGISTRAR_CONSUMO);
    return this.salida(TipoMovimiento.CONSUMO, actor, items);
  }

  /** RF07: venta de un microcomercio (mismo mecanismo de salida). */
  registrarVenta(actor: Actor, items: readonly SolicitudSalida[]): Movimiento {
    PoliticaAcceso.exigir(actor, Accion.REGISTRAR_VENTA);
    return this.salida(TipoMovimiento.VENTA, actor, items);
  }

  /** RF09: ajuste por conteo físico; solo administrador y con motivo obligatorio. */
  ajustarPorConteo(
    actor: Actor,
    productoId: string,
    loteId: string,
    cantidadContada: number,
    motivo: string,
  ): Movimiento {
    PoliticaAcceso.exigir(actor, Accion.AJUSTAR_EXISTENCIAS);
    if (!motivo || !motivo.trim()) {
      throw new ValidacionError("El ajuste por conteo físico exige un motivo (RF09).");
    }
    const producto = this.almacen.obtenerProducto(productoId);
    const lote = producto.buscarLote(loteId);
    const delta = cantidadContada - lote.cantidad;
    if (delta === 0) {
      throw new ValidacionError("La cantidad contada coincide con el sistema; no hay nada que ajustar.");
    }
    lote.fijarCantidad(cantidadContada);
    const item: ItemMovimiento = { productoId, loteId, delta, saldoDespues: producto.stockTotal() };
    return this.registrar(TipoMovimiento.AJUSTE, actor, [item], motivo.trim());
  }

  /** RF10: baja de todos los lotes vencidos con existencias. Devuelve null si no hay. */
  darDeBajaVencidos(actor: Actor): Movimiento | null {
    PoliticaAcceso.exigir(actor, Accion.DAR_BAJA_VENCIDOS);
    const hoy = this.reloj.hoy();
    const items: ItemMovimiento[] = [];
    for (const producto of this.almacen.listarProductos()) {
      for (const lote of producto.lotes) {
        if (lote.estaVencido(hoy) && lote.cantidad > 0) {
          const retirado = lote.cantidad;
          lote.fijarCantidad(0);
          items.push({
            productoId: producto.id,
            loteId: lote.id,
            delta: -retirado,
            saldoDespues: producto.stockTotal(),
          });
        }
      }
    }
    if (items.length === 0) return null;
    return this.registrar(TipoMovimiento.BAJA_VENCIDO, actor, items, "Baja de lotes vencidos");
  }

  /**
   * Salida atómica por FEFO. Fase 1: planificar todos los ítems (puede lanzar
   * StockInsuficienteError sin haber modificado nada). Fase 2: aplicar.
   */
  private salida(tipo: TipoMovimiento, actor: Actor, solicitudes: readonly SolicitudSalida[]): Movimiento {
    if (solicitudes.length === 0) throw new ValidacionError("Debe indicar al menos un insumo.");
    const hoy = this.reloj.hoy();

    // Unificar solicitudes repetidas del mismo producto.
    const porProducto = new Map<string, number>();
    for (const s of solicitudes) {
      porProducto.set(s.productoId, (porProducto.get(s.productoId) ?? 0) + s.cantidad);
    }

    // Fase 1: planificación sin efectos secundarios.
    const planes: { productoId: string; asignaciones: AsignacionLote[] }[] = [];
    for (const [productoId, cantidad] of porProducto) {
      const producto = this.almacen.obtenerProducto(productoId);
      planes.push({ productoId, asignaciones: producto.planificarSalida(cantidad, hoy) });
    }

    // Fase 2: aplicar descuentos y construir los ítems del movimiento.
    const items: ItemMovimiento[] = [];
    for (const plan of planes) {
      const producto = this.almacen.obtenerProducto(plan.productoId);
      for (const { lote, cantidad } of plan.asignaciones) {
        lote.descontar(cantidad);
        items.push({
          productoId: plan.productoId,
          loteId: lote.id,
          delta: -cantidad,
          saldoDespues: producto.stockTotal(),
        });
      }
    }
    return this.registrar(tipo, actor, items, null);
  }

  private registrar(
    tipo: TipoMovimiento,
    actor: Actor,
    items: ItemMovimiento[],
    motivo: string | null,
  ): Movimiento {
    const movimiento = new Movimiento(this.ids.siguiente("mov"), tipo, this.reloj.hoy(), actor.id, items, motivo);
    this.almacen.agregarMovimiento(movimiento);
    return movimiento;
  }
}
