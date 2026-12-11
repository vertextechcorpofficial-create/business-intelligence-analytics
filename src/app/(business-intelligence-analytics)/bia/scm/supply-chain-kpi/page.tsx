import { cookies } from "next/headers";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import SupplyChainKpiModule from "@/modules/business-intelligence-analytics/scm/supply-chain-kpi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function userFromToken(token?: string) {
  const payload = token ? decodeJwtPayload(token) : null;
  const pick = (keys: string[]) => keys.map(key => payload?.[key]).find(value => typeof value === "string" && value.trim()) as string | undefined;
  const email = pick(["email", "Email"]) || "";
  const name = [pick(["FirstName", "Firstname", "firstName", "firstname", "first_name"]), pick(["LastName", "Lastname", "lastName", "lastname", "last_name"])].filter(Boolean).join(" ") || email || "User";
  return { name, email, avatar: "/avatars/shadcn.jpg" };
}

export default async function Page() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between border-b bg-background shadow-sm sm:h-16">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden px-3 sm:px-4"><SidebarTrigger className="-ml-1 shrink-0" /><Separator orientation="vertical" className="mr-2 hidden data-[orientation=vertical]:h-4 sm:block" /><Breadcrumb className="min-w-0"><BreadcrumbList className="flex-nowrap"><BreadcrumbItem className="hidden md:block"><BreadcrumbLink href="/bia">BIA</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator className="hidden md:block" /><BreadcrumbItem className="hidden md:block"><BreadcrumbLink href="/bia/scm">SCM</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator className="hidden md:block" /><BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate">Supply Chain KPIs</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb></div>
        <div className="max-w-[48vw] shrink-0 overflow-hidden px-2 sm:max-w-none sm:px-4"><NavUser user={userFromToken(token)} /></div>
      </header>
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-4"><SupplyChainKpiModule /></main>
    </div>
  );
}
