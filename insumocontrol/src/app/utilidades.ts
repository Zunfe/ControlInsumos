import { GeneradorId, Reloj } from "../domain/tipos.js";

/** Reloj con fecha fija: se usa en pruebas y en los datos de demostración. */
export class RelojFijo implements Reloj {
  constructor(private fecha: Date) {}
  hoy(): Date {
    return this.fecha;
  }
  avanzarA(fecha: Date): void {
    this.fecha = fecha;
  }
}

/** Reloj real del sistema. */
export class RelojSistema implements Reloj {
  hoy(): Date {
    return new Date();
  }
}

/** Generador secuencial de identificadores legibles ("lote-1", "mov-7"). */
export class SecuenciaIds implements GeneradorId {
  private contador = 0;
  siguiente(prefijo: string): string {
    this.contador += 1;
    return `${prefijo}-${this.contador}`;
  }
}
