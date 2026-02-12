import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { SpotifyRow } from "../data/loadSpotify";

type Props = { data: SpotifyRow[] };

function useResize(ref: React.RefObject<HTMLElement>) {
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0].contentRect;
      setSize({ width: cr.width, height: cr.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

type Dim = {
  key: string;
  label: string;
  accessor: (d: SpotifyRow) => number;
  scale: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>;
  formatTick?: (v: number) => string;
};

function logTickValues(domain: [number, number]) {
  const [a, b] = domain;
  const lo = Math.max(1, Math.min(a, b));
  const hi = Math.max(1, Math.max(a, b));
  const minPow = Math.floor(Math.log10(lo));
  const maxPow = Math.ceil(Math.log10(hi));
  const ticks: number[] = [];
  for (let p = minPow; p <= maxPow; p++) ticks.push(Math.pow(10, p));
  return ticks.filter((t) => t >= lo && t <= hi);
}

export default function ParallelCoords({ data }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const { width, height } = useResize(wrapRef);

  const margin = { top: 44, right: 24, bottom: 24, left: 24 };

  const BASE_OPACITY = 0.12;
  const DIM_OPACITY = 0.05;

  const CLEAN_STROKE = "#b9bcc7";
  const EXPLICIT_STROKE = "#f0c36a";

  const dims = useMemo(() => {
    const cleaned = data.filter(
      (d) =>
        d.track_popularity != null &&
        d.artist_popularity != null &&
        d.artist_followers != null &&
        d.track_duration_min != null &&
        d.album_total_tracks != null
    );

    const getExtent = (acc: (d: SpotifyRow) => number) => {
      const vals = cleaned.map(acc).filter((v) => Number.isFinite(v));
      return [d3.min(vals) ?? 0, d3.max(vals) ?? 1] as [number, number];
    };

    const followersVals = cleaned.map((d) => Math.max(1, d.artist_followers!)).filter((v) => v > 0);
    const followersExtent: [number, number] = [d3.min(followersVals) ?? 1, d3.max(followersVals) ?? 10];

    const popDomain: [number, number] = [0, 100];
    const durationExtent = getExtent((d) => d.track_duration_min!);
    const tracksExtent = getExtent((d) => d.album_total_tracks!);
    
    const defs: Omit<Dim, "scale">[] = [
    { key: "track_popularity", label: "Track popularity (0–100)", accessor: (d) => d.track_popularity! },
    { key: "artist_popularity", label: "Artist popularity (0–100)", accessor: (d) => d.artist_popularity! },
    { key: "artist_followers", label: "Artist followers (log 10)", accessor: (d) => Math.max(1, d.artist_followers!) },
    { key: "track_duration_min", label: "Duration (minutes)", accessor: (d) => d.track_duration_min! },
    { key: "album_total_tracks", label: "Album track count", accessor: (d) => d.album_total_tracks! },
  ];

    return defs.map((dd) => {
      if (dd.key === "artist_followers") {
        return {
          ...dd,
          scale: d3.scaleLog().domain(followersExtent).clamp(true),
          formatTick: (v) => d3.format("~s")(v),
        };
      }

      let domain: [number, number];
      if (dd.key === "track_popularity" || dd.key === "artist_popularity") domain = popDomain;
      else if (dd.key === "track_duration_min") domain = [Math.max(0, durationExtent[0]), durationExtent[1]];
      else domain = [Math.max(0, tracksExtent[0]), tracksExtent[1]];

      return { ...dd, scale: d3.scaleLinear().domain(domain).nice() };
    });
  }, [data]);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    if (!svgRef.current) return;
    svg.selectAll("*").remove();

    if (!width || !height || data.length === 0 || dims.length === 0) return;

    const innerW = Math.max(0, width - margin.left - margin.right);
    const innerH = Math.max(0, height - margin.top - margin.bottom);

    const g = svg
      .attr("width", width)
      .attr("height", height)
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scalePoint<string>().domain(dims.map((d) => d.key)).range([0, innerW]).padding(0.5);

    const yByKey = new Map<string, Dim["scale"]>();
    for (const d of dims) {
      d.scale.range([innerH, 0]);
      yByKey.set(d.key, d.scale);
    }

    const tooltip = d3.select(wrapRef.current).append("div").attr("class", "tooltip").style("opacity", 0);

    const line = d3.line<[number, number]>().x((p) => p[0]).y((p) => p[1]);

    const pathFor = (row: SpotifyRow) => {
      const pts: [number, number][] = [];
      for (const d of dims) {
        const sx = x(d.key)!;
        const sy = (yByKey.get(d.key) as any)(d.accessor(row));
        pts.push([sx, sy]);
      }
      return line(pts) ?? "";
    };

    const axis = (dim: Dim) => {
      const sc: any = yByKey.get(dim.key);

      if (dim.key === "artist_followers") {
        const dom = (sc.domain() as [number, number]).map((v: number) => Math.max(1, v)) as [number, number];
        const tickVals = logTickValues(dom);
        const a = d3.axisLeft(sc).tickValues(tickVals);
        a.tickFormat((v: any) => (dim.formatTick ? dim.formatTick(+v) : String(v)));
        return a;
      }

      const a = d3.axisLeft(sc).ticks(5);
      if (dim.formatTick) a.tickFormat((v: any) => dim.formatTick!(+v));
      return a;
    };

    const dimG = g
      .append("g")
      .selectAll("g.dim")
      .data(dims)
      .join("g")
      .attr("class", "dim")
      .attr("transform", (d) => `translate(${x(d.key)},0)`);

    dimG.append("g").attr("class", "axis").each(function (d) {
      d3.select(this).call(axis(d) as any);
    });

    dimG
      .append("text")
      .attr("y", -12)
      .attr("text-anchor", "middle")
      .style("font-size", "11px")
      .style("font-weight", 600)
      .text((d) => d.label);

    const legend = g.append("g").attr("class", "legend").attr("transform", `translate(0, -26)`);

    legend
      .append("line")
      .attr("x1", innerW - 220)
      .attr("x2", innerW - 196)
      .attr("y1", 0)
      .attr("y2", 0)
      .attr("stroke", CLEAN_STROKE)
      .attr("stroke-width", 2);

    legend
      .append("text")
      .attr("x", innerW - 188)
      .attr("y", 1)
      .style("font-size", "11px")
      .text("Clean");

    legend
      .append("line")
      .attr("x1", innerW - 120)
      .attr("x2", innerW - 96)
      .attr("y1", 0)
      .attr("y2", 0)
      .attr("stroke", EXPLICIT_STROKE)
      .attr("stroke-width", 2);

    legend
      .append("text")
      .attr("x", innerW - 88)
      .attr("y", 1)
      .style("font-size", "11px")
      .text("Explicit");

    const pathsG = g.append("g").attr("class", "pc-paths");

    const strokeFor = (d: SpotifyRow) => (d.explicit ? EXPLICIT_STROKE : CLEAN_STROKE);
    const keyFn = (d: SpotifyRow) => d.track_id || `${d.track_name}-${d.artist_name}-${d.album_id}`;

    const paths = pathsG
      .selectAll<SVGPathElement, SpotifyRow>("path")
      .data(data, keyFn)
      .join(
        (enter) =>
          enter
            .append("path")
            .attr("d", pathFor)
            .attr("fill", "none")
            .attr("stroke", strokeFor)
            .attr("stroke-width", 1)
            .attr("opacity", 0)
            .call((sel) => sel.transition().duration(260).ease(d3.easeCubicInOut).attr("opacity", BASE_OPACITY)),
        (update) =>
          update.call((sel) =>
            sel
              .transition()
              .duration(260)
              .ease(d3.easeCubicInOut)
              .attr("d", pathFor)
              .attr("stroke", strokeFor)
              .attr("opacity", BASE_OPACITY)
          ),
        (exit) =>
          exit.call((sel) => sel.transition().duration(180).ease(d3.easeCubicInOut).attr("opacity", 0).remove())
      );

    paths
      .on("mouseenter", (_, d) => {
        paths
          .interrupt()
          .transition()
          .duration(100)
          .attr("opacity", (p) => (p === d ? 1 : DIM_OPACITY))
          .attr("stroke-width", (p) => (p === d ? 2.4 : 1));

        tooltip
          .style("opacity", 1)
          .html(
            `<div style="font-weight:600;margin-bottom:4px;">${d.track_name}</div>` +
              `<div style="color:var(--muted);margin-bottom:6px;">${d.artist_name}</div>` +
              `<div>Track pop: <b>${d.track_popularity}</b></div>` +
              `<div>Artist pop: <b>${d.artist_popularity}</b></div>` +
              `<div>Followers: <b>${d3.format("~s")(Math.max(1, d.artist_followers ?? 0))}</b></div>` +
              `<div>Duration: <b>${(d.track_duration_min ?? 0).toFixed(2)} min</b></div>` +
              `<div>Album tracks: <b>${d.album_total_tracks}</b></div>`
          );
      })
      .on("mousemove", (event) => {
        const [mx, my] = d3.pointer(event, wrapRef.current);
        tooltip.style("left", `${mx + 12}px`).style("top", `${my + 12}px`);
      })
      .on("mouseleave", () => {
        paths
          .interrupt()
          .transition()
          .duration(160)
          .ease(d3.easeCubicInOut)
          .attr("opacity", BASE_OPACITY)
          .attr("stroke-width", 1);

        tooltip.style("opacity", 0);
      });

    return () => tooltip.remove();
  }, [data, dims, width, height]);

  return (
    <div ref={wrapRef} className="viz viz-pc">
      <svg ref={svgRef} />
    </div>
  );
}

