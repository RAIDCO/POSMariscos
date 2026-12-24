import { z } from 'zod';
import { MAX_CENTS, MAX_QTY_MILLI } from '../domain/money';

export const qtySchema = z.number().int().positive().max(MAX_QTY_MILLI);
export const centsSchema = z.number().int().nonnegative().max(MAX_CENTS);

export const priceListSchema = z.enum(['retail', 'wholesale']);
export const paymentMethodSchema = z.enum(['cash', 'transfer', 'card', 'fiado']);
export const nonFiadoMethodSchema = z.enum(['cash', 'transfer', 'card']);
export const baseUnitSchema = z.enum(['kg', 'piece']);
export const adjustmentReasonSchema = z.enum(['home_use', 'shrinkage', 'count_fix', 'other']);

export const completeSaleSchema = z.object({
  cartId: z.string().min(1),
  payments: z
    .array(
      z.object({
        method: paymentMethodSchema,
        amountCents: centsSchema.positive(),
      }),
    )
    .min(1),
  printReceipt: z.boolean().optional(),
  replacesSaleId: z.string().optional(),
});

export const voidSaleSchema = z.object({
  saleId: z.string().min(1),
  reason: z.string().min(1),
  workerId: z.string().min(1),
  pin: z.string().min(1),
});

export const voidAndReloadSchema = voidSaleSchema.extend({
  targetCartId: z.string().min(1),
});

/** The screens shrink every photo to about 20 KB before sending it; this leaves plenty of room. */
const photoSchema = z
  .string()
  .max(400_000)
  .regex(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/);

export const prepareProductSchema = z.object({
  productId: z.string().min(1),
  workerId: z.string().min(1),
  priceCents: centsSchema.positive().optional(),
  stockMilli: qtySchema.optional(),
});

export const upsertProductSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  barcode: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  baseUnit: baseUnitSchema,
  retailPriceCents: centsSchema,
  wholesalePriceCents: centsSchema,
  minStockMilli: z.number().int().nonnegative().max(MAX_QTY_MILLI),
  fastKey: z.boolean(),
  fridgeId: z.string().min(1).nullable().optional(),
  icon: z.string().min(1).max(40).nullable().optional(),
  photo: photoSchema.nullable().optional(),
  workerId: z.string().min(1).optional(),
  pin: z.string().optional(),
  presentations: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1),
        qtyMilli: qtySchema.nullable(),
        barcode: z.string().nullable().optional(),
      }),
    )
    .optional(),
});

export const bulkUpdatePricesSchema = z.object({
  pin: z.string().min(1),
  workerId: z.string().min(1),
  updates: z
    .array(
      z.object({
        productId: z.string().min(1),
        retailPriceCents: centsSchema,
        wholesalePriceCents: centsSchema,
      }),
    )
    .min(1),
});

export const receivePurchaseSchema = z.object({
  supplierId: z.string().nullable().optional(),
  lines: z
    .array(
      z.object({
        productId: z.string().min(1),
        presentationId: z.string().nullable().optional(),
        qtyMilli: qtySchema,
        costTotalCents: centsSchema,
      }),
    )
    .min(1),
});

export const adjustInventorySchema = z.object({
  productId: z.string().min(1),
  qtyDeltaMilli: z.number().int().min(-MAX_QTY_MILLI).max(MAX_QTY_MILLI),
  reason: adjustmentReasonSchema,
  note: z.string().optional(),
  workerId: z.string().min(1),
  pin: z.string().optional(),
});

export const upsertCustomerSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  phone: z.string().nullable().optional(),
  alwaysWholesale: z.boolean(),
});

export const createOrderSchema = z.object({
  customerId: z.string().nullable(),
  dueAt: z.string().min(1),
  note: z.string().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        qtyMilli: qtySchema,
      }),
    )
    .min(1),
});

export const configureCloudSyncSchema = z.object({
  supabaseUrl: z.string().nullable(),
  supabaseAnonKey: z.string().nullable(),
  email: z.string().nullable().optional(),
  password: z.string().nullable().optional(),
  workerId: z.string().min(1),
  pin: z.string().min(1),
});

export const configurePrinterSchema = z.object({
  deviceName: z.string().nullable(),
  paperWidthMm: z.union([z.literal(58), z.literal(80)]),
  method: z.enum(['direct', 'driver']).optional(),
});

export const cashMovementSchema = z.object({
  direction: z.enum(['in', 'out']),
  amountCents: centsSchema.positive(),
  concept: z.string().trim().min(1).max(80),
  workerId: z.string().min(1),
});

export const dateRangeSchema = z.object({
  fromIso: z.iso.datetime().nullable(),
  toIso: z.iso.datetime().nullable(),
});

export const fridgeSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(40),
});
