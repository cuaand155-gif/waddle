// Entry for Waddle's React screens. Each island renders into a mount point in
// index.html; screens move here from app.js one at a time.
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./islands.css";
import { PlanTabs } from "@/islands/PlanTabs";

const islands: Record<string, () => ReactNode> = {
  planTabsRoot: () => <PlanTabs />,
};

for (const [id, render] of Object.entries(islands)) {
  const host = document.getElementById(id);
  if (host) createRoot(host).render(<StrictMode>{render()}</StrictMode>);
}
