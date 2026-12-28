"use client";

import React from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { cn } from "@/shared/utils/cn";

export type Action = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
  danger?: boolean;
};

/** "…" button with a menu; shows nothing when there is nothing to do. */
export function ActionMenu({
  label,
  actions,
  className,
}: {
  label: string;
  actions: Action[];
  className?: string;
}) {
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={label} className={cn("shrink-0", className)}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map(({ label: text, icon: Icon, run, danger }) => (
          <DropdownMenuItem
            key={text}
            onSelect={run}
            className={cn("gap-2", danger && "text-red-600 focus:text-red-600 dark:text-red-400")}
          >
            <Icon className="h-4 w-4" /> {text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
