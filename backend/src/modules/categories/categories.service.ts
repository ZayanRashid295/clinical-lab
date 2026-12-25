import { Injectable, NotFoundException, BadRequestException, ConflictException } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { ProductsService } from "../products/products.service";
import { productInCategory } from "../../common/utils/product-category.util";
import { CreateCategoryDto } from "./dto/create-category.dto";
import { UpdateCategoryDto } from "./dto/update-category.dto";
import { QueryCategoryDto } from "./dto/query-category.dto";

const PRODUCT_COUNTS = { _count: { select: { products: true, additionalProducts: true } } };

type WithProductCounts = { _count: { products: number; additionalProducts: number } };

/** Products are counted once, whether the category is their main one or a further one. */
const withProductCount = <T extends WithProductCounts>({ _count, ...category }: T) => ({
  ...category,
  _count: { products: _count.products + _count.additionalProducts },
});

@Injectable()
export class CategoriesService {
  constructor(
    private prisma: PrismaService,
    private productsService: ProductsService,
  ) {}

  async findAll(query: QueryCategoryDto) {
    try {
      const {
        search, status, dateFrom, dateTo,
        page = 1, limit = 10, sortBy = "order", sortOrder = "asc",
      } = query;

      const where: any = {};
      if (search) {
        where.OR = [
          { name: { contains: search } },
          { description: { contains: search } },
        ];
      }
      if (status) where.isActive = status === "ACTIVE";
      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) where.createdAt.gte = new Date(dateFrom);
        if (dateTo) where.createdAt.lte = new Date(dateTo);
      }

      const total = await this.prisma.category.count({ where });
      const orderBy: any = {};
      orderBy[sortBy] = sortOrder;

      if (query.listAll) {
        const categories = await this.prisma.category.findMany({
          where,
          include: PRODUCT_COUNTS,
          orderBy,
        });
        return {
          data: categories.map(withProductCount),
          pagination: { page: 1, limit: total, total, totalPages: 1 },
        };
      }

      const skip = (page - 1) * limit;
      const categories = await this.prisma.category.findMany({
        where,
        include: PRODUCT_COUNTS,
        skip, take: limit, orderBy,
      });

      return {
        data: categories.map(withProductCount),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    } catch (error) {
      console.error("Error fetching categories:", error);
      throw error;
    }
  }

  /** Every product of each category, keyed by category id, in display order. */
  private async productsByCategory(categoryIds: string[], isActive?: boolean) {
    const products = await this.prisma.product.findMany({
      where: {
        ...(isActive === undefined ? {} : { isActive }),
        OR: categoryIds.map(productInCategory),
      },
      select: {
        id: true, name: true, description: true, isActive: true, order: true, categoryId: true,
        additionalCategories: { select: { categoryId: true } },
      },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    });
    return (categoryId: string) =>
      products
        .filter((p) => p.categoryId === categoryId || p.additionalCategories.some((c) => c.categoryId === categoryId))
        .map(({ categoryId: _main, additionalCategories: _further, ...product }) => product);
  }

  async findAllPublic() {
    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
    });
    const productsOf = await this.productsByCategory(categories.map((c) => c.id), true);
    return categories.map((category) => ({
      ...category,
      products: productsOf(category.id).map(({ isActive: _isActive, ...product }) => product),
    }));
  }

  async findOne(id: string) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException(`Category with ID ${id} not found`);
    const products = (await this.productsByCategory([id]))(id);
    return { ...category, products, _count: { products: products.length } };
  }

  async getProducts(id: string, isActive?: boolean) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException(`Category with ID ${id} not found`);

    return this.prisma.product.findMany({
      where: { ...productInCategory(id), ...(isActive === undefined ? {} : { isActive }) },
      include: { _count: { select: { systems: true } } },
      orderBy: { order: "asc" },
    });
  }

  async getStats() {
    const total = await this.prisma.category.count();
    const active = await this.prisma.category.count({ where: { isActive: true } });
    const inactive = await this.prisma.category.count({ where: { isActive: false } });
    return { total, active, inactive };
  }

  async create(createDto: CreateCategoryDto) {
    const name = (createDto.name ?? "").trim();
    if (!name) throw new BadRequestException("Category name is required");
    return withProductCount(
      await this.prisma.category.create({ data: { ...createDto, name }, include: PRODUCT_COUNTS }),
    );
  }

  async update(id: string, updateDto: UpdateCategoryDto) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Category with ID ${id} not found`);
    return withProductCount(
      await this.prisma.category.update({ where: { id }, data: updateDto, include: PRODUCT_COUNTS }),
    );
  }

  async remove(id: string) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Category with ID ${id} not found`);
    return this.prisma.category.update({ where: { id }, data: { isActive: false } });
  }

  async removePermanent(id: string) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Category with ID ${id} not found`);
    // Deleting a category deletes its products, which other categories may still use.
    const sharedProducts = await this.prisma.product.findMany({
      where: { categoryId: id, additionalCategories: { some: {} } },
      select: { name: true },
    });
    if (sharedProducts.length > 0) {
      throw new ConflictException(
        `${sharedProducts.map((p) => p.name).join(", ")} also belongs to another category and would be deleted from it too. Untick this category in the product first.`,
      );
    }
    // Deleting a category deletes its questions, which other categories may still use.
    const shared = await this.prisma.question.count({
      where: { categoryId: id, additionalCategories: { some: {} } },
    });
    if (shared > 0) {
      throw new ConflictException(
        `${shared} question${shared === 1 ? " is" : "s are"} also in another category and would be deleted from it too. Remove them from the other category first.`,
      );
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        const products = await tx.product.findMany({
          where: { categoryId: id },
          select: { id: true },
        });
        for (const { id: productId } of products) {
          await this.productsService.deleteProductTreeInTx(tx, productId);
        }

        const categoryQuestions = await tx.question.findMany({
          where: { categoryId: id },
          select: { id: true },
        });
        for (const { id: qid } of categoryQuestions) {
          await this.productsService.deleteQuestionGraphInTx(tx, qid);
        }

        await tx.category.delete({ where: { id } });
      });
      return { message: "Category permanently deleted with all nested content" };
    } catch (e: any) {
      if (e?.code === "P2003" || e?.code === "P2014") {
        throw new ConflictException(
          "Cannot delete this category while some records still reference it. Resolve those references first.",
        );
      }
      throw e;
    }
  }
}
