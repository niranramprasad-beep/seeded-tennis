import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupFlow } from "@/components/auth/signup-flow";

export const metadata: Metadata = {
  title: "Create a parent account — Seeded",
  description: "Create a free Seeded parent account to follow your player's recruiting progress.",
  alternates: { canonical: "/parent-signup" },
};

export default function ParentSignupPage() {
  // Suspense: the flow reads ?plan= (useSearchParams), like /login.
  return (
    <Suspense fallback={null}>
      <SignupFlow accountType="parent" />
    </Suspense>
  );
}
