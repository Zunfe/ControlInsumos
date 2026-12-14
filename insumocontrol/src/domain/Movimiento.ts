import { TipoMovimiento } from "./tipos.js";
import { ValidacionError } from "./errores.js";

/** Línea de un movimiento: lote afectado, variación y saldo del producto después. */
export interface ItemMovimiento {
  readonly productoId: string;
  readonly loteId: string;
  /** Positivo = entra al inventario; negativo = sale. */
  readonly delta: number;
  /** Stock total del producto inmediatamente después de este ítem (kárdex). */
  readonly saldoDespues: number;
}

/**
 * Movimiento: registro inmutable de todo cambio de existencias. De la serie
 * de movimientos salen el stock, el kárdex, las alertas y la predicción.
 */
export class Movimiento {
  public readonly items: readonly ItemMovimiento[];

  constructor(
    public readonly id: string,
    public readonly tipo: TipoMovimiento,
    public readonly fecha: Date,
    public readonly usuarioId: string,
    items: readonly ItemMovimiento[],
    public readonly motivo: string | null = null,
  ) {
    if (items.length === 0) throw new ValidacionError("Un movimiento necesita al menos un ítem.");
    if (tipo === TipoMovimiento.AJUSTE && !(motivo && motivo.trim())) {
      throw new ValidacionError("El ajuste por conteo físico exige un motivo (RF09).");
    }
    this.items = Object.freeze(items.map((i) => Object.freeze({ ...i })));
  }

  /** Indica si el movimiento representa demanda real (consumo clínico o venta). */
  esDemanda(): boolean {
    return this.tipo === TipoMovimiento.CONSUMO || this.tipo === TipoMovimiento.VENTA;
  }
}

/** Fila del kárdex de un producto. */
export interface FilaKardex {
  readonly fecha: Date;
  readonly tipo: TipoMovimiento;
  readonly loteId: string;
  readonly entrada: number;
  readonly salida: number;
  readonly saldo: number;
  readonly usuarioId: string;
}

/** Construye el kárdex (RF11) de un producto a partir de los movimientos. */
export function construirKardex(movimientos: readonly Movimiento[], productoId: string): FilaKardex[] {
  const filas: FilaKardex[] = [];
  for (const mov of movimientos) {
    for (const item of mov.items) {
      if (item.productoId !== productoId) continue;
      filas.push({
        fecha: mov.fecha,
        tipo: mov.tipo,
        loteId: item.loteId,
        entrada: item.delta > 0 ? item.delta : 0,
        salida: item.delta < 0 ? -item.delta : 0,
        saldo: item.saldoDespues,
        usuarioId: mov.usuarioId,
      });
    }
  }
  return filas;
}
