"use client";

import React, { useState, useMemo } from "react";
import { Checkbox } from "@/shared/ui/checkbox";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import {
  isSubtopicSelected,
  setTopics,
  toggleSubtopic,
  toggleTopic,
  topicState as getTopicState,
  type CheckState,
  type CurriculumSystem,
  type TestSelection,
} from "./test-selection";

interface TopicSelectorProps {
  systems: CurriculumSystem[];
  error: string | null;
  selection: TestSelection;
  onSelectionChange: (selection: TestSelection) => void;
}

export function TopicSelector({ systems, error, selection, onSelectionChange }: TopicSelectorProps) {
  const { systemIds: selectedSystems, topicIds: selectedTopics, subtopicIds: selectedSubtopics } = selection;
  const [expandedTopics, setExpandedTopics] = useState<string[]>([]);
  
  const allTopics = useMemo(() => {
    return systems.flatMap(system => system.topics);
  }, [systems]);

  /** Topics visible for bulk actions — only under systems the user already selected */
  const topicsInSelectedSystems = useMemo(() => {
    return systems
      .filter((system) => selectedSystems.includes(system.id))
      .flatMap((system) => system.topics);
  }, [systems, selectedSystems]);

  const enabledTopicsInSelectedSystems = useMemo(
    () => topicsInSelectedSystems.filter((t) => t.count > 0),
    [topicsInSelectedSystems]
  );

  const hasExpanded = expandedTopics.length > 0;

  const toggleExpandAll = () => {
    if (hasExpanded) {
      setExpandedTopics([]);
    } else {
      setExpandedTopics(allTopics.map((t) => t.id));
    }
  };

  const handleTopicExpand = (topicId: string) => {
    setExpandedTopics((prev) =>
      prev.includes(topicId)
        ? prev.filter((id) => id !== topicId)
        : [...prev, topicId]
    );
  };

  const allTopicsState = ((): CheckState => {
    const states = enabledTopicsInSelectedSystems.map((topic) => getTopicState(selection, topic));
    if (states.length === 0 || states.every((state) => state === false)) return false;
    return states.every((state) => state === true) ? true : "indeterminate";
  })();

  const getParentSystemId = (topicId: string): string | null =>
    systems.find((system) => system.topics.some((t) => t.id === topicId))?.id ?? null;

  const handleSelectAll = () => {
    const selectAll = allTopicsState !== true;
    onSelectionChange(
      setTopics(selection, selectAll ? enabledTopicsInSelectedSystems : topicsInSelectedSystems, selectAll)
    );
  };

  return (
    <div className="flex flex-col h-full" data-testid="card-topics">
      <div className="shrink-0 border-b border-[color:var(--app-border)] px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <label className="flex items-center cursor-pointer">
              <Checkbox
                id="select-all-topics"
                checked={allTopicsState}
                onCheckedChange={handleSelectAll}
                disabled={selectedSystems.length === 0}
                className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
              />
            </label>
            <div className="flex items-center gap-2 border-l border-border/50 pl-3">
              <h3 className="text-sm font-semibold text-[color:var(--app-text)]">Topics</h3>
            </div>
          </div>
          <button 
            onClick={toggleExpandAll}
            className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300 transition-colors"
          >
            <span className="font-medium">{hasExpanded ? "-" : "+"}</span>
            <span>{hasExpanded ? "Collapse All" : "Expand All"}</span>
            {hasExpanded ? <ChevronUp className="h-4 w-4 bg-transparent text-[color:var(--app-muted)]" /> : <ChevronDown className="h-4 w-4 bg-transparent text-[color:var(--app-muted)]" />}
          </button>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3">
          {error ? (
            <p className="text-sm text-destructive dark:text-red-400 text-center py-12">{error}</p>
          ) : allTopics.length === 0 ? (
            <p className="text-sm text-muted-foreground dark:text-gray-400 text-center py-12">No data found</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {allTopics.map((topic) => {
                const parentSystemId = getParentSystemId(topic.id);
                const isSystemSelected = parentSystemId ? selectedSystems.includes(parentSystemId) : false;
                const topicDisabled = topic.count === 0 || !isSystemSelected;
                const topicState = getTopicState(selection, topic);
                const topicExpanded = expandedTopics.includes(topic.id);

                return (
                  <div key={topic.id} className={`space-y-0.5 ${isSystemSelected ? "" : "max-md:hidden"}`}>
                    <div
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all border ${
                        topicDisabled
                          ? `opacity-50 dark:opacity-60 border-transparent ${topicExpanded ? 'bg-muted/50 dark:bg-white/10' : ''}`
                          : topicExpanded
                            ? "bg-primary/10 dark:bg-primary/20 border-primary/40 dark:border-primary/30 ring-1 ring-primary/20 dark:ring-primary/30 cursor-pointer"
                            : topicState === true
                              ? "bg-primary/5 dark:bg-primary/10 border-primary/30 dark:border-primary/20 cursor-pointer"
                              : "cursor-pointer border-transparent bg-muted/30 hover:border-[color:var(--app-border)] hover:bg-muted/50 dark:bg-white/5 dark:hover:border-white/10 dark:hover:bg-white/10"
                      }`}
                      onClick={(e) => {
                        if (!topicDisabled) {
                          const target = e.target as HTMLElement;
                          if (target.closest('button') || target.closest('[role="checkbox"]')) {
                            return;
                          }
                          onSelectionChange(toggleTopic(selection, topic));
                        }
                      }}
                    >
                      <Checkbox
                        id={topic.id}
                        checked={topicState}
                        disabled={topicDisabled}
                        onCheckedChange={() => onSelectionChange(toggleTopic(selection, topic))}
                        onClick={(e) => e.stopPropagation()}
                        className="h-4 w-4 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <span
                          className={`text-sm block truncate ${(!topicDisabled && (topicState || topicExpanded)) ? "text-foreground dark:text-gray-100 font-medium" : "text-foreground/80 dark:text-gray-300"}`}
                        >
                          {topic.name}
                        </span>
                        <span className="text-[11px] text-muted-foreground dark:text-gray-400">{topic.count} Q&apos;s</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!topicDisabled) handleTopicExpand(topic.id);
                        }}
                        className={`p-1 rounded-md transition-colors ${
                          topicExpanded
                            ? "bg-primary/20 dark:bg-primary/30 text-primary-600 dark:text-primary-300"
                            : "hover:bg-muted dark:hover:bg-gray-700/50 text-muted-foreground dark:text-gray-400 hover:text-foreground dark:hover:text-gray-100"
                        }`}
                      >
                        {topicExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                    </div>

                    {topicExpanded && (
                      <div className="ml-6 space-y-0.5 border-l border-[color:var(--app-border)] pl-4 ">
                        {topic.subtopics.map((subtopic) => {
                          const subtopicDisabled = topicDisabled || subtopic.count === 0;
                          const subtopicState = isSubtopicSelected(selection, topic, subtopic.id);

                          return (
                            <div
                              key={subtopic.id}
                              className={`flex items-center gap-2 px-2 py-1 rounded-md transition-colors ${
                                subtopicDisabled ? "opacity-40" : "hover:bg-muted/50 dark:hover:bg-muted/30"
                              }`}
                            >
                              <Checkbox
                                id={subtopic.id}
                                checked={subtopicState}
                                disabled={subtopicDisabled}
                                onCheckedChange={() =>
                                  onSelectionChange(toggleSubtopic(selection, topic, subtopic.id))
                                }
                                className="h-4 w-4"
                              />
                              <span className="flex-1 text-xs text-muted-foreground cursor-pointer">
                                {subtopic.name}
                              </span>
                              <span className="text-xs text-muted-foreground/60 tabular-nums">
                                {subtopic.count}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="shrink-0 border-t border-[color:var(--app-border)] bg-muted/30 px-4 py-2.5  dark:bg-white/5">
        <p className="text-xs text-muted-foreground dark:text-gray-400">
          <span className="font-medium text-foreground dark:text-gray-100">
            {
              topicsInSelectedSystems.filter((t) => selectedTopics.includes(t.id))
                .length
            }
          </span>{" "}
          of {topicsInSelectedSystems.length} topics selected
          {selectedSystems.length === 0 && (
            <span className="ml-1 text-amber-600 dark:text-amber-400">
              (select a system first)
            </span>
          )}
          {selectedSystems.length > 0 && selectedTopics.length === 0 && (
            <span className="ml-1">(all topics are included)</span>
          )}
          {selectedSubtopics.length > 0 && (
            <span className="ml-2 text-primary-600 dark:text-primary-400">
              ({selectedSubtopics.length} subtopic{selectedSubtopics.length === 1 ? "" : "s"})
            </span>
          )}
        </p>
      </div>
    </div>
  );
}


