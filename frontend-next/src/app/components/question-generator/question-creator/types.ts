
// Types for the new QuestionCreator

import { ContentBlock } from "../rich-editor/types"
import { Choice } from "../choice-system/types"

export interface QuestionMetadata {
  subject?: string
  system?: string
  systemId?: string
  topicId?: string
  subtopicId?: string
  productId?: string
  categoryId?: string // New 5-level hierarchy: Category -> Product -> System -> Topic -> Subtopic
  /** Categories the question belongs to besides categoryId */
  additionalCategoryIds?: string[]
  title?: string
  productTagId?: string // Deprecated: use categoryId
  productTagIds?: string[] // Deprecated: use categoryId
  questionId?: string | null // Optional question ID stored in metadata/tags
  tags?: string[]
  /** Parsed labels from DOCX/Markdown before DB IDs are resolved */
  parsedCategoryName?: string
  parsedProductName?: string
  parsedTopicName?: string
  parsedSubtopicName?: string
  parsedMcqTitle?: string
  /** Marketing sample only — hidden from student QBank. */
  isDemo?: boolean
  /** Landing pack this demo question belongs to. */
  demoPack?: string | null
}

export interface QuestionCreatorData {
  stem: ContentBlock[]
  choices: Choice[]
  perAnswerExplanations: Record<string, ContentBlock[]>
  mainExplanation: ContentBlock[]
  metadata: QuestionMetadata
}

export interface QuestionCreatorProps {
  initialData?: Partial<QuestionCreatorData>
  onSave: (data: QuestionCreatorData) => void | Promise<boolean | void>
  onCancel: () => void
  onPreview?: (data: QuestionCreatorData) => void
  onPreviewModeChange?: (isPreview: boolean) => void
  /** Parent-controlled busy state (e.g. batch save + load next question) */
  isSavingExternal?: boolean
  saveBusyLabel?: string
}
