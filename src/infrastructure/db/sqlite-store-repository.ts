import type { StoreRepositoryPort } from '../../application/ports';
import type { DemoDataStatusDto } from '../../application/store-types';
import type { PrepareProductInput } from '../../application/types';
import type { DbContext } from './repos/outbox-audit-helper';
import { prepareProduct } from './repos/prepare-product-repo';
import { getProductPhotos } from './repos/product-photos-repo';
import * as storeRepo from './repos/store-setup-repo';

export class SqliteStoreRepository implements StoreRepositoryPort {
  constructor(private readonly ctx: DbContext) {}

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
  getDemoDataStatus(): DemoDataStatusDto {
    return storeRepo.getDemoDataStatus(this.ctx);
  }
  clearDemoData(): void {
    storeRepo.clearDemoData(this.ctx);
  }
}
