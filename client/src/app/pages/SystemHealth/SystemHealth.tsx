import { DocumentMetadata } from "@app/components/DocumentMetadata";
import { LoadingWrapper } from "@app/components/LoadingWrapper";
import type { ServiceHealth } from "@app/client";
import { useFetchSystemHealth, useFetchSystemHealthHistory } from "@app/queries/system-health";
import { useFetchTrustMetadataInfo, useFetchTrustTargetCertificates } from "@app/queries/trust";
import {
  Alert,
  Bullseye,
  Button,
  Content,
  EmptyState,
  EmptyStateBody,
  EmptyStateVariant,
  Flex,
  FlexItem,
  Grid,
  GridItem,
  PageSection,
  Stack,
  StackItem,
} from "@patternfly/react-core";
import { ExclamationCircleIcon, SyncAltIcon } from "@patternfly/react-icons";
import { useEffect, useState } from "react";
import { ExpiringTrustAssets } from "./components/ExpiringTrustAssets";
import { ServiceDetailDrawer, type ServiceDetailInfo } from "./components/ServiceDetailDrawer";
import { SystemHealthMetrics } from "./components/SystemHealthMetrics";
import { SystemHealthNotifications } from "./components/SystemHealthNotifications";
import { ServiceStatusCard } from "./components/ServiceStatusCard";
import { StatusDot } from "./components/StatusDot";
import { SystemHealthBanner } from "./components/SystemHealthBanner";
import { dashboardStatusLabel, formatErrorRate, formatRelativeTime, getDashboardStatus } from "./utils";
type ServiceInfo = ServiceDetailInfo;

interface LastCheckedProps {
  updatedAt?: string | null;
}

const serviceSummary = (service: ServiceHealth | undefined) => {
  if (!service?.probed) return undefined;

  const details: string[] = [];
  if (service.latencyP95Ms != null) {
    const latency =
      service.latencyP95Ms >= 1000
        ? `${(service.latencyP95Ms / 1000).toFixed(1)}s`
        : `${Math.round(service.latencyP95Ms)}ms`;
    details.push(`p95 ${latency}`);
  }
  if (service.errorRate != null) {
    details.push(`${formatErrorRate(service.errorRate)} errors`);
  }

  return details.length > 0 ? details.join(" · ") : undefined;
};

const LastChecked: React.FC<LastCheckedProps> = ({ updatedAt }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);

    return () => window.clearInterval(timer);
  }, [updatedAt]);

  if (!updatedAt) return <>Last checked unavailable</>;

  return <>Last checked {formatRelativeTime(updatedAt, now)}</>;
};

export const SystemHealth: React.FC = () => {
  const { data, isLoading, isFetching, fetchError, refetch } = useFetchSystemHealth();
  const {
    certificates,
    isFetching: isFetchingCertificates,
    fetchError: certificatesFetchError,
    refetch: refetchCertificates,
  } = useFetchTrustTargetCertificates();
  const {
    metadataInfo,
    isFetching: isFetchingMetadata,
    fetchError: metadataFetchError,
    refetch: refetchMetadata,
  } = useFetchTrustMetadataInfo();

  const servicesByName = new Map(data?.services?.map((service) => [service.name, service]));
  const serviceInfo = (id: ServiceHealth["name"], label: string): ServiceInfo => {
    const details = servicesByName.get(id);
    return { id, name: label, status: details?.status ?? "unknown", details };
  };
  const visibleServices = [
    serviceInfo("fulcio", "Fulcio"),
    serviceInfo("rekor", "Rekor"),
    serviceInfo("tuf", "TUF"),
    serviceInfo("ctlog", "CT log"),
    serviceInfo("trillian", "Trillian"),
    serviceInfo("tsa", "TSA"),
  ];
  const monitoredServices: ServiceInfo[] = [...visibleServices];
  const securesignStatus = data?.securesignStatus ?? "unknown";
  const overallStatus = getDashboardStatus(
    monitoredServices.map(({ status }) => status),
    securesignStatus,
  );
  const securesignStatusReason = data?.securesignStatusReason ?? undefined;
  const [selectedServiceName, setSelectedServiceName] = useState<string | null>(null);
  const selectedService = visibleServices.find(({ name }) => name === selectedServiceName) ?? null;
  const {
    data: historyData,
    isLoading: isLoadingHistory,
    isFetching: isFetchingHistory,
    fetchError: historyError,
    refetch: refetchHistory,
  } = useFetchSystemHealthHistory({ enabled: selectedService !== null });
  const selectedServiceHistory = historyData?.services?.find(
    (service) => service.name === selectedService?.id,
  )?.probeHistory;
  const refreshFailed = Boolean(
    fetchError || certificatesFetchError || metadataFetchError || (selectedService && historyError),
  );
  const isRefreshing = Boolean(
    isFetching || isFetchingCertificates || isFetchingMetadata || (selectedService && isFetchingHistory),
  );

  const handleRefresh = () => {
    const requests = [refetch(), refetchCertificates(), refetchMetadata()];
    if (selectedService) requests.push(refetchHistory());
    void Promise.allSettled(requests);
  };

  return (
    <ServiceDetailDrawer
      service={selectedService ?? undefined}
      isExpanded={selectedService !== null}
      onClose={() => setSelectedServiceName(null)}
      isLoading={isLoading}
      fetchError={fetchError}
      history={selectedServiceHistory}
      historyUpdatedAt={historyData?.updatedAt}
      historyWindowSeconds={historyData?.windowSeconds}
      isFetchingHistory={isLoadingHistory || isFetchingHistory}
      historyError={historyError}
      certificates={certificates?.data}
      isFetchingCertificates={isFetchingCertificates}
      certificatesError={certificatesFetchError}
      runbookUrl={data?.runbookUrl}
    >
      <>
        <DocumentMetadata title="System Health" />
        {data && (
          <SystemHealthNotifications
            services={data.services ?? []}
            overallStatus={overallStatus}
            securesignStatusReason={securesignStatusReason}
          />
        )}
        <PageSection>
          <Flex justifyContent={{ default: "justifyContentSpaceBetween" }} alignItems={{ default: "alignItemsCenter" }}>
            <FlexItem>
              <Content>
                <Content component="h1">System Health</Content>
                <Content component="p">
                  Monitor service health, track expiring trust assets, and investigate signing failures from one place
                </Content>
              </Content>
            </FlexItem>
            {data && (
              <FlexItem>
                <Flex alignItems={{ default: "alignItemsCenter" }} spaceItems={{ default: "spaceItemsMd" }}>
                  <FlexItem>
                    <Content component="small">{dashboardStatusLabel(overallStatus)}</Content>
                  </FlexItem>
                  <FlexItem>
                    <Flex alignItems={{ default: "alignItemsCenter" }} spaceItems={{ default: "spaceItemsXs" }}>
                      <FlexItem>
                        <StatusDot severity={refreshFailed ? "warning" : "success"} />
                      </FlexItem>
                      <FlexItem>
                        <Content component="small">{refreshFailed ? "Refresh failed" : "Dashboard online"}</Content>
                      </FlexItem>
                    </Flex>
                  </FlexItem>
                  <FlexItem>
                    <Content component="small" style={{ color: "var(--pf-t--global--text--color--subtle)" }}>
                      <LastChecked updatedAt={data.updatedAt} />
                    </Content>
                  </FlexItem>
                  <FlexItem>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<SyncAltIcon />}
                      isLoading={isRefreshing}
                      isDisabled={isRefreshing}
                      onClick={handleRefresh}
                    >
                      Refresh
                    </Button>
                  </FlexItem>
                </Flex>
              </FlexItem>
            )}
          </Flex>
        </PageSection>
        <LoadingWrapper
          fetchError={data ? null : fetchError}
          isFetching={isLoading}
          fetchErrorState={() => (
            <PageSection>
              <Bullseye>
                <EmptyState
                  status="danger"
                  headingLevel="h2"
                  titleText="Unable to connect"
                  icon={ExclamationCircleIcon}
                  variant={EmptyStateVariant.sm}
                >
                  <EmptyStateBody>
                    There was an error retrieving data. Check your connection and try again.
                  </EmptyStateBody>
                  <Button variant="primary" isLoading={isRefreshing} isDisabled={isRefreshing} onClick={handleRefresh}>
                    Retry
                  </Button>
                </EmptyState>
              </Bullseye>
            </PageSection>
          )}
        >
          <PageSection>
            {data ? (
              <Stack hasGutter>
                {Boolean(fetchError) && (
                  <StackItem>
                    <Alert isInline variant="warning" title="Unable to refresh system health">
                      Showing the last successfully retrieved status.
                    </Alert>
                  </StackItem>
                )}
                <StackItem>
                  <SystemHealthBanner
                    overallStatus={overallStatus}
                    services={monitoredServices}
                    securesignStatus={securesignStatus}
                    securesignStatusReason={securesignStatusReason}
                  />
                </StackItem>
                <StackItem>
                  <Grid hasGutter>
                    {visibleServices.map((service) => (
                      <GridItem key={service.name} span={12} sm={6} lg={4}>
                        <ServiceStatusCard
                          name={service.name}
                          status={service.status}
                          summary={serviceSummary(service.details)}
                          onClick={() => setSelectedServiceName(service.name)}
                          isSelected={selectedServiceName === service.name}
                        />
                      </GridItem>
                    ))}
                  </Grid>
                </StackItem>
                <StackItem>
                  <Grid hasGutter>
                    <GridItem span={12} lg={6}>
                      <ExpiringTrustAssets
                        certificates={certificates?.data}
                        metadataInfo={metadataInfo}
                        isFetchingCertificates={isFetchingCertificates}
                        isFetchingMetadata={isFetchingMetadata}
                        certificatesFetchError={certificatesFetchError}
                        metadataFetchError={metadataFetchError}
                      />
                    </GridItem>
                    <GridItem span={12} lg={6}>
                      <SystemHealthMetrics metrics={data.metrics} />
                    </GridItem>
                  </Grid>
                </StackItem>
              </Stack>
            ) : (
              !isLoading &&
              !fetchError && (
                <Bullseye>
                  <EmptyState titleText="No health data available" headingLevel="h2">
                    <EmptyStateBody>Refresh to request the latest TAS service status.</EmptyStateBody>
                    <Button variant="primary" onClick={handleRefresh}>
                      Refresh
                    </Button>
                  </EmptyState>
                </Bullseye>
              )
            )}
          </PageSection>
        </LoadingWrapper>
      </>
    </ServiceDetailDrawer>
  );
};
