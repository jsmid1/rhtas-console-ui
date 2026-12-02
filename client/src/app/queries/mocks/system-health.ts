import type { ServiceHealth, SystemHealthResponse } from "@app/client";

const healthyService = (name: ServiceHealth["name"], probed: boolean, latencyP95Ms?: number): ServiceHealth => ({
  name,
  status: "healthy",
  probed,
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
    healthyService("rekor", true, 210),
    healthyService("fulcio", true, 92),
    healthyService("ctlog", false),
    healthyService("trillian", false),
    healthyService("tsa", true, 304),
    healthyService("tuf", true, 110),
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
