import type { GalleryItem, GalleryMediaVariant } from "../src/types/index.ts";

/**
 * Normalize a prompt for showcase deduplication so trailing whitespace or
 * CRLF vs LF differences never prevent identical prompts from grouping.
 */
export function normalizeShowcasePrompt(prompt: string): string {
  return prompt.replace(/\r\n?/g, "\n").trim();
}

export function itemToMediaVariant(item: GalleryItem): GalleryMediaVariant {
  return {
    id: item.id,
    mediaType: item.mediaType,
    provider: item.provider,
    model: item.model,
    ...(item.modelName ? { modelName: item.modelName } : {}),
    params: item.params,
    createdAt: item.createdAt,
    filePath: item.filePath,
    ...(item.thumbPath ? { thumbPath: item.thumbPath } : {}),
    fileSize: item.fileSize,
    ...(item.width !== undefined ? { width: item.width } : {}),
    ...(item.height !== undefined ? { height: item.height } : {}),
    ...(item.videoDuration !== undefined ? { videoDuration: item.videoDuration } : {}),
  };
}

function expandItemVariants(item: GalleryItem): GalleryMediaVariant[] {
  const rawList =
    Array.isArray(item.variants) && item.variants.length > 0
      ? item.variants
      : [itemToMediaVariant(item)];
  const primary = itemToMediaVariant(item);
  const seenPaths = new Set<string>();
  const out: GalleryMediaVariant[] = [];

  for (const variant of [primary, ...rawList]) {
    if (!variant?.filePath || seenPaths.has(variant.filePath)) continue;
    seenPaths.add(variant.filePath);
    out.push(variant);
  }
  return out;
}

/**
 * Merge showcase items that share the exact same normalized prompt into a single
 * gallery card with switchable `variants`. Studio items are never passed through
 * this helper so local generations always remain separate cards.
 */
export function mergeShowcaseItemsByPrompt(items: GalleryItem[]): GalleryItem[] {
  const result: GalleryItem[] = [];
  const groupIndexByPrompt = new Map<string, number>();

  for (const item of items) {
    const promptKey = normalizeShowcasePrompt(item.prompt || "");
    const itemVariants = expandItemVariants(item);

    if (!promptKey) {
      result.push(
        itemVariants.length > 1 ? { ...item, variants: itemVariants } : stripSingleVariant(item),
      );
      continue;
    }

    const existingIdx = groupIndexByPrompt.get(promptKey);
    if (existingIdx === undefined) {
      groupIndexByPrompt.set(promptKey, result.length);
      result.push(
        itemVariants.length > 1 ? { ...item, variants: itemVariants } : stripSingleVariant(item),
      );
      continue;
    }

    const primary = result[existingIdx]!;
    const mergedVariants = expandItemVariants(primary);
    const seenPaths = new Set(mergedVariants.map((v) => v.filePath));
    for (const v of itemVariants) {
      if (seenPaths.has(v.filePath)) continue;
      seenPaths.add(v.filePath);
      mergedVariants.push(v);
    }

    const mergedAlbums = Array.from(new Set([...primary.albums, ...item.albums]));
    const mergedTags = Array.from(new Set([...primary.tags, ...item.tags]));

    result[existingIdx] = {
      ...primary,
      favorite: primary.favorite || item.favorite,
      albums: mergedAlbums,
      tags: mergedTags,
      variants: mergedVariants.length > 1 ? mergedVariants : undefined,
    };
  }

  return result;
}

function stripSingleVariant(item: GalleryItem): GalleryItem {
  if (!("variants" in item)) return item;
  const { variants: _ignored, ...rest } = item;
  return rest;
}
