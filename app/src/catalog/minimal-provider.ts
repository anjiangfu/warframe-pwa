import raw from './tech-tree.v1.json';
import type {Catalog} from '../domain/model';
import type {DataProvider} from './provider';

function freeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    Object.freeze(v);
    Object.values(v).forEach(freeze);
  }
  return v;
}

/**
 * Lightweight runtime catalog provider for App/BackupPanel/imports.ts.
 * Only loads the tiny baseline Catalog needed for profile creation & legacy backup migration,
 * allowing Vite to completely tree-shake ~374 KB of retired legacy JSONs (relics, resources,
 * old weapon-guides, syndicates, crafting, goals) out of the production PWA bundle.
 */
export class MinimalCatalogProvider implements Pick<DataProvider, 'getCatalog'> {
  private readonly catalog: Catalog;

  constructor(input: Catalog = raw as Catalog) {
    this.catalog = freeze(structuredClone(input));
  }

  getCatalog(): Readonly<Catalog> {
    return this.catalog;
  }
}
