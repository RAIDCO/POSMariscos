import type Database from 'better-sqlite3';
import { suggestIcon } from '../../domain/product-icons';

/**
 * Photos live apart from the products: every change of a product goes up to the cloud whole, and
 * every screen reads the whole list, so a picture inside it would travel again and again.
 */
export const MIGRATION_003_SQL = `
  CREATE TABLE product_photos (
    product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  ALTER TABLE categories ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 100;
`;

/**
 * A product without a chosen picture used to show one guessed from its name; now it stays blank.
 * Writing the guess down once keeps the products that already existed looking the same.
 */
export function keepGuessedIcons(db: Database.Database): void {
  const rows = db
    .prepare(
      `SELECT p.id, p.name, c.name AS category FROM products p
       LEFT JOIN categories c ON c.id = p.category_id WHERE p.icon IS NULL`,
    )
    .all() as { id: string; name: string; category: string | null }[];
  const save = db.prepare('UPDATE products SET icon = ? WHERE id = ?');
  for (const row of rows) {
    const icon = suggestIcon(row.name, row.category);
    if (icon) save.run(icon, row.id);
  }
}
