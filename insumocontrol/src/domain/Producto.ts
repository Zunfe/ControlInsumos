import { EntidadNoEncontradaError, StockInsuficienteError, ValidacionError } from "./errores.js";
import { Lote } from "./Lote.js";
import { EstadoProducto } from "./tipos.js";
import { numeroDeDia } from "./fechas.js";

/** Resultado de planificar una salida: qué lote aporta cuántas unidades. */
export interface AsignacionLote {
  readonly lote: Lote;
  readonly cantidad: number;
}

/**
 * Producto del catálogo (RF03). Agrupa sus lotes y concentra la regla FEFO
 * (First Expired, First Out): sale primero el lote que vence antes.
 */
export class Producto {
  private readonly _lotes: Lote[] = [];

  constructor(
    public readonly id: string,
    public readonly nombre: string,
    public readonly categoria: string,
    public readonly unidad: string,
    public readonly stockMinimo: number,
    public readonly perecedero: boolean,
    public readonly costo: number,
    public readonly proveedorId: string | null = null,
  ) {
    if (!nombre.trim()) throw new ValidacionError("El producto debe tener nombre.");
    if (!Number.isFinite(stockMinimo) || stockMinimo < 0) {
      throw new ValidacionError("El stock mínimo no puede ser negativo.");
    }
  }

  get lotes(): readonly Lote[] {
    return this._lotes;
  }

  /** RF05: un producto perecedero exige fecha de vencimiento en cada lote. */
  agregarLote(lote: Lote): void {
    if (this.perecedero && lote.vencimiento === null) {
      throw new ValidacionError(
        `"${this.nombre}" es perecedero: el lote ${lote.codigo} necesita fecha de vencimiento.`,
      );
    }
    this._lotes.push(lote);
  }

  buscarLote(id: string): Lote {
    const lote = this._lotes.find((l) => l.id === id);
    if (!lote) throw new EntidadNoEncontradaError("lote", id);
    return lote;
  }

  /** Existencias físicas totales, incluidas las vencidas (es el saldo del kárdex). */
  stockTotal(): number {
    return this._lotes.reduce((suma, l) => suma + l.cantidad, 0);
  }

  /** Existencias utilizables: excluye lotes vencidos. */
  stockDisponible(hoy: Date): number {
    return this._lotes.reduce((suma, l) => suma + l.disponible(hoy), 0);
  }

  /** Lotes con existencias utilizables, ordenados por vencimiento ascendente (FEFO). */
  lotesFEFO(hoy: Date): Lote[] {
    return this._lotes
      .filter((l) => l.disponible(hoy) > 0)
      .sort((a, b) => {
        if (a.vencimiento === null && b.vencimiento === null) return 0;
        if (a.vencimiento === null) return 1; // sin vencimiento: al final
        if (b.vencimiento === null) return -1;
        return numeroDeDia(a.vencimiento) - numeroDeDia(b.vencimiento);
      });
  }

  /**
   * Calcula de qué lotes saldría la cantidad pedida SIN modificar nada.
   * Separar planificar de aplicar permite que una salida de varios productos
   * sea atómica: o se pueden cubrir todos los ítems o no se toca ninguno.
   */
  planificarSalida(cantidad: number, hoy: Date): AsignacionLote[] {
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      throw new ValidacionError(`La cantidad de "${this.nombre}" debe ser mayor que cero.`);
    }
    const asignaciones: AsignacionLote[] = [];
    let pendiente = cantidad;
    for (const lote of this.lotesFEFO(hoy)) {
      if (pendiente === 0) break;
      const tomar = Math.min(pendiente, lote.disponible(hoy));
      asignaciones.push({ lote, cantidad: tomar });
      pendiente -= tomar;
    }
    if (pendiente > 0) {
      throw new StockInsuficienteError(this.nombre, cantidad, this.stockDisponible(hoy));
    }
    return asignaciones;
  }

  /** Estado para el catálogo: Agotado, Bajo mínimo o Normal. */
  estado(hoy: Date): EstadoProducto {
    const disponible = this.stockDisponible(hoy);
    if (disponible <= 0) return "AGOTADO";
    if (disponible <= this.stockMinimo) return "BAJO_MINIMO";
    return "NORMAL";
  }
}
