import { type PinGuard, PinAuthorizationError } from './pin-guard';
import type {
  ClockPort,
  PinPort,
  PosRepositoryPort,
  ReceiptPrinterPort,
  StoreRepositoryPort,
} from './ports';
import type { PrintResultDto } from './hardware-types';
import type { PrepareProductInput, ProductDto } from './types';
import type {
  BusinessProfileDto,
  DemoDataStatusDto,
  FridgeDto,
  StockMovementDto,
} from './store-types';

/** Arranging the store: fridges, people, ticket data, the stock log and leaving sample data behind. */
export class StoreService {
  constructor(
    private readonly store: StoreRepositoryPort,
    private readonly repo: PosRepositoryPort,
    private readonly pinGuard: PinGuard,
    private readonly pinPort: PinPort,
    private readonly printer: ReceiptPrinterPort,
    private readonly clock: ClockPort,
  ) {
    this.printer.setBusinessProfile?.(this.store.getBusinessProfile());
  }

  listFridges(): FridgeDto[] { return this.store.listFridges(); }
  saveFridge(input: { id?: string | undefined; name: string }): FridgeDto {
    return this.store.saveFridge(input, this.clock.nowIso());
  }
  archiveFridge(fridgeId: string): void { this.store.archiveFridge(fridgeId, this.clock.nowIso()); }
  setProductFridge(productId: string, fridgeId: string | null): void {
    this.store.setProductFridge(productId, fridgeId, this.clock.nowIso());
  }

  archiveProduct(productId: string, workerId: string, pin: string): void {
    this.pinGuard.require(pin, { action: 'archive_product', workerId, entity: 'product', entityId: productId });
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

  /** The first price and the first count need no PIN: nothing that somebody decided changes. */
  prepareProduct(input: PrepareProductInput): ProductDto {
    this.store.prepareProduct(input, this.clock.nowIso());
    return this.repo.listProducts().find((p) => p.id === input.productId)!;
  }

  renameWorker(workerId: string, name: string): void {
    this.store.renameWorker(workerId, name, this.clock.nowIso());
  }
  archiveWorker(workerId: string): void { this.store.archiveWorker(workerId, this.clock.nowIso()); }

  getBusinessProfile(): BusinessProfileDto { return this.store.getBusinessProfile(); }
  saveBusinessProfile(profile: BusinessProfileDto): BusinessProfileDto {
    const saved = this.store.saveBusinessProfile(profile, this.clock.nowIso());
    this.printer.setBusinessProfile?.(saved);
    return saved;
  }

  listStockMovements(limit: number): StockMovementDto[] { return this.store.listStockMovements(limit); }

  getDemoDataStatus(): DemoDataStatusDto { return this.store.getDemoDataStatus(); }

  /** Copies the database first, so even this can be undone. */
  clearDemoData(workerId: string, pin: string): { backupPath: string } {
    this.pinGuard.require(pin, { action: 'clear_demo_data', workerId, entity: 'settings', entityId: null });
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

  /** A wrong current PIN counts as a failed attempt, exactly like anywhere else. */
  changeManagerPin(currentPin: string, newPin: string): boolean {
    try {
      this.pinGuard.require(currentPin, {
        action: 'change_pin', workerId: null, entity: 'settings', entityId: 'manager_pin',
      });
    } catch (err) {
      if (err instanceof PinAuthorizationError && !err.lockedUntilIso) return false;
      throw err;
    }
    const changed = this.pinPort.changePin(currentPin, newPin);
    this.repo.recordAudit({
      action: 'change_pin',
      entity: 'settings',
      entityId: 'manager_pin',
      workerId: null,
      pinUsed: true,
      detail: { changed },
      nowIso: this.clock.nowIso(),
    });
    return changed;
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
