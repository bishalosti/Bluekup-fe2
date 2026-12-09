import { lazy, Suspense } from "react";
import { useRole } from "@/auth/session";

const StaffHome = lazy(() => import("./StaffHome"));
const PlatformHome = lazy(() => import("@/features/platform/PlatformHome"));

/** Home: staff dashboard (spec 6.2), or the platform overview for Super Admin (spec 6.14). */
export default function HomeIndex() {
  const role = useRole();
  return <Suspense fallback={null}>{role === "super_admin" ? <PlatformHome /> : <StaffHome />}</Suspense>;
}
