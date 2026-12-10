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
  if (certificate.status === "revoked") return "Revoked";
  if (certificate.status === "pending") return "Pending";
  const expiry = Date.parse(certificate.certExpiration);
  if (certificate.status === "expired" || (Number.isFinite(expiry) && expiry <= now)) return "Expired";
  if (certificate.status !== "active" && certificate.status !== "expiring") return "Status unavailable";
  const status = certificate.status === "active" ? "Active" : "Expiring";
  if (!Number.isFinite(expiry)) return `${status} · expiry unavailable`;
  return `${status} · ${formatTimeRemaining(certificate.certExpiration, certificate.status, now)} left`;
};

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

  return (
    <section aria-labelledby="fulcio-certificates-title">
      <Title headingLevel="h4" id="fulcio-certificates-title" className="system-health-service-detail__section-title">
        Certificate chain
      </Title>
      <Content component="small" className="fulcio-certificates__description">
        Certificates from trust targets may belong to different chains and may not represent the active service chain.
      </Content>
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
            <ul className="fulcio-certificates__list">
              {rows.map(({ certificate, key }) => (
                <li className="fulcio-certificates__item" key={key}>
                  <div className="fulcio-certificates__row">
                    <div>
                      <div>{roleLabel(certificate.role)}</div>
                      <div className="fulcio-certificates__target">{certificate.target}</div>
                    </div>
                    <span className="fulcio-certificates__status">{certificateStatus(certificate, now)}</span>
                  </div>
                  <details className="fulcio-certificates__details">
                    <summary>Certificate details for {certificate.target}</summary>
                    <dl>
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
              ))}
            </ul>
          ) : (
            <Content component="p">No Fulcio certificates found in the configured trust targets.</Content>
          )}
        </>
      )}
    </section>
  );
};
