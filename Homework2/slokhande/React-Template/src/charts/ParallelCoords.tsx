import * as d3 from "d3";
import { useEffect, useRef } from "react";
import { SpotifyRow } from "../data/loadSpotify";

type Dim = {
  key: string;
  label: string;
  value: (d: any) => number;
  scale: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>;
  ticks?: number;
};

export default function ParallelCoords({ data }: { data: SpotifyRow[] }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    const container = ref.current;
    const width = container.clientWidth;
    const height = 360;

    const margin = { top: 44, right: 18, bottom: 40, left: 18 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    d3.select(container).selectAll("*").remove();

    const svg = d3
      .select(container)
      .append("svg")
      .attr("width", width)
      .attr("height", height);

    const g = svg
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    if (data.length === 0) return;

    const dims: Dim[] = [
      {
        key: "track_popularity",
        label: "Track popularity",
        value: (d) => d.track_popularity!,
        scale: d3.scaleLinear(),
        ticks: 5,
      },
      {
        key: "artist_popularity",
        label: "Artist popularity",
        value: (d) => d.artist_popularity!,
        scale: d3.scaleLinear(),
        ticks: 5,
      },
      {
        key: "artist_followers",
        label: "Artist followers (log)",
        value: (d) => Math.max(1, d.artist_followers!),
        scale: d3.scaleLog(),
        ticks: 5,
      },
      {
        key: "track_duration_min",
        label: "Duration (min)",
        value: (d) => d.track_duration_min!,
        scale: d3.scaleLinear(),
        ticks: 5,
      },
      {
        key: "album_total_tracks",
        label: "Album tracks",
        value: (d) => d.album_total_tracks!,
        scale: d3.scaleLinear(),
        ticks: 5,
      },
    ];

    dims.forEach((dim) => {
      const values = data.map(dim.value);
      const minV = d3.min(values)!;
      const maxV = d3.max(values)!;

      if ("base" in dim.scale) {
        const lo = Math.max(1, minV);
        const hi = Math.max(lo + 1, maxV);
        (dim.scale as d3.ScaleLogarithmic<number, number>)
          .domain([lo, hi])
          .range([innerH, 0])
          .nice();
      } else {
        (dim.scale as d3.ScaleLinear<number, number>)
          .domain([minV, maxV])
          .range([innerH, 0])
          .nice();
      }
    });

    const x = d3
      .scalePoint<string>()
      .domain(dims.map((d) => d.key))
      .range([0, innerW])
      .padding(0.3);

    const color = d3
      .scaleOrdinal<string, string>()
      .domain(["Clean", "Explicit"])
      .range(["#b9bbc4", "#ffcc66"]);

    const labelOf = (d: SpotifyRow) => (d.explicit ? "Explicit" : "Clean");

    const pathFor = (row: SpotifyRow) => {
      const pts = dims.map((dim) => {
        const px = x(dim.key)!;
        const py = dim.scale(dim.value(row));
        return [px, py] as [number, number];
      });
      return d3.line<[number, number]>()(pts)!;
    };

    g.append("g")
      .selectAll("path")
      .data(data)
      .join("path")
      .attr("d", (d) => pathFor(d))
      .attr("fill", "none")
      .attr("stroke", (d) => color(labelOf(d)))
      .attr("stroke-opacity", 0.12)
      .attr("stroke-width", 1);

    const axisG = g
      .selectAll(".dim")
      .data(dims)
      .join("g")
      .attr("class", "dim")
      .attr("transform", (d) => `translate(${x(d.key)},0)`);

    axisG.each(function (dim) {
      const sel = d3.select(this);
      const axis =
        "base" in dim.scale
          ? d3.axisLeft(dim.scale as d3.ScaleLogarithmic<number, number>).ticks(dim.ticks ?? 5, "~s")
          : d3.axisLeft(dim.scale as d3.ScaleLinear<number, number>).ticks(dim.ticks ?? 5);

      sel.append("g").attr("class", "axis").call(axis as any);
    });

    axisG
      .append("text")
      .attr("y", -10)
      .attr("text-anchor", "middle")
      .attr("font-size", 11)
      .text((d) => d.label);

    const legend = svg
      .append("g")
      .attr("class", "legend")
      .attr("transform", `translate(${width - 240},${16})`);

    const items = ["Clean", "Explicit"];
    legend
      .selectAll("g")
      .data(items)
      .join("g")
      .attr("transform", (_, i) => `translate(${i * 80},0)`)
      .each(function (d) {
        const item = d3.select(this);
        item
          .append("line")
          .attr("x1", 0)
          .attr("y1", 0)
          .attr("x2", 22)
          .attr("y2", 0)
          .attr("stroke", color(d))
          .attr("stroke-width", 3);

        item
          .append("text")
          .attr("x", 28)
          .attr("y", 4)
          .attr("font-size", 12)
          .text(d);
      });

    svg
      .append("text")
      .attr("x", margin.left)
      .attr("y", 16)
      .attr("font-size", 12)
      .text(`Sampled ${data.length} tracks (sorted by popularity)`);
  }, [data]);

  return <div className="viz" ref={ref} />;
}
