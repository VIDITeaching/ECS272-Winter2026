import * as d3 from "d3";
import { useEffect, useRef } from "react";

export default function ReleaseTrend({
  data,
}: {
  data: { month: Date; count: number }[];
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    const container = ref.current;
    const width = container.clientWidth;
    const height = 260;

    const margin = { top: 34, right: 18, bottom: 42, left: 56 };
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
      .text("Monthly release volume");

    const g = svg
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    if (data.length === 0) return;

    const x = d3
      .scaleTime()
      .domain(d3.extent(data, (d) => d.month) as [Date, Date])
      .range([0, innerW]);

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => d.count)!])
      .nice()
      .range([innerH, 0]);

    g.append("g")
      .attr("class", "gridline")
      .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(() => ""))
      .selectAll("path")
      .remove();

    const area = d3
      .area<{ month: Date; count: number }>()
      .x((d) => x(d.month))
      .y0(innerH)
      .y1((d) => y(d.count));

    const line = d3
      .line<{ month: Date; count: number }>()
      .x((d) => x(d.month))
      .y((d) => y(d.count));

    g.append("path")
      .datum(data)
      .attr("d", area)
      .attr("fill", "#2c2f3a")
      .attr("stroke", "none");

    g.append("path")
      .datum(data)
      .attr("d", line)
      .attr("fill", "none")
      .attr("stroke", "#d6d7db")
      .attr("stroke-width", 1.5);

    g.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0,${innerH})`)
      .call(d3.axisBottom(x).ticks(6));

    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));

    svg
      .append("text")
      .attr("x", margin.left + innerW / 2)
      .attr("y", height - 10)
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .text("Release month");

    svg
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", - (margin.top + innerH / 2))
      .attr("y", 16)
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .text("Number of tracks");
  }, [data]);

  return <div className="viz" ref={ref} />;
}
