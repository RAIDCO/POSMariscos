// Shared by the five concepts: the same shop, the same customer and the same sale, so they can be compared.
const P = [
  // id, number, name, short name, price, unit, drawing, fridge, stock, category, lotería name
  ['camaron', 1, 'Camarón cristal grande', 'Camarón cristal', 245, 'kg', 'shrimp', 1, 21.9, 'Mariscos', 'El camarón'],
  ['jaiba', 2, 'Jaiba fresca', 'Jaiba', 195, 'kg', 'crab', 1, 6.5, 'Mariscos', 'La jaiba'],
  ['pulpo', 3, 'Pulpo maya cocido', 'Pulpo', 340, 'kg', 'octopus', 1, 1.25, 'Mariscos', 'El pulpo'],
  ['calamar', 4, 'Calamar limpio', 'Calamar', 165, 'kg', 'squid', 1, 8, 'Mariscos', 'El calamar'],
  ['ostion', 5, 'Ostión en su concha', 'Ostión', 12, 'pza', 'oyster', 1, 96, 'Mariscos', 'El ostión'],
  ['almeja', 6, 'Almeja', 'Almeja', 140, 'kg', 'clam', 1, 5.4, 'Mariscos', 'La almeja'],
  ['tilapia', 7, 'Filete de tilapia', 'Tilapia', 135, 'kg', 'fillet', 2, 18, 'Pescado', 'La tilapia'],
  ['huachinango', 8, 'Huachinango entero', 'Huachinango', 285, 'kg', 'fish', 2, 9.6, 'Pescado', 'El huachinango'],
  ['ceviche', 9, 'Ceviche de pescado', 'Ceviche', 125, 'kg', 'ceviche', 2, 12, 'Preparado', 'El ceviche'],
  ['coctel', 10, 'Coctel de camarón', 'Coctel', 90, 'pza', 'cocktail', 2, 14, 'Preparado', 'El coctel'],
  ['surimi', 11, 'Surimi en barra', 'Surimi', 118, 'kg', 'surimi', 3, 24, 'Congelado', 'El surimi'],
  ['mixto', 12, 'Mixto de mariscos', 'Mixto', 150, 'kg', 'frozen', 3, 16, 'Congelado', 'El mixto'],
  ['salsa', 13, 'Salsa picante 190 ml', 'Salsa', 28, 'pza', 'sauce', 0, 48, 'Abarrotes', 'La salsa'],
  ['tostadas', 14, 'Tostadas, 30 piezas', 'Tostadas', 45, 'pza', 'tostadas', 0, 30, 'Abarrotes', 'La tostada'],
  ['limon', 15, 'Limón', 'Limón', 38, 'kg', 'lime', 0, 11, 'Abarrotes', 'El limón'],
  ['refresco', 16, 'Refresco 600 ml', 'Refresco', 22, 'pza', 'drink', 0, 35, 'Abarrotes', 'El refresco'],
].map(([id, n, name, short, price, unit, icon, fridge, stock, cat, card]) => ({ id, n, name, short, price, unit, icon, fridge, stock, cat, card }));
const prod = (id) => P.find((p) => p.id === id);
const TRABAJADORES = [
  { name: 'Mari', count: 4 }, { name: 'Don Pepe', count: 2 }, { name: 'Juan', count: 1 }, { name: 'Lupe', count: 0 },
];
/** What the other three have open right now. */
const OTRAS = {
  'Don Pepe': [['huachinango', 1.8], ['limon', 1]],
  Juan: [['ceviche', 0.5]],
  Lupe: [],
};
const CLIENTES = [
  { name: 'Mariscos El Faro', tel: '449 310 1122', debe: 1840, desde: 'hace 6 días', tipo: 'Mayoreo' },
  { name: 'Doña Rosa', tel: '449 220 3344', debe: 480, desde: 'hace 2 días', tipo: 'Tianguis' },
  { name: 'Coctelería La Ola', tel: '449 415 8899', debe: 0, desde: 'al corriente', tipo: 'Mayoreo' },
  { name: 'Beto Ruiz', tel: '449 187 5520', debe: 160, desde: 'ayer', tipo: 'Vecino' },
];
const estado = {
  quien: 'Mari', cat: 'Todos', sel: 'camaron', peso: 0.74, texto: '', modo: 'kg', pago: 'Efectivo', recibe: 600, refri: 1, cliente: 0, moneda: 100, nuevo: false,
  cuentas: { Mari: [['camaron', 1.25], ['tilapia', 0.85], ['salsa', 2], ['tostadas', 1]], ...OTRAS },
  caja: { 1000: 1, 500: 3, 200: 4, 100: 9, 50: 6, 20: 8, 10: 14, 5: 11, 2: 17, 1: 9, 0.5: 6 },
  get cuenta() { return this.cuentas[this.quien]; },
};
const CATS = ['Todos', 'Mariscos', 'Pescado', 'Preparado', 'Congelado', 'Abarrotes'];
/** Best sellers first. */
const ORDEN = ['camaron', 'tilapia', 'pulpo', 'ceviche', 'coctel', 'huachinango', 'jaiba', 'ostion', 'calamar', 'almeja', 'surimi', 'mixto', 'salsa', 'tostadas', 'limon', 'refresco'];
const lista = (cat = estado.cat) => ORDEN.map((id) => prod(id)).filter((p) => cat === 'Todos' || p.cat === cat);
/** Soft background and line colour for each drawing. */
const TINTA = {
  shrimp: ['#ffece6', '#b4492f'], crab: ['#ffe9e4', '#b04332'], octopus: ['#f4ebfc', '#7a51a3'], squid: ['#fdf1e4', '#a0683a'],
  oyster: ['#e9f2fa', '#46708f'], clam: ['#fff4dc', '#a87318'], fillet: ['#ffeee9', '#b85540'], fish: ['#e6f3fc', '#2f6f9f'],
  ceviche: ['#ecf7e8', '#47804a'], cocktail: ['#ffeceb', '#b2464a'], surimi: ['#ffeeec', '#b8514b'], frozen: ['#e6f3fa', '#3a789e'],
  sauce: ['#ffebe6', '#a63c28'], tostadas: ['#fff3d9', '#a4711d'], lime: ['#f0f8e2', '#55892f'], drink: ['#e6f2fc', '#3472ad'],
};
const pic = (p, cls = '', w = 2) => `<span class="pic ${cls}" style="--tb:${TINTA[p.icon][0]};--tl:${TINTA[p.icon][1]}">${dib(p.icon, '', w)}</span>`;
const ICO = {
  vender: 'M6 8h12l1 12.500H5L6 8Z M9 8V6.500a3 3 0 0 1 6 0V8', refris: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M6 10h12 M9.500 6.200v1.300 M9.500 13v3',
  fiado: 'M9 11.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z M3.500 19c0-3.200 2.300-5 5.500-5s5.500 1.800 5.500 5 M15.500 5.100a3.200 3.200 0 0 1 0 5.900 M17.200 14.300c2.100.6 3.300 2.300 3.300 4.700',
  pedidos: 'M7.500 5h9A2.500 2.500 0 0 1 19 7.500v10a2.500 2.500 0 0 1-2.500 2.500h-9A2.500 2.500 0 0 1 5 17.500v-10A2.500 2.500 0 0 1 7.500 5Z M9 5V3.500h6V5 M9 10.500h6 M9 14.500h4',
  caja: 'M5.500 9h13A2.500 2.500 0 0 1 21 11.500v6a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 17.500v-6A2.500 2.500 0 0 1 5.500 9Z M7 9V4.500h10V9 M3 13.500h18 M10.500 16.800h3',
  ajustes: 'M4 7.500h8.500 M17 7.500h3 M4 16.500h3 M11.500 16.500H20 M14.700 9.700a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400Z M9.200 18.700a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400Z',
  buscar: 'M11 17.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13Z M16 16l4 4', mas: 'M12 5.500v13 M5.500 12h13', menos: 'M5.500 12h13', x: 'M7 7l10 10 M17 7L7 17', ok: 'M5 12.500l4.500 4.500L19 7.500',
  atras: 'M14.500 5.500L8 12l6.500 6.500', sigue: 'M9.500 5.500L16 12l-6.500 6.500', abajo: 'M6 9.500l6 6 6-6',
  bascula: 'M4.500 4.500h15l-1.800 3.800H6.300L4.500 4.500Z M6.500 8.300h11A2.500 2.500 0 0 1 20 10.800v6.700a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 17.500v-6.700a2.500 2.500 0 0 1 2.500-2.500Z M12 17.200a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M12 14.200l1.500-1.500',
  efectivo: 'M4.500 6.500h15a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z M12 14.700a2.700 2.700 0 1 0 0-5.400 2.700 2.700 0 0 0 0 5.400Z M6 12h.01 M18 12h.01',
  tarjeta: 'M5.500 5.500h13A2.500 2.500 0 0 1 21 8v8a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16V8a2.500 2.500 0 0 1 2.500-2.500Z M3 10h18 M7 14.700h3',
  transferencia: 'M4 8.500h15l-3.500-3.500 M20 15.500H5L8.500 19', borrar: 'M8.500 5.500H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8.500L3 12Z M11 9.700l4.600 4.600 M15.600 9.700L11 14.300',
  imprimir: 'M7 9V4h10v5 M7 17H5.500a1.500 1.500 0 0 1-1.500-1.500v-5A1.500 1.500 0 0 1 5.500 9h13a1.500 1.500 0 0 1 1.500 1.500v5a1.500 1.500 0 0 1-1.500 1.500H17 M7 14h10v6H7Z',
  compra: 'M4 8l8-4 8 4v8l-8 4-8-4Z M4 8l8 4 8-4 M12 12v8', reloj: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17Z M12 7.500V12l3 2', persona: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4.500 20.500c0-4 3.200-6 7.500-6s7.500 2 7.500 6',
};
const ico = (n, w = 1.8) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n].split(/ (?=M)/).map((d) => `<path d="${d}"/>`).join('')}</svg>`;
const NAV = [['vender', 'Vender'], ['refris', 'Refris'], ['fiado', 'Fiado'], ['caja', 'Caja']];
const PAGOS = [['Efectivo', 'efectivo'], ['Tarjeta', 'tarjeta'], ['Transferencia', 'transferencia'], ['Fiado', 'persona']];
const HISTORIA = [['17 dic', 'Camarón 5 kg, tilapia 3 kg', 1630], ['18 dic', 'Abono en efectivo', -500], ['20 dic', 'Pulpo 2 kg, limón 0.8 kg', 710]];
const DEBEN = CLIENTES.reduce((s, c) => s + c.debe, 0), ESPERADO = 4895;
const contado = () => Object.entries(estado.caja).reduce((s, [v, n]) => s + v * n, 0);
/** How much of this product the open account already has. */
const lleva = (id) => estado.cuenta.filter((l) => l[0] === id).reduce((s, l) => s + l[1], 0);
const poco = (p) => p.unit === 'kg' && p.stock < 2;
const lleno = (p) => Math.min(100, Math.round((p.stock / (p.unit === 'kg' ? 24 : 96)) * 100));
/** The weight being sold: typed, by amount, or straight from the scale. */
const pesoSel = () => (!estado.texto ? (prod(estado.sel).unit === 'kg' ? estado.peso : 1) : estado.modo === 'kg' ? Number(estado.texto) || 0 : (Number(estado.texto) || 0) / prod(estado.sel).price);
const tocar = (p) => (p.unit === 'kg' ? `data-sel="${p.id}" data-go="pesar"` : `data-add="${p.id}"`);
const $m = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const $0 = (n) => (Number.isInteger(n) ? '$' + n.toLocaleString('en-US') : $m(n));
const cant = (q, u) => (u === 'kg' ? `${q.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')} kg` : `${q} ${q === 1 ? 'pza' : 'pzas'}`);
const imp = ([id, q]) => Math.round(prod(id).price * q * 100) / 100;
const total = (c = estado.cuenta) => c.reduce((s, l) => s + imp(l), 0);
/** The change, in the notes and coins to hand back. */
function cambioEn(n) {
  const out = [];
  for (const v of [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5]) { const k = Math.floor((n + 1e-6) / v); if (k) { out.push([v, k]); n -= k * v; } }
  return out;
}
const dib = (icon, cls = '', w = 2.2) =>
  `<svg class="dib ${cls}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[icon]}</svg>`;

let pantallas = {};
const actual = () => (location.hash.slice(1) in pantallas ? location.hash.slice(1) : Object.keys(pantallas)[0]);
function pintar() {
  const id = actual(); const phone = id.startsWith('celular'); const [w, h] = phone ? [390, 844] : [1366, 768];
  const stage = document.getElementById('stage');
  stage.className = `s-${id}${phone ? ' phone' : ''}`;
  stage.style.width = w + 'px'; stage.style.height = h + 'px';
  const k = Math.min(innerWidth / w, innerHeight / h, 1.6);
  stage.style.transform = `scale(${k}) translate(-50%,-50%)`;
  stage.innerHTML = pantallas[id]();
}
function iniciar(p) {
  pantallas = p; addEventListener('hashchange', pintar); addEventListener('resize', pintar); pintar();
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go],[data-add],[data-quita],[data-sel],[data-recibe],[data-set],[data-tecla],[data-agrega],[data-fin],[data-suma],[data-caja]'); if (!b) return;
    const d = b.dataset;
    if (d.sel) { estado.sel = d.sel; estado.texto = ''; estado.modo = 'kg'; }
    if (d.set) { const [k, v] = d.set.split(':'); estado[k] = Number.isNaN(Number(v)) ? v : Number(v); if (k === 'modo') estado.texto = ''; }
    if (d.recibe) estado.recibe = d.recibe === '0' ? 0 : d.recibe === 'exacto' ? total() : estado.recibe + Number(d.recibe);
    if (d.quita) estado.cuenta.splice(Number(d.quita), 1);
    if (d.suma) { const [i, n] = d.suma.split(':').map(Number); const l = estado.cuenta[i]; l[1] = Math.round((l[1] + n) * 1000) / 1000; if (l[1] <= 0) estado.cuenta.splice(i, 1); }
    if (d.caja) { const [v, n] = d.caja.split(':'); estado.caja[v] = Math.max(0, estado.caja[v] + Number(n)); }
    if (d.tecla && actual() === 'caja') { const k = estado.moneda, t = d.tecla; estado.caja[k] = t === 'C' ? 0 : t === '<' ? Math.floor(estado.caja[k] / 10) : t === '.' ? estado.caja[k] : Number(`${estado.caja[k]}${t}`.slice(-3)); }
    else if (d.tecla) {
      if (estado.nuevo && /^[\d.]$/.test(d.tecla)) estado.texto = '';
      estado.nuevo = d.tecla.startsWith('=');
      if (d.tecla !== '.' || !estado.texto.includes('.')) estado.texto = d.tecla === 'C' ? '' : d.tecla === '<' ? estado.texto.slice(0, -1) : d.tecla.startsWith('=') ? d.tecla.slice(1) : (estado.texto + d.tecla).slice(0, 6);
    }
    const pon = (id, q) => { const same = prod(id).unit !== 'kg' && estado.cuenta.find((l) => l[0] === id); if (same) same[1] += q; else estado.cuenta.push([id, q]); };
    if (d.add) pon(d.add, prod(d.add).unit === 'kg' ? estado.peso : 1);
    if (d.agrega !== undefined && pesoSel() > 0) pon(estado.sel, Math.round(pesoSel() * 1000) / 1000);
    if (d.fin !== undefined) { estado.cuentas[estado.quien] = []; estado.recibe = 0; estado.pago = 'Efectivo'; }
    if (d.go && d.go !== actual()) location.hash = d.go; else pintar();
  });
}
