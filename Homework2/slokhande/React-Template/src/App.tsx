import { useEffect, useMemo, useState } from "react";
import "./style.css";

import { loadSpotify, SpotifyRow } from "./data/loadSpotify";
import {
  releasesByMonth,
  heatmapYearExplicitAvgPop,
  sampleForParallelCoords,
} from "./data/transforms";

import ReleaseTrend from "./charts/ReleaseTrend";
import ExplicitHeatmap from "./charts/ExplicitHeatmap";
import ParallelCoords from "./charts/ParallelCoords";

export default function App() {
  const [data, setData] = useState<SpotifyRow[]>([]);
  const [loading, setLoading] = useState(true);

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

  const v1 = useMemo(() => releasesByMonth(filtered), [filtered]);
  const v2 = useMemo(() => heatmapYearExplicitAvgPop(filtered), [filtered]);
  const v3 = useMemo(() => sampleForParallelCoords(filtered, 900), [filtered]);

  return (
    <div className="page">
      <header className="header">
        <h1>Spotify Global Music (2009–2025) Visualisation</h1>
        <p className="subtitle">
          Dataset fields include track popularity, explicitness,
          artist popularity/followers, and release dates
        </p>
      </header>

      {loading ? (
        <div className="loading">Loading data…</div>
      ) : (
        <main className="grid">
          <section className="card">
            <div className="card-head">
              <h2>Tracks released over time</h2>
              <p className="hint">Monthly release counts from album release date</p>
            </div>
            <ReleaseTrend data={v1} />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Explicitness vs time (avg popularity)</h2>
              <p className="hint">Heatmap cells = average track popularity by year and explicit flag</p>
            </div>
            <ExplicitHeatmap years={v2.years} flags={v2.flags} cells={v2.cells} />
          </section>

          <section className="card card-wide">
            <div className="card-head">
              <h2>Parallel Coordinates (multi-metric)</h2>
              <p className="hint">
                Each polyline is a track (sampled top popularity). Axes compare popularity, followers (log), duration, etc
              </p>
            </div>
            <ParallelCoords data={v3} />
          </section>
        </main>
      )}
    </div>
  );
}
