import { COPY } from '@liftcrew/shared';
import type { Metadata } from 'next';
import { DocumentBoard } from '@/components/documents/DocumentBoard';
import { requireCompany } from '@/lib/auth';
import { listCompanyDocuments } from '@/lib/documents';

export const metadata: Metadata = { title: 'Document requests' };

export default async function DocumentsPage() {
  const { company } = await requireCompany();
  const { rows, missing } = await listCompanyDocuments();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Document requests</h1>
          <p className="muted">
            Movers you&apos;ve employed can ask you for tax and pay documents. Deliver them through your payroll
            provider as usual, then tell the mover where to find them here.
          </p>
        </div>
      </div>
      <p className="sr-only">{COPY.documentsCompany}</p>
      <DocumentBoard
        rows={rows}
        missing={missing}
        portalName={company.payroll_portal_name}
        portalUrl={company.payroll_portal_url}
      />
    </>
  );
}
