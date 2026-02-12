import * as d3 from "d3";
import { useEffect, useRef } from "react";

type Cell = { year: number; flag: string; value: number | null };

export default function ExplicitHeatmap({
  years,
  flags,
  cells,
}: {
  years: number[];
  flags: readonly string[];
  cells: Cell[];
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    const container = ref.current;
    const width = container.clientWidth;
    const height = 260;

    const margin = { top: 34, right: 18, bottom: 50, left: 70 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    d3.select(container).selectAll("*").remove();

    const svg = d3
      .select(container)
      .append("svg")
      .attr("width", width)
      .attr("height", height);

    svg
      .append("text")
      .attr("x", margin.left)
      .attr("y", 18)
      .attr("font-size", 12)
      .text("Average track popularity (0–100)");

    const g = svg
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    if (cells.length === 0) return;

    const x = d3
      .scaleBand<number>()
      .domain(years)
      .range([0, innerW])
      .padding(0.05);

    const y = d3
      .scaleBand<string>()
      .domain(flags)
      .range([0, innerH])
      .padding(0.08);

    const values = cells.map((c) => c.value).filter((v): v is number => v != null);
    const vmin = d3.min(values) ?? 0;
    const vmax = d3.max(values) ?? 100;

    const color = d3.scaleSequential(d3.interpolateViridis).domain([vmin, vmax]);

    g.selectAll("rect")
      .data(cells)
      .join("rect")
      .attr("x", (d) => x(d.year)!)
      .attr("y", (d) => y(d.flag)!)
      .attr("width", x.bandwidth())
      .attr("height", y.bandwidth())
      .attr("rx", 3)
      .attr("fill", (d) => (d.value == null ? "#22242c" : color(d.value)));

    const tickYears = years.filter(y => y % 3 === 0); // 2009–2025 => 2010, 2013, 2016, 2019, 2022, 2025-ish

    const xAxisG = g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).tickValues(tickYears));

    xAxisG.selectAll("text")
    .attr("text-anchor", "end")
    .attr("transform", "rotate(-35)")
    .attr("dx", "-0.6em")
    .attr("dy", "0.2em");

    g.append("g")
      .attr("class", "axis")
      .call(d3.axisLeft(y));

    svg
      .append("text")
      .attr("x", margin.left + innerW / 2)
      .attr("y", height - 10)
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .text("Year");

    svg
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", - (margin.top + innerH / 2))
      .attr("y", 16)
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .text("Explicit flag");

    const legendW = 150;
    const legendH = 10;
    const lgX = margin.left + innerW - legendW;
    const lgY = 8;

    const defs = svg.append("defs");
    const grad = defs
      .append("linearGradient")
      .attr("id", "heat-grad")
      .attr("x1", "0%")
      .attr("x2", "100%")
      .attr("y1", "0%")
      .attr("y2", "0%");

    const stops = d3.range(0, 1.0001, 0.1);
    grad.selectAll("stop")
      .data(stops)
      .join("stop")
      .attr("offset", (d) => `${d * 100}%`)
      .attr("stop-color", (d) => color(vmin + d * (vmax - vmin)));

    svg
      .append("rect")
      .attr("x", lgX)
      .attr("y", lgY)
      .attr("width", legendW)
      .attr("height", legendH)
      .attr("fill", "url(#heat-grad)")
      .attr("stroke", "#2a2d3a");

    svg
      .append("text")
      .attr("x", lgX)
      .attr("y", lgY + 26)
      .attr("font-size", 11)
      .text(`${vmin.toFixed(1)}`);

    svg
      .append("text")
      .attr("x", lgX + legendW)
      .attr("y", lgY + 26)
      .attr("text-anchor", "end")
      .attr("font-size", 11)
      .text(`${vmax.toFixed(1)}`);
  }, [years, flags, cells]);

  return <div className="viz" ref={ref} />;
}
