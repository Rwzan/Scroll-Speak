import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

// Phase 0 check: Vitest runs and resolves the "@/" alias.
describe("test setup", () => {
  it("resolves @/ imports and merges Tailwind classes", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
});
