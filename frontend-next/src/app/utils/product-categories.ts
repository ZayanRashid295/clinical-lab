interface LinkedProduct {
  categoryId?: string | null;
  category?: { id: string; name: string } | null;
  additionalCategories?: Array<{ category: { id: string; name: string } }>;
}

/** Every category a product belongs to, its main one first. */
export function productCategories(product: LinkedProduct): Array<{ id: string; name: string }> {
  return [
    ...(product.category ? [product.category] : []),
    ...(product.additionalCategories ?? []).map((link) => link.category),
  ];
}

export function isProductInCategory(product: LinkedProduct, categoryId: string): boolean {
  return (
    product.categoryId === categoryId ||
    productCategories(product).some((category) => category.id === categoryId)
  );
}
