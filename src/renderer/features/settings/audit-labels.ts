/** Human-readable Spanish labels for audit_log actions. */
const ACTION_LABEL: Record<string, string> = {
  void_sale: 'Venta cancelada',
  cart_line_price_override: 'Precio especial',
  inventory_adjustment: 'Ajuste de inventario',
  adjust_fiado_balance: 'Ajuste de fiado',
  bulk_price_update: 'Precios del día',
  first_price: 'Primer precio',
  product_price_change: 'Cambio de precio',
  archive_product: 'Producto quitado',
  view_profit_report: 'Abrió el reporte de ganancia',
  configure_cloud_sync: 'Cambió la nube',
  change_pin: 'Cambio de PIN',
  open_setup: 'Entrar a instalación',
  clear_demo_data: 'Empezar de cero',
  open_cash_drawer: 'Abrió el cajón',
  printer_failure: 'Falló la impresora',
};

export function describeAuditAction(action: string): {
  label: string;
  denied: boolean;
} {
  const [base = action, suffix] = action.split(':');
  const label = ACTION_LABEL[base] ?? base.replace(/_/g, ' ');
  if (suffix === 'denied_invalid_pin')
    return { label: `PIN incorrecto: ${label.toLowerCase()}`, denied: true };
  if (suffix === 'denied_missing_pin')
    return { label: `Sin PIN: ${label.toLowerCase()}`, denied: true };
  return { label, denied: false };
}
