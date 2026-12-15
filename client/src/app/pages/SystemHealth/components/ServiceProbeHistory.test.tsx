import type { ProbeSample } from "@app/client";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ServiceProbeHistory } from "./ServiceProbeHistory";

const samples: ProbeSample[] = [
  {
    timestamp: "2026-06-30T09:18:02Z",
    status: "healthy",
    success: true,
    latencyMs: 208,
    httpStatusCode: 200,
    source: "http",
    error: null,
  },
  {
    timestamp: "2026-06-30T09:17:32Z",
    status: "unhealthy",
    success: false,
    latencyMs: null,
    httpStatusCode: 503,
    source: "http",
    error: "unexpected status code 503",
  },
  {
    timestamp: "2026-06-30T09:17:02Z",
    status: "unknown",
    success: false,
    latencyMs: null,
    httpStatusCode: null,
    source: "condition",
    error: "condition not reported",
  },
];

describe("ServiceProbeHistory", () => {
  afterEach(() => vi.restoreAllMocks());

  test.each([
    { name: "loading", props: { isFetching: true }, title: "Probe history" },
    { name: "empty", props: { samples: [] }, title: "Probe history" },
    { name: "error", props: { fetchError: new Error("offline") }, title: "Probe history" },
    { name: "loaded", props: { samples, windowSeconds: 3600 }, title: "Probe history · last 1h" },
  ])("uses the shared section heading in the $name state", ({ props, title }) => {
    render(<ServiceProbeHistory serviceName="Fulcio" {...props} />);
    expect(screen.getByRole("heading", { name: title, level: 4 })).toHaveClass(
      "system-health-service-detail__section-title",
    );
  });

  test("shows time-ordered buckets and lets users inspect exact observations", async () => {
    const user = userEvent.setup();
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-06-30T09:18:02Z"));
    const { container } = render(
      <ServiceProbeHistory
        serviceName="Rekor"
        samples={samples}
        updatedAt="2026-06-30T09:18:02Z"
        windowSeconds={120}
      />,
    );

    expect(screen.getByRole("heading", { name: "Probe history · last 2m" })).toBeInTheDocument();
    const bars = container.querySelectorAll(".service-probe-history__bar");
    expect(bars).toHaveLength(20);
    expect(bars[0]).toHaveClass("service-probe-history__bar--empty");
    expect(bars[10]).toHaveClass("service-probe-history__bar--unknown");
    expect(bars[15]).toHaveClass("service-probe-history__bar--unhealthy");
    expect(bars[19]).toHaveClass("service-probe-history__bar--healthy");
    expect(bars[0]).toHaveAttribute("title", "No observations");
    expect(bars[15]).toHaveAttribute("title", "Worst observation: Down");
    expect(screen.getByText(/Each bar shows the worst recorded observation/)).toBeInTheDocument();
    const disclosure = screen.getByText("View probe observations (3)").closest("details");
    expect(disclosure).not.toHaveAttribute("open");
    await user.click(screen.getByText("View probe observations (3)"));
    expect(disclosure).toHaveAttribute("open");
    const table = screen.getByRole("grid", { name: "Rekor probe history" });
    expect(table).toBeVisible();
    expect(within(table).getByText("503")).toBeInTheDocument();
    expect(within(table).getByText("unexpected status code 503")).toBeInTheDocument();
    expect(within(table).getByText("208ms")).toBeInTheDocument();
  });

  test("shows the worst observation in a bucket, without treating gaps or out-of-window samples as healthy", () => {
    const bucketSamples: ProbeSample[] = [
      { ...samples[0], timestamp: "2026-06-30T09:18:00Z", status: "healthy" },
      { ...samples[1], timestamp: "2026-06-30T09:18:01Z", status: "unhealthy" },
      { ...samples[0], timestamp: "2026-06-30T08:00:00Z", status: "healthy" },
      { ...samples[0], timestamp: "not-a-date", status: "healthy" },
    ];
    const { container } = render(
      <ServiceProbeHistory
        serviceName="Rekor"
        samples={bucketSamples}
        updatedAt="2026-06-30T09:18:02Z"
        windowSeconds={120}
      />,
    );

    const bars = container.querySelectorAll(".service-probe-history__bar");
    expect(bars[19]).toHaveClass("service-probe-history__bar--unhealthy");
    expect(container.querySelectorAll(".service-probe-history__bar--empty")).toHaveLength(19);
    expect(container.querySelectorAll(".service-probe-history__bar--healthy")).toHaveLength(0);
  });

  test("does not label an old history response as current", () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-06-30T09:28:02Z"));
    render(
      <ServiceProbeHistory
        serviceName="Rekor"
        samples={samples}
        updatedAt="2026-06-30T09:18:02Z"
        windowSeconds={120}
      />,
    );

    expect(screen.getByText("10m ago")).toBeInTheDocument();
    expect(screen.queryByText("Now")).not.toBeInTheDocument();
  });

  test("shows the table when a timeline cannot be constructed", () => {
    const { container } = render(<ServiceProbeHistory serviceName="Rekor" samples={samples} windowSeconds={0} />);

    expect(screen.getByText("History timeline unavailable; showing recorded observations.")).toBeVisible();
    expect(screen.getByRole("grid", { name: "Rekor probe history" })).toBeVisible();
    expect(container.querySelector(".service-probe-history__bars")).toBeNull();
  });

  test("renders an accessible table of live probe samples", () => {
    render(<ServiceProbeHistory serviceName="Rekor" samples={samples} />);

    const table = screen.getByRole("grid", { name: "Rekor probe history" });
    expect(within(table).getAllByRole("row")).toHaveLength(samples.length + 1);
    expect(within(table).getByText("Healthy")).toBeInTheDocument();
    expect(within(table).getByText("Down")).toBeInTheDocument();
    expect(within(table).getByText("Unknown")).toBeInTheDocument();
    expect(within(table).getByText("208ms")).toBeInTheDocument();
    expect(within(table).getByText("503")).toBeInTheDocument();
    expect(within(table).getAllByText("HTTP probe").length).toBeGreaterThan(0);
    expect(within(table).getByText("Condition")).toBeInTheDocument();
    expect(within(table).getByText("unexpected status code 503")).toBeInTheDocument();
  });

  test("shows a loading state before history is available", () => {
    render(<ServiceProbeHistory serviceName="Fulcio" isFetching />);

    expect(screen.getByRole("progressbar", { name: "Loading Fulcio probe history" })).toBeInTheDocument();
  });

  test("shows an empty state when no samples are retained", () => {
    render(<ServiceProbeHistory serviceName="CT log" samples={[]} />);

    expect(screen.getByText("No probe history available")).toBeInTheDocument();
    expect(screen.getByText("No retained probe samples are available for this service.")).toBeInTheDocument();
  });

  test("shows an error state when history cannot be loaded", () => {
    render(<ServiceProbeHistory serviceName="TUF" fetchError={new Error("network")} />);

    expect(screen.getByText("Unable to load probe history")).toBeInTheDocument();
  });

  test("keeps cached samples visible after a refresh failure", () => {
    render(
      <ServiceProbeHistory
        serviceName="Rekor"
        samples={samples}
        windowSeconds={3600}
        fetchError={new Error("network")}
      />,
    );

    expect(screen.getByText("Unable to refresh probe history")).toBeInTheDocument();
    expect(screen.getByText("Showing the last available probe samples.")).toBeInTheDocument();
    expect(screen.getByText("View probe observations (3)")).toBeInTheDocument();
  });
});
