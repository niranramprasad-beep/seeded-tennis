"use client";

import { useMemo, useState } from "react";
import { planStops, planTrackCaption, type PlanMomentum } from "@/lib/plan-momentum";
import { MilestoneTrack } from "./milestone-track";
import { MomentumChart } from "./momentum-chart";

/**
 * /plan's chart and the milestone track under it, sharing one selected stop
 * (Niran, 2026-12-14): pick a stop on the track and the chart marks it; point
 * at a checkpoint on the chart and its stop is picked. The next checkpoint is
 * selected to begin with, so the bar under the track always has something to
 * say.
 */
export function PlanPath({ momentum, className }: { momentum: PlanMomentum; className?: string }) {
  const stops = useMemo(() => planStops(momentum), [momentum]);
  const [picked, setPicked] = useState(1);
  const selected = stops.length === 0 ? null : Math.min(picked, stops.length - 1);

  return (
    <div className={className}>
      <MomentumChart
        input={momentum.input}
        logged={momentum.logged}
        checkpoints={momentum.checkpoints}
        selected={selected}
        onSelect={(stop) => {
          if (stop != null) setPicked(stop);
        }}
      />
      {selected != null && (
        <MilestoneTrack
          stops={stops}
          caption={planTrackCaption(momentum.input)}
          selected={selected}
          onSelect={setPicked}
          className="mt-5"
        />
      )}
    </div>
  );
}
