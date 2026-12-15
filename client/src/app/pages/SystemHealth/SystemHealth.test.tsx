import { AxiosError } from "axios";
import type { Error as ApiError, ServiceHealth, SystemHealthResponse } from "@app/client";
import {
  systemHealthHistoryMock,
  systemHealthMetricsAvailableMock,
  systemHealthMock,
} from "@app/queries/mocks/system-health";
import { trustTargetCertificatesMock } from "@app/queries/mocks/trust.mock";
import { act, fireEvent, render as rtlRender, screen, within } from "@testing-library/react";
import { PageContentWithDrawerProvider } from "@app/components/PageDrawerContext";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { SystemHealth } from "./SystemHealth";

const render = (ui: React.ReactNode) => rtlRender(ui, { wrapper: PageContentWithDrawerProvider });

vi.mock("@app/components/DocumentMetadata", () => ({
  DocumentMetadata: () => null,
}));

const mockRefetch = vi.fn();
const mockRefetchCertificates = vi.fn();
const mockRefetchMetadata = vi.fn();
const mockRefetchHistory = vi.fn();

vi.mock("@app/queries/system-health", () => ({
  useFetchSystemHealth: vi.fn(),
  useFetchSystemHealthHistory: vi.fn(),
}));

vi.mock("@app/queries/trust", () => ({
  useFetchTrustMetadataInfo: vi.fn(),
  useFetchTrustTargetCertificates: vi.fn(),
}));

import { useFetchSystemHealth, useFetchSystemHealthHistory } from "@app/queries/system-health";
import { useFetchTrustMetadataInfo, useFetchTrustTargetCertificates } from "@app/queries/trust";

const mockUseFetchSystemHealth = vi.mocked(useFetchSystemHealth);
const mockUseFetchSystemHealthHistory = vi.mocked(useFetchSystemHealthHistory);
const mockUseFetchTrustMetadataInfo = vi.mocked(useFetchTrustMetadataInfo);
const mockUseFetchTrustTargetCertificates = vi.mocked(useFetchTrustTargetCertificates);

const healthyResponse: SystemHealthResponse = systemHealthMock;

const withServiceStatus = (name: ServiceHealth["name"], status: ServiceHealth["status"]): SystemHealthResponse => ({
  ...healthyResponse,
  services: healthyResponse.services.map((service) => (service.name === name ? { ...service, status } : service)),
});

const withServiceErrorRate = (name: ServiceHealth["name"], errorRate: number): SystemHealthResponse => ({
  ...healthyResponse,
  services: healthyResponse.services.map((service) => (service.name === name ? { ...service, errorRate } : service)),
});

const setQueryState = (
  overrides: Partial<ReturnType<typeof useFetchSystemHealth>> = {},
  data: SystemHealthResponse | null | undefined = healthyResponse,
) => {
  mockUseFetchSystemHealth.mockReturnValue({
    data,
    isLoading: false,
    isFetching: false,
    fetchError: null,
    refetch: mockRefetch,
    ...overrides,
  } as ReturnType<typeof useFetchSystemHealth>);
};

const setHistoryQueryState = (
  overrides: Partial<ReturnType<typeof useFetchSystemHealthHistory>> = {},
  data: SystemHealthResponse | null | undefined = systemHealthHistoryMock,
) => {
  mockUseFetchSystemHealthHistory.mockReturnValue({
    data,
    isLoading: false,
    isFetching: false,
    error: null,
    refetch: mockRefetchHistory,
    ...overrides,
  } as ReturnType<typeof useFetchSystemHealthHistory>);
};

const setTrustQueryState = (
  certificateOverrides: Partial<ReturnType<typeof useFetchTrustTargetCertificates>> = {},
  metadataOverrides: Partial<ReturnType<typeof useFetchTrustMetadataInfo>> = {},
) => {
  mockUseFetchTrustTargetCertificates.mockReturnValue({
    certificates: { data: [] },
    isLoading: false,
    isFetching: false,
    fetchError: null,
    refetch: mockRefetchCertificates,
    ...certificateOverrides,
  } as ReturnType<typeof useFetchTrustTargetCertificates>);
  mockUseFetchTrustMetadataInfo.mockReturnValue({
    metadataInfo: { data: {} },
    isLoading: false,
    isFetching: false,
    fetchError: null,
    refetch: mockRefetchMetadata,
    ...metadataOverrides,
  } as ReturnType<typeof useFetchTrustMetadataInfo>);
};

describe("SystemHealth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setQueryState();
    setHistoryQueryState();
    setTrustQueryState();
  });

  test("renders the real API-backed service cards and no mock-only panels", () => {
    render(<SystemHealth />);

    expect(screen.getByRole("heading", { name: "System Health" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Monitor service health, track expiring trust assets, and investigate signing failures from one place",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Dashboard online")).toBeInTheDocument();
    expect(screen.getByText("Overall health: Healthy")).toBeInTheDocument();
    expect(screen.getByText("All monitored services are healthy.")).toBeInTheDocument();
    expect(screen.getByText(/^Last checked /)).toBeInTheDocument();
    expect(screen.queryByLabelText("Cosign status")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Securesign status")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Fulcio status: /)).toHaveTextContent("Healthy");
    expect(screen.getByLabelText(/^Rekor status: /)).toHaveTextContent("Healthy");
    expect(screen.getByLabelText(/^TUF status: /)).toHaveTextContent("Healthy");
    expect(screen.getByLabelText(/^CT log status: /)).toHaveTextContent("Healthy");
    expect(screen.getByLabelText(/^Trillian status: /)).toHaveTextContent("Healthy");
    expect(screen.getByLabelText(/^TSA status: /)).toHaveTextContent("Healthy");
    expect(screen.getByLabelText(/^TSA status: /)).toHaveTextContent("p95 304ms · 0.0% errors");
    expect(screen.getByLabelText(/^Fulcio status: /).parentElement).toHaveClass("pf-m-4-col-on-lg");
    expect(screen.queryByText("Overall signing system")).not.toBeInTheDocument();
    expect(screen.queryByText(/mock data/i)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Signing request error rate · last 1h" })).toBeInTheDocument();
    expect(screen.getByText("Prometheus metrics are not configured")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Incident timeline/i })).not.toBeInTheDocument();
    expect(screen.getByText("Expiring trust assets")).toBeInTheDocument();
    expect(screen.getByText("No expiry warnings")).toBeInTheDocument();
  });

  test("renders live probe details for actively probed services", () => {
    render(<SystemHealth />);

    expect(within(screen.getByLabelText(/^Fulcio status: /)).getByText("p95 92ms · 0.0% errors")).toBeInTheDocument();
    expect(within(screen.getByLabelText(/^Rekor status: /)).getByText("p95 210ms · 0.0% errors")).toBeInTheDocument();
    expect(within(screen.getByLabelText(/^TUF status: /)).getByText("p95 110ms · 0.0% errors")).toBeInTheDocument();
  });

  test("does not render a positive error rate as zero", () => {
    setQueryState({}, withServiceErrorRate("rekor", 0.0001));

    render(<SystemHealth />);

    expect(within(screen.getByLabelText(/^Rekor status: /)).getByText("p95 210ms · <0.1% errors")).toBeInTheDocument();
  });

  test("opens the service-detail drawer when a service card is selected", async () => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Fulcio status: / }));

    const drawer = screen.getByRole("dialog", { name: "Service details" });
    expect(within(drawer).getByRole("heading", { name: "Fulcio" })).toBeInTheDocument();
    expect(within(drawer).getAllByText("Healthy").length).toBeGreaterThan(0);
    expect(within(drawer).queryByRole("heading", { name: "Failing checks" })).not.toBeInTheDocument();
    expect(within(drawer).queryByText("No failing checks")).not.toBeInTheDocument();
    expect(within(drawer).queryByRole("button", { name: "Probe details" })).not.toBeInTheDocument();
    expect(within(drawer).queryByText("Probe count")).not.toBeInTheDocument();
  });

  test.each([
    ["Fulcio", "https://fulcio.example.test"],
    ["Rekor", "https://rekor.example.test"],
    ["TSA", "https://tsa.example.test/api/v1/timestamp"],
    ["TUF", "https://tuf.example.test"],
  ])("shows the mock public endpoint for %s in the drawer", async (serviceName, endpoint) => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: new RegExp(`^${serviceName} status: `) }));

    const drawer = screen.getByRole("dialog", { name: "Service details" });
    expect(within(drawer).getByRole("region", { name: "Endpoint" })).toHaveTextContent(endpoint);
    expect(within(drawer).queryByRole("link", { name: endpoint })).not.toBeInTheDocument();
  });

  test("renders live signing metrics when Prometheus data is available", () => {
    setQueryState({}, systemHealthMetricsAvailableMock);

    render(<SystemHealth />);

    expect(screen.getByRole("heading", { name: "Signing request error rate · last 1h" })).toBeInTheDocument();
    expect(screen.getByText("39.1%")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Signing activity · last 1h" })).not.toBeInTheDocument();
  });

  test("loads probe history for the selected service", async () => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Rekor status: / }));

    const drawer = screen.getByRole("dialog", { name: "Service details" });
    await user.click(within(drawer).getByText(/View probe observations/));
    expect(within(drawer).getByRole("grid", { name: "Rekor probe history" })).toBeInTheDocument();
    expect(within(drawer).getByText("208ms")).toBeInTheDocument();
    expect(within(drawer).getAllByText("HTTP probe").length).toBeGreaterThan(0);
  });

  test("passes the configured health runbook to the selected service drawer", async () => {
    const user = userEvent.setup();
    setQueryState({}, { ...healthyResponse, runbookUrl: "https://docs.example.com/health" });
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Rekor status: / }));
    expect(
      within(screen.getByRole("dialog", { name: "Service details" })).getByRole("link", {
        name: "Open runbook",
      }),
    ).toHaveAttribute("href", "https://docs.example.com/health");
  });

  test("shows trust target certificates only for Fulcio without inventing checks or actions", async () => {
    const user = userEvent.setup();
    setTrustQueryState({ certificates: trustTargetCertificatesMock });
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Fulcio status: / }));
    let drawer = screen.getByRole("dialog", { name: "Service details" });
    expect(within(drawer).getByRole("heading", { name: "Certificate chain" })).toBeInTheDocument();
    expect(within(drawer).getByText("fulcio_v1.crt.pem")).toBeInTheDocument();
    expect(within(drawer).queryByText("CT log inclusion")).not.toBeInTheDocument();
    expect(within(drawer).queryByText("Failing checks")).not.toBeInTheDocument();
    expect(
      within(drawer).queryByRole("button", { name: /Re-run probe|View logs|Open runbook/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close drawer panel" }));
    await user.click(screen.getByRole("button", { name: /^Rekor status: / }));
    drawer = screen.getByRole("dialog", { name: "Service details" });
    expect(within(drawer).queryByRole("heading", { name: "Certificate chain" })).not.toBeInTheDocument();
  });

  test("closes the service-detail drawer from the close button", async () => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Rekor status: / }));
    await user.click(screen.getByRole("button", { name: "Close drawer panel" }));

    expect(screen.queryByRole("dialog", { name: "Service details" })).not.toBeInTheDocument();
  });

  test("does not keep the dashboard in a failed state after closing a drawer with stale history error", async () => {
    const user = userEvent.setup();
    setHistoryQueryState({ fetchError: new Error("history refresh failed") });
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Rekor status: / }));
    expect(screen.getByText("Refresh failed")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close drawer panel" }));

    expect(screen.queryByText("Refresh failed")).not.toBeInTheDocument();
    expect(screen.getByText("Dashboard online")).toBeInTheDocument();
  });

  test("does not keep Refresh disabled after closing a drawer with an in-flight history request", async () => {
    const user = userEvent.setup();
    setHistoryQueryState({ isFetching: true });
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Rekor status: / }));
    expect(screen.getByRole("button", { name: /Refresh/i })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Close drawer panel" }));

    expect(screen.getByRole("button", { name: /Refresh/i })).toBeEnabled();
  });

  test("closes the service-detail drawer with Escape", async () => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^TUF status: / }));
    const drawer = screen.getByRole("dialog", { name: "Service details" });
    fireEvent.keyDown(drawer, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "Service details" })).not.toBeInTheDocument();
  });

  test("omits HTTP-only details for a condition-derived service", async () => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^CT log status: / }));

    const drawer = screen.getByRole("dialog", { name: "Service details" });
    expect(within(drawer).getByRole("heading", { name: "CT log" })).toBeInTheDocument();
    expect(within(drawer).queryByText("Endpoint")).not.toBeInTheDocument();
    expect(within(drawer).queryByText("p50 latency")).not.toBeInTheDocument();
    expect(within(drawer).queryByText("p95 latency")).not.toBeInTheDocument();
    expect(within(drawer).queryByText("Mean latency")).not.toBeInTheDocument();
  });

  test("derives a degraded state from an unhealthy visible component", () => {
    // The deprecated flat field remains healthy; the service entry is authoritative.
    setQueryState({}, withServiceStatus("fulcio", "unhealthy"));

    render(<SystemHealth />);

    expect(within(screen.getByLabelText(/^Fulcio status: /)).getByText("Down")).toBeInTheDocument();
    expect(screen.getByText("Overall health: Degraded")).toBeInTheDocument();
    expect(screen.getByText("Fulcio down.")).toBeInTheDocument();
  });

  test("does not re-announce a dismissed outage after a failed refresh", async () => {
    const user = userEvent.setup();
    const failed = withServiceStatus("fulcio", "unhealthy");
    setQueryState({}, failed);
    const { rerender } = render(<SystemHealth />);

    expect(screen.getByText("TAS component Fulcio is down")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Close danger alert/i }));

    setQueryState({ fetchError: new Error("network") }, failed);
    rerender(<SystemHealth />);
    expect(screen.getByText("Unable to refresh system health")).toBeInTheDocument();
    expect(screen.queryByText("TAS component Fulcio is down")).not.toBeInTheDocument();

    setQueryState({}, failed);
    rerender(<SystemHealth />);
    expect(screen.queryByText("TAS component Fulcio is down")).not.toBeInTheDocument();
  });

  test.each(["healthy", "unhealthy"] as const)(
    "keeps expired TUF metadata in trust assets without issuing a separate notification when TUF is %s",
    (status) => {
      setTrustQueryState(
        {},
        {
          metadataInfo: {
            data: { root: [{ version: "2", status: "expired", expires: "2026-12-09T09:00:00Z" }] },
          },
        },
      );
      setQueryState({}, withServiceStatus("tuf", status));

      render(<SystemHealth />);

      if (status === "unhealthy") expect(screen.getByText("TAS component TUF is down")).toBeInTheDocument();
      else expect(screen.queryByText("TAS component TUF is down")).not.toBeInTheDocument();
      expect(screen.getByText("TUF root metadata")).toBeInTheDocument();
      expect(screen.queryByText("TUF root metadata expired")).not.toBeInTheDocument();
    },
  );

  test("uses service entries by name rather than deprecated fields or array order", () => {
    setQueryState(
      {},
      {
        ...healthyResponse,
        fulcioStatus: "unhealthy",
        rekorStatus: "unhealthy",
        services: [...healthyResponse.services].reverse(),
      },
    );

    render(<SystemHealth />);

    expect(screen.getByLabelText(/^Fulcio status: /)).toHaveTextContent("Healthy");
    expect(screen.getByLabelText(/^Rekor status: /)).toHaveTextContent("Healthy");
    expect(screen.getByText("Overall health: Healthy")).toBeInTheDocument();
  });

  test("shows unknown and degrades when a service entry is missing", () => {
    setQueryState(
      {},
      { ...healthyResponse, services: healthyResponse.services.filter((service) => service.name !== "fulcio") },
    );

    render(<SystemHealth />);

    expect(screen.getByLabelText(/^Fulcio status: /)).toHaveTextContent("Unknown");
    expect(screen.getByText("Overall health: Degraded")).toBeInTheDocument();
    expect(screen.getByText("Fulcio status unavailable.")).toBeInTheDocument();
  });

  test("shows unavailable when no service entries are returned", () => {
    setQueryState({}, { ...healthyResponse, services: [] });

    render(<SystemHealth />);

    expect(screen.getByLabelText(/^Fulcio status: /)).toHaveTextContent("Unknown");
    expect(screen.getByText("Overall health: Unavailable")).toBeInTheDocument();
  });

  test.each([undefined, null])("handles an absent or null services array without using legacy fields", (services) => {
    // Older or malformed server responses can omit the array despite the generated type.
    setQueryState({}, { ...healthyResponse, services } as unknown as SystemHealthResponse);

    render(<SystemHealth />);

    expect(screen.getByLabelText(/^Fulcio status: /)).toHaveTextContent("Unknown");
    expect(screen.getByText("Overall health: Unavailable")).toBeInTheDocument();
  });

  test.each(["ctlog", "trillian", "tsa"] as const)("derives the overall health from a failed hidden %s", (name) => {
    setQueryState({}, withServiceStatus(name, "unhealthy"));

    render(<SystemHealth />);

    expect(screen.getByText("Overall health: Degraded")).toBeInTheDocument();
  });

  test("uses operator readiness as a supporting signal without presenting it as Cosign health", () => {
    setQueryState(
      {},
      {
        ...healthyResponse,
        securesignStatus: "unhealthy",
        securesignStatusReason: "Ready=False (reason: Creating)",
      },
    );

    render(<SystemHealth />);

    expect(screen.queryByLabelText("Cosign status")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Securesign status")).not.toBeInTheDocument();
    expect(screen.getByText("Overall health: Degraded")).toBeInTheDocument();
    expect(
      screen.getByText("The operator reports the deployment as not ready: Ready=False (reason: Creating)"),
    ).toBeInTheDocument();
  });

  test("shows Down only when every monitored component is unhealthy", () => {
    setQueryState(
      {},
      {
        ...healthyResponse,
        securesignStatus: "unhealthy",
        services: healthyResponse.services.map((service) => ({ ...service, status: "unhealthy" })),
      },
    );

    render(<SystemHealth />);

    expect(screen.getByText("Overall health: Down")).toBeInTheDocument();
    expect(screen.getByText("Fulcio, Rekor, TUF, CT log, Trillian, TSA down.")).toBeInTheDocument();
  });

  test("degrades when component health is known but operator readiness is unavailable", () => {
    setQueryState({}, { ...healthyResponse, securesignStatus: "unknown" });

    render(<SystemHealth />);

    expect(screen.getByText("Overall health: Degraded")).toBeInTheDocument();
    expect(screen.getByText("Operator readiness status is unavailable.")).toBeInTheDocument();
  });

  test("reflects unavailable information when component health cannot be determined", () => {
    setQueryState(
      {},
      {
        ...healthyResponse,
        securesignStatus: "unknown",
        services: healthyResponse.services.map((service) => ({ ...service, status: "unknown" })),
      },
    );

    render(<SystemHealth />);

    expect(screen.getByText("Overall health: Unavailable")).toBeInTheDocument();
    expect(screen.getByText("Status unavailable")).toBeInTheDocument();
  });

  test("shows the API's operator reason when all service statuses are unavailable", () => {
    setQueryState(
      {},
      {
        ...healthyResponse,
        securesignStatus: "unknown",
        securesignStatusReason: "Permission denied reading the Securesign resource",
        services: healthyResponse.services.map((service) => ({ ...service, status: "unknown" })),
      },
    );

    render(<SystemHealth />);

    expect(screen.getByText("Fulcio, Rekor, TUF, CT log, Trillian, TSA status unavailable.")).toBeInTheDocument();
    expect(
      screen.getByText("Operator readiness status is unavailable: Permission denied reading the Securesign resource"),
    ).toBeInTheDocument();
  });

  test("updates the relative last-checked time while the page remains open", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-30T09:18:32Z"));
    setQueryState({}, { ...healthyResponse, updatedAt: "2026-06-30T09:18:28Z" });

    const { unmount } = render(<SystemHealth />);

    expect(screen.getByText("Last checked 4s ago")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(2000));

    expect(screen.getByText("Last checked 6s ago")).toBeInTheDocument();
    unmount();
    vi.useRealTimers();
  });

  test("handles the initial API response before a health probe has completed", () => {
    setQueryState({}, { ...healthyResponse, updatedAt: null });

    render(<SystemHealth />);

    expect(screen.getByText("Last checked unavailable")).toBeInTheDocument();
  });

  test("refreshes on request", async () => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /Refresh/i }));

    expect(mockRefetch).toHaveBeenCalledOnce();
    expect(mockRefetchCertificates).toHaveBeenCalledOnce();
    expect(mockRefetchMetadata).toHaveBeenCalledOnce();
    expect(mockRefetchHistory).not.toHaveBeenCalled();
  });

  test("refreshes active probe history when the drawer is open", async () => {
    const user = userEvent.setup();
    render(<SystemHealth />);

    await user.click(screen.getByRole("button", { name: /^Rekor status: / }));
    await user.click(screen.getByRole("button", { name: /Refresh/i }));

    expect(mockRefetch).toHaveBeenCalledOnce();
    expect(mockRefetchCertificates).toHaveBeenCalledOnce();
    expect(mockRefetchMetadata).toHaveBeenCalledOnce();
    expect(mockRefetchHistory).toHaveBeenCalledOnce();
  });

  test("keeps stale data visible during a background refresh", () => {
    setQueryState({ isFetching: true });

    render(<SystemHealth />);

    expect(screen.getByLabelText(/^Fulcio status: /)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Refresh/i })).toBeDisabled();
  });

  test("keeps refresh disabled while trust data is being refetched", () => {
    setTrustQueryState({ isFetching: true });

    render(<SystemHealth />);

    expect(screen.getByText("No expiry warnings")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Refresh/i })).toBeDisabled();
  });

  test("shows initial loading and a retryable error state", async () => {
    const user = userEvent.setup();
    setQueryState({ isLoading: true, isFetching: true }, null);
    const { rerender } = render(<SystemHealth />);

    expect(screen.getByRole("progressbar")).toBeInTheDocument();

    setQueryState({ fetchError: new Error("network") }, null);
    rerender(<SystemHealth />);

    expect(screen.getByText("Unable to connect")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mockRefetch).toHaveBeenCalledOnce();
    expect(mockRefetchCertificates).toHaveBeenCalledOnce();
    expect(mockRefetchMetadata).toHaveBeenCalledOnce();
  });

  test("shows a stale-data warning after a failed refresh", () => {
    setQueryState({ fetchError: new Error("network") });

    render(<SystemHealth />);

    expect(screen.getByText("Unable to refresh system health")).toBeInTheDocument();
    expect(screen.getByText("Refresh failed")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard online")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Fulcio status: /)).toBeInTheDocument();
  });

  test("marks the dashboard refresh as failed when trust data fails", () => {
    setTrustQueryState({}, { fetchError: new AxiosError<ApiError>("metadata refresh failed") });

    render(<SystemHealth />);

    expect(screen.getByText("Refresh failed")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard online")).not.toBeInTheDocument();
    expect(screen.getByText("Unable to refresh expiry information")).toBeInTheDocument();
  });

  test("shows an empty state when the API returns no body", () => {
    setQueryState({}, null);

    render(<SystemHealth />);

    expect(screen.getByText("No health data available")).toBeInTheDocument();
  });
});
