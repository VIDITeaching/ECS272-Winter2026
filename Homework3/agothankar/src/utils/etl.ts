import * as d3 from "d3";
import { toDate, dayKeyUTC, parseDayKeyUTC } from "./date";

export type MedalType = "Gold" | "Silver" | "Bronze";
export const MEDALS: readonly MedalType[] = [
  "Gold",
  "Silver",
  "Bronze",
] as const;

export type GenderType = "Male" | "Female" | "Unknown";

export type MedallistRow = {
  medal_date: Date;
  medal_type: MedalType;
  country: string;
  discipline: string;
  gender: GenderType;
  event?: string;
  medal_event?: string;
  team?: string;
};

export type CountryTotal = { country: string; total: number };
export type DailySeriesPoint = { day: Date; value: number };
export type DisciplineCount = { discipline: string; count: number };
export type GenderCount = { gender: GenderType; count: number };

export type DisciplineGenderCount = {
  discipline: string;
  male: number;
  female: number;
  unknown: number;
  total: number;
};

export function normalizeMedalType(raw: unknown): MedalType | null {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (s.startsWith("gold")) return "Gold";
  if (s.startsWith("silver")) return "Silver";
  if (s.startsWith("bronze")) return "Bronze";
  return null;
}

export function normalizeGender(raw: unknown): GenderType {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (s === "male" || s === "m" || s === "men" || s === "man") return "Male";
  if (s === "female" || s === "f" || s === "women" || s === "woman")
    return "Female";
  return "Unknown";
}

let _cache: ReadonlyArray<MedallistRow> | null = null;

export async function loadMedallistsCached(): Promise<
  ReadonlyArray<MedallistRow>
> {
  if (_cache) return _cache;

  const raw = await d3.csv("../../data/medallists.csv", d3.autoType);

  const out: MedallistRow[] = [];
  for (const r of raw as any[]) {
    const md = toDate(r.medal_date);
    const country = String(r.country ?? "").trim();
    const discipline = String(r.discipline ?? "").trim();

    const medal = normalizeMedalType(r.medal_type);
    if (!md || !country || !discipline || !medal) continue;

    const gender = normalizeGender(r.gender);

    const event = r.event != null ? String(r.event).trim() : undefined;
    const medal_event =
      r.medal_event != null ? String(r.medal_event).trim() : undefined;
    const team = r.team != null ? String(r.team).trim() : undefined;

    out.push({
      medal_date: md,
      medal_type: medal,
      country,
      discipline,
      gender,
      event: event || undefined,
      medal_event: medal_event || undefined,
      team: team || undefined,
    });
  }

  _cache = Object.freeze(out);
  return _cache;
}

export function clearMedallistsCache() {
  _cache = null;
}

function medalAwardKey(r: MedallistRow): string {
  const day = dayKeyUTC(r.medal_date);
  const eventish =
    r.event?.trim() || r.medal_event?.trim() || r.team?.trim() || "";
  return eventish
    ? [day, r.country, r.discipline, r.medal_type, eventish].join("||")
    : [day, r.country, r.discipline, r.medal_type].join("||");
}

export function dedupeMedalAwards(
  rows: ReadonlyArray<MedallistRow>,
): MedallistRow[] {
  const seen = new Set<string>();
  const out: MedallistRow[] = [];
  for (const r of rows) {
    const k = medalAwardKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

/** ---------- View 1 ---------- */

export type CountryMedalsDDI = {
  country: string;
  Gold: number;
  Silver: number;
  Bronze: number;
  total: number;
  disciplines: number;
  ddi: number;
};

export function computeCountryMedalsDDI(
  rows: ReadonlyArray<MedallistRow>,
  topN: number,
  sortByDDIDesc: boolean = true,
): CountryMedalsDDI[] {
  const awards = dedupeMedalAwards(rows);

  const map = new Map<
    string,
    {
      Gold: number;
      Silver: number;
      Bronze: number;
      total: number;
      discSet: Set<string>;
    }
  >();

  for (const r of awards) {
    let obj = map.get(r.country);
    if (!obj) {
      obj = { Gold: 0, Silver: 0, Bronze: 0, total: 0, discSet: new Set() };
      map.set(r.country, obj);
    }
    obj[r.medal_type] += 1;
    obj.total += 1;
    obj.discSet.add(r.discipline);
  }

  const arr: CountryMedalsDDI[] = Array.from(map.entries()).map(
    ([country, v]) => {
      const disciplines = v.discSet.size;
      const ddi = v.total > 0 ? disciplines / v.total : 0;
      return {
        country,
        Gold: v.Gold,
        Silver: v.Silver,
        Bronze: v.Bronze,
        total: v.total,
        disciplines,
        ddi,
      };
    },
  );

  const top = arr.sort((a, b) => b.total - a.total).slice(0, Math.max(0, topN));
  top.sort((a, b) => (sortByDDIDesc ? b.ddi - a.ddi : a.ddi - b.ddi));
  return top;
}

export function topCountriesByTotal(
  rows: ReadonlyArray<MedallistRow>,
  n: number,
): CountryTotal[] {
  const awards = dedupeMedalAwards(rows);

  const totals = d3.rollup(
    awards,
    (v) => v.length,
    (d) => d.country,
  );
  return Array.from(totals.entries())
    .map(([country, total]) => ({ country, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, Math.max(0, n));
}

/** ---------- View 2 ---------- */

export function buildDailyCounts(
  rows: ReadonlyArray<MedallistRow>,
  countries: readonly string[],
): {
  days: Date[];
  dailyByCountry: Map<string, Map<string, number>>;
} {
  const awards = dedupeMedalAwards(rows);

  const cset = new Set(countries);
  const daySet = new Set<string>();
  const dailyByCountry = new Map<string, Map<string, number>>();

  for (const c of countries) dailyByCountry.set(c, new Map());

  for (const r of awards) {
    if (!cset.has(r.country)) continue;

    const k = dayKeyUTC(r.medal_date);
    daySet.add(k);

    const m = dailyByCountry.get(r.country);
    if (!m) continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }

  const dayKeys = Array.from(daySet).sort();
  const days = dayKeys.map(parseDayKeyUTC);
  return { days, dailyByCountry };
}

export function buildDailyStackMatrix(
  days: readonly Date[],
  dailyByCountry: Map<string, Map<string, number>>,
  countries: readonly string[],
): Array<{ day: Date } & Record<string, number>> {
  const out: Array<{ day: Date } & Record<string, number>> = [];

  for (const day of days) {
    const k = dayKeyUTC(day);
    const obj: { day: Date } & Record<string, number> = { day };
    for (const c of countries) obj[c] = dailyByCountry.get(c)?.get(k) ?? 0;
    out.push(obj);
  }

  return out;
}

/** ---------- View 3 ---------- */

export function disciplineBreakdownForCountry(
  rows: ReadonlyArray<MedallistRow>,
  country: string,
  topK: number,
): DisciplineCount[] {
  const awards = dedupeMedalAwards(rows);

  const filtered = awards.filter((r) => r.country === country);
  const counts = d3.rollup(
    filtered,
    (v) => v.length,
    (d) => d.discipline,
  );

  const sorted = Array.from(counts.entries())
    .map(([discipline, count]) => ({ discipline, count }))
    .sort((a, b) => b.count - a.count);

  const k = Math.max(0, topK);
  const top = sorted.slice(0, k);
  const restSum = d3.sum(sorted.slice(k), (d) => d.count);

  if (restSum > 0) top.push({ discipline: "Other", count: restSum });
  return top;
}

export function disciplineGenderBreakdownForCountry(
  rows: ReadonlyArray<MedallistRow>,
  country: string,
  selectedDateRange?: [Date, Date] | null,
  topK: number = 12,
  includeOther: boolean = true,
): DisciplineGenderCount[] {
  let filtered = rows.filter((r) => r.country === country);

  if (selectedDateRange) {
    const s = d3.utcDay.floor(selectedDateRange[0]);
    const e = d3.utcDay.floor(selectedDateRange[1]);
    filtered = filtered.filter((r) => {
      const dt = d3.utcDay.floor(r.medal_date);
      return dt >= s && dt <= e;
    });
  }

  const byDiscGender = d3.rollup(
    filtered,
    (v) => v.length,
    (d) => d.discipline,
    (d) => d.gender,
  );

  const all: DisciplineGenderCount[] = Array.from(byDiscGender.entries()).map(
    ([discipline, genderMap]) => {
      const male = genderMap.get("Male") ?? 0;
      const female = genderMap.get("Female") ?? 0;
      const unknown = genderMap.get("Unknown") ?? 0;
      return {
        discipline,
        male,
        female,
        unknown,
        total: male + female + unknown,
      };
    },
  );

  all.sort((a, b) => b.total - a.total);

  if (!includeOther) return all;

  const k = Math.max(0, topK);
  const top = all.slice(0, k);
  const rest = all.slice(k);

  if (!rest.length) return top;

  const other: DisciplineGenderCount = {
    discipline: "Other",
    male: d3.sum(rest, (d) => d.male),
    female: d3.sum(rest, (d) => d.female),
    unknown: d3.sum(rest, (d) => d.unknown),
    total: d3.sum(rest, (d) => d.total),
  };

  if (other.total > 0) top.push(other);
  return top;
}
