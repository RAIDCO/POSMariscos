import type Database from 'better-sqlite3';
import type { PosRepositoryPort } from '../../application/ports';

/** Sample store for trying the app. Ajustes, Instalación clears it before real use. */
export function seedMariscosDatabaseIfEmpty(
  db: Database.Database,
  repo: PosRepositoryPort,
  nowMs: number,
): void {
  const existingWorkers = repo.listWorkers();
  if (existingWorkers.length > 0) return;

  const nowIso = new Date(nowMs).toISOString();
  const fiveDaysAgoIso = new Date(nowMs - 5 * 86_400_000).toISOString();
  const oneDayAgoIso = new Date(nowMs - 1 * 86_400_000).toISOString();

  // 1. Default 4 Worker Tabs
  for (const workerName of ['Mari', 'Don Pepe', 'Juan', 'Caja 4']) {
    repo.createWorker(workerName);
  }

  // 2. Categories
  const catCamaron = repo.createCategory('Camarón');
  const catFilete = repo.createCategory('Filete y Pescado');
  const catPulpo = repo.createCategory('Pulpo y Calamar');
  const catPreparados = repo.createCategory('Preparados y Ceviches');
  const catCongelados = repo.createCategory('Congelados y Surimi');
  const catSalsas = repo.createCategory('Salsas y Complementos');

  // 3. Suppliers
  const supPacifico = repo.createSupplier('Distribuidora Mar del Pacífico (Sinaloa)', '449-123-4567', nowIso);
  const supGolfo = repo.createSupplier('Abarrotes y Salsas La Costa', '449-987-6543', nowIso);

  // 4. Products + Presentations
  const camaronGrande = repo.upsertProduct(
    {
      name: 'Camarón Cristal Grande S/C',
      icon: 'shrimp',
      barcode: '750100000001',
      categoryId: catCamaron.id,
      baseUnit: 'kg',
      retailPriceCents: 24500, // $245.00/kg menudeo
      wholesalePriceCents: 21800, // $218.00/kg mayoreo
      minStockMilli: 15000, // 15 kg min
      fastKey: true,
      presentations: [
        { name: 'Medio Kilo (500 g)', qtyMilli: 500 },
        { name: 'Bolsa 2 kg', qtyMilli: 2000 },
        { name: 'Caja Maqueta (Peso variable)', qtyMilli: null },
      ],
    },
    nowIso,
  );

  const camaronPacotilla = repo.upsertProduct(
    {
      name: 'Camarón Pacotilla Cocido',
      icon: 'shrimp-cooked',
      barcode: '750100000002',
      categoryId: catCamaron.id,
      baseUnit: 'kg',
      retailPriceCents: 26000,
      wholesalePriceCents: 23500,
      minStockMilli: 10000,
      fastKey: true,
      presentations: [
        { name: 'Medio Kilo (500 g)', qtyMilli: 500 },
        { name: 'Bolsa 5 kg', qtyMilli: 5000 },
      ],
    },
    nowIso,
  );

  const fileteTilapia = repo.upsertProduct(
    {
      name: 'Filete de Tilapia Fresco',
      icon: 'fillet',
      barcode: '750100000003',
      categoryId: catFilete.id,
      baseUnit: 'kg',
      retailPriceCents: 13500,
      wholesalePriceCents: 11500,
      minStockMilli: 12000,
      fastKey: true,
      presentations: [
        { name: 'Caja 10 kg', qtyMilli: 10000 },
        { name: 'Caja Peso Variable', qtyMilli: null },
      ],
    },
    nowIso,
  );

  const cevichePescado = repo.upsertProduct(
    {
      name: 'Ceviche Molido de Pescado',
      icon: 'ceviche',
      barcode: '750100000004',
      categoryId: catPreparados.id,
      baseUnit: 'kg',
      retailPriceCents: 12500,
      wholesalePriceCents: 10800,
      minStockMilli: 8000,
      fastKey: true,
      presentations: [{ name: 'Medio Kilo (500 g)', qtyMilli: 500 }],
    },
    nowIso,
  );

  const pulpoCocido = repo.upsertProduct(
    {
      name: 'Pulpo Maya Cocido',
      icon: 'octopus',
      barcode: '750100000005',
      categoryId: catPulpo.id,
      baseUnit: 'kg',
      retailPriceCents: 34000,
      wholesalePriceCents: 31000,
      minStockMilli: 6000, // 2.5 kg in stock, so it shows up under "Por surtir"
      fastKey: true,
      presentations: [{ name: 'Caja Peso Variable', qtyMilli: null }],
    },
    nowIso,
  );

  const surimiBarra = repo.upsertProduct(
    {
      name: 'Surimi Cangrejo en Barra',
      icon: 'surimi',
      barcode: '750100000006',
      categoryId: catCongelados.id,
      baseUnit: 'kg',
      retailPriceCents: 11800,
      wholesalePriceCents: 9800,
      minStockMilli: 10000,
      fastKey: true,
      presentations: [
        { name: 'Paquete 500 g', qtyMilli: 500 },
        { name: 'Caja 12 kg', qtyMilli: 12000 },
      ],
    },
    nowIso,
  );

  const salsaHuichol = repo.upsertProduct(
    {
      name: 'Salsa Huichol Picante 190ml',
      icon: 'sauce-red',
      barcode: '750105530001',
      categoryId: catSalsas.id,
      baseUnit: 'piece',
      retailPriceCents: 2800,
      wholesalePriceCents: 2300,
      minStockMilli: 12000, // 12 pzas
      fastKey: true,
      presentations: [{ name: 'Caja 24 piezas', qtyMilli: 24000 }],
    },
    nowIso,
  );

  const tostadasCharola = repo.upsertProduct(
    {
      name: 'Paquete Tostadas Cevicheras (30 pzas)',
      icon: 'tostadas',
      barcode: '750105530002',
      categoryId: catSalsas.id,
      baseUnit: 'piece',
      retailPriceCents: 4500,
      wholesalePriceCents: 3900,
      minStockMilli: 10000,
      fastKey: true,
      presentations: [{ name: 'Caja 15 paquetes', qtyMilli: 15000 }],
    },
    nowIso,
  );

  // Where things live. Salsas and tostadas are on a shelf, so they have no fridge.
  const fridges = db.prepare('SELECT id FROM fridges WHERE active = 1 ORDER BY sort_order').all() as {
    id: string;
  }[];
  const place = db.prepare('UPDATE products SET fridge_id = ? WHERE id = ?');
  const layout = [
    [camaronGrande, camaronPacotilla],
    [fileteTilapia, cevichePescado, pulpoCocido],
    [surimiBarra],
  ];
  layout.forEach((products, i) => {
    for (const p of products) place.run(fridges[i]?.id ?? null, p.id);
  });

  // 5. Initial Purchases & Batches
  repo.receivePurchase(
    {
      supplierId: supPacifico.id,
      lines: [
        { productId: camaronGrande.id, qtyMilli: 29400, costTotalCents: 514500 }, // 3 boxes weighed at 29.4 kg ($175/kg cost)
        { productId: camaronPacotilla.id, qtyMilli: 15000, costTotalCents: 285000 }, // 15 kg ($190/kg cost)
        { productId: cevichePescado.id, qtyMilli: 12000, costTotalCents: 102000 }, // 12 kg ($85/kg cost)
        { productId: pulpoCocido.id, qtyMilli: 2500, costTotalCents: 62500 }, // 2.5 kg
        { productId: surimiBarra.id, qtyMilli: 24000, costTotalCents: 192000 }, // 2 boxes of 12 kg ($80/kg cost)
      ],
    },
    oneDayAgoIso,
  );

  // An older entry, so the log has more than one day in it.
  repo.receivePurchase(
    {
      supplierId: supPacifico.id,
      lines: [{ productId: fileteTilapia.id, qtyMilli: 18000, costTotalCents: 162000 }],
    },
    fiveDaysAgoIso,
  );

  // Salsas & Tostadas
  repo.receivePurchase(
    {
      supplierId: supGolfo.id,
      lines: [
        {
          productId: salsaHuichol.id,
          qtyMilli: 48000, // 2 boxes of 24 pzas
          costTotalCents: 86400,
        },
        {
          productId: tostadasCharola.id,
          qtyMilli: 30000, // 30 packs
          costTotalCents: 90000,
        },
      ],
    },
    oneDayAgoIso,
  );

  // 6. Customers (including wholesale restaurant & fiado customer)
  const restElFaro = repo.upsertCustomer(
    {
      name: 'Mariscos El Faro (Restaurante)',
      phone: '449-310-1122',
      alwaysWholesale: true,
    },
    nowIso,
  );
  repo.upsertCustomer(
    {
      name: 'Coctelería La Ola Azul',
      phone: '449-415-8899',
      alwaysWholesale: true,
    },
    nowIso,
  );
  const donaRosa = repo.upsertCustomer(
    {
      name: 'Doña Rosa (Puesto Tianguis)',
      phone: '449-220-3344',
      alwaysWholesale: false,
    },
    nowIso,
  );

  // Seed one upcoming weekend order
  repo.createOrder(
    {
      customerId: restElFaro.id,
      dueAt: new Date(nowMs + 86_400_000).toISOString().slice(0, 10),
      note: 'Entregar limpio en bolsas de 5 kg antes de las 9:00 AM',
      items: [
        { productId: camaronGrande.id, qtyMilli: 10000 },
        { productId: cevichePescado.id, qtyMilli: 5000 },
      ],
    },
    nowIso,
  );

  // Open an initial cash cut so the drawer is ready
  const firstWorker = repo.listWorkers()[0];
  if (firstWorker) {
    repo.openCashCut(firstWorker.id, 150000, nowIso); // $1,500.00 fondo de caja
  }

  // Give Doña Rosa a small initial fiado balance via ledger so Fiado tab shows a realistic balance
  db.prepare(
    `INSERT INTO fiado_ledger (id, customer_id, sale_id, kind, amount_cents, method, created_at)
     VALUES ('seed-fiado-1', ?, NULL, 'charge', 48000, NULL, ?)`,
  ).run(donaRosa.id, oneDayAgoIso);
  db.prepare(`UPDATE customers SET fiado_balance_cents = 48000 WHERE id = ?`).run(donaRosa.id);

  db.prepare(
    `INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('demo_data', '1', ?)`,
  ).run(nowIso);
}
