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
  ['salsa', 13, 'Salsa picante 190 ml', 'Salsa', 28, 'pza', 'sauce', 0, 48, 'Abarrote', 'La salsa'],
  ['tostadas', 14, 'Tostadas, 30 piezas', 'Tostadas', 45, 'pza', 'tostadas', 0, 30, 'Abarrote', 'La tostada'],
  ['limon', 15, 'Limón', 'Limón', 38, 'kg', 'lime', 0, 11, 'Abarrote', 'El limón'],
  ['refresco', 16, 'Refresco 600 ml', 'Refresco', 22, 'pza', 'drink', 0, 35, 'Abarrote', 'El refresco'],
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
  cuenta: [['camaron', 1.25], ['tilapia', 0.85], ['salsa', 2], ['tostadas', 1]],
  peso: 0.74, sel: 'pulpo', recibe: 600,
};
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
    const b = e.target.closest('[data-go],[data-add],[data-quita],[data-sel],[data-recibe]'); if (!b) return;
    const d = b.dataset;
    if (d.sel) estado.sel = d.sel;
    if (d.recibe) estado.recibe = d.recibe === '0' ? 0 : estado.recibe + Number(d.recibe);
    if (d.quita) estado.cuenta.splice(Number(d.quita), 1);
    if (d.add) {
      const [id, q] = d.add.split(':'); const qty = q ? Number(q) : prod(id).unit === 'kg' ? estado.peso : 1;
      const same = prod(id).unit !== 'kg' && estado.cuenta.find((l) => l[0] === id);
      if (same) same[1] += qty; else estado.cuenta.push([id, qty]);
    }
    if (d.go && d.go !== actual()) location.hash = d.go; else pintar();
  });
}
