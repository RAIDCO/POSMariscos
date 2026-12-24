import type { BaseUnit } from '../../../domain/format';
import type { ProductIconId } from '../../../domain/product-icons';
import list from '../product-list.json';
import type { DbContext } from './outbox-audit-helper';

/** name, how it is sold, price in pesos (null while nobody has said it) and picture. */
export type ListedProduct = [name: string, unit: BaseUnit, pesos: number | null, icon: ProductIconId];

export const PRODUCT_LIST = list as unknown as { category: string; products: ListedProduct[] }[];

const LOADED_KEY = 'product_list_loaded';

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Always the same for the same product, so it can never be loaded twice. */
export const listedProductId = (name: string): string =>
  `lista-${plain(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;

/**
 * Puts the shop's own product list in the store, one single time. From then on the list belongs to
 * the shop: what is changed or removed on the screens is never brought back.
 */
export function loadProductListOnce(ctx: DbContext, nowIso: string): number {
  const { db } = ctx;
  if (db.prepare('SELECT 1 FROM settings WHERE key = ?').get(LOADED_KEY)) return 0;

  return db.transaction(() => {
    const categories = db.prepare('SELECT id, name FROM categories').all() as {
      id: string;
      name: string;
    }[];
    const names = db.prepare('SELECT name FROM products WHERE active = 1').all() as {
      name: string;
    }[];
    const taken = new Set(names.map((p) => plain(p.name)));
    const addCategory = db.prepare(
      'INSERT INTO categories (id, name, sort_order, updated_at) VALUES (?, ?, ?, ?)',
    );
    const placeCategory = db.prepare(
      'UPDATE categories SET sort_order = ?, updated_at = ? WHERE id = ?',
    );
    const addProduct = db.prepare(
      `INSERT OR IGNORE INTO products (
         id, name, category_id, base_unit, retail_price_cents, wholesale_price_cents,
         min_stock_milli, fast_key, active, icon, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 1, ?, ?)`,
    );

    let added = 0;
    PRODUCT_LIST.forEach(({ category, products }, index) => {
      let categoryId = categories.find((c) => plain(c.name) === plain(category))?.id;
      if (categoryId) placeCategory.run(index + 1, nowIso, categoryId);
      else {
        categoryId = ctx.idGen.nextId();
        addCategory.run(categoryId, category, index + 1, nowIso);
      }
      for (const [name, unit, pesos, icon] of products) {
        if (taken.has(plain(name))) continue;
        const cents = (pesos ?? 0) * 100;
        added += addProduct.run(
          listedProductId(name), name, categoryId, unit, cents, cents, icon, nowIso,
        ).changes;
      }
    });
    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
      LOADED_KEY, String(added), nowIso,
    );
    return added;
  })();
}
