import fs from 'node:fs';
import path from 'node:path';
import { catalogCache } from '../cache';
import { sanitizePlainText } from '../security';
import type { Product } from '../../src/types/commerce';

export interface CategoryVisibilityState {
  hiddenSlugs: string[];
  hiddenIds: number[];
  reasonNote: string;
  updatedAt: string;
}

const DEFAULT_REASON_NOTE =
  'Temporarily paused during the festive market break. Please check back after the holidays or message our concierge on WhatsApp.';

const STATE_FILE = path.resolve(process.cwd(), '.data/category-visibility.json');

let stateCache: CategoryVisibilityState | null = null;

function normalizeSlug(raw: unknown): string {
  return sanitizePlainText(typeof raw === 'string' ? raw : '', 120)
    .trim()
    .toLowerCase();
}

function normalizeId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function loadState(): CategoryVisibilityState {
  if (stateCache) return stateCache;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<CategoryVisibilityState>;
      const hiddenSlugs = Array.isArray(parsed.hiddenSlugs)
        ? Array.from(new Set(parsed.hiddenSlugs.map(normalizeSlug).filter(Boolean)))
        : [];
      const hiddenIds = Array.isArray(parsed.hiddenIds)
        ? Array.from(
            new Set(
              parsed.hiddenIds
                .map(normalizeId)
                .filter((id): id is number => id !== null)
            )
          )
        : [];
      const reasonNote =
        typeof parsed.reasonNote === 'string' && parsed.reasonNote.trim()
          ? sanitizePlainText(parsed.reasonNote, 280)
          : DEFAULT_REASON_NOTE;
      stateCache = {
        hiddenSlugs,
        hiddenIds,
        reasonNote,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
      return stateCache;
    }
  } catch {
    // Fall back to clean default state if file is unreadable
  }
  stateCache = {
    hiddenSlugs: [],
    hiddenIds: [],
    reasonNote: DEFAULT_REASON_NOTE,
    updatedAt: new Date().toISOString(),
  };
  return stateCache;
}

function saveState(next: CategoryVisibilityState): CategoryVisibilityState {
  stateCache = {
    hiddenSlugs: Array.from(new Set(next.hiddenSlugs.map(normalizeSlug).filter(Boolean))),
    hiddenIds: Array.from(
      new Set(next.hiddenIds.map(normalizeId).filter((id): id is number => id !== null))
    ),
    reasonNote: sanitizePlainText(next.reasonNote || DEFAULT_REASON_NOTE, 280) || DEFAULT_REASON_NOTE,
    updatedAt: new Date().toISOString(),
  };

  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpFile = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(stateCache, null, 2), 'utf8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch {
    // Keep runtime state active even if disk write fails in read-only env
  }

  // Immediately invalidate storefront catalog & search caches
  catalogCache.invalidatePrefix('categories:');
  catalogCache.invalidatePrefix('products:');
  catalogCache.invalidatePrefix('search:');

  return stateCache;
}

export function getCategoryVisibilityState(): CategoryVisibilityState {
  const s = loadState();
  return {
    hiddenSlugs: [...s.hiddenSlugs],
    hiddenIds: [...s.hiddenIds],
    reasonNote: s.reasonNote,
    updatedAt: s.updatedAt,
  };
}

export function hasHiddenCategories(): boolean {
  const s = loadState();
  return s.hiddenSlugs.length > 0 || s.hiddenIds.length > 0;
}

export function isCategoryHidden(cat: { id?: number; slug?: string }): boolean {
  const s = loadState();
  if (s.hiddenSlugs.length === 0 && s.hiddenIds.length === 0) return false;
  const slug = cat.slug ? normalizeSlug(cat.slug) : '';
  if (slug && s.hiddenSlugs.includes(slug)) return true;
  const id = cat.id !== undefined ? normalizeId(cat.id) : null;
  if (id !== null && s.hiddenIds.includes(id)) return true;
  return false;
}

export function isProductInHiddenCategory(product: Pick<Product, 'categories'> | null | undefined): boolean {
  if (!product || !Array.isArray(product.categories) || product.categories.length === 0) {
    return false;
  }
  return product.categories.some((cat) => isCategoryHidden(cat));
}

export function filterHiddenCategoryProducts<T extends Pick<Product, 'categories'>>(products: T[]): T[] {
  if (!hasHiddenCategories()) return products;
  return products.filter((p) => !isProductInHiddenCategory(p));
}

export function setCategoryVisibility(input: {
  slug: string;
  id?: number;
  visible: boolean;
}): CategoryVisibilityState {
  const current = loadState();
  const slug = normalizeSlug(input.slug);
  const id = input.id !== undefined ? normalizeId(input.id) : null;

  const slugSet = new Set(current.hiddenSlugs);
  const idSet = new Set(current.hiddenIds);

  if (input.visible) {
    if (slug) slugSet.delete(slug);
    if (id !== null) idSet.delete(id);
  } else {
    if (slug) slugSet.add(slug);
    if (id !== null) idSet.add(id);
  }

  return saveState({
    ...current,
    hiddenSlugs: Array.from(slugSet),
    hiddenIds: Array.from(idSet),
  });
}

export function bulkSetCategoryVisibility(
  items: Array<{ slug: string; id?: number }>,
  visible: boolean
): CategoryVisibilityState {
  const current = loadState();
  const slugSet = new Set(current.hiddenSlugs);
  const idSet = new Set(current.hiddenIds);

  for (const item of items) {
    const slug = normalizeSlug(item.slug);
    const id = item.id !== undefined ? normalizeId(item.id) : null;
    if (visible) {
      if (slug) slugSet.delete(slug);
      if (id !== null) idSet.delete(id);
    } else {
      if (slug) slugSet.add(slug);
      if (id !== null) idSet.add(id);
    }
  }

  return saveState({
    ...current,
    hiddenSlugs: Array.from(slugSet),
    hiddenIds: Array.from(idSet),
  });
}

export function updateCategoryPauseNote(note: string): CategoryVisibilityState {
  const current = loadState();
  return saveState({
    ...current,
    reasonNote: sanitizePlainText(note, 280) || DEFAULT_REASON_NOTE,
  });
}
