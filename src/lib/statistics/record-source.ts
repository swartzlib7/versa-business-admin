/**
 * Statistics fed from records (1.0.14), server side. After a record of type T
 * changes, every statistic whose Source record type is T is recomputed and its
 * values written (stat-lines-store writeComputedStatLines). Statistics need
 * Postgres; in fixture mode this is a no-op.
 */
import { adapter } from "@/lib/data/adapter";
import { parseStatHeaderConfig } from "@/lib/statistics/model";
import { computeSourceSteps, statSourceFromData, withRecordFields, type StatSource } from "@/lib/statistics/source-values";
import { writeComputedStatLines } from "@/lib/db/stat-lines-store";

type Header = { id: string; data?: Record<string, unknown> };
type SourceRecord = Parameters<typeof withRecordFields>[0][number] & { id: string };
type SourceLines = Array<Record<string, unknown>>;
/** Gives a statistic what it totals. */
type ReadLines = (source: StatSource) => Promise<SourceLines>;

/** The fields a statistic reads on its source: nothing else of a record changes its values. */
const fieldsOf = (source: StatSource): string[] =>
  [source.dateField, source.valueField, source.valueFallbackField, source.filterField, source.filterField2].filter((f): f is string => !!f);

/**
 * The records of a type, holding the fields the statistics read (1.0.49, OI-46 (a)). The
 * database picks those fields out, so a save no longer carries every record of its type whole
 * (each with all its fields, lines and relations) to refresh the statistics it feeds.
 */
const listOfType = (recordType: string, fields: string[]): Promise<SourceRecord[]> => {
  if (adapter.listRecordFields && recordType !== "statistics") return adapter.listRecordFields(recordType, fields);
  return adapter.listRecords ? adapter.listRecords({ type_api_name: recordType }) : Promise.resolve([]);
};

/**
 * What a statistic totals, out of the records of its source type: their lines (each with its
 * record's own fields), or the records themselves (1.0.15: each record counts once, with its
 * own header fields).
 */
function linesOf(records: SourceRecord[], readFrom: StatSource["readFrom"]): SourceLines {
  if (readFrom === "records") {
    return records.map((record) => ({ ...(record.data ?? {}), name: record.name, status: record.data?.status ?? record.status }));
  }
  return withRecordFields(records);
}

/** For one statistic: the records of its source type, or the one record it names. */
const readForOne: ReadLines = async (source) => {
  if (source.recordId && source.readFrom === "lines") {
    const one = adapter.getRecord ? await adapter.getRecord(source.recordId) : null;
    return one && one.type_api_name === source.recordType ? withRecordFields([one]) : [];
  }
  return linesOf(await listOfType(source.recordType, fieldsOf(source)), source.readFrom);
};

/**
 * For every statistic a type feeds: the type's records are read once and laid out once
 * (1.0.39, OI-44: one save refreshes each of them, and each used to read the type again).
 * `fields`: what all of those statistics read, together.
 */
function readOnce(fields: string[]): ReadLines {
  const records = new Map<string, Promise<SourceRecord[]>>();
  const laidOut = new Map<string, SourceLines>();
  return async (source) => {
    let reading = records.get(source.recordType);
    if (!reading) records.set(source.recordType, (reading = listOfType(source.recordType, fields)));
    const all = await reading;
    if (source.recordId && source.readFrom === "lines") return withRecordFields(all.filter((record) => record.id === source.recordId));
    const key = source.recordType + "|" + source.readFrom;
    let lines = laidOut.get(key);
    if (!lines) laidOut.set(key, (lines = linesOf(all, source.readFrom)));
    return lines;
  };
}

/** 1.0.33: a stock-unit quantity falls back to its typed quantity on lines that have none. */
async function valueFallbackField(recordType: string, valueField: string | null): Promise<string | null> {
  if (!valueField) return null;
  const [{ getRecordType }, { listAllFieldDefinitionsEverywhere }, { typedQtyFieldFor }] = await Promise.all([
    import("@/lib/fixtures/record-types"),
    import("@/lib/fixtures/catalog"),
    import("@/lib/stock/units"),
  ]);
  const type = getRecordType(recordType);
  const object = type?.object_api_name || recordType;
  return typedQtyFieldFor(listAllFieldDefinitionsEverywhere().filter((f) => f.object_api_name === object), valueField);
}

async function refreshHeader(
  header: Header,
  readLines: ReadLines,
): Promise<{ written: number; cleared: number } | null> {
  const data = header.data ?? {};
  const source = statSourceFromData(data);
  if (!source) return null;
  // 1.0.50 (OI-68): a stored statistic is read in its own Time zone, never this install's.
  const parsed = parseStatHeaderConfig(data, null);
  if (!parsed.ok) {
    console.warn(`Statistic ${header.id} was not refreshed from its records: ${parsed.errors.join(" ")}`);
    return null;
  }
  source.valueFallbackField = await valueFallbackField(source.recordType, source.valueField);
  const lines = await readLines(source);
  return writeComputedStatLines(header.id, computeSourceSteps(parsed.config, source, lines));
}

/** Recompute one statistic from its source. null when it has no source (or no DB). */
export async function refreshStatisticFromSource(headerId: string): Promise<{ written: number; cleared: number } | null> {
  if (!adapter.getRecord) return null;
  try {
    const header = await adapter.getRecord(headerId);
    if (!header || header.type_api_name !== "statistics") return null;
    return await refreshHeader(header, readForOne);
  } catch (err) {
    console.warn("Statistic source refresh failed", headerId, err);
    return null;
  }
}

/** Recompute every statistic fed by this record type. Errors are logged, never thrown. */
export async function refreshStatisticsFedBy(typeApiName: string): Promise<void> {
  if (!adapter.listRecords) return;
  if (typeApiName === "statistics") return;
  try {
    const headers = await adapter.listRecords({ type_api_name: "statistics" });
    const fed: Header[] = [];
    const fields = new Set<string>();
    for (const header of headers) {
      const source = statSourceFromData(header.data ?? {});
      if (!source || source.recordType !== typeApiName) continue;
      source.valueFallbackField = await valueFallbackField(source.recordType, source.valueField);
      for (const field of fieldsOf(source)) fields.add(field);
      fed.push(header);
    }
    if (!fed.length) return;
    const readLines = readOnce([...fields]);
    for (const header of fed) await refreshHeader(header, readLines);
  } catch (err) {
    console.warn("Statistics source refresh failed for", typeApiName, err);
  }
}

/** After a records API write: a statistic recomputes itself; any other type feeds its statistics. */
export async function refreshAfterRecordWrite(typeApiName: string, recordId: string): Promise<void> {
  if (typeApiName === "statistics") {
    await refreshStatisticFromSource(recordId);
    return;
  }
  await refreshStatisticsFedBy(typeApiName);
}
