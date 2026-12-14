import { diasEntre } from "./fechas.js";
import { Producto } from "./Producto.js";
import { DiasAlerta, TipoAlerta } from "./tipos.js";

export interface Alerta {
  readonly tipo: TipoAlerta;
  readonly productoId: string;
  readonly producto: string;
  readonly loteId: string | null;
  readonly mensaje: string;
}

/**
 * AlertaService (RF12): calcula las alertas a partir del estado actual del
 * inventario. No guarda las alertas: siempre reflejan los lotes y el stock.
 */
export class AlertaService {
  /** Plazos permitidos para la alerta de "por vencer". */
  static readonly PLAZOS_VALIDOS: readonly DiasAlerta[] = [15, 30, 60];

  constructor(private readonly diasAlerta: DiasAlerta = 30) {
    if (!AlertaService.PLAZOS_VALIDOS.includes(diasAlerta)) {
      throw new RangeError("El plazo de alerta debe ser 15, 30 o 60 días.");
    }
  }

  generar(productos: readonly Producto[], hoy: Date): Alerta[] {
    const alertas: Alerta[] = [];
    for (const p of productos) {
      // Stock mínimo: alerta también cuando es IGUAL al mínimo.
      const disponible = p.stockDisponible(hoy);
      if (disponible <= p.stockMinimo) {
        alertas.push({
          tipo: TipoAlerta.STOCK_MINIMO,
          productoId: p.id,
          producto: p.nombre,
          loteId: null,
          mensaje: `${p.nombre}: ${disponible} ${p.unidad} disponibles (mínimo ${p.stockMinimo}).`,
        });
      }
      for (const lote of p.lotes) {
        if (lote.cantidad <= 0 || lote.vencimiento === null) continue;
        const dias = diasEntre(hoy, lote.vencimiento);
        if (dias < 0) {
          alertas.push({
            tipo: TipoAlerta.VENCIDO,
            productoId: p.id,
            producto: p.nombre,
            loteId: lote.id,
            mensaje: `${p.nombre}, lote ${lote.codigo}: vencido hace ${-dias} día(s) con ${lote.cantidad} ${p.unidad}.`,
          });
        } else if (dias <= this.diasAlerta) {
          alertas.push({
            tipo: TipoAlerta.POR_VENCER,
            productoId: p.id,
            producto: p.nombre,
            loteId: lote.id,
            mensaje: `${p.nombre}, lote ${lote.codigo}: vence en ${dias} día(s) con ${lote.cantidad} ${p.unidad}.`,
          });
        }
      }
    }
    return alertas;
  }

  /** Agrupa las alertas por tipo para la pantalla de alertas (Figura 9). */
  agrupar(alertas: readonly Alerta[]): Record<TipoAlerta, Alerta[]> {
    const grupos: Record<TipoAlerta, Alerta[]> = {
      [TipoAlerta.STOCK_MINIMO]: [],
      [TipoAlerta.POR_VENCER]: [],
      [TipoAlerta.VENCIDO]: [],
    };
    for (const a of alertas) grupos[a.tipo].push(a);
    return grupos;
  }
}
