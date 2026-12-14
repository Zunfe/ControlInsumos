/**
 * errores.ts
 * Jerarquía de excepciones del dominio de InsumoControl.
 * Cada regla de negocio violada se comunica con una excepción tipada, de modo
 * que la capa de presentación pueda mostrar un mensaje claro al usuario.
 */

/** Clase base: toda violación de una regla del negocio hereda de aquí. */
export class ErrorDominio extends Error {
  constructor(public readonly codigo: string, mensaje: string) {
    super(mensaje);
    this.name = new.target.name;
  }
}

/** Datos de entrada inválidos (cantidad <= 0, motivo vacío, vencimiento faltante...). */
export class ValidacionError extends ErrorDominio {
  constructor(mensaje: string) {
    super("VALIDACION", mensaje);
  }
}

/** Se intentó sacar más existencias de las disponibles (RF08: sin stock negativo). */
export class StockInsuficienteError extends ErrorDominio {
  constructor(
    public readonly producto: string,
    public readonly solicitado: number,
    public readonly disponible: number,
  ) {
    super(
      "STOCK_INSUFICIENTE",
      `Stock insuficiente de "${producto}": se pidieron ${solicitado} y hay ${disponible} disponibles (sin contar lotes vencidos).`,
    );
  }
}

/** El perfil del usuario no tiene permiso para la acción (RF02). */
export class AccesoDenegadoError extends ErrorDominio {
  constructor(mensaje: string) {
    super("ACCESO_DENEGADO", mensaje);
  }
}

/** Correo o contraseña incorrectos (RF01). El mensaje no revela cuál falló. */
export class CredencialesInvalidasError extends ErrorDominio {
  constructor() {
    super("CREDENCIALES_INVALIDAS", "Correo o contraseña incorrectos.");
  }
}

/** No hay suficientes semanas de historial para pronosticar (RF13). */
export class DatosInsuficientesError extends ErrorDominio {
  constructor(
    public readonly semanasDisponibles: number,
    public readonly semanasMinimas: number,
  ) {
    super(
      "DATOS_INSUFICIENTES",
      `No se puede pronosticar: hay ${semanasDisponibles} semanas de datos y se requieren al menos ${semanasMinimas}.`,
    );
  }
}

/** El producto, lote o usuario buscado no existe en el negocio. */
export class EntidadNoEncontradaError extends ErrorDominio {
  constructor(entidad: string, id: string) {
    super("NO_ENCONTRADO", `No existe ${entidad} con identificador "${id}".`);
  }
}
