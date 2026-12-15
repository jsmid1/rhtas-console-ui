import { render as rtlRender, screen } from "@testing-library/react";
import { PageContentWithDrawerProvider } from "@app/components/PageDrawerContext";
import userEvent from "@testing-library/user-event";
import { fireEvent } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { ServiceDetailDrawer, type ServiceDetailInfo } from "./ServiceDetailDrawer";

const render = (ui: React.ReactNode) => rtlRender(ui, { wrapper: PageContentWithDrawerProvider });

const healthyService: ServiceDetailInfo = {
  id: "rekor",
  name: "Rekor",
  status: "healthy",
  details: {
    name: "rekor",
    status: "healthy",
    probed: true,
    endpointUrl: "https://rekor.example.com",
    latencyP50Ms: 42.5,
    latencyP95Ms: 88.1,
    meanLatencyMs: 50.3,
    errorRate: 0,
    uptimePercentage: 100,
    consecutiveFailures: 0,
    probeCount: 120,
    lastProbe: "2026-03-18T12:00:00Z",
    lastSuccessfulProbe: "2026-03-18T12:00:00Z",
    lastStateChange: "2026-03-18T10:00:00Z",
  },
};

const conditionOnlyService: ServiceDetailInfo = {
  id: "ctlog",
  name: "CT log",
  status: "unknown",
  details: {
    name: "ctlog",
    status: "unknown",
    probed: false,
    errorRate: null,
    uptimePercentage: null,
    consecutiveFailures: 0,
    probeCount: 0,
  },
};

const unhealthyService: ServiceDetailInfo = {
  ...healthyService,
  id: "fulcio",
  name: "Fulcio",
  status: "unhealthy",
  details: {
    ...healthyService.details!,
    name: "fulcio",
    status: "unhealthy",
    endpointUrl: undefined,
    latencyP50Ms: null,
    latencyP95Ms: null,
    meanLatencyMs: null,
    errorRate: 1,
    uptimePercentage: 0,
    consecutiveFailures: 47,
    lastSuccessfulProbe: null,
  },
};

const renderDrawer = (service?: ServiceDetailInfo, isExpanded = true) =>
  render(
    <ServiceDetailDrawer
      service={service}
      isExpanded={isExpanded}
      onClose={() => undefined}
      isLoading={false}
      fetchError={null}
    >
      <button type="button">Main content</button>
    </ServiceDetailDrawer>,
  );

describe("ServiceDetailDrawer", () => {
  test("uses the page drawer without adding a probe statistics section absent from the reference", () => {
    const { container } = renderDrawer(healthyService);

    expect(container.querySelectorAll(".pf-v6-c-drawer")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Endpoint" })).toHaveTextContent("https://rekor.example.com");
    expect(screen.queryByRole("button", { name: "Probe details" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Rekor details")).not.toBeInTheDocument();
    for (const label of [
      "Impact",
      "Probe type",
      "p50 latency",
      "p95 latency",
      "Mean latency",
      "Probe error rate",
      "Probe uptime",
      "Consecutive failures",
      "Probe count",
      "Last probe",
      "Last successful probe",
      "Last state change",
    ]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });

  test("renders the live endpoint as plain text rather than a navigable link", () => {
    renderDrawer(healthyService);

    expect(screen.getByRole("heading", { name: "Service detail" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rekor" })).toBeInTheDocument();
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    const endpoint = screen.getByText("https://rekor.example.com");
    expect(endpoint).toBeVisible();
    expect(endpoint.closest("a")).toBeNull();
    expect(endpoint).not.toHaveAttribute("tabindex");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  test("omits unavailable optional fields for condition-only services", () => {
    renderDrawer(conditionOnlyService);

    expect(screen.getByRole("heading", { name: "CT log" })).toBeInTheDocument();
    expect(screen.getByText("Unknown")).toBeInTheDocument();
    expect(screen.queryByText("Endpoint")).not.toBeInTheDocument();
    expect(screen.queryByText("p50 latency")).not.toBeInTheDocument();
    expect(screen.queryByText("p95 latency")).not.toBeInTheDocument();
    expect(screen.queryByText("Mean latency")).not.toBeInTheDocument();
    expect(screen.queryByText("Probe uptime")).not.toBeInTheDocument();
  });

  test.each(["javascript:alert(1)", "http://rekor.example.com"])("omits unsupported endpoint URL %s", (endpointUrl) => {
    const unsafeService: ServiceDetailInfo = {
      ...healthyService,
      details: { ...healthyService.details!, endpointUrl },
    };

    renderDrawer(unsafeService);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByText("Endpoint")).not.toBeInTheDocument();
  });

  test.each([healthyService, unhealthyService, conditionOnlyService])(
    "omits the deferred failing-check diagnostics for $name ($status)",
    (service) => {
      renderDrawer(service);

      expect(screen.queryByRole("heading", { name: "Failing checks" })).not.toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Failing checks" })).not.toBeInTheDocument();
      expect(screen.queryByLabelText(`${service.name} failing checks`)).not.toBeInTheDocument();
      expect(screen.queryByText(/No failing checks|Failing checks unavailable/)).not.toBeInTheDocument();
      expect(screen.queryByText(/probe error rate/)).not.toBeInTheDocument();
    },
  );

  test("omits probe type when service details are unavailable", () => {
    const missingDetailsService: ServiceDetailInfo = {
      id: "rekor",
      name: "Rekor",
      status: "unknown",
    };

    renderDrawer(missingDetailsService);

    expect(screen.queryByText("Probe type")).not.toBeInTheDocument();
    expect(screen.getByText("Rekor status unavailable")).toBeInTheDocument();
  });

  test("preserves the status and impact summary for an unhealthy service", () => {
    renderDrawer(unhealthyService);

    expect(screen.getByText(/47 consecutive unhealthy observations\./)).toBeInTheDocument();
    expect(screen.getByText(/Certificate issuance and signing trust are affected/)).toBeInTheDocument();
    expect(screen.getByText("Fulcio is down")).toBeInTheDocument();
  });

  test("explains a component condition and provides a configured HTTPS runbook", () => {
    const service = {
      ...unhealthyService,
      details: {
        ...unhealthyService.details!,
        operatorConditionReason: "DeploymentUnavailable",
        operatorConditionLastTransitionTime: "2026-03-18T10:00:00Z",
      },
    };
    render(
      <ServiceDetailDrawer
        service={service}
        isExpanded
        onClose={() => undefined}
        runbookUrl="https://docs.example.com/health"
      >
        <button type="button">Main content</button>
      </ServiceDetailDrawer>,
    );

    expect(screen.getByText(/Operator condition: DeploymentUnavailable · Changed/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open runbook" })).toHaveAttribute(
      "href",
      "https://docs.example.com/health",
    );
    expect(screen.getByRole("link", { name: "Open runbook" })).toHaveAttribute("rel", "noopener noreferrer");
  });

  test.each(["2099-01-01T00:00:00Z", "not-a-timestamp"])(
    "does not present %s as a past observation or condition change",
    (timestamp) => {
      renderDrawer({
        ...unhealthyService,
        details: {
          ...unhealthyService.details!,
          lastSuccessfulProbe: timestamp,
          operatorConditionReason: "DeploymentUnavailable",
          operatorConditionLastTransitionTime: timestamp,
        },
      });

      expect(screen.getByText(/Operator condition: DeploymentUnavailable/)).toBeInTheDocument();
      expect(screen.queryByText(/Last observed healthy/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Changed (in|unknown)/)).not.toBeInTheDocument();
    },
  );

  test.each(["http://docs.example.com/health", "javascript:alert(1)", "https://user:pass@docs.example.com"])(
    "omits an unsafe runbook URL %s",
    (runbookUrl) => {
      render(
        <ServiceDetailDrawer service={healthyService} isExpanded onClose={() => undefined} runbookUrl={runbookUrl}>
          <button type="button">Main content</button>
        </ServiceDetailDrawer>,
      );
      expect(screen.queryByRole("link", { name: "Open runbook" })).not.toBeInTheDocument();
    },
  );

  test.each(["ctlog", "trillian"] as const)(
    "describes condition-derived %s observations without implying an HTTP probe",
    (id) => {
      renderDrawer({
        id,
        name: id === "ctlog" ? "CT log" : "Trillian",
        status: "unhealthy",
        details: {
          ...conditionOnlyService.details!,
          name: id,
          status: "unhealthy",
          consecutiveFailures: 2,
          lastSuccessfulProbe: "2026-03-18T12:00:00Z",
        },
      });

      expect(screen.getByText(/Last observed healthy .+2 consecutive unhealthy observations/)).toBeInTheDocument();
      expect(screen.queryByText(/last successful probe|failed probes/i)).not.toBeInTheDocument();
    },
  );

  test("summarizes an unavailable service without fabricating diagnostics", () => {
    renderDrawer(conditionOnlyService);

    expect(screen.getByText("CT log status unavailable")).toBeInTheDocument();
    expect(screen.getByText("The service health could not be determined from the available data.")).toBeInTheDocument();
  });

  test("renders probe history inside the service detail drawer", () => {
    render(
      <ServiceDetailDrawer
        service={healthyService}
        isExpanded
        onClose={() => undefined}
        history={[
          {
            timestamp: "2026-03-18T12:00:00Z",
            status: "healthy",
            success: true,
            latencyMs: 41.2,
            httpStatusCode: 200,
            source: "http",
            error: null,
          },
        ]}
      >
        <button type="button">Main content</button>
      </ServiceDetailDrawer>,
    );

    expect(screen.getByRole("grid", { name: "Rekor probe history" })).toBeInTheDocument();
    expect(screen.getByText("41ms")).toBeInTheDocument();
  });

  test("closes from the close button", async () => {
    const onClose = vi.fn();
    render(
      <ServiceDetailDrawer service={healthyService} isExpanded onClose={onClose}>
        <button type="button">Main content</button>
      </ServiceDetailDrawer>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Close drawer panel" }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  test("closes when Escape is pressed inside the drawer", () => {
    const onClose = vi.fn();
    render(
      <ServiceDetailDrawer service={healthyService} isExpanded onClose={onClose}>
        <button type="button">Main content</button>
      </ServiceDetailDrawer>,
    );

    fireEvent.keyDown(screen.getByRole("dialog", { name: "Service details" }), { key: "Escape" });

    expect(onClose).toHaveBeenCalledOnce();
  });

  test("shows a loading state before service details are available", () => {
    render(
      <ServiceDetailDrawer isExpanded onClose={() => undefined} isLoading>
        <button type="button">Main content</button>
      </ServiceDetailDrawer>,
    );

    expect(screen.getByRole("progressbar", { name: "Loading service details" })).toBeInTheDocument();
  });

  test("shows an error state when details cannot be loaded", () => {
    render(
      <ServiceDetailDrawer isExpanded onClose={() => undefined} fetchError={new Error("network")}>
        <button type="button">Main content</button>
      </ServiceDetailDrawer>,
    );

    expect(screen.getByText("Unable to load service details")).toBeInTheDocument();
  });

  test("keeps the last available details visible after a refresh failure", () => {
    render(
      <ServiceDetailDrawer
        service={healthyService}
        isExpanded
        onClose={() => undefined}
        fetchError={new Error("network")}
      >
        <button type="button">Main content</button>
      </ServiceDetailDrawer>,
    );

    expect(screen.getByText("Unable to refresh service details")).toBeInTheDocument();
    expect(screen.getByText("Showing the last available service information.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rekor" })).toBeInTheDocument();
  });
});
