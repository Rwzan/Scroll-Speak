"use client";

import { useEffect } from "react";

/**
 * Marks <html data-hydrated> once React has hydrated, so end-to-end tests can
 * wait for click handlers to exist before clicking (a click before hydration
 * is lost). Renders nothing.
 */
export function HydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "";
  }, []);
  return null;
}
