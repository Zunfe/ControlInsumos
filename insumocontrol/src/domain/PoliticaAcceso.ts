import { AccesoDenegadoError } from "./errores.js";
import { Accion, Actor, Perfil } from "./tipos.js";

/**
 * PoliticaAcceso: matriz perfil → acciones permitidas (RF02).
 * Es la única fuente de verdad: el menú de la interfaz y los servicios
 * consultan esta misma clase, de modo que ocultar una opción en pantalla
 * nunca sustituye la verificación en el dominio.
 */
export class PoliticaAcceso {
  private static readonly PERMISOS: Readonly<Record<Perfil, ReadonlySet<Accion>>> = {
    [Perfil.ADMINISTRADOR]: new Set(Object.values(Accion)),
    [Perfil.AUXILIAR]: new Set([
      Accion.VER_CATALOGO,
      Accion.VER_LOTES,
      Accion.VER_ALERTAS,
      Accion.REGISTRAR_ENTRADA,
      Accion.REGISTRAR_CONSUMO,
      Accion.DAR_BAJA_VENCIDOS,
      Accion.VER_KARDEX,
    ]),
    [Perfil.ODONTOLOGO]: new Set([
      Accion.VER_CATALOGO,
      Accion.VER_LOTES,
      Accion.VER_ALERTAS,
      Accion.REGISTRAR_CONSUMO,
    ]),
    [Perfil.VENDEDOR]: new Set([
      Accion.VER_CATALOGO,
      Accion.VER_LOTES,
      Accion.VER_ALERTAS,
      Accion.REGISTRAR_ENTRADA,
      Accion.REGISTRAR_VENTA,
    ]),
  };

  static puede(perfil: Perfil, accion: Accion): boolean {
    return PoliticaAcceso.PERMISOS[perfil].has(accion);
  }

  /** Lanza AccesoDenegadoError si el actor no tiene permiso para la acción. */
  static exigir(actor: Actor, accion: Accion): void {
    if (!PoliticaAcceso.puede(actor.perfil, accion)) {
      throw new AccesoDenegadoError(
        `El perfil ${actor.perfil} no tiene permiso para la acción ${accion}.`,
      );
    }
  }

  /** Acciones disponibles para un perfil (sirve para construir el menú). */
  static accionesDe(perfil: Perfil): Accion[] {
    return [...PoliticaAcceso.PERMISOS[perfil]];
  }
}
