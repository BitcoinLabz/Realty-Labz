import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import {
  getAssetBreakdown,
  getClosedDealsSummary,
  getDueRecurringTemplates,
  getMonthlyIncomeExpense,
  getNetWorthSeries,
  getAttentionItems,
  getUpcomingDeadlines,
} from "@/lib/finance-data";
import { getBusinessNetByYear } from "@/lib/business-net";
import { getHomeOfficeDeductionForYear } from "@/lib/home-office-data";
import { estimateTaxes, upcomingQuarterlyPayment } from "@/lib/estimated-tax";
import { loadTaxRules } from "@/lib/tax-rules-db";
import { CalendarClock, ChevronRight, Home as HomeIcon, PiggyBank, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { BreakdownDonutChart } from "@/components/charts/breakdown-donut-chart";
import { MonthlyBarChart } from "@/components/charts/monthly-bar-chart";
import { NetWorthChart } from "@/components/charts/net-worth-chart";
import { RecurringReminders } from "@/app/(app)/finances/recurring-reminders";
import { DEAL_STATUS_LABELS, DEAL_STATUS_TONES, dealDisplayName } from "@/app/(app)/transactions/types";
import { AttentionList } from "./attention-list";
import { QuickActions } from "./quick-actions";
import { SetupChecklist, type SetupStep } from "./setup-checklist";

// Home (redesigned 2026-11-29). The old page gave each number its own
// full-width card, so four figures filled a phone screen and two of them
// (client and document counts) didn't help anyone decide anything. Now:
// a one-line greeting, the four things you do most, one card of this year's
// numbers that matter -- including the next tax payment -- then what's due,
// your pipeline, and the trends. Everything links to where you'd act on it.

const PIPELINE_STATUSES = ["ACTIVE", "UNDER_CONTRACT", "PENDING"] as const;

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const session = await auth();
  const userId = session!.user.id;
  const planState = await prisma.user.findUnique({ where: { id: userId }, select: { planChosen: true } });
  if (planState && !planState.planChosen) redirect("/choose-plan");

  // Michigan time for the greeting and "today" -- the server runs in UTC.
  const now = new Date();
  const miParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    hour: "numeric",
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const part = (t: string) => Number(miParts.find((p) => p.type === t)?.value);
  const miToday = new Date(part("year"), part("month") - 1, part("day"));
  const currentYear = miToday.getFullYear();
  const todayLabel = now.toLocaleDateString("en-US", {
    timeZone: "America/Detroit",
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const taxPayment = upcomingQuarterlyPayment(miToday, 130);
  const taxYear = taxPayment?.taxYear ?? currentYear;

  const [
    upcomingDeadlines,
    assetBreakdown,
    closedDeals,
    netWorthSeries,
    dueRecurring,
    monthlySeries,
    attentionItems,
    netByYear,
    homeOfficeThisYear,
    homeOfficeTaxYear,
    taxRules,
    user,
    pipelineDeals,
    dealOptions,
    clientCount,
    ledgerCount,
    mileageAgg,
  ] = await Promise.all([
    getUpcomingDeadlines(userId, 14),
    getAssetBreakdown(userId),
    getClosedDealsSummary(userId, currentYear),
    getNetWorthSeries(userId),
    getDueRecurringTemplates(userId),
    getMonthlyIncomeExpense(userId, currentYear, "ALL"),
    getAttentionItems(userId),
    // Business income - expenses - mileage, per year (this year and, in early
    // January, last year for its Q4 payment).
    getBusinessNetByYear(userId, Math.min(taxYear, currentYear), currentYear),
    getHomeOfficeDeductionForYear(userId, currentYear),
    taxYear === currentYear ? Promise.resolve(null) : getHomeOfficeDeductionForYear(userId, taxYear),
    loadTaxRules(),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        estimatedIncomeTaxRatePercent: true,
        residenceCity: true,
        workCity: true,
        homeOffice: { select: { id: true } },
        team: { select: { name: true } },
      },
    }),
    prisma.deal.findMany({
      where: { userId, status: { in: [...PIPELINE_STATUSES] } },
      select: {
        id: true,
        propertyAddress: true,
        status: true,
        closingDate: true,
        listPrice: true,
        salePrice: true,
        client: { select: { name: true } },
      },
      orderBy: [{ closingDate: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
    }),
    prisma.deal.findMany({
      where: { userId },
      select: { id: true, propertyAddress: true },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    prisma.client.count({ where: { userId } }),
    prisma.transaction.count({ where: { userId } }),
    prisma.mileageLog.aggregate({
      _sum: { deduction: true },
      where: {
        userId,
        isBusiness: true,
        date: { gte: new Date(Date.UTC(currentYear, 0, 1)), lt: new Date(Date.UTC(currentYear + 1, 0, 1)) },
      },
    }),
  ]);

  // ---- This year at a glance ------------------------------------------------
  const businessNet = netByYear.get(currentYear) ?? 0; // income - expenses - mileage
  const netIncome = businessNet - homeOfficeThisYear;
  const mileageSaved = Number(mileageAgg._sum.deduction ?? 0);

  const federalRate = user?.estimatedIncomeTaxRatePercent != null ? Number(user.estimatedIncomeTaxRatePercent) : null;
  const taxNet = (netByYear.get(taxYear) ?? 0) - (taxYear === currentYear ? homeOfficeThisYear : (homeOfficeTaxYear ?? 0));
  const taxEstimate = estimateTaxes({
    netBusinessIncome: taxNet,
    year: taxYear,
    federalRatePercent: federalRate,
    residenceCity: user?.residenceCity,
    workCity: user?.workCity,
    rules: taxRules,
  });

  // ---- Pipeline ---------------------------------------------------------------
  const statusCounts = PIPELINE_STATUSES.map((status) => ({
    status,
    count: pipelineDeals.filter((d) => d.status === status).length,
  }));
  const pipelineValue = pipelineDeals.reduce((sum, d) => sum + Number(d.salePrice ?? d.listPrice ?? 0), 0);
  const nextClosings = pipelineDeals.slice(0, 4);

  // Overdue dates already lead "Needs your attention"; Coming up is only
  // what's still ahead, so the two lists never repeat each other.
  const comingUp = upcomingDeadlines.filter((d) => !d.isOverdue);

  const currentNetWorth = netWorthSeries.length > 0 ? netWorthSeries[netWorthSeries.length - 1].netWorth : null;
  const financialPicture = [
    { label: "Personal investments", value: assetBreakdown.total },
    { label: "Real estate pipeline", value: pipelineValue },
  ].filter((p) => p.value > 0);
  const hasMonthlyData = monthlySeries.some((p) => p.income > 0 || p.expenses > 0);

  const setupSteps: SetupStep[] = [
    {
      id: "client",
      title: "Add your first client",
      description: "Everything else hangs off a client — buyers, sellers, renters.",
      actionLabel: "Add a client",
      href: "/clients?new=1",
      done: clientCount > 0,
    },
    {
      id: "transaction",
      title: "Start your first transaction",
      description: "A property you're working on. You don't need an address yet.",
      actionLabel: "Start one",
      href: "/transactions/new",
      done: dealOptions.length > 0,
    },
    {
      id: "money",
      title: "Log some income or an expense",
      description: "This is what becomes your tax report at the end of the year.",
      actionLabel: "Log it",
      href: "/finances/income?new=1",
      done: ledgerCount > 0,
    },
    {
      id: "tax",
      title: "Set your tax rate",
      description: "So we can estimate what you should set aside each quarter, including Michigan and city tax.",
      actionLabel: "Set it",
      href: "/finances/taxes",
      done: federalRate != null,
    },
    {
      id: "home-office",
      title: "Set up your home office",
      description: "Work from home? Measure the room and we'll work out the deduction, the simple way or the detailed way.",
      actionLabel: "Set it up",
      href: "/home-office",
      done: !!user?.homeOffice,
    },
  ];

  const firstName = user?.name?.split(" ")[0] ?? session?.user?.name?.split(" ")[0] ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm text-muted">{todayLabel}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {greeting(part("hour"))}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        {user?.team ? <p className="text-sm text-muted">{user.team.name}</p> : null}
      </div>

      <QuickActions deals={dealOptions.map((d) => ({ id: d.id, propertyAddress: d.propertyAddress ?? "Untitled" }))} />

      <SetupChecklist steps={setupSteps} />

      {/* One card, four numbers. 2 x 2 on a phone instead of four
          screen-wide cards. */}
      <section aria-label={`${currentYear} at a glance`} className="rounded-2xl border border-border bg-background">
        <div className="flex items-baseline justify-between px-4 pt-4 sm:px-5">
          <h2 className="text-sm font-semibold text-foreground">{currentYear} at a glance</h2>
          <Link href="/reports" className="text-xs font-medium text-accent hover:opacity-80">
            Reports
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <Stat
            href="/finances/income"
            label="Net income"
            value={tileMoney(netIncome)}
            sub="Business, after expenses"
            tone={netIncome < 0 ? "danger" : undefined}
          />
          <Stat
            href="/transactions"
            label="Kept from closings"
            value={tileMoney(closedDeals.netCommission)}
            sub={`${closedDeals.count} closed`}
          />
          <Stat href="/mileage" label="Mileage deduction" value={tileMoney(mileageSaved)} sub="Business trips" />
          <Stat
            href="/finances/taxes"
            label={taxPayment ? `${taxPayment.label} taxes due ${formatShort(taxPayment.dueDate)}` : "Estimated taxes"}
            value={taxEstimate.perQuarter > 0 ? tileMoney(taxEstimate.perQuarter) : "$0"}
            sub={
              taxPayment
                ? taxPayment.daysAway <= 14
                  ? `Due in ${taxPayment.daysAway} day${taxPayment.daysAway === 1 ? "" : "s"}`
                  : federalRate == null
                    ? "Add your tax rate"
                    : "Estimate"
                : "Estimate"
            }
            tone={taxPayment && taxPayment.daysAway <= 14 && taxEstimate.perQuarter > 0 ? "warning" : undefined}
          />
        </div>
      </section>

      <AttentionList items={attentionItems} />

      <RecurringReminders items={dueRecurring} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          title="Coming up"
          icon={CalendarClock}
          tone="warning"
          description="Contract deadlines in the next two weeks."
          action={
            comingUp.length > 0 ? (
              <a href="/api/calendar/deadlines" className="text-sm font-medium text-accent hover:opacity-80">
                Add to calendar
              </a>
            ) : null
          }
        >
          {comingUp.length === 0 ? (
            <p className="text-sm text-muted">
              Nothing due. Deadlines you add to a transaction show up here.
            </p>
          ) : (
            <ul className="-my-1 flex flex-col">
              {comingUp.slice(0, 6).map((d) => {
                const date = new Date(`${d.dueDate}T00:00:00`);
                return (
                  <li key={d.id}>
                    <Link
                      href={`/transactions/${d.dealId}?from=home`}
                      className="flex items-center gap-3 rounded-xl py-2 transition-colors hover:bg-surface"
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-center leading-none ${
                          d.isOverdue ? "bg-danger/10 text-danger" : "bg-surface text-foreground"
                        }`}
                      >
                        <span className="text-[10px] font-medium uppercase">
                          {date.toLocaleDateString("en-US", { month: "short" })}
                        </span>
                        <span className="text-base font-semibold">{date.getDate()}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{d.label}</span>
                        <span className="block truncate text-xs text-muted">
                          {d.isOverdue ? "Overdue · " : ""}
                          {d.propertyAddress}
                        </span>
                      </span>
                      <ChevronRight size={16} className="shrink-0 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card
          title="Your pipeline"
          icon={HomeIcon}
          description={
            pipelineDeals.length > 0 ? `${formatCompactCurrency(pipelineValue)} in open deals` : undefined
          }
          action={
            <Link href="/transactions" className="text-sm font-medium text-accent hover:opacity-80">
              All deals
            </Link>
          }
        >
          {pipelineDeals.length === 0 ? (
            <EmptyState
              icon={HomeIcon}
              title="No open deals"
              description="Deals you're working on show here with their status and closing date."
              actionLabel="Start a deal"
              actionHref="/transactions/new"
            />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-2">
                {statusCounts.map((s) => (
                  <div key={s.status} className="rounded-xl bg-surface px-2 py-2 text-center">
                    <p className="text-lg font-semibold tabular-nums text-foreground">{s.count}</p>
                    <p className="text-[11px] leading-tight text-muted">{DEAL_STATUS_LABELS[s.status]}</p>
                  </div>
                ))}
              </div>
              <ul className="-my-1 flex flex-col">
                {nextClosings.map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/transactions/${d.id}?from=home`}
                      className="flex items-center gap-3 rounded-xl py-2 transition-colors hover:bg-surface"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {dealDisplayName(d.propertyAddress, d.client?.name)}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {d.closingDate ? `Closing ${formatShortUtc(d.closingDate)}` : "No closing date yet"}
                          {d.salePrice ?? d.listPrice ? ` · ${formatCompactCurrency(Number(d.salePrice ?? d.listPrice))}` : ""}
                        </span>
                      </span>
                      <Badge tone={DEAL_STATUS_TONES[d.status]}>{DEAL_STATUS_LABELS[d.status]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {hasMonthlyData ? (
          <Card title="Money in & out" icon={TrendingUp} tone="success" description={`${currentYear}, business and personal`}>
            <MonthlyBarChart data={monthlySeries} height={220} />
          </Card>
        ) : null}

        <Card
          title="What you're worth"
          icon={PiggyBank}
          tone="violet"
          description={currentNetWorth !== null ? undefined : "Everything you own, minus what you owe."}
          action={
            <Link href="/finances/investments" className="text-sm font-medium text-accent hover:opacity-80">
              Manage
            </Link>
          }
        >
          {currentNetWorth !== null ? (
            <p className="-mt-3 mb-4 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {formatCurrency(currentNetWorth)}
            </p>
          ) : null}
          {netWorthSeries.length >= 2 ? (
            <NetWorthChart data={netWorthSeries} height={220} />
          ) : financialPicture.length > 0 ? (
            <BreakdownDonutChart data={financialPicture} />
          ) : (
            <EmptyState
              icon={PiggyBank}
              title="Nothing to show yet"
              description="Add savings, a retirement account, or a property you own and this becomes a picture of your whole financial life."
              actionLabel="Add what you own"
              actionHref="/finances/investments"
            />
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({
  href,
  label,
  value,
  sub,
  tone,
}: {
  href: string;
  label: string;
  value: string;
  sub?: string;
  tone?: "danger" | "warning";
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 flex-col gap-0.5 border-border px-4 py-3 transition-colors hover:bg-surface sm:px-5 sm:py-4 [&:nth-child(-n+2)]:border-b lg:[&:nth-child(-n+2)]:border-b-0 odd:border-r lg:border-r lg:last:border-r-0"
    >
      <span className="line-clamp-2 text-xs text-muted">{label}</span>
      <span
        className={`truncate text-lg font-semibold tabular-nums tracking-tight sm:text-xl ${
          tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-foreground"
        }`}
      >
        {value}
      </span>
      {sub ? <span className="truncate text-xs text-muted">{sub}</span> : null}
    </Link>
  );
}

function formatShort(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatShortUtc(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** Full dollars and cents, unless it's a seven-figure amount that won't fit a tile. */
function tileMoney(value: number): string {
  return Math.abs(value) >= 1_000_000 ? formatCompactCurrency(value) : formatCurrency(value);
}
