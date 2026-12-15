import type { CertificateInfo } from "@app/client";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { FulcioCertificates } from "./FulcioCertificates";

const certificate: CertificateInfo = {
  type: "Fulcio",
  target: "fulcio.crt.pem",
  subject: "CN=Fulcio",
  issuer: "CN=Fulcio",
  status: "active",
  certExpiration: "2031-01-01T00:00:00Z",
  pem: "certificate",
  role: "root",
  chainIndex: 0,
  isCA: true,
  serialNumber: "01",
};

describe("FulcioCertificates", () => {
  test("renders multiple trust targets with their API roles and excludes other services", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    try {
      render(
        <FulcioCertificates
          isFetching={false}
          certificates={[
            certificate,
            { ...certificate, target: "intermediate.pem", role: "intermediate", serialNumber: "02" },
            { ...certificate, target: "leaf.pem", role: "leaf", serialNumber: "03" },
            { ...certificate, type: "TSA", target: "tsa.pem" },
          ]}
        />,
      );

      const list = screen.getByRole("list", { name: "In-service Fulcio certificates" });
      expect(within(list).getAllByRole("listitem")).toHaveLength(3);
      expect(within(list).getByText("Root CA")).toBeInTheDocument();
      expect(within(list).getByText("Intermediate CA")).toBeInTheDocument();
      expect(within(list).getByText("Leaf certificate")).toBeInTheDocument();
      expect(within(list).getAllByText(/Valid · .* left/)).toHaveLength(3);
      expect(screen.queryByText("tsa.pem")).not.toBeInTheDocument();
      expect(screen.getByText(/not necessarily the active service chain/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test("handles legacy responses without role data and preserves duplicate certificates", () => {
    const legacy = {
      ...certificate,
      role: undefined,
      serialNumber: undefined,
      chainIndex: undefined,
    } as unknown as CertificateInfo;
    render(<FulcioCertificates isFetching={false} certificates={[legacy, legacy]} />);
    expect(screen.getAllByText("Certificate")).toHaveLength(2);
    expect(screen.queryByText("Root CA")).not.toBeInTheDocument();
  });

  test("shows an hour-level validity for a Fulcio CA expiring today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    try {
      render(
        <FulcioCertificates
          isFetching={false}
          certificates={[{ ...certificate, status: "expiring", certExpiration: "2026-01-01T03:00:00Z" }]}
        />,
      );

      expect(screen.getByText("Valid · 3h left")).toBeInTheDocument();
      expect(screen.queryByText("Valid · 1 day left")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test("keeps current CA roles compact and makes inactive certificates available on demand", async () => {
    const user = userEvent.setup();
    render(
      <FulcioCertificates
        isFetching={false}
        certificates={[
          { ...certificate, target: "revoked.pem", status: "revoked" },
          { ...certificate, target: "pending.pem", status: "pending" },
          certificate,
          { ...certificate, target: "intermediate.pem", role: "intermediate" },
          { ...certificate, target: "expired.pem", status: "expired" },
        ]}
      />,
    );

    const currentList = screen.getByRole("list", { name: "In-service Fulcio certificates" });
    expect(within(currentList).getAllByRole("listitem")).toHaveLength(2);
    expect(within(currentList).getByText("Root CA")).toBeInTheDocument();
    expect(within(currentList).getByText("Intermediate CA")).toBeInTheDocument();
    expect(within(currentList).getAllByText(/Valid · .* left/)).toHaveLength(2);
    expect(screen.queryByText("Revoked")).not.toBeVisible();

    await user.click(screen.getByText("Other certificates (3)"));
    expect(screen.getByText("Revoked")).toBeVisible();
    expect(screen.getByText("Pending")).toBeVisible();
    expect(screen.getByText("Expired")).toBeVisible();
  });

  test("reveals certificate identity, issuer and validity without exposing PEM", async () => {
    const user = userEvent.setup();
    render(
      <FulcioCertificates
        isFetching={false}
        certificates={[{ ...certificate, validForStart: "2026-01-01T00:00:00Z", validForEnd: "2029-01-01T00:00:00Z" }]}
      />,
    );

    const disclosure = screen.getByLabelText(/Certificate details for fulcio.crt.pem/).closest("details");
    expect(disclosure).not.toHaveAttribute("open");
    await user.click(screen.getByLabelText(/Certificate details for fulcio.crt.pem/));
    expect(disclosure).toHaveAttribute("open");
    expect(within(disclosure!).getByText("fulcio.crt.pem")).toBeVisible();
    expect(within(disclosure!).getAllByText("CN=Fulcio")).toHaveLength(2);
    expect(within(disclosure!).getByText("Issuer")).toBeInTheDocument();
    expect(within(disclosure!).getByText("2026-01-01T00:00:00Z")).toBeInTheDocument();
    expect(within(disclosure!).getByText("2029-01-01T00:00:00Z")).toBeInTheDocument();
    expect(within(disclosure!).queryByText("certificate")).not.toBeInTheDocument();
  });

  test.each([
    ["pending", "Pending"],
    ["revoked", "Revoked"],
    ["expired", "Expired"],
    ["expiring", /Valid · .* left/],
  ] as const)("shows %s without describing it as active", (status, label) => {
    render(<FulcioCertificates isFetching={false} certificates={[{ ...certificate, status }]} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.queryByText(/^Active/)).not.toBeInTheDocument();
  });

  test("handles invalid and elapsed expiry dates without claiming they are valid", () => {
    render(
      <FulcioCertificates
        isFetching={false}
        certificates={[
          { ...certificate, target: "invalid", certExpiration: "not a date" },
          { ...certificate, target: "elapsed", certExpiration: "2000-01-01T00:00:00Z" },
          { ...certificate, target: "unknown", status: "unknown" as CertificateInfo["status"] },
        ]}
      />,
    );
    expect(screen.getByText("Expiry unavailable")).toBeInTheDocument();
    expect(screen.getByText("Expired")).toBeInTheDocument();
    expect(screen.getByText("Status unavailable")).toBeInTheDocument();
  });

  test("shows loading, unavailable, empty, and stale states", () => {
    const { rerender } = render(<FulcioCertificates isFetching />);
    expect(screen.getByLabelText("Loading trusted Fulcio certificates")).toBeInTheDocument();
    rerender(<FulcioCertificates isFetching={false} fetchError={new Error("offline")} />);
    expect(screen.getByText("Unable to load trusted Fulcio certificates")).toBeInTheDocument();
    rerender(<FulcioCertificates isFetching={false} certificates={[]} />);
    expect(screen.getByText("No Fulcio certificates found in the configured trust targets.")).toBeInTheDocument();
    rerender(<FulcioCertificates isFetching={false} certificates={[certificate]} fetchError={new Error("offline")} />);
    expect(screen.getByText("Unable to refresh trusted Fulcio certificates")).toBeInTheDocument();
    expect(screen.getByText("fulcio.crt.pem")).toBeInTheDocument();
  });
});
