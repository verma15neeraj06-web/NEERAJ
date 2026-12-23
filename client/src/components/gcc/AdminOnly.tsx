import type { ReactNode } from "react";
import { Redirect } from "wouter";
import { useAuth } from "@/_core/useAuth";

/**
 * Admin-only route guard. The coin and note printing controls (§6.9) and the
 * whole admin console sit behind this: a signed-in consumer is sent back to
 * their wallet rather than shown a page they cannot use.
 */
export default function AdminOnly({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!user) return <Redirect to="/admin/login" />;
  if (user.role !== "admin") return <Redirect to="/wallet" />;
  return <>{children}</>;
}
