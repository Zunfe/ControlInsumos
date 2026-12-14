/**
 * fechas.ts
 * Utilidades de fechas en UTC y a nivel de día, para que las reglas de
 * vencimiento no dependan de la zona horaria ni de la hora del día.
 */

const MS_POR_DIA = 86_400_000;

/** Número de día (UTC) desde 1970-01-01. */
export function numeroDeDia(fecha: Date): number {
  return Math.floor(fecha.getTime() / MS_POR_DIA);
}

/** Días completos entre dos fechas (positivo si `hasta` es posterior a `desde`). */
export function diasEntre(desde: Date, hasta: Date): number {
  return numeroDeDia(hasta) - numeroDeDia(desde);
}

export function sumarDias(fecha: Date, dias: number): Date {
  return new Date(fecha.getTime() + dias * MS_POR_DIA);
}

/** Crea una fecha UTC a partir de "AAAA-MM-DD". */
export function fechaISO(texto: string): Date {
  const fecha = new Date(`${texto}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime())) {
    throw new RangeError(`Fecha inválida: ${texto}`);
  }
  return fecha;
}
