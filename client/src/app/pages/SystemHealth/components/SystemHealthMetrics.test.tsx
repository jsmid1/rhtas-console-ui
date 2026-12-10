import type { SystemHealthMetrics as SystemHealthMetricsData } from "@app/client";
import { systemHealthMetricsAvailableMock } from "@app/queries/mocks/system-health";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { SystemHealthMetrics } from "./SystemHealthMetrics";

const availableMetrics = systemHealthMetricsAvailableMock.metrics as SystemHealthMetricsData;
const rates = availableMetrics.errorRates!;
const expectedCount = (value: number) => value.toLocaleString();
// toHaveTextContent normalizes whitespace, including locale-specific grouping spaces.
const expectedTextCount = (value: number) => expectedCount(value).replace(/\s/g, " ");

describe("SystemHealthMetrics", () => {
  test("renders request metrics in the mockup's error-rate card layout", () => {
    render(<SystemHealthMetrics metrics={availableMetrics} />);

    expect(screen.getByRole("heading", { name: "Signing request error rate · last 1h", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("Total errors")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: `Total errors ${expectedCount(rates.totalErrors)}` })).toHaveTextContent(
      expectedTextCount(rates.totalErrors),
    );
    expect(screen.getByRole("heading", { name: "Error rate 39.1%" })).toHaveTextContent("39.1%");
    expect(screen.getByText("Server errors").parentElement).toHaveTextContent(expectedTextCount(rates.serverErrors));
    expect(screen.getByText("Timeouts").parentElement).toHaveTextContent(expectedTextCount(rates.timeouts));
    expect(screen.getByText("Client errors").parentElement).toHaveTextContent(expectedTextCount(rates.clientErrors));
    expect(screen.getByText("Signature verify failures").parentElement).toHaveTextContent("Not available");
    expect(screen.getByText(/Verification failures are not included in signing request error totals/)).toHaveClass(
      "pf-v6-screen-reader",
    );
    expect(screen.queryByText(/Signing request errors include HTTP and gRPC outcomes/)).not.toBeInTheDocument();
    expect(screen.getByText("Partial signing metrics")).toBeInTheDocument();
    expect(screen.getByText(/Metrics are unavailable for tsa/)).toBeInTheDocument();
    expect(screen.queryByText("Signing activity · last 1h")).not.toBeInTheDocument();
  });

  test("does not show partial-data warning when every service is monitored", () => {
    render(
      <SystemHealthMetrics
        metrics={{
          ...availableMetrics,
          errorRates: { ...rates, byService: rates.byService.map((s) => ({ ...s, monitored: true })) },
        }}
      />,
    );
    expect(screen.queryByText("Partial signing metrics")).not.toBeInTheDocument();
  });

  test("distinguishes no requests from unavailable rate and zero errors", () => {
    const { rerender } = render(
      <SystemHealthMetrics
        metrics={{ ...availableMetrics, errorRates: { ...rates, totalRequests: 0, totalErrors: 0, errorRate: null } }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Error rate No requests" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: `Total errors ${expectedCount(0)}` })).not.toHaveClass(
      "system-health-error-rate__attention",
    );
    rerender(<SystemHealthMetrics metrics={{ ...availableMetrics, errorRates: { ...rates, errorRate: null } }} />);
    expect(screen.getByRole("heading", { name: "Error rate Not available" })).toBeInTheDocument();
  });

  test("shows a small nonzero error rate without rounding it to zero", () => {
    render(<SystemHealthMetrics metrics={{ ...availableMetrics, errorRates: { ...rates, errorRate: 0.0001 } }} />);
    expect(screen.getByRole("heading", { name: "Error rate <0.1%" })).toBeInTheDocument();
  });

  test("keeps labels associated with their own values when multiple cards are rendered", () => {
    render(
      <>
        <SystemHealthMetrics metrics={availableMetrics} />
        <SystemHealthMetrics
          metrics={{ ...availableMetrics, errorRates: { ...rates, totalErrors: 0, errorRate: 0 } }}
        />
      </>,
    );
    expect(
      screen.getByRole("heading", { name: `Total errors ${expectedCount(rates.totalErrors)}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Error rate 39.1%" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: `Total errors ${expectedCount(0)}` })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Error rate 0.0%" })).toBeInTheDocument();
  });

  test("shows missing, disabled, unavailable, and incomplete metrics without invented counts", () => {
    const { rerender } = render(<SystemHealthMetrics />);
    expect(screen.getByText("Error-rate metrics unavailable")).toBeInTheDocument();
    rerender(<SystemHealthMetrics metrics={{ ...availableMetrics, status: "disabled", errorRates: null }} />);
    expect(screen.getByText("Prometheus metrics are not configured")).toBeInTheDocument();
    rerender(
      <SystemHealthMetrics
        metrics={{ ...availableMetrics, status: "unavailable", reason: "Prometheus query timed out", errorRates: null }}
      />,
    );
    expect(screen.getByText("Prometheus query timed out")).toBeInTheDocument();
    rerender(<SystemHealthMetrics metrics={{ ...availableMetrics, errorRates: null }} />);
    expect(screen.getByText("No error-rate metrics available")).toBeInTheDocument();
    expect(screen.queryByText("Total errors")).not.toBeInTheDocument();
  });

  test("formats the reported observation window and handles an invalid window", () => {
    const { rerender } = render(<SystemHealthMetrics metrics={{ ...availableMetrics, windowSeconds: 300 }} />);
    expect(screen.getByRole("heading", { name: "Signing request error rate · last 5m" })).toBeInTheDocument();
    rerender(<SystemHealthMetrics metrics={{ ...availableMetrics, windowSeconds: 0 }} />);
    expect(screen.getByRole("heading", { name: "Signing request error rate", level: 2 })).toBeInTheDocument();
  });

  test("keeps unavailable verification failures separate from the request error total", () => {
    render(<SystemHealthMetrics metrics={availableMetrics} />);
    const row = screen.getByText("Signature verify failures").parentElement!;
    expect(within(row).getByText("Not available")).toBeInTheDocument();
    expect(rates.serverErrors + rates.timeouts + rates.clientErrors).toBe(rates.totalErrors);
  });
});
