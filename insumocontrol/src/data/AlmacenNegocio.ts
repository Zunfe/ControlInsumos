import { EntidadNoEncontradaError } from "../domain/errores.js";
import { Movimiento } from "../domain/Movimiento.js";
import { Producto } from "../domain/Producto.js";

/**
 * Contrato de persistencia de UN negocio. El dominio solo conoce esta
 * interfaz; el prototipo la implementa en memoria / localStorage y la
 * versión final la implementará sobre Cloud Firestore sin tocar el dominio.
 */
export interface AlmacenNegocio {
  readonly negocioId: string;
  listarProductos(): Producto[];
  obtenerProducto(id: string): Producto;
  guardarProducto(producto: Producto): void;
  listarMovimientos(): Movimiento[];
  agregarMovimiento(movimiento: Movimiento): void;
}

/** Implementación en memoria del almacén de un negocio. */
export class AlmacenEnMemoria implements AlmacenNegocio {
  private readonly productos = new Map<string, Producto>();
  private readonly movimientos: Movimiento[] = [];

  constructor(public readonly negocioId: string) {}

  listarProductos(): Producto[] {
    return [...this.productos.values()];
  }

  obtenerProducto(id: string): Producto {
    const producto = this.productos.get(id);
    if (!producto) throw new EntidadNoEncontradaError("producto", id);
    return producto;
  }

  guardarProducto(producto: Producto): void {
    this.productos.set(producto.id, producto);
  }

  listarMovimientos(): Movimiento[] {
    return [...this.movimientos];
  }

  agregarMovimiento(movimiento: Movimiento): void {
    this.movimientos.push(movimiento);
  }
}
