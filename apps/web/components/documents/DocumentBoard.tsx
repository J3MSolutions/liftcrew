'use client';

import { COPY, DOCUMENT_DELIVERIES, firstName, fmtStamp } from '@liftcrew/shared';
import type { DocumentDelivery } from '@liftcrew/shared';
import Link from 'next/link';
import { useState } from 'react';
import type { CompanyDocument } from '@/lib/documents';
import { Modal } from '../Modal';
import { Avatar } from '../Pills';
import { useRpc } from '../useRpc';

const HOW: Record<DocumentDelivery, string> = {
  portal: 'In the payroll portal',
  email: 'Emailed to the mover',
  mail: 'Mailed to the mover',
};

export function DocumentBoard({
  rows,
  missing,
  portalName,
  portalUrl,
}: {
  rows: CompanyDocument[];
  missing: boolean;
  portalName: string | null;
  portalUrl: string | null;
}) {
  const [readyFor, setReadyFor] = useState<CompanyDocument | null>(null);
  const open = rows.filter((r) => r.status === 'open');
  const done = rows.filter((r) => r.status === 'ready');
  const portalReady = Boolean(portalName && portalUrl && /^https:\/\//.test(portalUrl));

  return (
    <>
      <div className="private" style={{ marginBottom: 8 }}>
        <div>
          <b>Don&apos;t upload documents to LiftCrew.</b> {COPY.documentsCompany}{' '}
          {portalReady ? (
            <>
              Movers are pointed to your <b>{portalName}</b>.{' '}
              <Link href="/settings#portal">Change portal</Link>
            </>
          ) : (
            <>
              <Link href="/settings#portal">Add your payroll portal</Link> so you can point movers there.
            </>
          )}
        </div>
      </div>

      {missing ? (
        <div className="empty">
          <p>Document requests aren&apos;t in this database yet.</p>
          <p className="small">
            In the Supabase SQL editor, run <span className="mono">supabase/migrations/20261129000000_documents.sql</span>, then refresh.
          </p>
        </div>
      ) : (
        <>
          <h2 className="section-label">Waiting on you</h2>
          <div className="crew">
            {open.length ? (
              open.map((r) => (
                <div className="crew-row" key={r.id}>
                  <div className="who-line">
                    <Avatar name={r.moverName} />
                    <div>
                      <b>{r.moverName}</b> <span className="muted small">asked {fmtStamp(r.created_at)}</span>
                      <div>{r.doc_type} · {r.tax_year}</div>
                      {r.note ? <p className="muted small" style={{ marginTop: 4 }}>&ldquo;{r.note}&rdquo;</p> : null}
                    </div>
                  </div>
                  <button type="button" className="btn sm" onClick={() => setReadyFor(r)}>Mark ready</button>
                </div>
              ))
            ) : (
              <div className="empty">No open requests.</div>
            )}
          </div>

          <h2 className="section-label">Already delivered</h2>
          <div className="crew">
            {done.length ? (
              done.map((r) => (
                <div className="crew-row" key={r.id}>
                  <div>
                    <b>{r.moverName}</b>
                    <div className="muted small">
                      {r.doc_type} {r.tax_year}
                      {r.delivery ? ` · ${HOW[r.delivery]}` : ''}
                      {r.ready_at ? ` · ${fmtStamp(r.ready_at)}` : ''}
                    </div>
                  </div>
                  <span className="pill ok">Ready</span>
                </div>
              ))
            ) : (
              <div className="empty">Nothing delivered yet.</div>
            )}
          </div>
        </>
      )}

      {readyFor ? (
        <ReadyModal
          request={readyFor}
          portalReady={portalReady}
          portalName={portalName}
          onClose={() => setReadyFor(null)}
        />
      ) : null}
    </>
  );
}

function ReadyModal({
  request,
  portalReady,
  portalName,
  onClose,
}: {
  request: CompanyDocument;
  portalReady: boolean;
  portalName: string | null;
  onClose: () => void;
}) {
  const { run, busy } = useRpc();
  const first = firstName(request.moverName);
  const [delivery, setDelivery] = useState<DocumentDelivery>(portalReady ? 'portal' : 'email');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (delivery === 'portal' && !portalReady) {
      setError('Add your payroll portal in Settings first, or choose email or mail.');
      return;
    }
    setError(null);
    const res = await run(
      'mark_document_ready',
      { p_request: request.id, p_delivery: delivery, p_note: note.trim() || null },
      `${first} can see where to get it.`,
    );
    if (res.ok) onClose();
    else setError(res.message);
  }

  return (
    <Modal
      title={`${request.doc_type} for ${request.moverName}`}
      subtitle={`Tax year ${request.tax_year} · asked ${fmtStamp(request.created_at)}`}
      onClose={onClose}
    >
      <p>First deliver it the way you normally do. Then tell {first} where it is. Don&apos;t attach the file here.</p>
      <div className="field">
        <label htmlFor="ff-how">Where is it?</label>
        <select id="ff-how" value={delivery} onChange={(e) => setDelivery(e.target.value as DocumentDelivery)}>
          {DOCUMENT_DELIVERIES.map((d) => (
            <option key={d.key} value={d.key} disabled={d.key === 'portal' && !portalReady}>
              {d.key === 'portal' && portalName ? `In our ${portalName}` : d.label}
              {d.key === 'portal' && !portalReady ? ' (add a portal in Settings)' : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ff-note">Note for {first} (optional)</label>
        <input
          id="ff-note" maxLength={140} value={note} placeholder="Example: Under Documents › Tax forms"
          onChange={(e) => setNote(e.target.value)}
        />
        <span className="hint">Don&apos;t include ID or account numbers. LiftCrew blocks them.</span>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="row end">
        <button type="button" className="btn quiet" onClick={onClose}>Cancel</button>
        <button type="button" className="btn" disabled={busy !== null} onClick={submit}>
          {busy ? 'Saving…' : `Tell ${first}`}
        </button>
      </div>
    </Modal>
  );
}
