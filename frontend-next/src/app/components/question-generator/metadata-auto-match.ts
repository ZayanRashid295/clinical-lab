/**
 * Shared metadata auto-match: match parsed document values (category/system/topic)
 * to DB entities (system/topic/subtopic) using fuzzy name matching.
 * Used by both bulk-docx-uploader and bulk-markdown-uploader.
 */

export function normalizeName(name: string): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[–—−]/g, "-")
    .replace(/\//g, " ")
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ");
}

export function fuzzyMatch(str1: string, str2: string): boolean {
  const n1 = normalizeName(str1);
  const n2 = normalizeName(str2);
  if (n1 === n2) return true;
  if (n1.includes(n2) || n2.includes(n1)) return true;
  const words1 = n1.split(/\s+/).filter((w) => w.length > 0);
  const words2 = n2.split(/\s+/).filter((w) => w.length > 0);
  if (words1.length > 0 && words2.length > 0) {
    const shorter = words1.length <= words2.length ? words1 : words2;
    const longer = words1.length > words2.length ? words1 : words2;
    return shorter.every((word) =>
      longer.some((lw) => lw.includes(word) || word.includes(lw))
    );
  }
  return false;
}

/** Match a parsed label to a DB entity by exact name, then fuzzy name. */
export function pickByName(
  list: any[],
  name?: string,
  constrain?: (item: any) => boolean
): any | null {
  const n = String(name || "").trim();
  if (!n || !Array.isArray(list) || list.length === 0) return null;
  const filtered = constrain ? list.filter(constrain) : list;
  if (filtered.length === 0) return null;
  const exact = filtered.find(
    (item: any) => normalizeName(item?.name || "") === normalizeName(n)
  );
  if (exact) return exact;
  return filtered.find((item: any) => fuzzyMatch(item?.name || "", n)) || null;
}

/**
 * Match a topic by name only, ignoring case, spacing and punctuation.
 * Topics are too alike for fuzzy matching: "COVID-19" is contained in every
 * "COVID-19 – ..." topic, so it used to file questions under whichever came first.
 */
export function pickTopicByName(list: any[], name?: string): any | null {
  const key = (value: string) => normalizeName(value).replace(/[^\p{L}\p{N}]+/gu, "");
  const wanted = key(String(name || ""));
  if (!wanted || !Array.isArray(list)) return null;
  return list.find((item: any) => key(item?.name || "") === wanted) || null;
}

export interface AutoMatchInput {
  parsedCategory?: string;
  parsedProduct?: string;
  parsedSystem?: string;
  parsedTopic?: string;
  parsedSubtopic?: string;
}

export interface AutoMatchResult {
  productId: string;
  systemId: string;
  topicId: string;
  subtopicId: string;
  categoryId?: string;
}

export type GetTopicsForSystem = (systemId: string) => Promise<any[]>;
export type GetSubtopicsForTopic = (topicId: string) => Promise<any[]>;

/**
 * Run auto-match: find productId, systemId, topicId, and subtopicId from parsed category/system/topic.
 * - Match parsedCategory → Category (categoryId)
 * - Match parsedSystem → System (systemId), product is derived from system
 * - Match parsedTopic → Topic (topicId)
 * - Match parsedSubtopic → Subtopic (subtopicId)
 * - getTopicsForSystem(systemId) is called when a system is matched to resolve topicId.
 * - getSubtopicsForTopic(topicId) is called when a topic is matched to resolve subtopicId.
 */
export async function runAutoMatch(
  input: AutoMatchInput,
  systems: any[],
  options: {
    products?: any[];
    categories?: any[];
    getTopicsForSystem: GetTopicsForSystem;
    getSubtopicsForTopic: GetSubtopicsForTopic;
    /** Only accept a topic whose name is the same, never a similar one. */
    exactTopic?: boolean;
  }
): Promise<Partial<AutoMatchResult>> {
  const { parsedCategory, parsedProduct, parsedSystem, parsedTopic, parsedSubtopic } = input;
  const { products = [], categories = [], getTopicsForSystem, getSubtopicsForTopic, exactTopic = false } = options;

  let matchedProductId = "";
  let matchedSystemId = "";
  let matchedTopicId = "";
  let matchedSubtopicId = "";
  let matchedCategoryId = "";

  // Match Category → Category (fuzzy)
  if (parsedCategory && categories.length > 0) {
    const matchedCategory = pickByName(categories, parsedCategory);
    if (matchedCategory) {
      matchedCategoryId = matchedCategory.id;
    }
  }

  const productPool =
    matchedCategoryId && products.length > 0
      ? products.filter(
          (product: any) =>
            product.categoryId === matchedCategoryId ||
            product.category?.id === matchedCategoryId,
        )
      : products;

  // Match Product → Product (prefer products under matched category)
  if (parsedProduct && products.length > 0) {
    const matchedProduct = pickByName(
      productPool.length > 0 ? productPool : products,
      parsedProduct,
    );
    if (matchedProduct) {
      matchedProductId = matchedProduct.id;
      if (!matchedCategoryId && matchedProduct.categoryId) {
        matchedCategoryId = matchedProduct.categoryId;
      }
    }
  }

  const systemPool =
    matchedProductId && systems.length > 0
      ? systems.filter(
          (system: any) =>
            system.productId === matchedProductId ||
            system.product?.id === matchedProductId,
        )
      : systems;

  // Match System → System (prefer systems under matched product)
  if (parsedSystem && systems.length > 0) {
    const matchedSystem = pickByName(
      systemPool.length > 0 ? systemPool : systems,
      parsedSystem,
    );
    if (matchedSystem) {
      matchedSystemId = matchedSystem.id;
      matchedProductId =
        matchedProductId ||
        matchedSystem.productId ||
        matchedSystem.product?.id ||
        "";
      if (!matchedCategoryId && matchedSystem.product?.categoryId) {
        matchedCategoryId = matchedSystem.product.categoryId;
      }

      const systemTopics = await getTopicsForSystem(matchedSystemId);
      if (parsedTopic && systemTopics.length > 0) {
        const matchedTopic = exactTopic
          ? pickTopicByName(systemTopics, parsedTopic)
          : pickByName(systemTopics, parsedTopic);
        if (matchedTopic) matchedTopicId = matchedTopic.id;
      }

      if (matchedTopicId) {
        const topicSubtopics = await getSubtopicsForTopic(matchedTopicId);
        if (parsedSubtopic && topicSubtopics.length > 0) {
          const matchedSubtopic = pickByName(topicSubtopics, parsedSubtopic);
          if (matchedSubtopic) matchedSubtopicId = matchedSubtopic.id;
        }
      }
    }
  }

  // Legacy fallback: system label equals a product name (only when system did not match)
  if (
    !matchedSystemId &&
    !matchedProductId &&
    parsedSystem &&
    products.length > 0
  ) {
    const normalizedSystem = normalizeName(parsedSystem);
    const matchedProduct = products.find(
      (p: any) => normalizeName(p.name) === normalizedSystem
    );
    if (matchedProduct) {
      matchedProductId = matchedProduct.id;
      const productSystems = systems.filter(
        (s: any) =>
          s.productId === matchedProduct.id || s.product?.id === matchedProduct.id
      );
      if (productSystems.length > 0) {
        let matchedSystem = productSystems[0]; // Default to first system
        matchedSystemId = matchedSystem.id;
        const systemTopics = await getTopicsForSystem(matchedSystemId);
        if (parsedTopic && systemTopics.length > 0) {
          const matchedTopic = exactTopic
          ? pickTopicByName(systemTopics, parsedTopic)
          : pickByName(systemTopics, parsedTopic);
          if (matchedTopic) matchedTopicId = matchedTopic.id;
          else if (systemTopics.length === 1)
            matchedTopicId = systemTopics[0].id;
        } else if (systemTopics.length === 1) {
          matchedTopicId = systemTopics[0].id;
        }

        // Apply same subtopic resolution logically
        if (matchedTopicId) {
          const topicSubtopics = await getSubtopicsForTopic(matchedTopicId);
          if (parsedSubtopic && topicSubtopics.length > 0) {
            const matchedSubtopic = pickByName(topicSubtopics, parsedSubtopic);
            if (matchedSubtopic) matchedSubtopicId = matchedSubtopic.id;
            else if (topicSubtopics.length === 1) matchedSubtopicId = topicSubtopics[0].id;
          } else if (topicSubtopics.length === 1) {
            matchedSubtopicId = topicSubtopics[0].id;
          }
        }
      }
    }
  }

  const result: Partial<AutoMatchResult> = {};
  if (matchedProductId) result.productId = matchedProductId;
  if (matchedSystemId) result.systemId = matchedSystemId;
  if (matchedTopicId) result.topicId = matchedTopicId;
  if (matchedSubtopicId) result.subtopicId = matchedSubtopicId;
  if (matchedCategoryId) result.categoryId = matchedCategoryId;
  return result;
}
