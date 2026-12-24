import type { StoreRepositoryPort } from '../../application/ports';
import type {
  BusinessProfileDto,
  DemoDataStatusDto,
  FridgeDto,
  StockMovementDto,
} from '../../application/store-types';
import type { PrepareProductInput } from '../../application/types';
import type { DbContext } from './repos/outbox-audit-helper';
import { prepareProduct } from './repos/prepare-product-repo';
import { getProductPhotos } from './repos/product-photos-repo';
import * as storeRepo from './repos/store-setup-repo';

export class SqliteStoreRepository implements StoreRepositoryPort {
  constructor(private readonly ctx: DbContext) {}

  listFridges(): FridgeDto[] {
    return storeRepo.listFridges(this.ctx);
  }
  saveFridge(input: { id?: string | undefined; name: string }, nowIso: string): FridgeDto {
    return storeRepo.saveFridge(this.ctx, input, nowIso);
  }
  archiveFridge(fridgeId: string, nowIso: string): void {
    storeRepo.archiveFridge(this.ctx, fridgeId, nowIso);
  }
  setProductFridge(productId: string, fridgeId: string | null, nowIso: string): void {
    storeRepo.setProductFridge(this.ctx, productId, fridgeId, nowIso);
  }
  archiveProduct(productId: string, nowIso: string): void {
    storeRepo.archiveProduct(this.ctx, productId, nowIso);
  }
  getProductPhotos(productIds: readonly string[]): Record<string, string> {
    return getProductPhotos(this.ctx, productIds);
  }
  prepareProduct(input: PrepareProductInput, nowIso: string): void {
    prepareProduct(this.ctx, input, nowIso);
  }
  renameWorker(workerId: string, name: string, nowIso: string): void {
    storeRepo.renameWorker(this.ctx, workerId, name, nowIso);
  }
  archiveWorker(workerId: string, nowIso: string): void {
    storeRepo.archiveWorker(this.ctx, workerId, nowIso);
  }
  getBusinessProfile(): BusinessProfileDto {
    return storeRepo.getBusinessProfile(this.ctx);
  }
  saveBusinessProfile(profile: BusinessProfileDto, nowIso: string): BusinessProfileDto {
    return storeRepo.saveBusinessProfile(this.ctx, profile, nowIso);
  }
  listStockMovements(limit: number): StockMovementDto[] {
    return storeRepo.listStockMovements(this.ctx, limit);
  }
  getDemoDataStatus(): DemoDataStatusDto {
    return storeRepo.getDemoDataStatus(this.ctx);
  }
  clearDemoData(): void {
    storeRepo.clearDemoData(this.ctx);
  }
}
