import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';
import {
  COPY,
  DOCUMENT_TYPES,
  containsSensitiveNumber,
  documentYears,
  fmtStamp,
  friendlyError,
  type DocumentDelivery,
  type DocumentType,
} from '@liftcrew/shared';
import { Sheet } from '../../src/components/Sheet';
import { useToast } from '../../src/components/Toast';
import {
  Button,
  Empty,
  ErrorBox,
  Field,
  Loading,
  Notice,
  PageHead,
  Panel,
  Pill,
  RadioGroup,
  Row,
  Screen,
  SectionLabel,
  Stack,
  T,
} from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { loadDocuments, type EmployerPortal, type MoverDocument } from '../../src/lib/queries';
import { rpc } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';

const MOVER_HOW: Record<DocumentDelivery, string> = {
  portal: 'In the payroll portal',
  email: 'Emailed to you',
  mail: 'Mailed to you',
};

export default function DocumentsScreen() {
  const { mover } = useAuth();
  const moverId = mover?.id ?? null;
  const toast = useToast();
  const loader = useCallback(() => loadDocuments(moverId!), [moverId]);
  const { data, loading, refreshing, error, refresh, reload } = useLoad(loader, moverId);
  const [asking, setAsking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const years = documentYears();
  const waiting = data?.requests.filter((r) => r.status === 'open') ?? [];
  const ready = data?.requests.filter((r) => r.status === 'ready') ?? [];
  const readyYears = [...new Set(ready.map((r) => r.tax_year))].sort((a, b) => b - a);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <PageHead
        title="Documents"
        sub="Your tax and pay documents from the companies you've worked for, and where to find each one."
      />
      <Notice kind="kraft" title="LiftCrew never stores tax documents.">
        {COPY.documentsMover}
      </Notice>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      {loading ? (
        <Loading label="Loading documents" />
      ) : data ? (
        <>
          {!data.available ? (
            <Notice kind="warn" title="Requests aren't available yet">
              You can still open a company's payroll portal below. Asking for a specific document needs a database update from LiftCrew.
            </Notice>
          ) : (
            <Button
              title="Request a document"
              onPress={() => {
                if (!data.employers.length) {
                  setActionError('You can request documents once a company has employed you through LiftCrew.');
                  return;
                }
                setActionError(null);
                setAsking(true);
              }}
            />
          )}

          {data.employers.length ? (
            <>
              <SectionLabel>Where to get them</SectionLabel>
              {data.employers.map((e) => (
                <EmployerCard key={e.id} employer={e} />
              ))}
            </>
          ) : null}

          {data.available && waiting.length ? (
            <>
              <SectionLabel>Waiting on the company</SectionLabel>
              {waiting.map((r) => (
                <Panel key={r.id}>
                  <T kind="bold">{`${r.doc_type} · ${r.tax_year}`}</T>
                  <T kind="smallMuted">{`${r.companyName} · asked ${fmtStamp(r.created_at)}`}</T>
                  <Row>
                    <Pill kind="warn">Requested</Pill>
                  </Row>
                </Panel>
              ))}
            </>
          ) : null}

          {readyYears.map((year) => (
            <View key={year}>
              <SectionLabel>{String(year)}</SectionLabel>
              {ready
                .filter((r) => r.tax_year === year)
                .map((r) => (
                  <ReadyCard key={r.id} doc={r} />
                ))}
            </View>
          ))}
          {data.available && !waiting.length && !ready.length ? (
            <Empty>Nothing ready yet. Request a document from a company you've worked for.</Empty>
          ) : null}
        </>
      ) : null}

      <RequestSheet
        visible={asking}
        employers={data?.employers ?? []}
        years={years}
        onClose={() => setAsking(false)}
        onDone={async (company) => {
          setAsking(false);
          toast(`Request sent to ${company}. You'll see where to get it once they reply.`);
          await reload();
        }}
      />
    </Screen>
  );
}

function EmployerCard({ employer }: { employer: EmployerPortal }) {
  const url = employer.portalUrl && /^https:\/\//.test(employer.portalUrl) ? employer.portalUrl : null;
  return (
    <Panel>
      <T kind="bold">{employer.name}</T>
      <T kind="smallMuted">
        {employer.portalName && url
          ? `Get tax forms and pay stubs from ${employer.portalName}.`
          : `${employer.name} hasn't added a payroll portal yet. Ask them directly. LiftCrew doesn't take the file.`}
      </T>
      {url && employer.portalName ? (
        <Button title={`Open ${employer.portalName}`} kind="quiet" small onPress={() => Linking.openURL(url)} />
      ) : null}
    </Panel>
  );
}

function ReadyCard({ doc }: { doc: MoverDocument }) {
  const how = doc.delivery ? MOVER_HOW[doc.delivery] : 'Ready';
  const where =
    doc.delivery === 'portal' && doc.portalName
      ? `Get it from ${doc.companyName}'s ${doc.portalName}`
      : doc.delivery === 'email'
        ? `${doc.companyName} emailed it to you`
        : doc.delivery === 'mail'
          ? `${doc.companyName} mailed it to you`
          : how;
  const url = doc.delivery === 'portal' && doc.portalUrl && /^https:\/\//.test(doc.portalUrl) ? doc.portalUrl : null;
  return (
    <Panel>
      <T kind="bold">{doc.doc_type}</T>
      <T kind="smallMuted">
        {`${where}${doc.ready_at ? ` · ${fmtStamp(doc.ready_at)}` : ''}${doc.ready_note ? ` · ${doc.ready_note}` : ''}`}
      </T>
      <Row>
        {url && doc.portalName ? (
          <Button title={`Open ${doc.portalName}`} kind="quiet" small onPress={() => Linking.openURL(url)} />
        ) : (
          <Pill kind="plain">{how}</Pill>
        )}
        <Pill kind="ok">Ready</Pill>
      </Row>
    </Panel>
  );
}

function RequestSheet({
  visible,
  employers,
  years,
  onClose,
  onDone,
}: {
  visible: boolean;
  employers: EmployerPortal[];
  years: number[];
  onClose: () => void;
  onDone: (companyName: string) => void;
}) {
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [docType, setDocType] = useState<DocumentType>('W-2');
  const [year, setYear] = useState(String(years[1] ?? years[0] ?? new Date().getFullYear() - 1));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picked = employers.find((e) => e.id === (companyId ?? employers[0]?.id)) ?? null;

  const close = () => {
    setError(null);
    setNote('');
    onClose();
  };

  async function submit() {
    if (!picked) return setError('You can request documents once a company has employed you through LiftCrew.');
    const body = note.trim();
    if (body && containsSensitiveNumber(body)) return setError(COPY.sensitive);
    if (body.length > 280) return setError('Keep the note under 280 characters.');
    setError(null);
    setBusy(true);
    try {
      await rpc('request_document', {
        p_company: picked.id,
        p_type: docType,
        p_year: Number(year),
        p_note: body || null,
      });
      setNote('');
      onDone(picked.name);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={close} title="Request a document" sub="The company is notified and tells you where to get it.">
      <Stack gap={14}>
        <RadioGroup
          label="Company"
          options={employers.map((e) => e.name)}
          value={picked?.name ?? null}
          onChange={(name) => setCompanyId(employers.find((e) => e.name === name)?.id ?? null)}
        />
        <RadioGroup label="Document" options={DOCUMENT_TYPES} value={docType} onChange={setDocType} />
        <RadioGroup label="Tax year" options={years.map(String)} value={year} onChange={setYear} />
        <Field
          label="Note for the company (optional)"
          value={note}
          onChangeText={setNote}
          hint="Don't include your Social Security number. The company already has it. Employers must furnish W-2s by January 31 each year."
          maxLength={280}
          multiline
        />
        {error ? <ErrorBox message={error} /> : null}
        <Row style={{ justifyContent: 'flex-end' }}>
          <Button title="Cancel" kind="quiet" onPress={close} />
          <Button title="Send request" busy={busy} onPress={submit} />
        </Row>
      </Stack>
    </Sheet>
  );
}
