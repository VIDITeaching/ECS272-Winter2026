import { useEffect, useMemo, useState } from "react";
import "./style.css";

import { loadSpotify, SpotifyRow } from "./data/loadSpotify";

import ReleaseTrend from "./charts/ReleaseTrend";
import ExplicitHeatmap from "./charts/ExplicitHeatmap";
import ParallelCoords from "./charts/ParallelCoords";

type DateRange = [Date, Date] | null;
type ExplicitFilter = "all" | "explicit" | "clean";

type MonthSplit = {
  month: Date;
  total: number;
  clean: number;
  explicit: number;
};

type HeatCell = {
  year: number;
  flag: "Clean" | "Explicit";
  value: number | null;
  count: number;
};

function monthStart(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function releasesByMonthSplit(rows: SpotifyRow[]): MonthSplit[] {
  const m = new Map<number, MonthSplit>();
  for (const r of rows) {
    const dt = r.album_release_date;
    if (!dt) continue;

    const ms = +monthStart(dt);
    const cur = m.get(ms) ?? { month: new Date(ms), total: 0, clean: 0, explicit: 0 };

    cur.total += 1;
    if (r.explicit) cur.explicit += 1;
    else cur.clean += 1;

    m.set(ms, cur);
  }
  return Array.from(m.values()).sort((a, b) => +a.month - +b.month);
}

function stableHash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return (h >>> 0) / 2 ** 32;
}

function stableSampleForParallel(rows: SpotifyRow[], n: number): SpotifyRow[] {
  const keyed = rows
    .map((d) => {
      const k = d.track_id || `${d.track_name}-${d.artist_name}-${d.album_id}`;
      return { d, r: stableHash(String(k)) };
    })
    .sort((a, b) => a.r - b.r);
  return keyed.slice(0, n).map((x) => x.d);
}

function buildHeatmap(rows: SpotifyRow[], yearMin = 2009, yearMax = 2025) {
  const years = Array.from({ length: yearMax - yearMin + 1 }, (_, i) => yearMin + i);
  const flags: readonly ("Clean" | "Explicit")[] = ["Clean", "Explicit"];

  const acc = new Map<string, { sum: number; count: number }>();

  for (const r of rows) {
    const y = r.album_release_date?.getFullYear();
    if (y == null || y < yearMin || y > yearMax) continue;

    const pop = r.track_popularity;
    if (pop == null || !Number.isFinite(pop)) continue;

    const flag: "Clean" | "Explicit" = r.explicit ? "Explicit" : "Clean";
    const key = `${y}-${flag}`;
    const cur = acc.get(key) ?? { sum: 0, count: 0 };
    cur.sum += pop;
    cur.count += 1;
    acc.set(key, cur);
  }

  const cells: HeatCell[] = [];
  for (const y of years) {
    for (const flag of flags) {
      const key = `${y}-${flag}`;
      const cur = acc.get(key);
      cells.push({
        year: y,
        flag,
        count: cur?.count ?? 0,
        value: cur && cur.count > 0 ? cur.sum / cur.count : null,
      });
    }
  }

  return { years, flags, cells };
}

export default function App() {
  const [data, setData] = useState<SpotifyRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateRange, setDateRange] = useState<DateRange>(null);
  const [explicitFilter, setExplicitFilter] = useState<ExplicitFilter>("all");

  useEffect(() => {
    loadSpotify()
      .then((rows) => setData(rows))
      .finally(() => setLoading(false));
  }, []);

  const yearExtent: [number, number] = [2009, 2025];

  const filtered = useMemo(() => {
    const [y0, y1] = yearExtent;
    return data.filter((d) => {
      const y = d.album_release_date?.getFullYear();
      return y != null && y >= y0 && y <= y1;
    });
  }, [data]);

  const v1 = useMemo(() => releasesByMonthSplit(filtered), [filtered]);

  const filteredByRange = useMemo(() => {
    if (!dateRange) return filtered;
    const [d0, d1] = dateRange;
    const a = +d0 <= +d1 ? d0 : d1;
    const b = +d0 <= +d1 ? d1 : d0;

    return filtered.filter((d) => {
      const dt = d.album_release_date;
      return dt != null && dt >= a && dt <= b;
    });
  }, [filtered, dateRange]);

  const v2 = useMemo(() => buildHeatmap(filteredByRange, yearExtent[0], yearExtent[1]), [filteredByRange]);

  const filteredForParallel = useMemo(() => {
    if (explicitFilter === "all") return filteredByRange;
    const wantExplicit = explicitFilter === "explicit";
    return filteredByRange.filter((d) => d.explicit === wantExplicit);
  }, [filteredByRange, explicitFilter]);

  const v3 = useMemo(() => stableSampleForParallel(filteredForParallel, 900), [filteredForParallel]);

  return (
    <div className="page">
      <header className="header">
        <h1>Exploring Explicit vs Clean Spotify Tracks: Time Trends, Popularity, and Artist Features</h1>
      </header>

      {loading ? (
        <div className="loading">Loading data…</div>
      ) : (
        <main className="grid">
          <section className="controls">
            <div className="controls-row">
              <div className="control">
                <div className="control-label">Selected time window</div>
                <div className="control-value">
                  {dateRange
                    ? `${dateRange[0].toISOString().slice(0, 10)} → ${dateRange[1].toISOString().slice(0, 10)}`
                    : "(none)"}
                </div>
              </div>

              <div className="control">
                <div className="control-label">Explicit filter</div>
                <div className="pill-group">
                  <button
                    className={`pill ${explicitFilter === "all" ? "pill-active" : ""}`}
                    onClick={() => setExplicitFilter("all")}
                  >
                    All
                  </button>
                  <button
                    className={`pill ${explicitFilter === "clean" ? "pill-active" : ""}`}
                    onClick={() => setExplicitFilter("clean")}
                  >
                    Clean
                  </button>
                  <button
                    className={`pill ${explicitFilter === "explicit" ? "pill-active" : ""}`}
                    onClick={() => setExplicitFilter("explicit")}
                  >
                    Explicit
                  </button>
                </div>
                <div className="control-note">You can also click “Clean/Explicit” on the heatmap y-axis.</div>
              </div>

              <div className="control">
                <div className="control-label">Reset</div>
                <button
                  className="pill"
                  onClick={() => {
                    setDateRange(null);
                    setExplicitFilter("all");
                  }}
                >
                  Clear selections
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Overview: Release trend over time (Clean vs Explicit)</h2>
              <p className="hint">
                Monthly release counts split by explicitness (drag to select a time window,
                double-click to clear)
              </p>
            </div>
            <ReleaseTrend
              data={v1}
              brushedRange={dateRange}
              onBrushRange={setDateRange}
              explicitFilter={explicitFilter}
              onExplicitFilterChange={setExplicitFilter}
            />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Focus View: Explicitness vs time (avg popularity)</h2>
              <p className="hint">Heatmap cells = average track popularity by year and explicit flag (hover for more info)</p>
            </div>
            <ExplicitHeatmap
              years={v2.years}
              flags={v2.flags}
              cells={v2.cells}
              selectedExplicitFilter={explicitFilter}
              onExplicitFilterChange={setExplicitFilter}
            />
          </section>

          <section className="card card-wide">
            <div className="card-head">
              <h2>Focus View: Parallel Coordinates (multi-metric)</h2>
              <p className="hint">Track characteristics within the current selection (hover a line for details)</p>
            </div>
            <ParallelCoords data={v3} />
          </section>
        </main>
      )}
    </div>
  );
}

