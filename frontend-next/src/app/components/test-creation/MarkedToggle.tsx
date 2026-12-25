"use client";

import React, { useState, useEffect } from "react";
import { Switch } from "@/shared/ui/switch";
import { QuestionPapersService } from "@/app/services/assessments/question-papers.service";

interface MarkedToggleProps {
  isMarked: boolean;
  onMarkedChange: (marked: boolean) => void;
  selectedPool?: string;
  refreshTrigger?: number;
}

export function MarkedToggle({ isMarked, onMarkedChange, selectedPool, refreshTrigger }: MarkedToggleProps) {
  const [markedCount, setMarkedCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const questionPapersService = new QuestionPapersService();

  useEffect(() => {
    const fetchMarkedCount = async () => {
      try {
        setLoading(true);
        // Fetch stats to get marked count
        const data = await questionPapersService.getUserQuestionPoolStats(undefined);
        setMarkedCount(data.marked);
      } catch (error) {
        console.error("Failed to fetch marked count:", error);
        setMarkedCount(0);
      } finally {
        setLoading(false);
      }
    };

    fetchMarkedCount();
  }, [refreshTrigger]);

  return (
    <div className="overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)]" data-testid="card-marked-toggle">
      <div className="border-b border-[color:var(--app-border)] px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[rgba(var(--color-primary-500-rgb),0.14)] text-[11px] font-semibold text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">3</span>
            <h3 className="text-sm font-semibold text-[color:var(--app-text)]">Marked questions</h3>
          </div>
          <span className="text-xs text-muted-foreground dark:text-gray-400">
            {loading ? "..." : `${markedCount?.toLocaleString() ?? 0} marked`}
          </span>
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground dark:text-gray-100">Only marked questions</p>
            <p className="text-xs text-muted-foreground dark:text-gray-400 mt-0.5">Use only questions you marked for review</p>
          </div>
          <Switch checked={isMarked} onCheckedChange={onMarkedChange} data-testid="switch-marked" />
        </div>
      </div>
    </div>
  );
}


