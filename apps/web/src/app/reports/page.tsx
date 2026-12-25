import { redirect } from "next/navigation";

/** Old stacked More/Reports page — now split under /more (Profile Hub). */
export default function ReportsRedirect() {
  redirect("/more/reports");
}
