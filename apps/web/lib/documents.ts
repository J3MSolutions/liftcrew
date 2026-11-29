import { isMissingRelation, type DocumentDelivery, type DocumentRequest, type DocumentType } from '@liftcrew/shared';
import { createClient } from './supabase/server';

export interface CompanyDocument extends DocumentRequest {
  moverName: string;
}

/** True when the documents migration has not been applied to this database yet. */
export function documentsUnavailable(error: { message?: string; code?: string } | null): boolean {
  return isMissingRelation(error, 'document_requests');
}

export async function openDocumentCount(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from('document_requests')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'open');
  if (documentsUnavailable(error)) return 0;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function listCompanyDocuments(): Promise<{ rows: CompanyDocument[]; missing: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('document_requests')
    .select('*, movers!document_requests_mover_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (documentsUnavailable(error)) return { rows: [], missing: true };
  if (error) throw new Error(error.message);
  type Raw = DocumentRequest & { movers: { full_name: string } | { full_name: string }[] | null };
  const rows = ((data ?? []) as Raw[]).map((row) => {
    const mover = Array.isArray(row.movers) ? row.movers[0] : row.movers;
    return {
      id: row.id,
      company_id: row.company_id,
      mover_id: row.mover_id,
      doc_type: row.doc_type as DocumentType,
      tax_year: row.tax_year,
      note: row.note,
      status: row.status,
      delivery: row.delivery as DocumentDelivery | null,
      ready_note: row.ready_note,
      created_at: row.created_at,
      ready_at: row.ready_at,
      moverName: mover?.full_name ?? 'Mover',
    };
  });
  return { rows, missing: false };
}
