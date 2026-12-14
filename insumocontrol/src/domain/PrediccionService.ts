import { DatosInsuficientesError } from "./errores.js";
import { diasEntre } from "./fechas.js";
import { Movimiento } from "./Movimiento.js";
import { Producto } from "./Producto.js";

export type MetodoPronostico = "MEDIA_MOVIL" | "INGENUO";

export interface ResultadoPrediccion {
  readonly productoId: string;
  readonly semanasConDatos: number;
  /** Consumo semanal, de la semana más antigua a la más reciente. */
  readonly serie: readonly number[];
  readonly pronosticoMediaMovil: number;
  readonly pronosticoIngenuo: number;
  /** Error absoluto medio (MAE) de cada método sobre la propia serie. */
  readonly maeMediaMovil: number;
  readonly maeIngenuo: number;
  readonly mejorMetodo: MetodoPronostico;
  /** Unidades sugeridas para comprar y cubrir la demanda de la próxima semana. */
  readonly sugerenciaCompra: number;
}

/**
 * PrediccionService (RF13): pronóstico semanal con promedio móvil de 4
 * semanas, comparado contra el método ingenuo (Hyndman y Athanasopoulos, 2021).
 * Solo usa movimientos de demanda real (consumos y ventas).
 */
export class PrediccionService {
  static readonly VENTANA = 4;
  static readonly SEMANAS_MINIMAS = 8;
  static readonly SEMANAS_MAXIMAS = 12;

  /** Construye la serie semanal de demanda de un producto, de la más antigua a la más reciente. */
  construirSerie(
    movimientos: readonly Movimiento[],
    productoId: string,
    hoy: Date,
    maxSemanas: number = PrediccionService.SEMANAS_MAXIMAS,
  ): number[] {
    const semanaDe = (m: Movimiento): number => Math.floor(diasEntre(m.fecha, hoy) / 7);
    let semanaMasAntigua = -1;
    for (const m of movimientos) {
      if (!m.esDemanda() || !m.items.some((i) => i.productoId === productoId)) continue;
      const s = semanaDe(m);
      if (s >= 0 && s > semanaMasAntigua) semanaMasAntigua = s;
    }
    if (semanaMasAntigua < 0) return [];
    const longitud = Math.min(maxSemanas, semanaMasAntigua + 1);
    const serie = new Array<number>(longitud).fill(0);
    for (const m of movimientos) {
      if (!m.esDemanda()) continue;
      const s = semanaDe(m);
      if (s < 0 || s >= longitud) continue;
      for (const item of m.items) {
        if (item.productoId === productoId) serie[longitud - 1 - s] += -item.delta;
      }
    }
    return serie;
  }

  predecir(
    producto: Producto,
    movimientos: readonly Movimiento[],
    hoy: Date,
  ): ResultadoPrediccion {
    const serie = this.construirSerie(movimientos, producto.id, hoy);
    if (serie.length < PrediccionService.SEMANAS_MINIMAS) {
      throw new DatosInsuficientesError(serie.length, PrediccionService.SEMANAS_MINIMAS);
    }
    const v = PrediccionService.VENTANA;
    const promedio = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

    const pronosticoMediaMovil = promedio(serie.slice(-v));
    const pronosticoIngenuo = serie[serie.length - 1];

    // Evaluación histórica de un paso adelante para ambos métodos.
    let errorMM = 0;
    let errorIng = 0;
    let n = 0;
    for (let t = v; t < serie.length; t++) {
      errorMM += Math.abs(serie[t] - promedio(serie.slice(t - v, t)));
      errorIng += Math.abs(serie[t] - serie[t - 1]);
      n++;
    }
    const maeMediaMovil = errorMM / n;
    const maeIngenuo = errorIng / n;

    const disponible = producto.stockDisponible(hoy);
    const sugerenciaCompra = Math.max(
      0,
      Math.ceil(pronosticoMediaMovil + producto.stockMinimo - disponible),
    );

    return {
      productoId: producto.id,
      semanasConDatos: serie.length,
      serie,
      pronosticoMediaMovil,
      pronosticoIngenuo,
      maeMediaMovil,
      maeIngenuo,
      mejorMetodo: maeMediaMovil <= maeIngenuo ? "MEDIA_MOVIL" : "INGENUO",
      sugerenciaCompra,
    };
  }
}
