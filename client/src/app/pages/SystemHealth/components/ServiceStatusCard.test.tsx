import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { ServiceStatusCard } from "./ServiceStatusCard";

describe("ServiceStatusCard", () => {
  test.each([
    ["healthy", "Healthy"],
    ["unhealthy", "Down"],
    ["unknown", "Unknown"],
  ] as const)("includes %s status in the accessible button name", (status, label) => {
    render(<ServiceStatusCard name="Fulcio" status={status} onClick={() => undefined} />);

    expect(screen.getByRole("button", { name: `Fulcio status: ${label}` })).toBeInTheDocument();
  });

  test("updates the accessible name when service health changes", () => {
    const { rerender } = render(<ServiceStatusCard name="Fulcio" status="healthy" onClick={() => undefined} />);

    rerender(<ServiceStatusCard name="Fulcio" status="unhealthy" onClick={() => undefined} />);

    expect(screen.getByRole("button", { name: "Fulcio status: Down" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Fulcio status: Healthy" })).not.toBeInTheDocument();
  });

  test("renders a healthy service", () => {
    render(<ServiceStatusCard name="Fulcio" status="healthy" />);

    expect(screen.getByLabelText(/^Fulcio status: /)).toHaveTextContent("Healthy");
  });

  test("renders unhealthy and unknown labels", () => {
    const { rerender } = render(<ServiceStatusCard name="Rekor" status="unhealthy" />);

    expect(screen.getByLabelText(/^Rekor status: /)).toHaveTextContent("Down");

    rerender(<ServiceStatusCard name="TUF" status="unknown" />);

    expect(screen.getByLabelText(/^TUF status: /)).toHaveTextContent("Unknown");
  });

  test("opens service details when the card is clicked", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<ServiceStatusCard name="Fulcio" status="healthy" onClick={onClick} />);

    await user.click(screen.getByRole("button", { name: /^Fulcio status: / }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: /^Fulcio status: / })).toHaveAttribute("aria-expanded", "false");
  });

  test("marks the open card as selected", () => {
    render(<ServiceStatusCard name="Fulcio" status="healthy" onClick={() => undefined} isSelected />);

    expect(screen.getByRole("button", { name: /^Fulcio status: / })).toHaveClass(
      "system-health-service-card--selected",
    );
    expect(screen.getByRole("button", { name: /^Fulcio status: / })).toHaveAttribute("aria-expanded", "true");
  });

  test.each(["{Enter}", " "])("activates the whole card with the keyboard: %s", async (key) => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<ServiceStatusCard name="Fulcio" status="healthy" onClick={onClick} />);

    await user.tab();
    expect(screen.getByRole("button", { name: /^Fulcio status: / })).toHaveFocus();
    await user.keyboard(key);

    expect(onClick).toHaveBeenCalledOnce();
  });

  test("keeps all card content in the same native button", async () => {
    const onClick = vi.fn();
    render(<ServiceStatusCard name="Fulcio" status="healthy" summary="p95 92ms" onClick={onClick} />);

    await userEvent.click(screen.getByText("p95 92ms"));

    expect(onClick).toHaveBeenCalledOnce();
    const card = screen.getByRole("button", { name: /^Fulcio status: / });
    expect(card.querySelector("button, a, input, div, p")).toBeNull();
  });

  test("renders a live probe summary when supplied", () => {
    render(<ServiceStatusCard name="Rekor" status="healthy" summary="p95 210ms · 0.0% errors" />);

    expect(screen.getByLabelText(/^Rekor status: /)).toHaveTextContent("p95 210ms · 0.0% errors");
  });
});
