"use client";

import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { formatTierPrice, type SubscriptionTier } from "@/lib/types";
import { useTier } from "@/lib/context/tier-context";
import { cn } from "@/lib/utils";
import { Pill } from "@/components/seeded/ui/pill";
import { NumText } from "@/components/seeded/ui/num";
import { seededLinkButtonClass } from "@/components/seeded/ui/button";
import { seededCardPad, seededSectionHeading } from "@/components/seeded/ui/heading";

const TIER_LABEL: Record<SubscriptionTier, string> = {
  free: "Free",
  player: "Player",
  family: "Family",
};

// Derived from the one price table (lib/types), never retyped. This used to
// be a third hand-kept copy; when Player moved to $12 the paywall would have
// gone on quoting $19 to the one audience most likely to click it.
function tierPriceLabel(tier: SubscriptionTier): string {
  return tier === "free" ? "$0" : `${formatTierPrice(tier, "monthly")}/mo`;
}

interface PaidGateProps {
  required: SubscriptionTier;
  feature: string;
  blurb: string;
  perks: string[];
  children: ReactNode;
}

export function PaidGate({
  required,
  feature,
  blurb,
  perks,
  children,
}: PaidGateProps) {
  const { canAccess, hydrated } = useTier();
  const dashboardHref = "/today";
  const dashboardLabel = "Back to Today";

  if (!hydrated) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <motion.span
          className="h-8 w-8 rounded-full border-2 border-line border-t-grass"
          animate={{ rotate: 360 }}
          transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
        />
      </div>
    );
  }

  if (canAccess(required)) return <>{children}</>;

  return (
    // Built from the Seeded pieces (docs/LAYOUT_RULES.md): the H1 step in
    // Inter Tight, the standard pill, a standard card, the standard buttons.
    // It used a light Inter title with a Cormorant italic word, a lime-on-
    // terracotta badge and 52px pill buttons, unlike every other screen.
    <div className="relative overflow-hidden">
      <div className="relative mx-auto flex max-w-xl flex-col items-center px-5 py-16 text-center sm:py-20">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-grass-50 text-grass">
          <Lock className="h-5 w-5" aria-hidden />
        </span>
        <Pill tone="green" className="mt-5">
          <NumText text={`${TIER_LABEL[required]} tier · ${tierPriceLabel(required)}`} />
        </Pill>
        <h1 className={cn(seededSectionHeading, "mt-4")}>
          {feature} is a {TIER_LABEL[required]} feature
        </h1>
        <p className="mt-3 text-pretty leading-relaxed text-stone">{blurb}</p>

        <div className={cn("mt-8 w-full rounded-card border border-line bg-card text-left", seededCardPad)}>
          <p className="seeded-eyebrow">What you&apos;ll unlock</p>
          <ul className="space-y-2.5">
            {perks.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-[15px] text-ink">
                <Check aria-hidden className="mt-1 h-4 w-4 shrink-0 text-grass" strokeWidth={2.5} />
                {p}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
          <Link href="/pricing" className={seededLinkButtonClass("primary")}>
            See plans
          </Link>
          <Link href={dashboardHref} className={seededLinkButtonClass("secondary")}>
            {dashboardLabel}
          </Link>
        </div>

        {process.env.NODE_ENV === "development" && (
          <p className="mt-6 max-w-sm text-xs text-stone-light">
            Dev tip: use the{" "}
            <span className="font-medium text-stone">Demo tier</span> switcher in
            the top nav to preview this page unlocked.
          </p>
        )}
      </div>
    </div>
  );
}
