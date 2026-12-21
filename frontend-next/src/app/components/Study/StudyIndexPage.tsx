"use client";

import React from "react";
import {
  CalendarDays,
  ClipboardList,
  MessageSquare,
  PenLine,
  Sparkles,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ActionCard, PageHeader, PageShell, Section } from "@/shared/ui/page";

type Tile = { href: string; title: string; description: string; icon: LucideIcon };

const GROUPS: { title: string; tiles: Tile[] }[] = [
  {
    title: "Practice",
    tiles: [
      {
        href: "/test-creation/study-create",
        title: "Create Test",
        description: "Build a custom block by system and topic, in tutor or timed mode.",
        icon: PenLine,
      },
      {
        href: "/mock-exams",
        title: "Mock Exams",
        description: "Full-length timed exams with automatic grading and history.",
        icon: ClipboardList,
      },
    ],
  },
  {
    title: "Plan and track",
    tiles: [
      {
        href: "/study-planner",
        title: "Study Planner",
        description: "Plan your days, track study time and stay on schedule.",
        icon: CalendarDays,
      },
      {
        href: "/dashboard#achievements",
        title: "Achievements",
        description: "Points, streaks, badges and the leaderboard.",
        icon: Trophy,
      },
    ],
  },
  {
    title: "Learn together",
    tiles: [
      {
        href: "/ai-tutor",
        title: "AI Tutor",
        description: "Clear explanations, quizzes and study plans on demand.",
        icon: Sparkles,
      },
      {
        href: "/discussions",
        title: "Discussions",
        description: "Ask questions and learn from peers and faculty.",
        icon: MessageSquare,
      },
      {
        href: "/study-groups",
        title: "Study Groups",
        description: "Private or public circles to share posts and stay accountable.",
        icon: Users,
      },
    ],
  },
];

export default function StudyIndexPage() {
  return (
    <PageShell>
      <PageHeader
        title="Study"
        description="Practice questions, plan your schedule and learn with others."
      />
      {GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {group.tiles.map((t) => (
              <ActionCard key={t.href} {...t} />
            ))}
          </div>
        </Section>
      ))}
    </PageShell>
  );
}
