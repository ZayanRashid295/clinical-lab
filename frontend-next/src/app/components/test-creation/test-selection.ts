import type { QuestionsService } from "@/app/services/questions/questions.service";

export type CurriculumSystem = Awaited<
  ReturnType<QuestionsService["getTestCreationData"]>
>["systems"][number];
export type CurriculumTopic = CurriculumSystem["topics"][number];

/**
 * What the student has ticked. Each level narrows only its own parent:
 * a system with no topics listed means the whole system, and a topic with no
 * subtopics listed means the whole topic, including questions without a subtopic.
 */
export interface TestSelection {
  systemIds: string[];
  topicIds: string[];
  subtopicIds: string[];
}

export type CheckState = boolean | "indeterminate";

export const EMPTY_SELECTION: TestSelection = { systemIds: [], topicIds: [], subtopicIds: [] };

const without = (list: string[], remove: string[]) => list.filter((id) => !remove.includes(id));
const withAll = (list: string[], add: string[]) => [...new Set([...list, ...add])];
const subtopicIdsOf = (topics: CurriculumTopic[]) =>
  topics.flatMap((topic) => topic.subtopics.map((subtopic) => subtopic.id));

function removeTopics(selection: TestSelection, topics: CurriculumTopic[]): TestSelection {
  return {
    ...selection,
    topicIds: without(selection.topicIds, topics.map((topic) => topic.id)),
    subtopicIds: without(selection.subtopicIds, subtopicIdsOf(topics)),
  };
}

export function topicState(selection: TestSelection, topic: CurriculumTopic): CheckState {
  if (!selection.topicIds.includes(topic.id)) return false;
  return topic.subtopics.some((s) => selection.subtopicIds.includes(s.id)) ? "indeterminate" : true;
}

export function isSubtopicSelected(
  selection: TestSelection,
  topic: CurriculumTopic,
  subtopicId: string,
): boolean {
  return selection.subtopicIds.includes(subtopicId) || topicState(selection, topic) === true;
}

export function setSystems(
  selection: TestSelection,
  systems: CurriculumSystem[],
  selected: boolean,
): TestSelection {
  const ids = systems.map((system) => system.id);
  if (selected) return { ...selection, systemIds: withAll(selection.systemIds, ids) };
  // Topics of a system that is no longer chosen must not linger in the selection.
  return {
    ...removeTopics(selection, systems.flatMap((system) => system.topics)),
    systemIds: without(selection.systemIds, ids),
  };
}

export function setTopics(
  selection: TestSelection,
  topics: CurriculumTopic[],
  selected: boolean,
): TestSelection {
  const cleared = removeTopics(selection, topics);
  if (!selected) return cleared;
  return { ...cleared, topicIds: withAll(cleared.topicIds, topics.map((topic) => topic.id)) };
}

/** A fully ticked topic is cleared; an empty or partly ticked one becomes fully ticked. */
export function toggleTopic(selection: TestSelection, topic: CurriculumTopic): TestSelection {
  return setTopics(selection, [topic], topicState(selection, topic) !== true);
}

export function toggleSubtopic(
  selection: TestSelection,
  topic: CurriculumTopic,
  subtopicId: string,
): TestSelection {
  const available = topic.subtopics.filter((s) => s.count > 0);
  const current = available
    .filter((s) => isSubtopicSelected(selection, topic, s.id))
    .map((s) => s.id);
  const next = current.includes(subtopicId)
    ? without(current, [subtopicId])
    : [...current, subtopicId];

  if (next.length === 0) return setTopics(selection, [topic], false);

  const whole = setTopics(selection, [topic], true);
  const chosenCount = available
    .filter((s) => next.includes(s.id))
    .reduce((sum, s) => sum + s.count, 0);
  // Every question in the topic is covered, so it is simply the whole topic.
  if (chosenCount === topic.count) return whole;
  return { ...whole, subtopicIds: withAll(whole.subtopicIds, next) };
}
