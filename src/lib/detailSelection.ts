import type { GalleryItem } from "@/types";

export interface DetailSelection {
  item: GalleryItem | null;
  /** Index of the selected item within navList; -1 when nothing is selected. */
  index: number;
  /** Navigation list used for prev/next: filtered list when it contains the
   *  selection, otherwise all non-trashed items (hero can open any item). */
  navList: GalleryItem[];
  totalCount: number;
}

/**
 * Pure selection resolver (unit-testable regression for the scroll-lock bug):
 * a selected id that exists in neither list yields item=null so the caller can
 * clear the dangling id and restore page scrolling.
 */
export function resolveDetailSelection(
  selectedItemId: string | null,
  filteredItems: GalleryItem[],
  allItems: GalleryItem[],
): DetailSelection {
  if (!selectedItemId) {
    return { item: null, index: -1, navList: filteredItems, totalCount: filteredItems.length };
  }
  const inFiltered = filteredItems.findIndex((i) => i.id === selectedItemId);
  if (inFiltered >= 0) {
    return {
      item: filteredItems[inFiltered]!,
      index: inFiltered,
      navList: filteredItems,
      totalCount: filteredItems.length,
    };
  }
  const fallback = allItems.filter((i) => !i.trashed);
  const inAll = fallback.findIndex((i) => i.id === selectedItemId);
  if (inAll >= 0) {
    return { item: fallback[inAll]!, index: inAll, navList: fallback, totalCount: fallback.length };
  }
  return { item: null, index: -1, navList: filteredItems, totalCount: filteredItems.length };
}
