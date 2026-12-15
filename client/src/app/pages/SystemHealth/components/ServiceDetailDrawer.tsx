import type { CertificateInfo, ProbeSample, ServiceHealth } from "@app/client";
import { PageDrawerContent } from "@app/components/PageDrawerContext";
import {
  Alert,
  Button,
  EmptyState,
  EmptyStateBody,
  EmptyStateVariant,
  Flex,
  FlexItem,
  Label,
  Spinner,
  Stack,
  StackItem,
  Title,
  type DrawerPanelContentProps,
} from "@patternfly/react-core";
import { useMemo } from "react";
import { ExclamationCircleIcon } from "@patternfly/react-icons";
import { ServiceProbeHistory } from "./ServiceProbeHistory";
import { FulcioCertificates } from "./FulcioCertificates";
import { StatusDot } from "./StatusDot";
import { formatRelativeTime, statusLabel, statusToSeverity, type ServiceStatus } from "../utils";
import "./ServiceDetailDrawer.css";

export interface ServiceDetailInfo {
  id: ServiceHealth["name"];
  name: string;
  status: ServiceStatus;
  details?: ServiceHealth;
}

interface ServiceDetailDrawerProps {
  children: React.ReactNode;
  service?: ServiceDetailInfo;
  isExpanded: boolean;
  onClose: () => void;
  isLoading?: boolean;
  fetchError?: unknown;
  history?: ProbeSample[];
  historyUpdatedAt?: string | null;
  historyWindowSeconds?: number;
  isFetchingHistory?: boolean;
  historyError?: unknown;
  certificates?: CertificateInfo[];
  isFetchingCertificates?: boolean;
  certificatesError?: unknown;
  runbookUrl?: string | null;
}

const serviceImpact: Record<ServiceDetailInfo["id"], string> = {
  fulcio: "Certificate issuance and signing trust are affected.",
  rekor: "Transparency log writes and searches are affected.",
  tuf: "Trusted artifact verification is affected.",
  ctlog: "Certificate transparency checks are affected.",
  trillian: "Transparency log storage is affected.",
  tsa: "Signed timestamp issuance is affected.",
};

const isSafeEndpointUrl = (url: string) => {
  try {
    const { protocol } = new URL(url);
    return protocol === "https:";
  } catch {
    return false;
  }
};

const isSafeRunbookUrl = (url: string) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

const isPastTimestamp = (value: string) => {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp <= Date.now();
};

const serviceStatusSummary = (service: ServiceDetailInfo) => {
  if (service.status === "healthy") return undefined;

  const details = service.details;
  const detailsSummary: string[] = [];
  if (details?.lastSuccessfulProbe && isPastTimestamp(details.lastSuccessfulProbe)) {
    detailsSummary.push(`Last observed healthy ${formatRelativeTime(details.lastSuccessfulProbe)}.`);
  }
  if (details?.consecutiveFailures) {
    detailsSummary.push(`${details.consecutiveFailures} consecutive unhealthy observations.`);
  }
  detailsSummary.push(
    service.status === "unhealthy"
      ? serviceImpact[service.id]
      : "The service health could not be determined from the available data.",
  );

  return detailsSummary.join(" ");
};

export const ServiceDetailDrawer: React.FC<ServiceDetailDrawerProps> = ({
  children,
  service,
  isExpanded,
  onClose,
  isLoading = false,
  fetchError,
  history,
  historyUpdatedAt,
  historyWindowSeconds,
  isFetchingHistory = false,
  historyError,
  certificates,
  isFetchingCertificates = false,
  certificatesError,
  runbookUrl,
}) => {
  const statusSummary = service ? serviceStatusSummary(service) : undefined;
  const drawerPanelContentProps = useMemo<Partial<DrawerPanelContentProps>>(
    () => ({
      id: "system-health-service-detail-drawer",
      "aria-label": "Service details",
      minSize: "320px",
      focusTrap: { enabled: true },
      onKeyDown: (event) => {
        if (event.key === "Escape") onClose();
      },
    }),
    [onClose],
  );

  return (
    <>
      {children}
      <PageDrawerContent
        isExpanded={isExpanded}
        onCloseClick={onClose}
        pageKey="system-health"
        drawerPanelContentProps={drawerPanelContentProps}
      >
        <Stack hasGutter className="system-health-service-detail">
          <StackItem>
            <Title headingLevel="h2" className="system-health-service-detail__eyebrow">
              Service detail
            </Title>
            <Flex alignItems={{ default: "alignItemsCenter" }} spaceItems={{ default: "spaceItemsSm" }}>
              <FlexItem>
                <StatusDot size={12} severity={service ? statusToSeverity(service.status) : "info"} />
              </FlexItem>
              <FlexItem>
                <Title headingLevel="h3">{service?.name ?? "Service details"}</Title>
              </FlexItem>
              {service && (
                <FlexItem>
                  <Label
                    isCompact
                    color={service.status === "healthy" ? "green" : service.status === "unhealthy" ? "red" : "grey"}
                  >
                    {statusLabel(service.status)}
                  </Label>
                </FlexItem>
              )}
            </Flex>
          </StackItem>
          {isLoading && !service ? (
            <Spinner aria-label="Loading service details" />
          ) : !service ? (
            fetchError ? (
              <Alert variant="danger" title="Unable to load service details">
                The service information could not be retrieved. Try refreshing System Health.
              </Alert>
            ) : (
              <EmptyState
                variant={EmptyStateVariant.sm}
                titleText="No service selected"
                headingLevel="h3"
                icon={ExclamationCircleIcon}
              >
                <EmptyStateBody>Select a service card to view its details.</EmptyStateBody>
              </EmptyState>
            )
          ) : (
            <>
              {Boolean(fetchError) && (
                <Alert isInline variant="warning" title="Unable to refresh service details">
                  Showing the last available service information.
                </Alert>
              )}
              {statusSummary && (
                <Alert
                  isInline
                  variant={service.status === "unhealthy" ? "danger" : "warning"}
                  title={
                    service.status === "unhealthy" ? `${service.name} is down` : `${service.name} status unavailable`
                  }
                >
                  {statusSummary}
                </Alert>
              )}
              {service.details?.operatorConditionReason && service.status !== "healthy" && (
                <StackItem>
                  <span className="system-health-service-detail__condition-reason">
                    Operator condition: {service.details.operatorConditionReason}
                    {service.details.operatorConditionLastTransitionTime &&
                      isPastTimestamp(service.details.operatorConditionLastTransitionTime) &&
                      ` · Changed ${formatRelativeTime(service.details.operatorConditionLastTransitionTime)}`}
                  </span>
                </StackItem>
              )}
              {service.details?.endpointUrl && isSafeEndpointUrl(service.details.endpointUrl) && (
                <StackItem>
                  <section aria-labelledby="service-detail-endpoint">
                    <Title
                      headingLevel="h4"
                      id="service-detail-endpoint"
                      className="system-health-service-detail__section-title"
                    >
                      Endpoint
                    </Title>
                    <div className="system-health-service-detail__endpoint">{service.details.endpointUrl}</div>
                  </section>
                </StackItem>
              )}
              <StackItem>
                <ServiceProbeHistory
                  serviceName={service.name}
                  samples={history}
                  updatedAt={historyUpdatedAt}
                  windowSeconds={historyWindowSeconds}
                  isFetching={isFetchingHistory}
                  fetchError={historyError}
                />
              </StackItem>
              {service.id === "fulcio" && (
                <StackItem>
                  <FulcioCertificates
                    certificates={certificates}
                    isFetching={isFetchingCertificates}
                    fetchError={certificatesError}
                  />
                </StackItem>
              )}
              {runbookUrl && isSafeRunbookUrl(runbookUrl) && (
                <StackItem>
                  <Button component="a" href={runbookUrl} target="_blank" rel="noopener noreferrer" variant="link">
                    Open runbook
                  </Button>
                </StackItem>
              )}
            </>
          )}
        </Stack>
      </PageDrawerContent>
    </>
  );
};
