import { isProductInCategory } from "@/app/utils/product-categories";
import type { QuestionMetadata } from "./question-creator/types";

/**
 * What picking a category, product, system or topic does to the rest of a
 * question's place in the hierarchy. A level below the changed one never keeps
 * its old value: neither the id, nor the name from the document, which would
 * otherwise be matched again when the question is saved.
 */

interface ProductOption {
  id: string;
  name: string;
  categoryId?: string | null;
  category?: { id: string; name: string } | null;
  additionalCategories?: Array<{ category: { id: string; name: string } }>;
}

interface SystemOption {
  id: string;
  name: string;
  productId?: string;
  product?: { id: string } | null;
}

const NO_SUBTOPIC = { subtopicId: undefined, parsedSubtopicName: undefined };
const NO_TOPIC = { topicId: undefined, parsedTopicName: undefined, ...NO_SUBTOPIC };
const NO_SYSTEM = { systemId: undefined, system: undefined, ...NO_TOPIC };

function mainCategory(categoryId: string | undefined): Partial<QuestionMetadata> {
  return {
    categoryId,
    productTagId: categoryId,
    productTagIds: categoryId ? [categoryId] : undefined,
  };
}

/** A question can only have a category of its product as its main one. */
function withCategoryOf<T extends QuestionMetadata>(metadata: T, product: ProductOption | undefined): T {
  if (!product || (metadata.categoryId && isProductInCategory(product, metadata.categoryId))) return metadata;
  return product.categoryId
    ? { ...metadata, ...mainCategory(product.categoryId), subject: undefined, parsedCategoryName: undefined }
    : metadata;
}

export function chooseCategory<T extends QuestionMetadata>(
  metadata: T,
  category: { id: string; name: string } | undefined,
  product: ProductOption | undefined,
): T {
  // The product is not in this category yet: the question is added to it, and
  // the server links the product as well.
  if (category && product && !isProductInCategory(product, category.id)) {
    const others = metadata.additionalCategoryIds ?? [];
    return others.includes(category.id)
      ? metadata
      : { ...metadata, additionalCategoryIds: [...others, category.id] };
  }
  return {
    ...metadata,
    ...mainCategory(category?.id),
    subject: category?.name,
    parsedCategoryName: undefined,
    additionalCategoryIds: metadata.additionalCategoryIds?.filter((id) => id !== category?.id),
  };
}

export function chooseProduct<T extends QuestionMetadata>(metadata: T, product: ProductOption | undefined): T {
  if (product && product.id === metadata.productId) return metadata;
  return withCategoryOf(
    { ...metadata, productId: product?.id, parsedProductName: undefined, ...NO_SYSTEM },
    product,
  );
}

export function chooseSystem<T extends QuestionMetadata>(
  metadata: T,
  system: SystemOption | undefined,
  products: ProductOption[],
): T {
  if (!system) return { ...metadata, ...NO_SYSTEM };
  if (system.id === metadata.systemId) return metadata;
  const productId = system.productId || system.product?.id || metadata.productId;
  return withCategoryOf(
    {
      ...metadata,
      ...NO_TOPIC,
      systemId: system.id,
      system: system.name,
      productId,
      parsedProductName: productId === metadata.productId ? metadata.parsedProductName : undefined,
    },
    products.find((product) => product.id === productId),
  );
}

export function chooseTopic<T extends QuestionMetadata>(metadata: T, topicId: string | undefined): T {
  if (topicId && topicId === metadata.topicId) return metadata;
  return { ...metadata, ...NO_TOPIC, topicId };
}

export function chooseSubtopic<T extends QuestionMetadata>(metadata: T, subtopicId: string | undefined): T {
  return { ...metadata, ...NO_SUBTOPIC, subtopicId };
}
