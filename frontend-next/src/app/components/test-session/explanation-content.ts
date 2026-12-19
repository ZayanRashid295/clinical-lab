/**
 * Converts a backend question's explanation blocks into the shape RichContentRenderer
 * expects, mirroring the admin question view (question-generator/admin-dashboard).
 */

export interface ExplanationItem {
  id: string;
  type: "text" | "table" | "images" | "per-answer-explanation";
  order: number;
  data: any;
}

export interface ExplanationContent {
  /** Main explanation blocks, in order; may include a per-answer-explanation placeholder. */
  blocks: ExplanationItem[];
  /** Per-answer explanation blocks keyed by choice label (A, B, C...). */
  perAnswer: Record<string, ExplanationItem[]>;
}

function isPerAnswerPlaceholder(data: any): boolean {
  return Boolean(
    data &&
      (data.placeholder === true || data.isPerAnswerExplanation === true || data.allChoices === true),
  );
}

function toItem(block: any, index: number, idPrefix: string): ExplanationItem | null {
  if (!block) return null;
  const data = block.data && typeof block.data === "object" ? block.data : {};
  const order = typeof block.order === "number" ? block.order : index;
  const id = String(block.id ?? `${idPrefix}-${index}`);

  if (isPerAnswerPlaceholder(data)) {
    return {
      id,
      type: "per-answer-explanation",
      order,
      data: { placeholder: true, isPerAnswerExplanation: true, allChoices: true },
    };
  }

  switch (String(block.type ?? "TEXT").toUpperCase()) {
    case "TABLE":
      return {
        id,
        type: "table",
        order,
        data: {
          html: data.html || data.tableHtml || "",
          tableHtml: data.tableHtml || data.html || "",
          markdown: data.markdown || "",
          ...data,
        },
      };
    case "IMAGES":
    case "IMAGE":
      return { id, type: "images", order, data };
    default:
      return {
        id,
        type: "text",
        order,
        data: { html: data.html || "", markdown: data.markdown || data.content || "", ...data },
      };
  }
}

function byOrder(a: ExplanationItem, b: ExplanationItem) {
  return a.order - b.order;
}

function hasVisibleContent(item: ExplanationItem): boolean {
  if (item.type === "per-answer-explanation") return false;
  if (item.type === "images") return Array.isArray(item.data?.images) && item.data.images.length > 0;
  const html = String(item.data?.html ?? "").replace(/<[^>]+>|&nbsp;|\s/g, "");
  const markdown = String(item.data?.markdown ?? "").trim();
  return Boolean(html || markdown);
}

export function buildExplanationContent(question: any): ExplanationContent {
  const blocks: ExplanationItem[] = (Array.isArray(question?.explanationBlocks) ? question.explanationBlocks : [])
    .map((b: any, i: number) => toItem(b, i, "explanation"))
    .filter((b: ExplanationItem | null): b is ExplanationItem => b !== null)
    .sort(byOrder);

  const perAnswer: Record<string, ExplanationItem[]> = {};
  for (const pae of Array.isArray(question?.perAnswerExplanations) ? question.perAnswerExplanations : []) {
    const label = String(pae?.choiceLabel ?? "").trim().toUpperCase();
    if (!label) continue;
    const items = (Array.isArray(pae.blocks) ? pae.blocks : [])
      .map((b: any, i: number) => toItem(b, i, `answer-${label}`))
      .filter((b: ExplanationItem | null): b is ExplanationItem => b !== null && b.type !== "per-answer-explanation")
      .sort(byOrder);
    if (items.some(hasVisibleContent)) perAnswer[label] = items;
  }

  // Older questions may lack the placeholder that positions the answer breakdown; show it first.
  if (Object.keys(perAnswer).length > 0 && !blocks.some((b) => b.type === "per-answer-explanation")) {
    blocks.unshift({
      id: "answer-breakdown",
      type: "per-answer-explanation",
      order: -1,
      data: { placeholder: true, isPerAnswerExplanation: true, allChoices: true },
    });
  }

  return { blocks, perAnswer };
}

export function hasExplanation(content: ExplanationContent | undefined): boolean {
  if (!content) return false;
  return content.blocks.some(hasVisibleContent) || Object.keys(content.perAnswer).length > 0;
}
