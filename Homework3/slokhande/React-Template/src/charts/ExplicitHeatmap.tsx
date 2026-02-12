import React, { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

type ExplicitFilter = "all" | "explicit" | "clean";

type Cell = {
  year: number;
  flag: "Clean" | "Explicit";
  value: number | null;
  count: number;
};

type Props = {
  years: number[];
  flags: readonly ("Clean" | "Explicit")[];
  cells: Cell[];
  selectedExplicitFilter: ExplicitFilter;
  onExplicitFilterChange: (f: ExplicitFilter) => void;
};

function useResize(ref: React.RefObject<HTMLElement>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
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

export default function ExplicitHeatmap({
  years,
  flags,
  cells,
  selectedExplicitFilter,
  onExplicitFilterChange,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const { width, height } = useResize(wrapRef);

  const margin = { top: 56, right: 18, bottom: 48, left: 64 };

  const valueExtent: [number, number] = [0, 100];

  const isFlagActive = (flag: "Clean" | "Explicit") => {
    if (selectedExplicitFilter === "all") return true;
    if (selectedExplicitFilter === "explicit") return flag === "Explicit";
    return flag === "Clean";
  };

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    if (!width || !height) return;

    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const g = svg
      .attr("width", width)
      .attr("height", height)
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleBand<number>().domain(years).range([0, innerW]).padding(0.08);
    const y = d3.scaleBand<string>().domain(flags as any).range([0, innerH]).padding(0.12);

    const color = d3.scaleSequential(d3.interpolateViridis).domain(valueExtent);

    g.append("g")
      .attr("transform", `translate(0,${innerH})`)
      .call(d3.axisBottom(x).tickValues(years.filter((yy) => yy % 2 === 0)))
      .selectAll("text")
      .attr("transform", "rotate(-35)")
      .style("text-anchor", "end");

    const yAxis = g.append("g").call(d3.axisLeft(y));

    g.append("text")
      .attr("x", 0)
      .attr("y", -16)
      .style("font-weight", 600)
      .text("Average track popularity (0–100)");

    const legendW = Math.min(200, innerW * 0.4);
    const legendH = 10;
    const legendX = innerW - legendW;
    const legendY = -34;

    const defs = svg.append("defs");
    const grad = defs
      .append("linearGradient")
      .attr("id", "heat-grad")
      .attr("x1", "0%")
      .attr("x2", "100%");

    d3.range(0, 1.01, 0.1).forEach((t) => {
      grad.append("stop")
        .attr("offset", `${t * 100}%`)
        .attr("stop-color", color(valueExtent[0] + t * (valueExtent[1] - valueExtent[0])));
    });

    g.append("rect")
      .attr("x", legendX)
      .attr("y", legendY)
      .attr("width", legendW)
      .attr("height", legendH)
      .attr("rx", 4)
      .attr("fill", "url(#heat-grad)");

    g.append("text")
      .attr("x", legendX)
      .attr("y", legendY + legendH + 14)
      .style("font-size", "11px")
      .style("fill", "var(--muted)")
      .text("0");

    g.append("text")
      .attr("x", legendX + legendW)
      .attr("y", legendY + legendH + 14)
      .attr("text-anchor", "end")
      .style("font-size", "11px")
      .style("fill", "var(--muted)")
      .text("100");

    const tooltip = d3.select(wrapRef.current).append("div").attr("class", "tooltip").style("opacity", 0);

    g.selectAll<SVGRectElement, Cell>("rect.cell")
      .data(cells, (d: any) => `${d.year}-${d.flag}`)
      .join("rect")
      .attr("class", "cell")
      .attr("x", (d) => x(d.year)!)
      .attr("y", (d) => y(d.flag)!)
      .attr("width", x.bandwidth())
      .attr("height", y.bandwidth())
      .attr("rx", 4)
      .attr("fill", (d) => (d.value == null ? "#2a2d3a" : color(d.value)))
      .call((sel) =>
        sel
          .transition()
          .duration(260)
          .ease(d3.easeCubicInOut)
          .style("opacity", (d) => (isFlagActive(d.flag) ? 1 : 0.22))
          .style("stroke", (d) => (isFlagActive(d.flag) ? "rgba(232,232,234,0.25)" : "transparent"))
          .style("stroke-width", (d) => (isFlagActive(d.flag) ? 1 : 0))
      )
      .on("mouseenter", (_, d) => {
        tooltip
          .style("opacity", 1)
          .html(
            `<b>${d.flag}</b><br/>
             Year: ${d.year}<br/>
             Avg popularity: ${d.value?.toFixed(1)}<br/>
             N tracks: ${d.count}`
          );
      })
      .on("mousemove", (e) => {
        const [mx, my] = d3.pointer(e, wrapRef.current);
        tooltip.style("left", `${mx + 12}px`).style("top", `${my + 12}px`);
      })
      .on("mouseleave", () => tooltip.style("opacity", 0));

    yAxis
      .selectAll<SVGTextElement, string>("text")
      .style("cursor", "pointer")
      .style("font-weight", (lbl) => (isFlagActive(lbl as any) && selectedExplicitFilter !== "all" ? "700" : "400"))
      .style("opacity", (lbl) => (isFlagActive(lbl as any) ? 1 : 0.55))
      .on("click", (_, lbl) => {
        onExplicitFilterChange(
          lbl === "Explicit"
            ? selectedExplicitFilter === "explicit"
              ? "all"
              : "explicit"
            : selectedExplicitFilter === "clean"
            ? "all"
            : "clean"
        );
      });

    return () => tooltip.remove();
  }, [years, flags, cells, width, height, selectedExplicitFilter]);

  return (
    <div ref={wrapRef} className="viz">
      <svg ref={svgRef} />
    </div>
  );
}
