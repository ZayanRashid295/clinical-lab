import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { CreateProductDto } from "./dto/create-product.dto";
import { UpdateProductDto } from "./dto/update-product.dto";
import { QueryProductDto } from "./dto/query-product.dto";
import { QueryProductSubtypeDto } from "./dto/query-product-subtype.dto";
import { CreateProductSubtypeDto } from "./dto/create-product-subtype.dto";
import { UpdateProductSubtypeDto } from "./dto/update-product-subtype.dto";

const PRODUCT_CATEGORIES = {
  category: { select: { id: true, name: true, slug: true } },
  additionalCategories: {
    select: { category: { select: { id: true, name: true, slug: true } } },
    orderBy: { category: { order: "asc" } },
  },
} satisfies Prisma.ProductInclude;

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  private get productInclude() {
    return {
      ...PRODUCT_CATEGORIES,
      productSubtypes: true,
      _count: { select: { systems: true, productSubtypes: true } },
    };
  }

  async findAll(query: QueryProductDto) {
    try {
      const {
        search, status, dateFrom, dateTo,
        page = 1, limit = 10, sortBy = "createdAt", sortOrder = "desc",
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

      const total = await this.prisma.product.count({ where });
      const orderBy: any = {};
      orderBy[sortBy] = sortOrder;

      if (query.listAll) {
        const products = await this.prisma.product.findMany({
          where, include: this.productInclude, orderBy,
        });
        return {
          data: products,
          pagination: { page: 1, limit: total, total, totalPages: 1 },
        };
      }

      const skip = (page - 1) * limit;
      const products = await this.prisma.product.findMany({
        where, include: this.productInclude, skip, take: limit, orderBy,
      });
      return {
        data: products,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    } catch (error) {
      console.error("Error fetching products:", error);
      throw error;
    }
  }

  async findAllLegacy(isActive?: boolean) {
    const where = isActive !== undefined ? { isActive } : {};
    return this.prisma.product.findMany({
      where, include: this.productInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  async getStats() {
    const total = await this.prisma.product.count();
    const active = await this.prisma.product.count({ where: { isActive: true } });
    const inactive = await this.prisma.product.count({ where: { isActive: false } });
    return { total, active, inactive };
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        ...PRODUCT_CATEGORIES,
        systems: {
          include: { _count: { select: { topics: true } } },
          orderBy: { order: "asc" },
        },
        productSubtypes: true,
        _count: { select: { systems: true, productSubtypes: true } },
      },
    });
    if (!product) throw new NotFoundException(`Product with ID ${id} not found`);
    return product;
  }

  async getProductSystems(id: string, isActive?: boolean) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException(`Product with ID ${id} not found`);

    const where: any = { productId: id };
    if (isActive !== undefined) where.isActive = isActive;

    return this.prisma.system.findMany({
      where,
      include: { _count: { select: { topics: true } } },
      orderBy: { order: "asc" },
    });
  }

  async getProductSubtypes(id: string, isActive?: boolean) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException(`Product with ID ${id} not found`);

    const where: any = { productId: id };
    if (isActive !== undefined) where.isActive = isActive;

    return this.prisma.productSubtype.findMany({
      where,
      orderBy: { name: "asc" },
    });
  }

  async getProductStructure(id: string, isActive?: boolean) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException(`Product with ID ${id} not found`);

    const systemWhere: any = { productId: id };
    if (isActive !== undefined) systemWhere.isActive = isActive;
    const subtopicWhere = isActive !== undefined ? { isActive } : {};

    return this.prisma.system.findMany({
      where: systemWhere,
      include: {
        topics: {
          where: isActive !== undefined ? { isActive } : {},
          include: {
            subtopics: {
              where: subtopicWhere,
              include: { _count: { select: { questions: true } } },
              orderBy: { order: "asc" },
            },
            _count: { select: { subtopics: true } },
          },
          orderBy: { order: "asc" },
        },
        _count: { select: { topics: true } },
      },
      orderBy: { order: "asc" },
    });
  }

  private async assertCategoriesExist(categoryIds: Array<string | null | undefined>) {
    const wanted = [...new Set(categoryIds.filter((id): id is string => Boolean(id)))];
    if (wanted.length === 0) return;
    const found = await this.prisma.category.count({ where: { id: { in: wanted } } });
    if (found !== wanted.length) {
      throw new BadRequestException("A selected category no longer exists. Refresh the page and select it again.");
    }
  }

  async create(createProductDto: CreateProductDto) {
    const { categoryId, additionalCategoryIds = [], ...productData } = createProductDto;
    await this.assertCategoriesExist([categoryId, ...additionalCategoryIds]);
    const further = [...new Set(additionalCategoryIds)].filter((id) => id !== categoryId);
    if (further.length > 0 && !categoryId) throw new BadRequestException("Choose the main category first.");
    return this.prisma.product.create({
      data: {
        ...productData,
        category: categoryId ? { connect: { id: categoryId } } : undefined,
        additionalCategories: { create: further.map((id) => ({ category: { connect: { id } } })) },
      },
      include: this.productInclude,
    });
  }

  async update(id: string, updateProductDto: UpdateProductDto) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { additionalCategories: { include: { category: { select: { name: true } } } } },
    });
    if (!product) throw new NotFoundException(`Product with ID ${id} not found`);

    const { categoryId, additionalCategoryIds, ...productData } = updateProductDto;
    await this.assertCategoriesExist([categoryId, ...(additionalCategoryIds ?? [])]);

    // Without a category the product and its questions would drop out of the menu and filters.
    if (categoryId !== undefined && !categoryId && product.categoryId) {
      throw new BadRequestException("A product must stay in at least one category.");
    }

    const mainCategoryId = categoryId || product.categoryId;
    const current = product.additionalCategories.map((link) => link.categoryId);
    const further = [...new Set(additionalCategoryIds ?? current)].filter((c) => c !== mainCategoryId);
    const removed = product.additionalCategories.filter(
      (link) => link.categoryId !== mainCategoryId && !further.includes(link.categoryId),
    );
    for (const { categoryId: removedId, category } of removed) {
      const count = await this.prisma.question.count({
        where: { productId: id, additionalCategories: { some: { categoryId: removedId } } },
      });
      if (count > 0) {
        throw new ConflictException(
          `${count} question${count === 1 ? "" : "s"} of this product ${count === 1 ? "is" : "are"} still in ${category.name}. Take them out in Question Inventory first.`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // Questions filed mainly under a category the product leaves move to its main
      // category, so no question is left in a category without its product.
      const left = [product.categoryId, ...current].filter((c) => c !== mainCategoryId && !(c && further.includes(c)));
      for (const oldCategoryId of mainCategoryId ? left : []) {
        const moving = { productId: id, categoryId: oldCategoryId };
        await tx.questionCategory.deleteMany({ where: { categoryId: mainCategoryId, question: moving } });
        await tx.question.updateMany({ where: moving, data: { categoryId: mainCategoryId } });
      }
      await tx.productCategory.deleteMany({ where: { productId: id, categoryId: { notIn: further } } });
      await tx.productCategory.createMany({
        data: further.map((c) => ({ productId: id, categoryId: c })),
        skipDuplicates: true,
      });
      return tx.product.update({
        where: { id },
        data: { ...productData, ...(categoryId ? { categoryId } : {}) },
        include: this.productInclude,
      });
    });
  }

  async remove(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException(`Product with ID ${id} not found`);
    return this.prisma.product.update({ where: { id }, data: { isActive: false } });
  }

  /**
   * Deletes a question and all dependent rows (choices, blocks, paper links).
   * Used for product/category cascades where relationMode=prisma may not DB-cascade.
   */
  async deleteQuestionGraphInTx(tx: Prisma.TransactionClient, questionId: string): Promise<void> {
    const exists = await tx.question.findUnique({ where: { id: questionId } });
    if (!exists) return;

    await tx.questionChoice.deleteMany({ where: { questionId } });
    await tx.questionStemBlock.deleteMany({ where: { questionId } });

    const perAnswers = await tx.perAnswerExplanation.findMany({
      where: { questionId },
      select: { id: true },
    });
    for (const pa of perAnswers) {
      await tx.explanationBlock.deleteMany({ where: { perAnswerId: pa.id } });
    }
    await tx.perAnswerExplanation.deleteMany({ where: { questionId } });
    await tx.explanationBlock.deleteMany({ where: { questionId } });

    await tx.questionPaperQuestion.deleteMany({ where: { questionId } });

    await tx.question.delete({ where: { id: questionId } });
  }

  private async deleteSubtopicTreeInTx(tx: Prisma.TransactionClient, subtopicId: string): Promise<void> {
    const questions = await tx.question.findMany({
      where: { subtopicId },
      select: { id: true },
    });
    for (const { id: qid } of questions) {
      await this.deleteQuestionGraphInTx(tx, qid);
    }
    await tx.subtopic.delete({ where: { id: subtopicId } });
  }

  private async deleteTopicTreeInTx(tx: Prisma.TransactionClient, topicId: string): Promise<void> {
    const subtopics = await tx.subtopic.findMany({
      where: { topicId },
      select: { id: true },
    });
    for (const { id: sid } of subtopics) {
      await this.deleteSubtopicTreeInTx(tx, sid);
    }
    const topicQuestions = await tx.question.findMany({
      where: { topicId },
      select: { id: true },
    });
    for (const { id: qid } of topicQuestions) {
      await this.deleteQuestionGraphInTx(tx, qid);
    }
    await tx.topic.delete({ where: { id: topicId } });
  }

  private async deleteSystemTreeInTx(tx: Prisma.TransactionClient, systemId: string): Promise<void> {
    const topics = await tx.topic.findMany({
      where: { systemId },
      select: { id: true },
    });
    for (const { id: tid } of topics) {
      await this.deleteTopicTreeInTx(tx, tid);
    }
    const systemQuestions = await tx.question.findMany({
      where: { systemId },
      select: { id: true },
    });
    for (const { id: qid } of systemQuestions) {
      await this.deleteQuestionGraphInTx(tx, qid);
    }
    await tx.system.delete({ where: { id: systemId } });
  }

  /**
   * Removes product subtypes before product deletion.
   */
  private async deleteProductSubtypeCommercialChainInTx(
    tx: Prisma.TransactionClient,
    productId: string,
  ): Promise<void> {
    await tx.productSubtype.deleteMany({ where: { productId } });
  }

  /**
   * Permanently removes a product and all nested systems → topics → subtopics → questions → choices (etc.).
   */
  async deleteProductTreeInTx(tx: Prisma.TransactionClient, productId: string): Promise<void> {
    const systems = await tx.system.findMany({
      where: { productId },
      select: { id: true },
    });
    for (const { id: sid } of systems) {
      await this.deleteSystemTreeInTx(tx, sid);
    }

    const productQuestions = await tx.question.findMany({
      where: { productId },
      select: { id: true },
    });
    for (const { id: qid } of productQuestions) {
      await this.deleteQuestionGraphInTx(tx, qid);
    }

    await this.deleteProductSubtypeCommercialChainInTx(tx, productId);
    await tx.product.delete({ where: { id: productId } });
  }

  async removePermanent(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException(`Product with ID ${id} not found`);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.deleteProductTreeInTx(tx, id);
      });
      return { message: "Product permanently deleted with all nested content" };
    } catch (e: any) {
      if (e?.code === "P2003" || e?.code === "P2014") {
        throw new ConflictException(
          "Cannot delete this product while it is still referenced outside the content tree (e.g. subscriptions).",
        );
      }
      throw e;
    }
  }

  // ========== PRODUCT SUBTYPES ==========
  async findAllSubtypes(query: QueryProductSubtypeDto) {
    try {
      const {
        search, status, productId, dateFrom, dateTo,
        page = 1, limit = 10, sortBy = "createdAt", sortOrder = "desc",
      } = query;

      const where: any = {};
      if (search) {
        where.OR = [
          { name: { contains: search } },
          { description: { contains: search } },
        ];
      }
      if (status) where.isActive = status === "ACTIVE";
      if (productId) where.productId = productId;
      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) where.createdAt.gte = new Date(dateFrom);
        if (dateTo) where.createdAt.lte = new Date(dateTo);
      }

      const total = await this.prisma.productSubtype.count({ where });
      const orderBy: any = {};
      orderBy[sortBy] = sortOrder;

      const include = {
        product: { select: { id: true, name: true } },
      };

      if (query.listAll) {
        const subtypes = await this.prisma.productSubtype.findMany({ where, include, orderBy });
        return {
          data: subtypes,
          pagination: { page: 1, limit: total, total, totalPages: 1 },
        };
      }

      const skip = (page - 1) * limit;
      const subtypes = await this.prisma.productSubtype.findMany({ where, include, skip, take: limit, orderBy });
      return {
        data: subtypes,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    } catch (error) {
      console.error("Error fetching product subtypes:", error);
      throw error;
    }
  }

  async getSubtype(id: string) {
    const subtype = await this.prisma.productSubtype.findUnique({
      where: { id },
      include: {
        product: { select: { id: true, name: true } },
      },
    });
    if (!subtype) throw new NotFoundException(`Product subtype with ID ${id} not found`);
    return subtype;
  }

  async createSubtype(createSubtypeDto: CreateProductSubtypeDto) {
    return this.prisma.productSubtype.create({
      data: createSubtypeDto,
      include: { product: { select: { id: true, name: true } } },
    });
  }

  async updateSubtype(id: string, updateSubtypeDto: UpdateProductSubtypeDto) {
    const subtype = await this.prisma.productSubtype.findUnique({ where: { id } });
    if (!subtype) throw new NotFoundException(`Product subtype with ID ${id} not found`);
    return this.prisma.productSubtype.update({
      where: { id }, data: updateSubtypeDto,
      include: { product: { select: { id: true, name: true } } },
    });
  }

  async removeSubtype(id: string) {
    const subtype = await this.prisma.productSubtype.findUnique({ where: { id } });
    if (!subtype) throw new NotFoundException(`Product subtype with ID ${id} not found`);
    return this.prisma.productSubtype.update({ where: { id }, data: { isActive: false } });
  }

  async removeSubtypePermanent(id: string) {
    const subtype = await this.prisma.productSubtype.findUnique({ where: { id } });
    if (!subtype) throw new NotFoundException(`Product subtype with ID ${id} not found`);
    try {
      await this.prisma.productSubtype.delete({ where: { id } });
      return { message: "Product subtype permanently deleted" };
    } catch (e: any) {
      if (e?.code === "P2003" || e?.code === "P2014") {
        throw new ConflictException(
          "Cannot delete this subtype while subscriptions or other records still reference it.",
        );
      }
      throw e;
    }
  }

  async getSubtypeStats() {
    const total = await this.prisma.productSubtype.count();
    const active = await this.prisma.productSubtype.count({ where: { isActive: true } });
    const inactive = await this.prisma.productSubtype.count({ where: { isActive: false } });
    return { total, active, inactive };
  }
}
