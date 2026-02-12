import * as d3 from "d3";
import { SpotifyRow } from "./loadSpotify";

export function releasesByMonth(data: SpotifyRow[]) {
  const keyed = d3.rollup(
    data.filter((d) => d.album_release_date),
    (v) => v.length,
    (d) => d3.timeMonth(d.album_release_date!)
  );

  return Array.from(keyed, ([month, count]) => ({ month, count })).sort(
    (a, b) => +a.month - +b.month
  );
}

export function heatmapYearExplicitAvgPop(data: SpotifyRow[]) {
  const rows = data.filter((d) => d.album_release_date && d.track_popularity != null);

  const grouped = d3.rollup(
    rows,
    (v) => ({
      mean: d3.mean(v, (d) => d.track_popularity!) ?? null,
      count: v.length,
    }),
    (d) => d.album_release_date!.getFullYear(),
    (d) => (d.explicit ? "Explicit" : "Clean")
  );

  const years = Array.from(grouped.keys()).sort((a, b) => a - b);
  const flags = ["Clean", "Explicit"] as const;

  const cells: { year: number; flag: (typeof flags)[number]; value: number | null; count: number }[] = [];

  for (const y of years) {
    for (const f of flags) {
      const val = grouped.get(y)?.get(f);
      cells.push({ year: y, flag: f, value: val?.mean ?? null, count: val?.count ?? 0 });
    }
  }

  return { years, flags, cells };
}

export function sampleForParallelCoords(data: SpotifyRow[], n = 900) {
  const cleaned = data.filter(
    (d) =>
      d.track_popularity != null &&
      d.artist_popularity != null &&
      d.artist_followers != null &&
      d.track_duration_min != null &&
      d.album_total_tracks != null
  );

  cleaned.sort((a, b) => b.track_popularity! - a.track_popularity!);

  return cleaned.slice(0, Math.min(n, cleaned.length));
}
