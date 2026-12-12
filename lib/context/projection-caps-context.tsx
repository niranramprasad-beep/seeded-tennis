"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PlayerGender } from "@/lib/types";
import type { ProjectionCaps } from "@/lib/projection-rule";

// The two whole-number projection caps (lib/projection-rule.ts
// projectionCaps), computed on the SERVER from the catalog by each signed-in
// page and handed down here, exactly as the public pages pass them as props.
// Every signed-in projection (useFitReport, the roadmap's expected path, the
// parent view) reads its cap from this one place, so the app and the public
// site cap a player the same way. lib/projection-caps-pages.test.ts checks
// that each signed-in page that projects wraps its view in the provider.

const NO_CAPS: ProjectionCaps = { men: null, women: null };

const ProjectionCapsContext = createContext<ProjectionCaps>(NO_CAPS);

export function ProjectionCapsProvider({ caps, children }: { caps: ProjectionCaps; children: ReactNode }) {
  return <ProjectionCapsContext.Provider value={caps}>{children}</ProjectionCapsContext.Provider>;
}

/** The cap for a player's gender ("male" → men's, "female" → women's). */
export function useProjectionCap(gender: PlayerGender): number | null {
  const caps = useContext(ProjectionCapsContext);
  return gender === "male" ? caps.men : caps.women;
}
