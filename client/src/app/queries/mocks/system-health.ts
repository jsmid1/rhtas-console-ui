import type { ProbeSample, ServiceHealth, SystemHealthResponse } from "@app/client";

const healthyService = (
  name: ServiceHealth["name"],
  probed: boolean,
  latencyP95Ms?: number,
  endpointUrl?: string,
): ServiceHealth => ({
  name,
  status: "healthy",
  probed,
  endpointUrl: endpointUrl ?? null,
  latencyP95Ms,
  errorRate: 0,
  uptimePercentage: 100,
  consecutiveFailures: 0,
  probeCount: 120,
});

export const systemHealthMock: SystemHealthResponse = {
  securesignStatus: "healthy",
  securesignStatusReason: null,
  rekorStatus: "healthy",
  fulcioStatus: "healthy",
  ctlogStatus: "healthy",
  trillianStatus: "healthy",
  tsaStatus: "healthy",
  tufStatus: "healthy",
  services: [
    healthyService("rekor", true, 210, "https://rekor.example.test"),
    healthyService("fulcio", true, 92, "https://fulcio.example.test"),
    healthyService("ctlog", false),
    healthyService("trillian", false),
    healthyService("tsa", true, 304, "https://tsa.example.test/api/v1/timestamp"),
    healthyService("tuf", true, 110, "https://tuf.example.test"),
  ],
  // Monitoring not configured: no counts, nothing invented.
  metrics: {
    status: "disabled",
    reason: null,
    windowSeconds: 3600,
    updatedAt: null,
    errorRates: null,
    signingActivity: null,
  },
  probeIntervalSeconds: 30,
  windowSeconds: 3600,
  updatedAt: "2026-06-30T09:18:32.658987Z",
};
export const systemHealthMetricsAvailableMock: SystemHealthResponse = {
  ...systemHealthMock,
  metrics: {
    status: "available",
    reason: null,
    windowSeconds: 3600,
    updatedAt: "2026-06-30T09:18:32.658987Z",
    errorRates: {
      totalRequests: 5120,
      totalErrors: 2001,
      errorRate: 2001 / 5120,
      serverErrors: 1512,
      clientErrors: 1,
      timeouts: 488,
      byService: [
        {
          name: "fulcio",
          monitored: true,
          requests: 1200,
          errors: 600,
          errorRate: 0.5,
          recent: { requests: 40, errors: 0, errorRate: 0 },
        },
        {
          name: "rekor",
          monitored: true,
          requests: 3920,
          errors: 1401,
          errorRate: 1401 / 3920,
          recent: { requests: 20, errors: 2, errorRate: 0.1 },
        },
        {
          name: "tsa",
          monitored: false,
          requests: null,
          errors: null,
          errorRate: null,
          recent: null,
        },
      ],
      recentWindowSeconds: 300,
    },
    signingActivity: {
      certificatesIssued: 312,
      logEntriesAdded: 305,
      timestampsIssued: null,
    },
  },
};

const probeSample = (
  timestamp: string,
  status: ProbeSample["status"],
  source: ProbeSample["source"],
  latencyMs?: number | null,
  httpStatusCode?: number | null,
  error?: string | null,
): ProbeSample => ({
  timestamp,
  status,
  success: status === "healthy",
  latencyMs: latencyMs ?? null,
  httpStatusCode: httpStatusCode ?? null,
  source,
  error: error ?? null,
});

const serviceHistory = (name: ServiceHealth["name"], samples: ProbeSample[]): ServiceHealth => {
  const service = systemHealthMock.services.find((candidate) => candidate.name === name);
  if (!service) throw new Error(`Unknown service: ${name}`);
  return { ...service, probeHistory: samples };
};

export const systemHealthHistoryMock: SystemHealthResponse = {
  ...systemHealthMock,
  services: [
    serviceHistory("rekor", [
      probeSample("2026-06-30T09:18:02Z", "healthy", "http", 208, 200),
      probeSample("2026-06-30T09:17:32Z", "healthy", "http", 214, 200),
      probeSample("2026-06-30T09:17:02Z", "healthy", "http", 202, 200),
    ]),
    serviceHistory("fulcio", [
      probeSample("2026-06-30T09:18:02Z", "healthy", "http", 90, 200),
      probeSample("2026-06-30T09:17:32Z", "healthy", "http", 94, 200),
      probeSample("2026-06-30T09:17:02Z", "healthy", "http", 88, 200),
    ]),
    serviceHistory("ctlog", [
      probeSample("2026-06-30T09:18:02Z", "healthy", "condition"),
      probeSample("2026-06-30T09:17:32Z", "healthy", "condition"),
      probeSample("2026-06-30T09:17:02Z", "healthy", "condition"),
    ]),
    serviceHistory("trillian", [
      probeSample("2026-06-30T09:18:02Z", "healthy", "condition"),
      probeSample("2026-06-30T09:17:32Z", "healthy", "condition"),
      probeSample("2026-06-30T09:17:02Z", "healthy", "condition"),
    ]),
    serviceHistory("tsa", [
      probeSample("2026-06-30T09:18:02Z", "healthy", "http", 300, 200),
      probeSample("2026-06-30T09:17:32Z", "healthy", "http", 308, 200),
      probeSample("2026-06-30T09:17:02Z", "healthy", "http", 296, 200),
    ]),
    serviceHistory("tuf", [
      probeSample("2026-06-30T09:18:02Z", "healthy", "http", 108, 200),
      probeSample("2026-06-30T09:17:32Z", "healthy", "http", 112, 200),
      probeSample("2026-06-30T09:17:02Z", "healthy", "http", 104, 200),
    ]),
  ],
};
