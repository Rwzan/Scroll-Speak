"use client";

import { ChartColumnIcon, CloudIcon, LogInIcon, LogOutIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAccount } from "@/lib/account";
import { cn } from "@/lib/utils";
import { Avatar, useSignOut } from "./AccountActions";

/**
 * The header's account control (ADR-29): nothing when accounts are off,
 * "Sign in" when signed out, an avatar menu when signed in. Deleting the
 * account lives on /account.
 */
export function UserMenu() {
  const account = useAccount();
  const pathname = usePathname();
  const router = useRouter();
  const signOut = useSignOut();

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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="icon" className="size-10 rounded-full bg-transparent p-0" aria-label={`Account: ${user.name}`} />}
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
        <DropdownMenuItem onClick={() => router.push("/account")} className="gap-2 text-base">
          <ChartColumnIcon className="size-4" aria-hidden="true" /> Progress &amp; account
        </DropdownMenuItem>
        <DropdownMenuItem onClick={signOut} className="gap-2 text-base">
          <LogOutIcon className="size-4" aria-hidden="true" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
