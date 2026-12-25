import { Prisma } from "@prisma/client";

/** The product is in the category, as its main one or as a further one. */
export const productInCategory = (categoryId: string): Prisma.ProductWhereInput => ({
  OR: [{ categoryId }, { additionalCategories: { some: { categoryId } } }],
});

/** What is needed to decide which category a question of a product gets. */
export const PRODUCT_CATEGORIES_SELECT = {
  id: true,
  name: true,
  categoryId: true,
  additionalCategories: { select: { categoryId: true } },
} satisfies Prisma.ProductSelect;

/** The chosen category when the product is in it, otherwise the product's main category. */
export function questionCategoryId(
  product: { categoryId: string | null; additionalCategories: { categoryId: string }[] } | null | undefined,
  chosen?: string | null,
): string | null {
  if (chosen && product?.additionalCategories.some((link) => link.categoryId === chosen)) return chosen;
  return product?.categoryId ?? null;
}

/**
 * Puts the products of these questions into the category as well, so a
 * question is never in a category that its own product is missing from.
 */
export async function linkProductsOfQuestions(
  tx: Prisma.TransactionClient,
  questionIds: string[],
  categoryId: string,
): Promise<void> {
  const products = await tx.product.findMany({
    where: { questions: { some: { id: { in: questionIds } } }, NOT: productInCategory(categoryId) },
    select: { id: true },
  });
  if (products.length === 0) return;
  await tx.productCategory.createMany({
    data: products.map(({ id }) => ({ productId: id, categoryId })),
    skipDuplicates: true,
  });
}
