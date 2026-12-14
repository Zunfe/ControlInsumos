import { AccesoDenegadoError, CredencialesInvalidasError } from "../domain/errores.js";
import { Actor, Perfil } from "../domain/tipos.js";
import { AlmacenEnMemoria, AlmacenNegocio } from "./AlmacenNegocio.js";

/** Servicio de hash inyectable. El prototipo usa uno de demostración. */
export interface GeneradorHash {
  hash(texto: string): string;
}

/** Hash de demostración (FNV-1a). NO es seguro: en producción lo reemplaza Firebase Authentication. */
export class HashDemostracion implements GeneradorHash {
  hash(texto: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) {
      h ^= texto.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  }
}

/** Usuario del sistema, ligado a un único negocio (RF01, RF14). */
export class Usuario implements Actor {
  constructor(
    public readonly id: string,
    public readonly correo: string,
    public readonly nombre: string,
    public readonly perfil: Perfil,
    public readonly negocioId: string,
    private readonly hashContrasena: string,
  ) {}

  verificar(contrasena: string, hasher: GeneradorHash): boolean {
    return hasher.hash(contrasena) === this.hashContrasena;
  }
}

/**
 * RepositorioNegocios: simula a Cloud Firestore con su regla de aislamiento.
 * Nadie obtiene un almacén sin pasar por `abrir`, que verifica que el actor
 * pertenezca al negocio solicitado (RF14).
 */
export class RepositorioNegocios {
  private readonly almacenes = new Map<string, AlmacenEnMemoria>();
  private readonly usuarios = new Map<string, Usuario>();

  constructor(private readonly hasher: GeneradorHash = new HashDemostracion()) {}

  /** Crea (si no existe) el almacén de un negocio. Uso administrativo/semilla. */
  registrarNegocio(negocioId: string): void {
    if (!this.almacenes.has(negocioId)) {
      this.almacenes.set(negocioId, new AlmacenEnMemoria(negocioId));
    }
  }

  registrarUsuario(
    id: string,
    correo: string,
    nombre: string,
    perfil: Perfil,
    negocioId: string,
    contrasena: string,
  ): Usuario {
    this.registrarNegocio(negocioId);
    const usuario = new Usuario(id, correo.toLowerCase(), nombre, perfil, negocioId, this.hasher.hash(contrasena));
    this.usuarios.set(usuario.correo, usuario);
    return usuario;
  }

  /** RF01: valida credenciales. El mismo error cubre correo y contraseña inválidos. */
  iniciarSesion(correo: string, contrasena: string): Usuario {
    const usuario = this.usuarios.get(correo.trim().toLowerCase());
    if (!usuario || !usuario.verificar(contrasena, this.hasher)) {
      throw new CredencialesInvalidasError();
    }
    return usuario;
  }

  /**
   * RF14: entrega el almacén del negocio del actor. Si se pide el de otro
   * negocio, lanza AccesoDenegadoError (equivale a la regla de Firestore
   * `request.auth.token.negocioId == negocioId`).
   */
  abrir(actor: Actor, negocioIdSolicitado: string = actor.negocioId): AlmacenNegocio {
    if (negocioIdSolicitado !== actor.negocioId) {
      throw new AccesoDenegadoError("No se permite leer ni escribir datos de otro negocio.");
    }
    const almacen = this.almacenes.get(negocioIdSolicitado);
    if (!almacen) {
      throw new AccesoDenegadoError("El negocio del usuario no está registrado.");
    }
    return almacen;
  }
}
