"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { refreshAccount, signOutOfAccount, type AccountUser } from "@/lib/account";
import { clearSyncedData } from "@/lib/history";
import { cn } from "@/lib/utils";

export function Avatar({ user, className }: { user: AccountUser; className?: string }) {
  const initial = (user.name || user.email).trim().charAt(0).toUpperCase();
  return user.image ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small remote avatar; no layout shift to manage
    <img src={user.image} alt="" referrerPolicy="no-referrer" className={cn("rounded-full object-cover", className)} />
  ) : (
    <span aria-hidden="true" className={cn("grid place-items-center rounded-full bg-primary font-heading text-primary-foreground", className)}>
      {initial}
    </span>
  );
}

/** Signs out; the account's copy of history and words leaves this browser (it is safe on the server). */
export function useSignOut() {
  const router = useRouter();
  return async () => {
    try {
      await signOutOfAccount();
    } finally {
      clearSyncedData();
      await refreshAccount();
      router.push("/");
    }
  };
}

/** "Delete my account…": asks first, then deletes the account and everything stored with it. */
export function DeleteAccountButton({ className }: { className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/me", { method: "DELETE" });
      if (!res.ok && res.status !== 401) throw new Error(String(res.status));
      clearSyncedData();
      await signOutOfAccount().catch(() => {}); // the session is already gone with the account
      await refreshAccount();
      setOpen(false);
      toast("Your account and its data were deleted.");
      router.push("/");
    } catch {
      setDeleting(false);
      toast.error("Your account couldn’t be deleted. Please try again.");
    }
  };

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className={cn("h-11 rounded-full px-5 text-destructive hover:text-destructive", className)}>
        Delete my account…
      </Button>
      <Dialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
        <DialogContent className="page-frame gap-5 bg-page p-6 [--frame-bg:var(--page)] sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl font-bold text-primary">Delete your account?</DialogTitle>
            <DialogDescription className="text-base leading-relaxed">
              This deletes your account, your reading history and your saved words from our servers, for good. Passages
              you generated stay in the shared library, without your name.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={deleting} className="h-11 rounded-full px-5">
              Keep my account
            </Button>
            <Button variant="destructive" onClick={deleteAccount} disabled={deleting} className="h-11 rounded-full px-5">
              {deleting ? "Deleting…" : "Delete for good"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
