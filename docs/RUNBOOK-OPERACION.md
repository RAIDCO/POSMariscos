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

La primera vez, o después de actualizar Electron, `electron:start` descarga el programa (más de 100 MB). Hazlo con internet antes de llevar la computadora a la tienda.

**El navegador y la ventana de escritorio guardan datos aparte.** Lo que registras en uno no aparece en el otro:
- Navegador (`npm run dev`): `pos-data` dentro del proyecto. Úsalo solo para practicar.
- Ventana de escritorio: `%APPDATA%\mariscos-pos\pos-data`. Esta es la de la tienda.

### Instalar en la computadora de la tienda
1. En la computadora donde está el proyecto: `npm.cmd run installer`. Crea `release/Instalar Atlantico.exe`.
2. Pásalo en una memoria USB y ábrelo con doble clic. No pide administrador ni hace preguntas; al terminar abre el programa y deja el ícono **Atlántico** en el escritorio.
3. Windows puede decir que no conoce al autor, porque el instalador no está firmado: **Más información**, **Ejecutar de todas formas**.
4. **Para actualizar:** haz un instalador nuevo, cierra el programa y ábrelo encima. Las ventas se quedan, y también se quedan si lo desinstalas.

El instalador lleva dentro la dirección de la nube y la llave pública del `.env`, así que en la tienda solo se escribe la cuenta. Nunca lleva la dirección de la base ni su contraseña.

## 2. El jefe y su clave
Al abrir el programa solo está **Vender**. Para lo demás, toca **Jefe** (abajo a la izquierda) y escribe la clave: aparecen *Productos, Ventas, Caja, Fiado y Ajustes*. **Salir** las esconde otra vez. También se esconden solas después de 10 minutos sin tocar nada y cada vez que se abre el programa.
- **Clave de fábrica:** `1234`. Cámbiala en **Ajustes, Clave del jefe**.
- **Sin clave se puede:** vender, abrir la caja, agregar a otra persona que vende y poner por primera vez el precio y la cantidad de un producto que no los tiene.
- **Con clave:** agregar o quitar producto, precios, fotos, ver y cancelar ventas, ganancia, sacar dinero, cerrar la caja, abonos y clientes, y ajustes.
- **Desde Vender, sin entrar:** *Agregar más* en un producto que se acabó, *Corregir lo que hay* cuando no alcanza y el precio especial de una línea piden la clave solo para eso. Las secciones siguen escondidas.
- **Bloqueo:** 5 intentos fallidos bloquean la clave por 5 minutos. Todo intento rechazado queda anotado en `audit_log`.

## 3. Respaldo y Recuperación ante Cortes de Luz
- La base de datos local SQLite corre en modo **WAL (Write-Ahead Logging)** en `mariscos-pos.db`, dentro de la carpeta `pos-data` que dice la sección 1.
- Si se va la luz a mitad del día, los carritos abiertos de cada trabajador, las ventas cobradas, los lotes de refrigeración y las cuentas de Fiado quedan guardados en disco automáticamente.
- El programa hace solo una copia al día, `mariscos-backup-*.db`, en la carpeta `backups` de ahí mismo, y guarda las últimas 30. No hay que hacer nada. Si la computadora se descompone, esas copias se van con ella: para eso es la nube.
- Para restaurar un respaldo: cierra el programa, mueve a otra carpeta los archivos `mariscos-pos.db`, `mariscos-pos.db-wal` y `mariscos-pos.db-shm` (los que haya), y pon en su lugar el `mariscos-backup-*.db` más reciente con el nombre `mariscos-pos.db`. Si se queda un `-wal` viejo junto al respaldo, la base se puede dañar.
- Antes de actualizar la base a una versión nueva, el programa guarda solo una copia `antes-de-actualizar-*.db`.
- No dejes `pos-data` dentro de OneDrive en la computadora de la tienda: OneDrive puede copiar la base a medio escribir.

## 4. Conectar y probar el equipo
En **Ajustes** se ve si cada aparato está conectado. Lo que se elige una sola vez está en **Ajustes, Instalación**. Usa la ventana de escritorio (`npm.cmd run electron:start`): la impresora y el cajón no funcionan desde el navegador.
1. **Lector:** conéctalo por USB y pasa cualquier producto. El código aparece en la tarjeta.
2. **Báscula (Torrey PCR Series):** usa un cable USB normal de punta cuadrada (tipo A a tipo B, el de las impresoras) en el puerto del costado. Préndela, espera a que marque cero y toca **Conectar báscula**.
   - En Windows 10 y 11 no debería pedir driver. En versiones anteriores está en la página de la PCR en torrey.net.
   - Si conecta pero no da peso, puede estar en modo de impresión: oprime `ON`, `TARA`, `+`, `M1`, `M2` y luego `2` para dejarla en «solo peso».
   - Si se queda en rayitas (`-----`), quita todo del plato y oprime `CERO`, o apágala y préndela.
3. **Impresora:** instálala en Windows, elígela, escoge el ancho del papel y toca **Imprimir prueba**.
4. **Cajón:** va conectado a la impresora. Toca **Abrir cajón**.

Sin equipo se puede practicar con **Practicar sin báscula** y con las lecturas simuladas.

## 5. Productos, precios y fotos
- **Sin precio o sin contar:** toca el producto en *Vender* y escribe lo que falta. Se pregunta una sola vez y no pide clave.
- **Cambiar un precio:** *Productos*, toca el producto, escribe el precio y oprime Enter. Con el filtro *Sin precio* se ponen uno tras otro.
- **Llegó producto o se echó a perder:** *Productos*, botones *Agregar* y *Quitar*.
- **Foto:** *Productos*, toca el producto, y luego *Tomar foto*, *Subir foto* o *Elegir dibujo*. *Dejar en blanco* quita la imagen.
- **La cámara no prende:** en Windows abre *Configuración, Privacidad y seguridad, Cámara* y permite las aplicaciones de escritorio. Cierra otros programas que la estén usando.
- Las fotos se guardan en la computadora y en sus respaldos, no en la nube.

## 6. Datos del ticket
El nombre, la dirección y la despedida están en `src/domain/shop.ts`. No se cambian desde el programa: se escriben ahí y se hace un instalador nuevo.

## 7. Nube (Supabase)
1. Copia `.env.example` como `.env` y llena las tres variables. Ese archivo no se sube a git.
   - `SUPABASE_DB_URL`: solo para los comandos `cloud:*`. La aplicación nunca la lee.
   - `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`: la aplicación las toma del `.env`, y el instalador las lleva dentro.
2. `npm run cloud:look` enseña qué hay, `npm run cloud:check` dice qué falta, `npm run cloud:push` lo aplica y `npm run cloud:test` revisa quién puede leer y escribir, con cuentas de prueba que se deshacen solas.
3. En Supabase, en Authentication, Users, crea la cuenta de la tienda (marca Auto Confirm User). Luego corre `npm run cloud:account`: solo la cuenta que elijas así puede ver y subir datos.
4. En **Ajustes, Instalación, Copia en internet**, pon esa cuenta (y la dirección y la llave pública, si no vienen del `.env`). Sin cuenta la nube no cuenta como conectada y no se sube nada.
5. Para cambiar tablas: `npm run cloud:new nombre_del_cambio`, escribe el SQL en el archivo nuevo y corre `npm run cloud:push`.
