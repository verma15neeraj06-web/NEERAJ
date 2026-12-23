import { Redirect } from "wouter";
import { useAuth } from "@/_core/useAuth";

/** The scaffold's example page. GCC sends each role to its own home. */
export default function Dashboard() {
  const { user } = useAuth();
  if (!user) return <Redirect to="/login" />;
  return <Redirect to={user.role === "admin" ? "/admin" : "/wallet"} />;
}
