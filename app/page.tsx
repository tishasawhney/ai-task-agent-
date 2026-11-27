import { Dashboard } from "@/components/Dashboard";

/**
 * The home page ("/"). This is a Server Component (no "use client"), so it
 * renders on the server into a static HTML shell. The interactive part,
 * <Dashboard />, is a Client Component that loads tasks in the browser by
 * calling our REST API with fetch().
 */
export default function Home() {
  return <Dashboard />;
}
