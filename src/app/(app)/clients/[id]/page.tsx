import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { teamSharedFilter } from "@/lib/authorization";
import { CLIENT_SOURCE_LABELS, CLIENT_STAGE_LABELS, CLIENT_STAGE_TONES } from "@/lib/client-categories";
import { Badge } from "@/components/ui/badge";
import { ClientForm, type ClientFormValues } from "../client-form";
import { DeleteClientButton } from "./delete-client-button";
import { DealForm } from "@/app/(app)/transactions/transaction-form";
import { DEAL_SIDE_LABELS, DEAL_STATUS_LABELS, DEAL_STATUS_TONES, dealDisplayName } from "@/app/(app)/transactions/types";
import { ClientDocuments } from "./client-documents";
import { SendFormWidget, type SendableTemplate } from "./send-form-widget";
import { FormSubmissionList } from "../form-submission-list";
import { SendPortalAccessButton } from "./send-portal-access-button";
import { DetailTabs } from "@/components/ui/detail-tabs";
import { E_SIGNATURE_ENABLED } from "@/lib/features";
import type { DocumentDTO } from "../types";
import type { FormSubmissionSummaryDTO } from "@/app/(app)/forms/templates/types";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();

  const client = await prisma.client.findFirst({
    where: { id, userId: session!.user.id },
  });

  if (!client) notFound();

  const [deals, documents, formTemplates, formSubmissions] = await Promise.all([
    prisma.deal.findMany({
      where: { clientId: client.id, userId: session!.user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.document.findMany({
      where: { clientId: client.id, userId: session!.user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.formTemplate.findMany({
      where: teamSharedFilter(session!.user),
      include: { signers: { orderBy: { order: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.formSubmission.findMany({
      where: { clientId: client.id, userId: session!.user.id },
      include: { formTemplate: true, signers: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const sendableTemplates: SendableTemplate[] = formTemplates
    .filter((t) => t.signers.length > 0)
    .map((t) => ({
      id: t.id,
      name: t.name,
      signers: t.signers.map((s) => ({ id: s.id, order: s.order, label: s.label })),
    }));

  const documentDtos: DocumentDTO[] = documents.map((d) => ({
    id: d.id,
    fileName: d.fileName,
    mimeType: d.mimeType,
    size: d.size,
    clientId: d.clientId,
    dealId: d.dealId,
    createdAt: d.createdAt.toISOString(),
    visibleToClient: d.visibleToClient,
  }));

  const dealOptions = deals.map((d) => ({ id: d.id, propertyAddress: dealDisplayName(d.propertyAddress) }));

  const formSubmissionDtos: FormSubmissionSummaryDTO[] = formSubmissions.map((s) => ({
    id: s.id,
    templateName: s.formTemplate.name,
    status: s.status,
    createdAt: s.createdAt.toISOString(),
    clientId: s.clientId,
    clientName: client.name,
    signers: s.signers
      .map((signer) => ({ id: signer.id, name: signer.name, status: signer.status, order: signer.order }))
      .sort((a, b) => a.order - b.order),
  }));

  const defaultValues: ClientFormValues = {
    id: client.id,
    name: client.name,
    email: client.email ?? "",
    phone: client.phone ?? "",
    notes: client.notes ?? "",
    street: client.street ?? "",
    city: client.city ?? "",
    state: client.state ?? "",
    zip: client.zip ?? "",
    source: client.source ?? "",
    stage: client.stage,
    emailDeadlineReminders: client.emailDeadlineReminders,
  };

  const tabs = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <section className="rounded-2xl border border-border bg-background p-6 sm:p-8">
          <h2 className="mb-6 text-base font-semibold text-foreground">Contact info</h2>
          <div className="max-w-md">
            <ClientForm key={client.updatedAt.toISOString()} defaultValues={defaultValues} />
          </div>
        </section>
      ),
    },
    {
      id: "properties",
      label: "Properties",
      content: (
        <section className="rounded-2xl border border-border bg-background p-6 sm:p-8">
          <h2 className="mb-6 text-base font-semibold text-foreground">Properties &amp; offers</h2>

          {deals.length === 0 ? (
            <p className="mb-6 text-sm text-muted">
              No properties or offers yet for {client.name}. Add one below.
            </p>
          ) : (
            <div className="mb-6 flex flex-col gap-2">
              {deals.map((deal) => (
                <Link
                  key={deal.id}
                  href={`/transactions/${deal.id}?from=client`}
                  className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3 hover:border-accent"
                >
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-foreground">
                      {dealDisplayName(deal.propertyAddress)}
                    </span>
                    <span className="text-sm text-muted">{DEAL_SIDE_LABELS[deal.side]}</span>
                  </div>
                  <Badge tone={DEAL_STATUS_TONES[deal.status]}>{DEAL_STATUS_LABELS[deal.status]}</Badge>
                </Link>
              ))}
            </div>
          )}

          <div className="max-w-md border-t border-border pt-6">
            <h3 className="mb-4 text-sm font-semibold text-foreground">Add a deal</h3>
            <DealForm lockedClientId={client.id} />
          </div>
        </section>
      ),
    },
    {
      id: "documents",
      label: "Documents",
      content: (
        <section className="rounded-2xl border border-border bg-background p-6 sm:p-8">
          <h2 className="mb-6 text-base font-semibold text-foreground">Documents</h2>
          <ClientDocuments clientId={client.id} documents={documentDtos} deals={dealOptions} />
        </section>
      ),
    },
    {
      id: "sharing",
      label: "Sharing",
      content: (
        <>
          <section className="rounded-2xl border border-border bg-background p-6 sm:p-8">
            <h2 className="mb-1 text-base font-semibold text-foreground">Client portal</h2>
            <p className="mb-4 text-sm text-muted">
              {client.name} can see where their properties stand, their key dates, and any
              document you&apos;ve left visible. No password — they sign in at{" "}
              <span className="font-medium text-foreground">realtylabz.com/portal</span> with
              their email, or use a link you send.
            </p>
            <p className="mb-6 text-sm text-muted">
              {!client.email
                ? "Add an email address in Overview so they can sign in and get reminders."
                : client.emailDeadlineReminders
                  ? `Deadline reminders go to ${client.email} 3 days before and the day before. You're copied on each.`
                  : "Deadline reminder emails are turned off for this client (change it in Overview)."}
            </p>
            <SendPortalAccessButton clientId={client.id} hasEmail={!!client.email} />
          </section>

          {E_SIGNATURE_ENABLED || formSubmissionDtos.length > 0 ? (
            <section className="rounded-2xl border border-border bg-background p-6 sm:p-8">
              <h2 className="mb-6 text-base font-semibold text-foreground">Forms</h2>

              {formSubmissionDtos.length > 0 ? (
                <div className="mb-6">
                  <FormSubmissionList submissions={formSubmissionDtos} />
                </div>
              ) : null}

              {E_SIGNATURE_ENABLED ? (
                <div className="max-w-md border-t border-border pt-6">
                  <h3 className="mb-4 text-sm font-semibold text-foreground">Send a form to sign</h3>
                  <SendFormWidget
                    client={{ id: client.id, name: client.name, email: client.email }}
                    templates={sendableTemplates}
                    deals={dealOptions}
                  />
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link
          href="/clients"
          className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-foreground"
        >
          ← Back to Clients
        </Link>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight text-foreground">{client.name}</h1>
          <Badge tone={CLIENT_STAGE_TONES[client.stage]}>{CLIENT_STAGE_LABELS[client.stage]}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted">
          Contact info, properties, and documents for this client.
          {client.source ? ` Source: ${CLIENT_SOURCE_LABELS[client.source]}.` : ""}
        </p>
      </div>

      <DetailTabs tabs={tabs} />

      <section className="rounded-2xl border border-border bg-background p-6 sm:p-8">
        <h2 className="mb-3 text-base font-semibold text-foreground">Danger zone</h2>
        <p className="mb-4 text-sm text-muted">
          Deleting a client keeps their deals and documents, just unlinked.
        </p>
        <DeleteClientButton clientId={client.id} clientName={client.name} />
      </section>
    </div>
  );
}
