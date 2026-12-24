/** The made-up products and categories of seed.ts, so they can be told apart from the real ones. */
export const SAMPLE_PRODUCTS = [
  { barcode: '750100000001', name: 'Camarón Cristal Grande S/C' },
  { barcode: '750100000002', name: 'Camarón Pacotilla Cocido' },
  { barcode: '750100000003', name: 'Filete de Tilapia Fresco' },
  { barcode: '750100000004', name: 'Ceviche Molido de Pescado' },
  { barcode: '750100000005', name: 'Pulpo Maya Cocido' },
  { barcode: '750100000006', name: 'Surimi Cangrejo en Barra' },
  { barcode: '750105530001', name: 'Salsa Huichol Picante 190ml' },
  { barcode: '750105530002', name: 'Paquete Tostadas Cevicheras (30 pzas)' },
] as const;

export const SAMPLE_CATEGORIES = [
  'Camarón',
  'Filete y Pescado',
  'Pulpo y Calamar',
  'Preparados y Ceviches',
  'Congelados y Surimi',
  'Salsas y Complementos',
] as const;
