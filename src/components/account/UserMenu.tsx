"use client";

import { CloudIcon, LogInIcon, LogOutIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { refreshAccount, signOutOfAccount, useAccount, type AccountUser } from "@/lib/account";
import { clearSyncedData } from "@/lib/history";
import { cn } from "@/lib/utils";

function Avatar({ user, className }: { user: AccountUser; className?: string }) {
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

/**
 * The header's account control (ADR-29): nothing when accounts are off,
 * "Sign in" when signed out, an avatar menu when signed in.
 */
export function UserMenu() {
  const account = useAccount();
  const pathname = usePathname();
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (account.status === "loading" || account.status === "off") return null;

  if (account.status === "signed-out") {
    return (
      <Link
        href={`/signin?next=${encodeURIComponent(pathname)}`}
        aria-label="Sign in"
        className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-2 rounded-full bg-card px-3 font-heading text-[13px] tracking-[0.06em] uppercase sm:px-4")}
      >
        <LogInIcon className="size-4" aria-hidden="true" />
        <span className="max-sm:hidden">Sign in</span>
      </Link>
    );
  }

  const { user } = account;

  const signOut = async () => {
    try {
      await signOutOfAccount();
    } finally {
      clearSyncedData(); // the account's copy leaves this browser; it is safe on the server
      await refreshAccount();
      router.push("/");
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/me", { method: "DELETE" });
      if (!res.ok && res.status !== 401) throw new Error(String(res.status));
      clearSyncedData();
      await signOutOfAccount().catch(() => {}); // the session is already gone with the account
      await refreshAccount();
      setConfirmDelete(false);
      toast("Your account and its data were deleted.");
      router.push("/");
    } catch {
      setDeleting(false);
      toast.error("Your account couldn’t be deleted. Please try again.");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="icon" className="size-10 rounded-full bg-transparent p-0" aria-label={`Account: ${user.name}`} />
          }
        >
          <Avatar user={user} className="size-[34px] text-base" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-64">
          <div className="flex items-center gap-3 px-2 py-2">
            <Avatar user={user} className="size-10 text-lg" />
            <div className="min-w-0">
              <p className="truncate font-heading text-[15px] font-semibold">{user.name}</p>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <p className="flex items-center gap-2 px-2 pb-2 text-sm text-muted-foreground">
            <CloudIcon className="size-4 text-gold" aria-hidden="true" />
            Your streak and words sync on every device.
          </p>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={signOut} className="gap-2 text-base">
            <LogOutIcon className="size-4" aria-hidden="true" /> Sign out
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setConfirmDelete(true)} className="gap-2 text-base text-destructive">
            <Trash2Icon className="size-4" aria-hidden="true" /> Delete my account…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmDelete} onOpenChange={(open) => !deleting && setConfirmDelete(open)}>
        <DialogContent className="page-frame gap-5 bg-page p-6 [--frame-bg:var(--page)] sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl font-bold text-primary">Delete your account?</DialogTitle>
            <DialogDescription className="text-base leading-relaxed">
              This deletes your account, your reading history and your saved words from our servers, for good. Passages
              you generated stay in the shared library, without your name.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)} disabled={deleting} className="h-11 rounded-full px-5">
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
