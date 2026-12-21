// The row of the group's plans above the plan card: dated plans soonest first,
// then the ones still deciding, then the ones that are over (orderPlans).
// Shown once there are two or more. Picking one shows it in the plan card,
// which app.js still draws.
import { Plus } from "lucide-react";
import { formatClock, formatDayStamp } from "/lib/planner.js";
import { nextOccurrence, orderPlans, type Plan } from "/lib/hangout.js";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { actions, useWaddle } from "@/lib/store";

function whenLabel(plan: Plan, now: Date) {
  const next = nextOccurrence(plan, now);
  if (next && next.end > now) return { text: `${formatDayStamp(next.start)}, ${formatClock(next.start)}`, past: false };
  return { text: plan.chosen ? "Done" : "No date yet", past: Boolean(plan.chosen) };
}

export function PlanTabs() {
  const waddle = useWaddle();
  const plans = orderPlans(waddle?.plans ?? []);
  if (plans.length < 2) return <nav id="planTabs" aria-label="The group's plans" hidden />;
  const now = new Date();
  return (
    <nav id="planTabs" aria-label="The group's plans" className="mb-1.5 flex gap-2 overflow-x-auto px-0.5 pt-0.5 pb-3.5">
      {plans.map((plan) => {
        const on = plan.id === waddle?.currentPlanId;
        const when = whenLabel(plan, now);
        return (
          <Button
            key={plan.id}
            variant="outline"
            size="tile"
            data-plan-tab={plan.id}
            aria-pressed={on}
            onClick={() => actions.selectPlan(plan.id)}
            className={cn(
              "max-w-[220px] flex-none flex-col items-start gap-0.5 text-left",
              on && "border-primary bg-primary/5 text-primary",
              when.past && "opacity-70"
            )}
          >
            <strong className="max-w-full truncate text-xs">{plan.activity}</strong>
            <small className={cn("text-[10px] font-normal", on ? "text-primary/80" : "text-muted-foreground")}>{when.text}</small>
          </Button>
        );
      })}
      {waddle?.guest ? null : (
        <Button variant="dashed" size="tile" className="flex-none text-[11px]" data-new-plan onClick={() => actions.newPlan()}>
          <Plus aria-hidden="true" /> New plan
        </Button>
      )}
    </nav>
  );
}
