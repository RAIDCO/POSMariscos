import type {
  ClockPort,
  PosRepositoryPort,
  ReceiptPrinterPort,
  StoreRepositoryPort,
} from './ports';
import type { PrintResultDto } from './hardware-types';
import type { PrepareProductInput, ProductDto } from './types';
import type { DemoDataStatusDto } from './store-types';

/** Arranging the store: its products, people and leaving sample data behind. */
export class StoreService {
  constructor(
    private readonly store: StoreRepositoryPort,
    private readonly repo: PosRepositoryPort,
    private readonly printer: ReceiptPrinterPort,
    private readonly clock: ClockPort,
  ) {}

  archiveProduct(productId: string, workerId: string): void {
    this.store.archiveProduct(productId, this.clock.nowIso());
    this.repo.recordAudit({
      action: 'archive_product',
      entity: 'product',
      entityId: productId,
      workerId,
      pinUsed: true,
      detail: {},
      nowIso: this.clock.nowIso(),
    });
  }

  getProductPhotos(productIds: readonly string[]): Record<string, string> {
    return this.store.getProductPhotos(productIds);
  }

  /** The first price and the first count can be said at the counter: nothing decided changes. */
  prepareProduct(input: PrepareProductInput): ProductDto {
    this.store.prepareProduct(input, this.clock.nowIso());
    return this.repo.listProducts().find((p) => p.id === input.productId)!;
  }

  renameWorker(workerId: string, name: string): void {
    this.store.renameWorker(workerId, name, this.clock.nowIso());
  }
  archiveWorker(workerId: string): void { this.store.archiveWorker(workerId, this.clock.nowIso()); }

  getDemoDataStatus(): DemoDataStatusDto { return this.store.getDemoDataStatus(); }

  /** Copies the database first, so even this can be undone. */
  clearDemoData(workerId: string): { backupPath: string } {
    const { backupPath } = this.repo.createBackup(this.clock.nowIso());
    this.store.clearDemoData();
    this.repo.recordAudit({
      action: 'clear_demo_data',
      entity: 'settings',
      entityId: null,
      workerId,
      pinUsed: true,
      detail: { backupPath },
      nowIso: this.clock.nowIso(),
    });
    return { backupPath };
  }

  async openCashDrawer(workerId: string): Promise<PrintResultDto> {
    if (!this.printer.openCashDrawer) return { printed: false, error: 'No hay impresora elegida' };
    const res = await this.printer.openCashDrawer();
    this.repo.recordAudit({
      action: 'open_cash_drawer',
      entity: 'hardware',
      entityId: null,
      workerId,
      pinUsed: false,
      detail: { opened: res.printed },
      nowIso: this.clock.nowIso(),
    });
    return res;
  }
}
