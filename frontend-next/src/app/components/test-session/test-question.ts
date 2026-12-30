import {
  normalizeStemBlocksForDisplay,
  stripOptionsAndExplanationsFromStemString,
} from "@/app/components/question-generator/stem-blocks-utils";
import { buildExplanationContent, type ExplanationContent } from "./explanation-content";

/** A question as the test pages show it. */
export interface TestQuestion {
  id: string;
  /** Question Id printed in the source document. */
  number: string | null;
  /** System, topic and title in one line. */
  context: string;
  text: string;
  /** Formatted question; empty when only `text` is there. */
  stem: any[];
  options: Array<{ text: string; correct: boolean }>;
  explanation: ExplanationContent;
  /** Used by older questions without formatted explanation. */
  explanationText: string;
}

function tagValue(tags: unknown, prefix: string): string {
  const tag = Array.isArray(tags) ? tags.find((t) => typeof t === "string" && t.startsWith(prefix)) : undefined;
  return tag ? tag.slice(prefix.length).trim() : "";
}

export function toTestQuestion(question: any): TestQuestion {
  const context = [
    question.system?.name,
    question.topic?.name,
    tagValue(question.tags, "__mcqTitle:") || question.title,
  ];
  return {
    id: question.id,
    number: tagValue(question.tags, "__questionId:") || null,
    context: context.map((part) => String(part ?? "").trim()).filter(Boolean).join(", "),
    text: stripOptionsAndExplanationsFromStemString(question.question || ""),
    stem: normalizeStemBlocksForDisplay(question.questionStemBlocks ?? []),
    options: (question.choices ?? []).map((choice: any) => ({
      text: choice.text || "",
      correct: Boolean(choice.isCorrect),
    })),
    explanation: buildExplanationContent(question),
    explanationText: question.explanation || "",
  };
}
