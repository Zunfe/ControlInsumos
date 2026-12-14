/**
 * tipos.ts
 * Vocabulario común del dominio: perfiles, acciones, tipos de movimiento y
 * contratos (interfaces) que desacoplan el dominio de la capa de datos.
 */

/** Perfiles de usuario definidos en el alcance (RF01). */
export enum Perfil {
  ADMINISTRADOR = "ADMINISTRADOR",
  AUXILIAR = "AUXILIAR",
  ODONTOLOGO = "ODONTOLOGO",
  VENDEDOR = "VENDEDOR",
}

/** Acciones que el sistema protege con permisos (RF02). */
export enum Accion {
  VER_CATALOGO = "VER_CATALOGO",
  EDITAR_CATALOGO = "EDITAR_CATALOGO",
  VER_LOTES = "VER_LOTES",
  VER_ALERTAS = "VER_ALERTAS",
  REGISTRAR_ENTRADA = "REGISTRAR_ENTRADA",
  REGISTRAR_CONSUMO = "REGISTRAR_CONSUMO",
  REGISTRAR_VENTA = "REGISTRAR_VENTA",
  AJUSTAR_EXISTENCIAS = "AJUSTAR_EXISTENCIAS",
  DAR_BAJA_VENCIDOS = "DAR_BAJA_VENCIDOS",
  VER_KARDEX = "VER_KARDEX",
  VER_PREDICCION = "VER_PREDICCION",
  CONFIGURAR = "CONFIGURAR",
}

/** Tipos de movimiento que modifican el stock (el stock nunca se edita directo). */
export enum TipoMovimiento {
  ENTRADA_COMPRA = "ENTRADA_COMPRA",
  CONSUMO = "CONSUMO",
  VENTA = "VENTA",
  AJUSTE = "AJUSTE",
  BAJA_VENCIDO = "BAJA_VENCIDO",
}

export enum TipoAlerta {
  STOCK_MINIMO = "STOCK_MINIMO",
  POR_VENCER = "POR_VENCER",
  VENCIDO = "VENCIDO",
}

export type EstadoProducto = "NORMAL" | "BAJO_MINIMO" | "AGOTADO";

/** Plazos de alerta de vencimiento permitidos en configuración (RF12). */
export type DiasAlerta = 15 | 30 | 60;

/** Reloj inyectable: permite probar reglas de fechas sin depender de la hora real. */
export interface Reloj {
  hoy(): Date;
}

/** Generador de identificadores inyectable. */
export interface GeneradorId {
  siguiente(prefijo: string): string;
}

/** Identidad mínima que el dominio necesita de un usuario autenticado. */
export interface Actor {
  readonly id: string;
  readonly perfil: Perfil;
  readonly negocioId: string;
}
