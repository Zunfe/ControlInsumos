import { ValidacionError } from "./errores.js";
import { numeroDeDia } from "./fechas.js";

/**
 * Lote: unidad de existencias con un mismo vencimiento (control de lotes).
 * La cantidad es privada: solo cambia mediante `descontar` y `fijarCantidad`,
 * que son invocados por el servicio de inventario al registrar un movimiento.
 */
export class Lote {
  private _cantidad: number;

  constructor(
    public readonly id: string,
    public readonly codigo: string,
    public readonly vencimiento: Date | null,
    cantidadInicial: number,
    public readonly costoUnitario: number,
  ) {
    if (!Number.isFinite(cantidadInicial) || cantidadInicial < 0) {
      throw new ValidacionError("La cantidad inicial del lote no puede ser negativa.");
    }
    if (!Number.isFinite(costoUnitario) || costoUnitario < 0) {
      throw new ValidacionError("El costo del lote no puede ser negativo.");
    }
    this._cantidad = cantidadInicial;
  }

  /** Cantidad física en el lote (incluye unidades vencidas si las hay). */
  get cantidad(): number {
    return this._cantidad;
  }

  /** Un lote está vencido si su fecha es anterior al día de hoy. */
  estaVencido(hoy: Date): boolean {
    return this.vencimiento !== null && numeroDeDia(this.vencimiento) < numeroDeDia(hoy);
  }

  /** Cantidad utilizable: los lotes vencidos no cuentan como disponibles. */
  disponible(hoy: Date): number {
    return this.estaVencido(hoy) ? 0 : this._cantidad;
  }

  /** Resta unidades del lote. Nunca permite un saldo negativo. */
  descontar(cantidad: number): void {
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      throw new ValidacionError("La cantidad a descontar debe ser mayor que cero.");
    }
    if (cantidad > this._cantidad) {
      throw new ValidacionError(
        `El lote ${this.codigo} solo tiene ${this._cantidad} unidades; no se pueden descontar ${cantidad}.`,
      );
    }
    this._cantidad -= cantidad;
  }

  /** Fija la cantidad física (ajuste por conteo o baja de vencidos). */
  fijarCantidad(nuevaCantidad: number): void {
    if (!Number.isFinite(nuevaCantidad) || nuevaCantidad < 0) {
      throw new ValidacionError("La cantidad contada no puede ser negativa.");
    }
    this._cantidad = nuevaCantidad;
  }
}
