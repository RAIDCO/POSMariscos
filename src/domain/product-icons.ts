/** Pictures a product can have. The drawings live in renderer/components/art/ProductArt.tsx. */
export const PRODUCT_ICONS = [
  { id: 'shrimp', label: 'Camarón' },
  { id: 'fish', label: 'Pescado' },
  { id: 'fillet', label: 'Filete' },
  { id: 'octopus', label: 'Pulpo' },
  { id: 'squid', label: 'Calamar' },
  { id: 'crab', label: 'Jaiba o cangrejo' },
  { id: 'surimi', label: 'Surimi' },
  { id: 'oyster', label: 'Ostión' },
  { id: 'clam', label: 'Almeja o callo' },
  { id: 'ceviche', label: 'Ceviche' },
  { id: 'cocktail', label: 'Coctel' },
  { id: 'sauce', label: 'Salsa' },
  { id: 'tostadas', label: 'Tostadas' },
  { id: 'lime', label: 'Limón' },
  { id: 'drink', label: 'Bebida' },
  { id: 'frozen', label: 'Congelado' },
  { id: 'box', label: 'Otro' },
] as const;

export type ProductIconId = (typeof PRODUCT_ICONS)[number]['id'];

const known = new Set<string>(PRODUCT_ICONS.map((i) => i.id));

/**
 * Order matters: what a product is comes before what it is made of, so "Ceviche de pescado" is a
 * ceviche, "Salsa para camarón" a sauce and "Surimi cangrejo" surimi.
 */
const RULES: [RegExp, ProductIconId][] = [
  [/tostada|totopo|galleta|saladita/, 'tostadas'],
  [/salsa|huichol|valentina|catsup|ketchup|mayonesa|aderezo|chamoy|maggi|soya/, 'sauce'],
  [/refresco|coca|agua |agua$|cerveza|clamato|jugo|bebida/, 'drink'],
  [/coctel|campechana|vuelve a la vida/, 'cocktail'],
  [/ceviche|aguachile|preparado|ensalada/, 'ceviche'],
  [/surimi|kanikama/, 'surimi'],
  [/filete|tilapia|basa|lomo|medallon|salmon/, 'fillet'],
  [/camaron|langostino|pacotilla|langosta/, 'shrimp'],
  [/pulpo/, 'octopus'],
  [/calamar/, 'squid'],
  [/jaiba|cangrejo|pulpa/, 'crab'],
  [/ostion|ostra/, 'oyster'],
  [/almeja|callo|mejillon|concha|caracol|abulon/, 'clam'],
  [/limon|lima|verdura|pepino|cebolla/, 'lime'],
  [
    /pescado|mojarra|huachinango|robalo|sierra|atun|marlin|bagre|lisa|trucha|dorado|curvina/,
    'fish',
  ],
  [/congelad|hielo|paleta/, 'frozen'],
];

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The saved picture, or the best guess from the name and then the category. */
export function resolveProductIcon(product: {
  icon?: string | null | undefined;
  name: string;
  categoryName?: string | null | undefined;
}): ProductIconId {
  if (product.icon && known.has(product.icon)) return product.icon as ProductIconId;
  for (const text of [product.name, product.categoryName ?? '']) {
    const match = RULES.find(([pattern]) => pattern.test(plain(text)));
    if (match) return match[1];
  }
  return 'box';
}
