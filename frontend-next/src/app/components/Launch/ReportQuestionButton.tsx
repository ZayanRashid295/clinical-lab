"use client";

import React, { useState } from "react";
import { Flag } from "lucide-react";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/ui/use-toast";
import { questionReportsService, type QuestionReportReason } from "@/app/services/launch";
import { Choice, FormDialog } from "./FormDialog";
import { MAX_REPORT_TEXT, REASON_LABELS } from "./report-options";

/** Lets a student tell the team about a mistake in a question. Use the question's id as `key`. */
export function ReportQuestionButton({ questionId, className }: { questionId: string; className?: string }) {
  const { toast } = useToast();
  const [writing, setWriting] = useState(false);
  const [sent, setSent] = useState(false);
  const [reason, setReason] = useState<QuestionReportReason | null>(null);
  const [details, setDetails] = useState("");

  const problem = !reason
    ? "Choose what is wrong."
    : reason === "OTHER" && !details.trim()
      ? "Describe what is wrong."
      : null;

  return (
    <>
      <button type="button" onClick={() => setWriting(true)} disabled={sent} className={className}>
        <Flag className="h-4 w-4" aria-hidden />
        {sent ? "Reported" : "Report a problem"}
      </button>
      {writing && (
        <FormDialog
          heading="Report a problem"
          description="Tell us what is wrong with this question. Our answer appears under My Reports."
          submitLabel="Send report"
          errorFallback="Couldn’t send the report. Please try again."
          problem={problem}
          onSubmit={async () => {
            if (!reason) return;
            await questionReportsService.create({ questionId, reason, details: details.trim() || undefined });
            setWriting(false);
            setSent(true);
            toast({ title: "Report sent", description: "Thank you! You can follow it under My Reports." });
          }}
          onClose={() => setWriting(false)}
        >
          <Choice legend="What is wrong?" labels={REASON_LABELS} value={reason} onChange={setReason} />
          <div className="space-y-1.5">
            <Label htmlFor="report-details">Details{reason === "OTHER" ? "" : " (optional)"}</Label>
            <Textarea
              id="report-details"
              rows={4}
              value={details}
              maxLength={MAX_REPORT_TEXT}
              onChange={(e) => setDetails(e.target.value)}
            />
          </div>
        </FormDialog>
      )}
    </>
  );
}
