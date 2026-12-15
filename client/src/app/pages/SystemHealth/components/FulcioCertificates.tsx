import type { CertificateInfo } from "@app/client";
import { Alert, Content, Spinner, Title } from "@patternfly/react-core";
import { formatTimeRemaining } from "./ExpiringTrustAssets";
import "./FulcioCertificates.css";

interface FulcioCertificatesProps {
  certificates?: CertificateInfo[];
  isFetching: boolean;
  fetchError?: unknown;
}

const roleLabel = (role: CertificateInfo["role"] | undefined) => {
  switch (role) {
    case "root":
      return "Root CA";
    case "intermediate":
      return "Intermediate CA";
    case "leaf":
      return "Leaf certificate";
    default:
      return "Certificate";
  }
};

const certificateStatus = (certificate: CertificateInfo, now: number) => {
  // The service-window status and the X.509 expiration have different meanings.
  // Preserve revoked/pending even if the certificate's expiration is in the past.
  if (certificate.status === "revoked") return { label: "Revoked", tone: "danger" } as const;
  if (certificate.status === "pending") return { label: "Pending", tone: "muted" } as const;
  const expiry = Date.parse(certificate.certExpiration);
  if (certificate.status === "expired" || (Number.isFinite(expiry) && expiry <= now)) {
    return { label: "Expired", tone: "danger" } as const;
  }
  if (certificate.status !== "active" && certificate.status !== "expiring") {
    return { label: "Status unavailable", tone: "muted" } as const;
  }
  if (!Number.isFinite(expiry)) return { label: "Expiry unavailable", tone: "muted" } as const;
  return {
    label: `Valid · ${formatTimeRemaining(certificate.certExpiration, certificate.status, now)} left`,
    tone: certificate.status === "expiring" ? "warning" : "success",
  } as const;
};

interface CertificateRow {
  certificate: CertificateInfo;
  key: string;
}

const CertificateList: React.FC<{ rows: CertificateRow[]; now: number; label: string }> = ({ rows, now, label }) => (
  <ul className="fulcio-certificates__list" aria-label={label}>
    {rows.map(({ certificate, key }) => {
      const status = certificateStatus(certificate, now);
      return (
        <li className="fulcio-certificates__item" key={key}>
          <details className="fulcio-certificates__details">
            <summary
              className="fulcio-certificates__row"
              aria-label={`Certificate details for ${certificate.target}: ${roleLabel(certificate.role)}, ${status.label}`}
            >
              <span>{roleLabel(certificate.role)}</span>
              <span className={`fulcio-certificates__status fulcio-certificates__status--${status.tone}`}>
                {status.label}
              </span>
            </summary>
            <dl>
              <dt>Target</dt>
              <dd>{certificate.target}</dd>
              <dt>Subject</dt>
              <dd>{certificate.subject}</dd>
              <dt>Issuer</dt>
              <dd>{certificate.issuer}</dd>
              <dt>Expires</dt>
              <dd>{certificate.certExpiration}</dd>
              {certificate.validForStart && (
                <>
                  <dt>Trust window starts</dt>
                  <dd>{certificate.validForStart}</dd>
                </>
              )}
              {certificate.validForEnd && (
                <>
                  <dt>Trust window ends</dt>
                  <dd>{certificate.validForEnd}</dd>
                </>
              )}
            </dl>
          </details>
        </li>
      );
    })}
  </ul>
);

export const FulcioCertificates: React.FC<FulcioCertificatesProps> = ({ certificates, isFetching, fetchError }) => {
  const fulcioCertificates = certificates?.filter((certificate) => certificate.type?.toLowerCase() === "fulcio");
  const occurrences = new Map<string, number>();
  const rows = fulcioCertificates?.map((certificate) => {
    const identity = JSON.stringify([
      certificate.target,
      certificate.serialNumber,
      certificate.chainIndex,
      certificate.subject,
      certificate.certExpiration,
    ]);
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return { certificate, key: `${identity}-${occurrence}` };
  });
  const now = Date.now();
  const currentRows = rows?.filter(({ certificate }) =>
    ["success", "warning"].includes(certificateStatus(certificate, now).tone),
  );
  const otherRows = rows?.filter((row) => !currentRows?.includes(row));

  return (
    <section aria-labelledby="fulcio-certificates-title">
      <Title headingLevel="h4" id="fulcio-certificates-title" className="system-health-service-detail__section-title">
        Certificate chain
      </Title>
      {certificates === undefined ? (
        isFetching ? (
          <Spinner aria-label="Loading trusted Fulcio certificates" />
        ) : (
          <Alert isInline variant="warning" title="Unable to load trusted Fulcio certificates" />
        )
      ) : (
        <>
          {Boolean(fetchError) && (
            <Alert isInline variant="warning" title="Unable to refresh trusted Fulcio certificates">
              Showing the last available certificate information.
            </Alert>
          )}
          {rows?.length ? (
            <>
              {currentRows?.length ? (
                <CertificateList rows={currentRows} now={now} label="In-service Fulcio certificates" />
              ) : (
                <Content component="p">
                  No in-service Fulcio certificates found in the configured trust targets.
                </Content>
              )}
              {Boolean(otherRows?.length) && (
                <details className="fulcio-certificates__other">
                  <summary>Other certificates ({otherRows?.length})</summary>
                  <CertificateList rows={otherRows ?? []} now={now} label="Other Fulcio certificates" />
                </details>
              )}
              <Content component="small" className="fulcio-certificates__description">
                Trust-target certificates may belong to different chains, not necessarily the active service chain.
              </Content>
            </>
          ) : (
            <Content component="p">No Fulcio certificates found in the configured trust targets.</Content>
          )}
        </>
      )}
    </section>
  );
};
