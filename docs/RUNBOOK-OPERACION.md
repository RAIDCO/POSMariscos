# Runbook de Operación — Mariscos POS (Aguascalientes)

## 1. Iniciar el sistema en desarrollo o en caja

```powershell
# Instalar dependencias
npm.cmd install

# Ejecutar validaciones (TypeScript + ESLint + Tests SQLite)
npm.cmd run check

# Modo desarrollo interactivo (abre http://localhost:5173 con SQLite local activo)
npm.cmd run dev

# Compilar y abrir ventana de escritorio Electron
npm.cmd run electron:start
```

## 2. PIN de Encargado
- **PIN inicial por defecto:** `1234`
- **Acciones que NO piden PIN:** Vender en cualquiera de las pestañas de trabajadores (`Mari`, `Don Pepe`, `Juan`, `Caja 4`) y registrar salidas rápidas de inventario **"Para Casa / Comida"** (`home_use`).
- **Acciones que SÍ piden PIN:**
  - Cancelar o corregir una venta cerrada
  - Cambiar el precio unitario de una línea en el carrito
  - Ajustes de inventario de conteo físico (`count_fix`) o mermas mayores a 5 kg
  - Ver el reporte de costos, merma y utilidad real
  - Ajustar manualmente el saldo de Fiado de un cliente
  - Cambio masivo de precios del día (Menudeo y Mayoreo)
- **Bloqueo de seguridad:** 5 intentos fallidos bloquean el PIN por 5 minutos y quedan registrados en `audit_log`.

## 3. Respaldo y Recuperación ante Cortes de Luz
- La base de datos local SQLite corre en modo **WAL (Write-Ahead Logging)** en `pos-data/mariscos-pos.db`.
- Si se va la luz a mitad del día, los carritos abiertos de cada trabajador, las ventas cobradas, los lotes de refrigeración y las cuentas de Fiado quedan guardados en disco automáticamente.
- Para crear un respaldo en caliente sin cerrar la caja: ve a **Corte, Ventas y Utilidad → Respaldos, Nube y Bitácora → Crear Respaldo Local Ahora**.
- Para restaurar un respaldo en una computadora nueva: reemplaza `pos-data/mariscos-pos.db` con el archivo `mariscos-backup-*.db` más reciente.

