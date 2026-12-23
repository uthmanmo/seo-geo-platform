import { createLogger } from "@seo-geo/core";
import { expect, it } from "vitest";
import { healthz, readyz } from "./health";
import { correlatedReadinessFixture } from "./readiness-correlation.fixture";

it("rehearses readiness loss and recovery without treating an available process as a ready service", async () => {
  const incidentLogs: string[] = [];
  const correlationLogs: string[] = [];
  const logger = createLogger({ sink: (line) => incidentLogs.push(line) });
  let databaseAvailable = true;
  let pingCount = 0;
  const ping = () => {
    pingCount += 1;
    return databaseAvailable
      ? Promise.resolve()
      : Promise.reject(new Error("synthetic readiness tabletop outage"));
  };
  const probes = async () => {
    const beforeLiveness = pingCount;
    const live = healthz();
    expect(pingCount).toBe(beforeLiveness);
    const ready = await readyz(ping, logger);
    expect(pingCount).toBe(beforeLiveness + 1);
    expect(live.status).toBe(200);
    expect(await live.json()).toEqual({ status: "ok" });
    expect(ready.headers.get("cache-control")).toBe("no-store");
    return ready;
  };

  const baseline = await probes();
  expect(baseline.status).toBe(200);
  expect(await baseline.json()).toEqual({ status: "ready" });
  expect(incidentLogs).toHaveLength(0);

  databaseAvailable = false;
  const unavailable = await probes();
  expect(unavailable.status).toBe(503);
  expect(await unavailable.json()).toEqual({ status: "unavailable" });
  expect(incidentLogs).toHaveLength(1);
  expect(unavailable.headers.get("x-request-id")).toBeTruthy();
  expect(JSON.parse(incidentLogs[0] ?? "{}")).toMatchObject({
    request_id: unavailable.headers.get("x-request-id"),
  });

  // The older fixture used a body field; the shipped endpoint preserves its existing body.
  const correlated = await correlatedReadinessFixture(ping, (line) => correlationLogs.push(line));
  expect(correlated.status).toBe(503);
  const incidentRef = correlated.headers.get("x-request-id");
  expect(incidentRef).toBeTruthy();
  expect(await correlated.json()).toEqual({ status: "unavailable", request_id: incidentRef });
  expect(correlationLogs).toHaveLength(1);
  expect(JSON.parse(correlationLogs[0] ?? "{}")).toMatchObject({ request_id: incidentRef });
  expect(correlationLogs[0]).not.toContain("synthetic readiness tabletop outage");

  databaseAvailable = true;
  const recovered = await probes();
  expect(recovered.status).toBe(200);
  expect(await recovered.json()).toEqual({ status: "ready" });
  expect(incidentLogs).toHaveLength(1);
});
