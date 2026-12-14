# InsumoControl – capa de dominio (POO, TypeScript)

Control de inventario de insumos por lotes para la Clínica Odontológica Casteldent
(Bosa Nova, Bogotá): regla FEFO, control de vencimientos, alertas, predicción de
demanda semanal, permisos por perfil y aislamiento entre negocios.

## Requisitos
- Node.js 18 o superior

## Uso
```bash
npm install        # instala TypeScript
npm run build      # compila src/ → dist/
npm test           # compila y ejecuta las 24 pruebas
node ejemplos/flujo-completo.mjs
```

## Estructura
```text
src/domain/   reglas del negocio (Lote, Producto, Movimiento, servicios)
src/data/     contratos y almacenes de datos por negocio
src/app/      utilidades y datos de demostración
tests/        pruebas unitarias (node:test)
ejemplos/     ejemplo ejecutable del flujo completo
docs/         manual técnico (PDF)
```

Los datos de demostración no son reales. Autoría: Andrés Felipe Zuñiga Velásquez.
