import type { SystemHealthMetrics as SystemHealthMetricsData } from "@app/client";
import {
  Alert,
  Card,
  CardBody,
  CardTitle,
  Content,
  Grid,
  GridItem,
  Stack,
  StackItem,
  Title,
} from "@patternfly/react-core";
import { useId } from "react";
import { formatErrorRate } from "../utils";
import "./SystemHealthMetrics.css";

interface SystemHealthMetricsProps {
  metrics?: SystemHealthMetricsData;
}

const formatWindow = (seconds?: number) => {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  if (seconds % 3600 === 0) return `${seconds / 3600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
};

const formatCount = (value: number | null | undefined) => (value == null ? "Not available" : value.toLocaleString());

export const SystemHealthMetrics: React.FC<SystemHealthMetricsProps> = ({ metrics }) => {
  const totalLabelId = useId();
  const totalValueId = useId();
  const rateLabelId = useId();
  const rateValueId = useId();
  const window = formatWindow(metrics?.windowSeconds);
  const rates = metrics?.status === "available" ? metrics.errorRates : null;
  const unmonitored = rates?.byService.filter((service) => !service.monitored).map((service) => service.name) ?? [];
  const items = rates && [
    { name: "Server errors", value: formatCount(rates.serverErrors) },
    { name: "Timeouts", value: formatCount(rates.timeouts) },
    { name: "Signature verify failures", value: "Not available" },
    { name: "Client errors", value: formatCount(rates.clientErrors) },
  ];

  return (
    <Card isFullHeight className="system-health-error-rate">
      <CardTitle component="h2">Signing request error rate{window ? ` · last ${window}` : ""}</CardTitle>
      <CardBody>
        {!metrics ? (
          <Alert isInline variant="warning" title="Error-rate metrics unavailable">
            The health API did not provide signing metrics.
          </Alert>
        ) : metrics.status === "disabled" ? (
          <Alert isInline variant="info" title="Prometheus metrics are not configured">
            Set PROMETHEUS_URL to collect signing request metrics.
          </Alert>
        ) : metrics.status === "unavailable" ? (
          <Alert isInline variant="warning" title="Prometheus metrics are unavailable">
            {metrics.reason ?? "Prometheus could not be queried."}
          </Alert>
        ) : !rates ? (
          <Alert isInline variant="info" title="No error-rate metrics available">
            Prometheus did not return signing request error data.
          </Alert>
        ) : (
          <Stack hasGutter>
            {unmonitored.length > 0 && (
              <StackItem>
                <Alert isInline variant="warning" title="Partial signing metrics">
                  Metrics are unavailable for {unmonitored.join(", ")}; totals include monitored services only.
                </Alert>
              </StackItem>
            )}
            <StackItem>
              <Grid hasGutter>
                <GridItem span={6}>
                  <div className="system-health-error-rate__tile">
                    <Content component="small" id={totalLabelId}>
                      Total errors
                    </Content>
                    <Title
                      headingLevel="h3"
                      size="xl"
                      id={totalValueId}
                      aria-labelledby={`${totalLabelId} ${totalValueId}`}
                      className={rates.totalErrors > 0 ? "system-health-error-rate__attention" : undefined}
                    >
                      {formatCount(rates.totalErrors)}
                    </Title>
                  </div>
                </GridItem>
                <GridItem span={6}>
                  <div className="system-health-error-rate__tile">
                    <Content component="small" id={rateLabelId}>
                      Error rate
                    </Content>
                    <Title
                      headingLevel="h3"
                      size="xl"
                      id={rateValueId}
                      aria-labelledby={`${rateLabelId} ${rateValueId}`}
                      className={
                        rates.errorRate != null && rates.errorRate > 0
                          ? "system-health-error-rate__attention"
                          : undefined
                      }
                    >
                      {rates.errorRate == null
                        ? rates.totalRequests === 0
                          ? "No requests"
                          : "Not available"
                        : formatErrorRate(rates.errorRate)}
                    </Title>
                  </div>
                </GridItem>
              </Grid>
            </StackItem>
            <StackItem>
              <dl className="system-health-error-rate__breakdown">
                {items &&
                  items.map(({ name, value }) => (
                    <div className="system-health-error-rate__row" key={name}>
                      <dt>{name}</dt>
                      <dd>
                        {value}
                        {name === "Signature verify failures" && (
                          <span className="pf-v6-screen-reader">
                            . Verification failures are not included in signing request error totals.
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
              </dl>
            </StackItem>
          </Stack>
        )}
      </CardBody>
    </Card>
  );
};
