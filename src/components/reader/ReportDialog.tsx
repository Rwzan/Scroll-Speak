"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { markReported } from "@/lib/shared-library";

const REASONS = [
  { value: "facts", label: "Wrong or misleading facts" },
  { value: "inappropriate", label: "Inappropriate or offensive" },
  { value: "language", label: "Broken or unnatural English" },
  { value: "other", label: "Something else" },
] as const;

type Props = {
  passageId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After a report: this browser no longer gets the passage; move on. */
  onReported: () => void;
};

/**
 * Report a passage another reader generated (ADR-28). It disappears for this
 * browser at once, and for everyone after reports from three networks.
 */
export function ReportDialog({ passageId, open, onOpenChange, onReported }: Props) {
  const [reason, setReason] = useState<(typeof REASONS)[number]["value"] | null>(null);
  const [sending, setSending] = useState(false);
  const id = useId();

  const send = async () => {
    if (!reason) return;
    setSending(true);
    try {
      const res = await fetch(`/api/passages/${passageId}/report`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      // 404: not in the shared library (e.g. only in this browser): hiding it here is all we can do.
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
      markReported(passageId);
      onOpenChange(false);
      toast("Thanks for the report. You won’t see this passage again, and it is hidden for everyone if others report it too.");
      onReported();
    } catch {
      toast.error("The report couldn’t be sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="page-frame gap-5 bg-page p-6 [--frame-bg:var(--page)] sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-bold text-primary">Report this passage</DialogTitle>
          <DialogDescription className="font-serif text-base italic">
            It was written by AI for another reader. What’s wrong with it?
          </DialogDescription>
        </DialogHeader>
        <fieldset className="grid gap-2" aria-labelledby={`${id}-legend`}>
          <legend id={`${id}-legend`} className="sr-only">
            Reason
          </legend>
          {REASONS.map((r) => (
            <label
              key={r.value}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-border bg-card px-4 text-[17px] hover:border-gold has-checked:border-primary has-checked:shadow-[inset_0_0_0_1px_var(--primary)]"
            >
              <input
                type="radio"
                name={`${id}-reason`}
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="size-4 accent-(--primary)"
              />
              {r.label}
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="h-11 rounded-full px-5">
            Cancel
          </Button>
          <Button
            onClick={send}
            disabled={!reason || sending}
            className="seal h-11 rounded-full bg-primary px-6 font-heading tracking-wide text-primary-foreground"
          >
            {sending ? "Sending…" : "Send report"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
