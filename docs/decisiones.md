# Registro de Decisiones de Arquitectura — Mariscos POS

## 2026-10-18 — ADR-01: Dinero en centavos enteros y cantidades en mili-unidades
- **Contexto:** Los errores de punto flotante (`REAL`) descuadran totales, cortes de caja y saldos de fiado.
- **Decisión:** Todas las columnas de dinero usan `*_cents INTEGER` y todas las cantidades usan `*_milli INTEGER` (`1 kg = 1000`, `1 pieza = 1000`). El redondeo ocurre en una sola función pura (`divRoundHalfUp` / `lineTotal` en `src/domain/money.ts`).

## 2026-10-18 — ADR-02: Lotes FIFO con tabla puente `sale_item_batches`
- **Contexto:** En mariscos frescos comprados a granel o por caja, una venta puede consumir el final de un lote antiguo y el inicio de un lote nuevo. Además, la edad del lote más antiguo con stock determina la alerta de "lleva días en el refri".
- **Decisión:** `allocateFifo` consume siempre el lote más antiguo primero y guarda cada porción consumida en `sale_item_batches` junto con su costo unitario. Al cancelar una venta (`voidSale`), se restaura exactamente la cantidad a cada lote original (`INV-04`).

## 2026-10-18 — ADR-03: Dos precios (Menudeo / Mayoreo) por interruptor en carrito (Opción A)
- **Contexto:** El negocio maneja precio normal y precio a compradores de mayoreo/restaurantes.
- **Decisión:** Cada producto tiene `retail_price_cents` y `wholesale_price_cents`. Cada pestaña de trabajador tiene un interruptor `Menudeo / Mayoreo` que recalcula todo el carrito al instante, y los clientes marcados con `always_wholesale = 1` activan `Mayoreo` automáticamente al seleccionarse.

## 2026-10-18 — ADR-04: Corrección de ventas = Cancelar + Recargar (nunca edición silenciosa)
- **Contexto:** Evitar pérdidas o modificaciones sin rastro cuando hay un error humano en caja.
- **Decisión:** Las ventas cerradas nunca se editan en su lugar (`INV-05`). El botón **Corregir** solicita el PIN de encargado, marca la venta original como `voided`, devuelve el stock a sus lotes exactos, escribe en `audit_log` (protegido con triggers append-only) y carga los artículos de nuevo al carrito del trabajador.


## 2026-10-18 — ADR-05: Paleta Clara (Blanco/Crema) con acentos Midnight Blue (`#000329`) y Charcoal (`#282C34`)
- **Contexto:** Un tema oscuro saturado cansa la vista en mostradores iluminados y luce pesado.
- **Decisión:** La interfaz usa como base tonos blanco cálido y crema (`#FAF8F5`, `#F3EFE6`, `#FFFFFF`), aplicando `#000329` (RGB `0, 3, 41`) únicamente como acento puntual en botones principales, pestañas activas e indicadores clave, y `#282C34` (RGB `40, 44, 52`) para tipografía principal, bordes estructurales y controles secundarios.

## 2026-10-18 — ADR-06: Prohibición de "God Files" (límite de líneas por archivo en ESLint)
- **Contexto:** Archivos monolíticos de 500–800 líneas dificultan el mantenimiento y mezclan responsabilidades.
- **Decisión:** Se activa `max-lines` como error estricto en ESLint. Los repositorios SQLite se dividen en `src/infrastructure/db/repos/*` y la interfaz React se divide en `src/renderer/components/ui/*`, `src/renderer/components/layout/*` y `src/renderer/features/<modulo>/*`.

## 2026-10-25 — ADR-07: Menú Lateral Vertical (`SidebarNav`) + Barra Superior Contextual (`ContextualHeader`)
- **Contexto:** Los trabajadores del mostrador necesitan pantallas limpias, legibles y sin exceso de tablas apiladas para operar rápido sin experiencia técnica previa.
- **Decisión:** Se reemplaza la doble barra superior por un **Menú Lateral Vertical** en azul marino profundo (`#000329` con gradiente sutil) y una **Barra Superior Contextual** en tono crema/blanco que adapta sus controles según el módulo activo (en *Mostrador y Ventas* muestra las 4 Cajas de trabajadores y atajos `F2`/`F4`/`F9`; en *Inventario*, *Fiado*, *Pedidos* y *Administración* muestra sub-pestañas claras para presentar una sola tarea o tabla principal a la vez).

## 2026-10-25 — ADR-08: Sincronización Cloud Idempotente con Supabase (`outbox`) y Pruebas Basadas en Propiedades
- **Contexto:** El POS opera 100% offline sobre SQLite local, pero el dueño requiere respaldar y consultar ventas, compras y fiado en la nube cuando configure su proyecto de Supabase, sin exponer llaves secretas (`INV-14`) ni duplicar eventos (`INV-12`).
- **Decisión:** `src/infrastructure/sync/supabase-sync-client.ts` envía lotes de la tabla `outbox` a `public.pos_cloud_events` mediante REST `UPSERT` (`Prefer: resolution=merge-duplicates` sobre `(table_name, record_id)`), enmascarando siempre la API key antes de enviarla al renderer. Además, la suite de pruebas incorpora un escenario "Golden Day at the Market" y pruebas basadas en propiedades con `fast-check` contra SQLite real.

## 2026-10-25 — ADR-09: Enrutamiento Dinámico de Periféricos (Báscula, Escáner USB e Impresora ESC/POS) y Diseño Responsivo
- **Contexto:** La báscula electrónica y el lector de código de barras no deben limitarse rígidamente a una sola vista ni estorbar en pantallas donde no se pesan productos (como Corte de Caja o Fiado).
- **Decisión:** `src/domain/hardware.ts` define el comportamiento contextual:
  1. **Báscula Digital (Torrey/Rhino/CAS):** Activa automáticamente en *Vender*, *Inventario → Registrar Compra* (recepción de cajas de peso variable o kilos) e *Inventario → Para Casa / Merma*, poniéndose en espera automática en vistas administrativas.
  2. **Lector de Código de Barras (USB HID Global):** Captura lecturas rápidas sin requerir foco en un input y las enruta según la vista activa (*Vender* suma `+1` a la Caja activa; *Compras/Merma* selecciona el producto; *Nuevo Producto* llena el campo de código de barras).
  3. **Barra Lateral Expandible y Diseño Responsivo:** `SidebarNav` permite expandir/contraer en escritorio (`w-64` ↔ `w-20`), opera como cajón deslizable en pantallas pequeñas (`< md`), y `WorkerCartPanel` incluye cajón deslizable en resoluciones compactas (`< lg`).

## 2026-11-27 — ADR-10: Soporte Nativo Torrey PCR (Web Serial + Electron) e Impresión Térmica Windows
- **Contexto:** El mostrador utiliza básculas **Torrey serie PCR** (`PCR-20` / `PCR-40` / `L-PCR` / `L-EQ`) conectadas por RS-232/USB-Serial (`9600 8N1`, comando de solicitud `'P'` = `0x50`) e impresoras térmicas de Windows de 58mm/80mm.
- **Decisión:**
  1. Se habilitan los manejadores de Web Serial en `src/main/main.ts` (`select-serial-port`, `setPermissionCheckHandler`, `setDevicePermissionHandler`) y `TorreySerialController` en el renderer para evitar dependencias nativas C++ con problemas de ABI, con auto-reconexión al puerto autorizado, ensamblado seguro de tramas fragmentadas (`extractSerialFrames`), filtro de estabilidad de 2 lecturas consecutivas para Torrey PCR (`createScaleStabilityTracker`), detección de peso negativo/sobrecarga y tara de charola/bolsa por software.
  2. El envío del comando `'P'` (cada 250 ms) solo ocurre cuando la pantalla activa usa báscula (*Vender*, *Registrar compra*, *Casa o merma*, *Nuevo pedido* o modal de periféricos) y se pausa automáticamente en vistas administrativas.
  3. Se conecta la impresión silenciosa real en Windows (`src/infrastructure/hardware/electron-thermal-print.ts`) con selector de impresoras instaladas, reimpresión de tickets históricos, copia/impresión de Corte de Caja y preservación estricta de `INV-13`.

## 2026-11-02 — ADR-10: Sistema visual "Azulejo y hielo" (reemplaza la paleta de ADR-05 y el menú de ADR-07/09)
- **Contexto:** La paleta crema + azul marino oscuro y el menú lateral oscuro se veían pesados; la tipografía declarada (Plus Jakarta) nunca se cargaba y caía en fuentes del sistema; los precios competían con los nombres de producto.
- **Decisión:**
  1. **Paleta fría y clara:** fondo hielo `#EEF2F5`, tinta `#10243A`, cobalto talavera `#1D47A1` solo para la acción principal, limón `#3A7317` para dinero que entra, mango para alertas y chile para errores.
  2. **Tipografía empaquetada localmente:** Atkinson Hyperlegible Next para la interfaz (lectura rápida con reflejos de luz) y Big Shoulders Display para precios, totales y pesos, como una pizarra de precios de mercado.
  3. **Riel de navegación claro de ancho fijo** con ícono y etiqueta siempre visibles (se elimina el modo expandir/contraer).
  4. **La pestaña del trabajador vive sobre su ticket:** las cuentas (Mari, Don Pepe, Juan…) se movieron del encabezado al panel de la cuenta.
  5. **Hardware honesto:** si la báscula o la impresora están simuladas la interfaz lo dice; la báscula arranca en 0.000 kg y "Usar este peso" solo se activa con peso estable mayor a cero.

## 2026-12-22 — ADR-11: Refris opcionales y registro de entradas en vez de avisos de caducidad
- **Contexto:** Los avisos de días en refri estorbaban y nadie los usaba. Sí hace falta saber en qué refri está cada cosa y cuándo entró.
- **Decisión:** Se quitan caducidades y avisos. Cada entrada y salida queda anotada sola, con fecha y hora. El refri es un dato opcional del producto y se cambia arrastrándolo. Un producto nuevo solo pide nombre, unidad y precio.

## 2026-12-22 — ADR-12: Cada aparato se conecta y se prueba en Ajustes, Equipo
- **Contexto:** El equipo se comprará después y se probará primero en una laptop.
- **Decisión:** La báscula prueba sola las velocidades y formatos comunes, y hay báscula de práctica y lecturas simuladas que siguen el mismo camino que las de verdad. La báscula de la tienda es una **Torrey PCR Series** (PCR-20 o PCR-40) con puerto USB tipo B. Su manual (código 13100938, página 18) confirma el comando `P` y recomienda 115200 bps, no los 9600 de ADR-10. Antes del peso puede mandar una línea de estado (`NEG.`, `OVER LOAD`, `OUT OF RANGE`), y ese peso no se vende. Falta probarlo con la báscula conectada.

## 2026-12-22 — ADR-13: Migraciones SQL con la herramienta de Supabase, sin Prisma
- **Contexto:** Hay que crear y cambiar tablas en la nube sin copiar SQL a mano.
- **Decisión:** Los cambios viven en `supabase/migrations/` y se aplican con `npm run cloud:push`. No se usa Prisma porque los permisos por fila y las vistas se escriben en SQL. La app entra con la llave pública y la cuenta de la tienda; sin cuenta no se lee nada. Reemplaza el cliente de ADR-08 y `SUPABASE-SCHEMA.sql`, cuya regla de acceso dejaba la tabla abierta a cualquiera.

## 2026-12-22 — ADR-14: Resultado de la auditoría con Gemini Neon
- **Contexto:** Gemini Neon revisó el código y las pantallas. Cada punto se comprobó en el código antes de cambiar algo.
- **Decisión:**
  1. **Nube:** la cuenta de la tienda se elige con `npm run cloud:account`; registrarse ya no basta. Sin cuenta y contraseña no cuenta como conectada. Al cambiar de proyecto sube toda la historia.
  2. **Caja:** no se abre con $0 sin decirlo y pide confirmar al cerrar. Se puede vender con la caja cerrada, pero el cobro avisa que esa venta no saldrá en ningún corte. No se suma al corte siguiente, porque quien abre ya contó ese dinero.
  3. **Quitar se deshace** en vez de preguntar cada vez (cuenta y pedidos). Lo que no se puede deshacer pide confirmación.
  4. **Casa sin PIN** se queda como dice SPEC.md; solo un conteo puede sumar existencias.
  5. **Ventana:** la política de contenido va dentro de la página compilada, porque los encabezados no llegan a archivos locales.
- **No se hizo:** esconder la báscula y el lector de práctica (hacen falta para probar antes de comprar) ni quitar el contorno de los refris.

## 2026-12-23 — ADR-15: Electron 45 y better-sqlite3 13
- **Contexto:** Electron 34 ya no recibía correcciones de seguridad.
- **Decisión:**
  1. **better-sqlite3 13** trae un solo archivo que sirve para Node y para Electron. Se quitó el código que buscaba un archivo distinto para cada versión.
  2. **La contraseña de la nube** usa las funciones asíncronas de `safeStorage`, porque Electron 46 quita las otras. Guardar la conexión ahora espera a Windows y después escribe todo junto.
  3. Electron ya no dice cuál impresora es la predeterminada. Ninguna pantalla lo usaba, así que se quitó.
  4. Electron ya no se descarga con `npm install`, sino la primera vez que se abre.

## 2026-12-23 — ADR-16: Instalador para la tienda
- **Contexto:** El programa solo abría con un comando desde la carpeta del proyecto.
- **Decisión:**
  1. `npm run installer` usa **electron-builder** (NSIS, por usuario, un solo clic). Configuración en `electron-builder.mjs`.
  2. Los datos viven siempre en `%APPDATA%\mariscos-pos`, sin importar el nombre del programa. Actualizar o desinstalar no los toca.
  3. Lleva la dirección y la llave **pública** de la nube. El script no acepta una llave que no sea `sb_publishable_`.
  4. Se apagan los modos de Electron que dejarían usar el programa como Node o cambiarle el código.
  5. No está firmado: un certificado cuesta dinero y es una sola computadora. No se actualiza solo.

## 2026-12-23 — ADR-17: Verde mar con azul, lista real de productos y fotos
- **Contexto:** De los diseños propuestos se eligió quedarse con el acomodo actual y cambiar solo los colores. La tienda ya tiene su lista de productos, casi la mitad sin precio.
- **Decisión:**
  1. **Colores:** menú verde oscuro `#06393D`, acción principal `#005859`, tinta `#0B2B3D`, azul `#1B5F8C` para mayoreo y refris. Reemplaza el cobalto de ADR-10; limón, mango y chile siguen significando lo mismo.
  2. **Lista de la tienda:** `src/infrastructure/db/product-list.json` se carga una sola vez. Lo que se cambie o se quite en las pantallas no regresa.
  3. **Sin precio y sin contar:** un producto puede guardarse sin precio. La primera vez que se vende (o desde Inventario) se pregunta el precio y cuánto hay, sin PIN, porque no se cambia nada que alguien haya decidido. Después el precio pide PIN. Nunca se cobra en $0 por descuido.
  4. **Imagen:** foto (cámara o archivo), dibujo o en blanco. Si no se elige nada queda en blanco; el dibujo solo se sugiere.
  5. **Las fotos viven en su propia tabla** (400 x 400, unos 20 KB) y no suben a la nube: cada cambio de un producto sube completo y la foto viajaría otra vez. Sí van en los respaldos de la computadora.
  6. **Permisos:** la ventana puede usar la cámara, no el micrófono.
  7. **Empezar de cero** quita solo los productos de ejemplo. Los de la tienda se quedan y se vuelven a contar.

## 2026-12-23 — ADR-18: Ajustes solo con lo que se usa
- **Contexto:** Es una sola tienda. Quien atiende no necesita cambiar el ticket, la nube ni el ancho del papel, y verlo confunde.
- **Decisión:**
  1. **Ajustes** enseña si los aparatos están conectados y quién atiende. Lo que se hace una vez está en **Instalación**, detrás del PIN.
  2. **Los datos de la tienda** (nombre, dirección, teléfono, despedida) están en `src/domain/shop.ts`. Ya no hay pantalla para editarlos.
  3. **Siempre igual, sin preguntar:** el cajón se abre al cobrar en efectivo y el lector está prendido y suena.
  4. **Copia diaria sola** (`src/main/auto-backup.ts`), las últimas 30. Se quitó el botón de hacer una copia.
  5. **Corregir saldo** pregunta si debe menos o debe más, en vez de pedir un signo.

## 2026-12-23 — ADR-19: Pruebas al azar
- **Contexto:** Un código de barras leído en el cuadro del peso (13 dígitos) rompía la cuenta del total y dejaba la ventana en blanco.
- **Decisión:**
  1. **Límites:** una línea llega a 9,999.999 y un importe a $999,999.99 (`src/domain/money.ts`), al escribir y al guardar. Con eso cantidad por precio siempre cabe en un entero.
  2. **Si una pantalla se rompe** aparece un aviso con el botón *Seguir*, y el menú sigue funcionando.
  3. **Existencias antes de cobrar:** se avisa al tocar *Cobrar*, no cuando el cliente ya pagó.
  4. `tests/random-days.test.ts` hace días de tienda al azar y revisa las cuentas después de cada paso. `RANDOM_DAYS=200` hace muchos más.

## 2026-12-26 — ADR-20: Más simple, y lo del jefe aparte
- **Contexto:** El programa tenía más de lo que la tienda usa, y cualquiera veía todo. Se pidió dejar Vender como pantalla principal y lo demás detrás de una clave.
- **Decisión:**
  1. **Al abrir solo está Vender.** La clave del jefe hace aparecer *Productos, Ventas, Caja, Fiado y Ajustes*; *Salir* las esconde. Se esconden solas a los 10 minutos sin tocar nada. Reemplaza el PIN que se pedía en cada acción.
  2. **La puerta está en el proceso principal**, no en la pantalla: `METHOD_ACCESS` dice qué puede cualquiera y qué solo el jefe. Lo que no está en la lista no existe.
  3. **Una sección, una página.** Ya no hay pestañas dentro de cada sección.
  4. **Se quitó:** pedidos, refris, entradas y salidas, precios del día, proveedores, editor de cajas y bolsas, mínimo por surtir, corregir venta, contador de billetes, corte impreso y la bitácora en pantalla.
  5. **Los datos no se borran.** Las tablas y columnas siguen en la base y en la nube; el movimiento de producto y la bitácora se siguen anotando. Si algo hace falta, se puede regresar.
  6. **Cancelar una venta** ya no pide motivo ni clave: solo confirmar, porque el jefe ya entró.
