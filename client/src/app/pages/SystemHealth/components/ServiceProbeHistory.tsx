import type { ProbeSample } from "@app/client";
import { Alert, EmptyState, EmptyStateBody, EmptyStateVariant, Spinner, Title } from "@patternfly/react-core";
import { ExclamationCircleIcon } from "@patternfly/react-icons";
import { Table, Tbody, Td, Th, Thead, Tr } from "@patternfly/react-table";
import { StatusDot } from "./StatusDot";
import { formatRelativeTime, statusLabel, statusToSeverity } from "../utils";
import "./ServiceProbeHistory.css";

interface ServiceProbeHistoryProps {
  serviceName: string;
  samples?: ProbeSample[];
  updatedAt?: string | null;
  windowSeconds?: number;
  isFetching?: boolean;
  fetchError?: unknown;
}

const formatLatency = (value: number | null | undefined) => {
  if (value == null) return "Not available";
  return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${Math.round(value)}ms`;
};

const formatProbeTimestamp = (value: string) => {
  const timestamp = new Date(value);
  if (!Number.isFinite(timestamp.getTime())) return "Timestamp unavailable";
  return `${timestamp.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })} · ${formatRelativeTime(value)}`;
};

type BucketStatus = ProbeSample["status"] | "empty";
const BUCKET_COUNT = 20;
const bucketPriority: Record<BucketStatus, number> = { empty: 0, healthy: 1, unknown: 2, unhealthy: 3 };

const getHistoryChart = (samples: ProbeSample[], updatedAt?: string | null, windowSeconds?: number) => {
  if (!windowSeconds || !Number.isFinite(windowSeconds) || windowSeconds <= 0) return undefined;

  const timestamps = samples.map((sample) => Date.parse(sample.timestamp)).filter(Number.isFinite);
  const reportedEnd = updatedAt ? Date.parse(updatedAt) : NaN;
  const end = Number.isFinite(reportedEnd)
    ? reportedEnd
    : timestamps.reduce((latest, value) => Math.max(latest, value), -Infinity);
  if (!Number.isFinite(end)) return undefined;

  const start = end - windowSeconds * 1000;
  const buckets: BucketStatus[] = Array.from({ length: BUCKET_COUNT }, () => "empty");
  samples.forEach((sample) => {
    const timestamp = Date.parse(sample.timestamp);
    if (!Number.isFinite(timestamp) || timestamp < start || timestamp > end) return;
    const index = Math.min(BUCKET_COUNT - 1, Math.floor(((timestamp - start) / (end - start)) * BUCKET_COUNT));
    const status = ["healthy", "unknown", "unhealthy"].includes(sample.status) ? sample.status : "unknown";
    if (bucketPriority[status] > bucketPriority[buckets[index]]) buckets[index] = status;
  });

  return {
    buckets: buckets.map((status, index) => ({
      status,
      start: start + ((end - start) * index) / BUCKET_COUNT,
    })),
    start,
    end,
  };
};

const axisLabel = (timestamp: number, now: number) =>
  Math.abs(now - timestamp) < 10_000 ? "Now" : formatRelativeTime(new Date(timestamp).toISOString(), now);

const windowLabel = (seconds?: number) => {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "Probe history";
  const unit =
    seconds % 3600 === 0
      ? { value: seconds / 3600, suffix: "h" }
      : seconds % 60 === 0
        ? { value: seconds / 60, suffix: "m" }
        : { value: seconds, suffix: "s" };
  return `Probe history · last ${unit.value}${unit.suffix}`;
};

export const ServiceProbeHistory: React.FC<ServiceProbeHistoryProps> = ({
  serviceName,
  samples,
  updatedAt,
  windowSeconds,
  isFetching = false,
  fetchError,
}) => {
  const hasSamples = Boolean(samples?.length);
  const chart = samples?.length ? getHistoryChart(samples, updatedAt, windowSeconds) : undefined;
  const occurrences = new Map<string, number>();
  const rows = samples?.map((sample) => {
    const identity = JSON.stringify(sample);
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return { sample, key: `${identity}-${occurrence}` };
  });

  if (isFetching && !hasSamples) {
    return (
      <section aria-label={`${serviceName} probe history`}>
        <Title headingLevel="h4" className="system-health-service-detail__section-title">
          Probe history
        </Title>
        <Spinner aria-label={`Loading ${serviceName} probe history`} />
      </section>
    );
  }

  if (!hasSamples) {
    return (
      <section aria-label={`${serviceName} probe history`}>
        <Title headingLevel="h4" className="system-health-service-detail__section-title">
          Probe history
        </Title>
        {fetchError ? (
          <Alert variant="danger" title="Unable to load probe history">
            The probe history could not be retrieved. Try refreshing System Health.
          </Alert>
        ) : (
          <EmptyState
            variant={EmptyStateVariant.sm}
            titleText="No probe history available"
            headingLevel="h5"
            icon={ExclamationCircleIcon}
          >
            <EmptyStateBody>No retained probe samples are available for this service.</EmptyStateBody>
          </EmptyState>
        )}
      </section>
    );
  }

  return (
    <section aria-label={`${serviceName} probe history`}>
      <Title headingLevel="h4" className="system-health-service-detail__section-title">
        {windowLabel(windowSeconds)}
      </Title>
      {Boolean(fetchError) && (
        <Alert isInline variant="warning" title="Unable to refresh probe history">
          Showing the last available probe samples.
        </Alert>
      )}
      {chart ? (
        <>
          <p className="pf-v6-screen-reader">
            Each bar shows the worst recorded observation in its interval. Empty intervals have no observations.
          </p>
          <div className="service-probe-history__bars" aria-hidden="true">
            {chart.buckets.map(({ status, start }) => (
              <span
                key={start}
                className={`service-probe-history__bar service-probe-history__bar--${status}`}
                title={status === "empty" ? "No observations" : `Worst observation: ${statusLabel(status)}`}
              />
            ))}
          </div>
          <div className="service-probe-history__axis" aria-hidden="true">
            <span>{axisLabel(chart.start, Date.now())}</span>
            <span>{axisLabel(chart.end, Date.now())}</span>
          </div>
        </>
      ) : (
        <p>History timeline unavailable; showing recorded observations.</p>
      )}
      {chart ? (
        <details className="service-probe-history__observations">
          <summary>View probe observations ({rows?.length})</summary>
          <div className="service-probe-history__table">
            <ProbeObservations serviceName={serviceName} rows={rows ?? []} />
          </div>
        </details>
      ) : (
        <div className="service-probe-history__table">
          <ProbeObservations serviceName={serviceName} rows={rows ?? []} />
        </div>
      )}
    </section>
  );
};

const ProbeObservations: React.FC<{
  serviceName: string;
  rows: { sample: ProbeSample; key: string }[];
}> = ({ serviceName, rows }) => (
  <Table aria-label={`${serviceName} probe history`} variant="compact">
    <Thead>
      <Tr>
        <Th>Time</Th>
        <Th>Status</Th>
        <Th>Latency</Th>
        <Th>HTTP code</Th>
        <Th>Source</Th>
        <Th>Error</Th>
      </Tr>
    </Thead>
    <Tbody>
      {rows.map(({ sample, key }) => (
        <Tr key={key}>
          <Td dataLabel="Time">
            <time dateTime={sample.timestamp}>{formatProbeTimestamp(sample.timestamp)}</time>
          </Td>
          <Td dataLabel="Status">
            <StatusDot severity={statusToSeverity(sample.status)} /> {statusLabel(sample.status)}
          </Td>
          <Td dataLabel="Latency">{formatLatency(sample.latencyMs)}</Td>
          <Td dataLabel="HTTP code">{sample.httpStatusCode ?? "Not available"}</Td>
          <Td dataLabel="Source">{sample.source === "http" ? "HTTP probe" : "Condition"}</Td>
          <Td dataLabel="Error">{sample.error ?? "None"}</Td>
        </Tr>
      ))}
    </Tbody>
  </Table>
);
