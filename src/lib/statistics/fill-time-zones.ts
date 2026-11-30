/**
 * Start-up step (1.0.21): every statistic gets its own Time zone. One stored before 1.0.21
 * takes the install zone, which the first 1.0.21 start wrote from the host's zone: the
 * zone its graph lines were stamped in, so no graph moves. Its stamps are recalculated
 * anyway, which changes nothing where the zones agree. A statistic that has a zone is never
 * touched. 1.0.36: an upgrade step (upgrade/steps.ts `statistic-time-zones`), run once per install;
 * every save has given a statistic its zone since 1.0.21 (records/pipeline.ts).
 */
import { isPostgresDataSource } from "@/lib/db/data-source";

export async function fillStatisticTimeZones(): Promise<number> {
  if (!isPostgresDataSource()) return 0;
  const { adapter } = await import("@/lib/data/adapter");
  if (!adapter.listRecords) return 0;
  const { installTimeZone } = await import("@/lib/settings/install-time-zone");
  const { touchRecordFieldDb } = await import("@/lib/db/records-store");
  const { restampStatLinesForHeader } = await import("@/lib/db/stat-lines-store");
  const zone = installTimeZone();
  const statistics = await adapter.listRecords({ type_api_name: "statistics" });
  let filled = 0;
  for (const statistic of statistics) {
    if (String(statistic.data?.time_zone ?? "").trim()) continue;
    await touchRecordFieldDb(statistic.id, "time_zone", zone);
    await restampStatLinesForHeader(statistic.id);
    filled += 1;
  }
  return filled;
}
