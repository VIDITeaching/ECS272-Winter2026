import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";

type Datum = { month: Date; total: number; clean: number; explicit: number };
type DateRange = [Date, Date] | null;
type ExplicitFilter = "all" | "explicit" | "clean";

type Props = {
  data: Datum[];
  brushedRange: DateRange;
  onBrushRange: (r: DateRange) => void;
  explicitFilter: ExplicitFilter;
  onExplicitFilterChange: (f: ExplicitFilter) => void;
};

function useResize(ref: React.RefObject<HTMLElement>) {
  const [s, setS] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => {
      const cr = e[0].contentRect;
      setS({ width: cr.width, height: cr.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return s;
}

export default function ReleaseTrend({
  data,
  brushedRange,
  onBrushRange,
  explicitFilter,
  onExplicitFilterChange,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const { width, height } = useResize(wrapRef);
  const m = { top: 18, right: 16, bottom: 34, left: 44 };

  const extentX = useMemo<[Date, Date]>(() => {
    const ex = d3.extent(data, (d) => d.month) as [Date, Date];
    return ex?.[0] && ex?.[1] ? ex : [new Date(2009, 0, 1), new Date(2025, 0, 1)];
  }, [data]);

  useEffect(() => {
    const svgEl = svgRef.current;
    const wrap = wrapRef.current;
    if (!svgEl || !wrap) return;

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();
    if (!width || !height || data.length === 0) return;

    const innerW = Math.max(0, width - m.left - m.right);
    const innerH = Math.max(0, height - m.top - m.bottom);

    const g = svg
      .attr("width", width)
      .attr("height", height)
      .append("g")
      .attr("transform", `translate(${m.left},${m.top})`);

    const x = d3.scaleTime().domain(extentX).range([0, innerW]);
    const yMax = d3.max(data, (d) => d.total) ?? 0;
    const y = d3.scaleLinear().domain([0, yMax * 1.05]).nice().range([innerH, 0]);

    g.append("g")
      .attr("class", "gridline")
      .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(() => ""));

    g.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0,${innerH})`)
      .call(
        d3
          .axisBottom(x)
          .ticks(Math.max(4, Math.floor(innerW / 140)))
          .tickFormat(d3.timeFormat("%Y") as any)
      );

    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));

    g.append("text")
      .attr("x", 0)
      .attr("y", -6)
      .style("font-size", "12px")
      .style("font-weight", 600)
      .text("Monthly release volume");

    g.append("text")
      .attr("x", -innerH / 2)
      .attr("y", -36)
      .attr("transform", "rotate(-90)")
      .style("font-size", "11px")
      .style("fill", "var(--muted)")
      .text("Number of tracks");

    g.append("text")
      .attr("x", innerW / 2)
      .attr("y", innerH + 28)
      .style("font-size", "11px")
      .style("text-anchor", "middle")
      .style("fill", "var(--muted)")
      .text("Release month");

    const CLEAN = "#b9bcc7";
    const EXPL = "#f0c36a";

    const opacityFor = (series: "clean" | "explicit") => {
      if (explicitFilter === "all") return 1;
      return explicitFilter === series ? 1 : 0.18;
    };

    const lineClean = d3
      .line<Datum>()
      .x((d) => x(d.month))
      .y((d) => y(d.clean))
      .curve(d3.curveMonotoneX);

    const lineExpl = d3
      .line<Datum>()
      .x((d) => x(d.month))
      .y((d) => y(d.explicit))
      .curve(d3.curveMonotoneX);

    const legend = g
      .append("g")
      .attr("class", "legend")
      .attr("transform", `translate(${Math.max(0, innerW - 220)}, -6)`);

    const legendItem = (dx: number, label: string, stroke: string, series: "clean" | "explicit") => {
      const item = legend.append("g").attr("transform", `translate(${dx}, 0)`).style("cursor", "pointer");

      item
        .append("line")
        .attr("x1", 0)
        .attr("x2", 20)
        .attr("y1", 0)
        .attr("y2", 0)
        .attr("stroke", stroke)
        .attr("stroke-width", 2.4)
        .attr("opacity", opacityFor(series));

      item
        .append("text")
        .attr("x", 28)
        .attr("y", 1)
        .style("font-size", "11px")
        .style("fill", "var(--muted)")
        .attr("opacity", opacityFor(series))
        .text(label);

      item.on("click", () => {
        onExplicitFilterChange(
          series === "explicit"
            ? explicitFilter === "explicit"
              ? "all"
              : "explicit"
            : explicitFilter === "clean"
            ? "all"
            : "clean"
        );
      });
    };

    legendItem(0, "Clean", CLEAN, "clean");
    legendItem(110, "Explicit", EXPL, "explicit");

    g.append("path")
      .datum(data)
      .attr("fill", "none")
      .attr("stroke", CLEAN)
      .attr("stroke-width", 1.7)
      .attr("opacity", opacityFor("clean"))
      .attr("d", lineClean as any);

    g.append("path")
      .datum(data)
      .attr("fill", "none")
      .attr("stroke", EXPL)
      .attr("stroke-width", 1.7)
      .attr("opacity", opacityFor("explicit"))
      .attr("d", lineExpl as any);

    const tooltip = d3
      .select(wrap)
      .selectAll<HTMLDivElement, null>("div.tooltip")
      .data([null])
      .join("div")
      .attr("class", "tooltip")
      .style("opacity", 0);

    const bisect = d3.bisector<Datum, Date>((d) => d.month).left;

    g.append("rect")
      .attr("x", 0)
      .attr("y", 0)
      .attr("width", innerW)
      .attr("height", innerH)
      .style("fill", "transparent")
      .style("pointer-events", "all")
      .on("mousemove", (event) => {
        const [mx, my] = d3.pointer(event, wrap);
        const xLocal = mx - m.left;
        if (xLocal < 0 || xLocal > innerW) return;
        const dt = x.invert(xLocal);
        const i = Math.max(0, Math.min(data.length - 1, bisect(data, dt)));
        const d = data[i];

        tooltip
          .style("opacity", 1)
          .style("left", `${mx + 12}px`)
          .style("top", `${my + 12}px`)
          .html(
            `<div style="font-weight:600;margin-bottom:4px;">${d3.timeFormat("%b %Y")(d.month)}</div>` +
              `<div>Total: <b>${d.total}</b></div>` +
              `<div>Clean: <b>${d.clean}</b></div>` +
              `<div>Explicit: <b>${d.explicit}</b></div>`
          );
      })
      .on("mouseleave", () => tooltip.style("opacity", 0));

    const brushLayer = g.append("g").attr("class", "brush");
    const selRect = g
      .append("rect")
      .attr("class", "selection-rect")
      .attr("y", 0)
      .attr("height", innerH)
      .attr("rx", 6)
      .attr("ry", 6)
      .style("pointer-events", "none")
      .style("opacity", 0);

    const brush = d3
      .brushX()
      .extent([
        [0, 0],
        [innerW, innerH],
      ])
      .on("end", (event) => {
        if (!event.sourceEvent) return;
        if (!event.selection) return onBrushRange(null);

        const [px0, px1] = event.selection as [number, number];
        const d0 = x.invert(px0);
        const d1 = x.invert(px1);
        onBrushRange(+d0 <= +d1 ? [d0, d1] : [d1, d0]);
      });

    brushLayer.call(brush as any);
    svg.on("dblclick", () => onBrushRange(null));

    (svgEl as any).__xScale__ = x;
    (svgEl as any).__selRect__ = selRect;
    (svgEl as any).__brush__ = brush;
    (svgEl as any).__brushLayer__ = brushLayer;

    return () => svg.on("dblclick", null);
  }, [data, width, height, extentX, explicitFilter, onBrushRange, onExplicitFilterChange]);

  useEffect(() => {
    const svgEl = svgRef.current as any;
    const x = svgEl?.__xScale__ as d3.ScaleTime<number, number> | undefined;
    const selRect = svgEl?.__selRect__ as d3.Selection<SVGRectElement, unknown, null, undefined> | undefined;
    const brush = svgEl?.__brush__ as d3.BrushBehavior<unknown> | undefined;
    const brushLayer = svgEl?.__brushLayer__ as d3.Selection<SVGGElement, unknown, null, undefined> | undefined;
    if (!x || !brush || !brushLayer || !selRect) return;

    if (!brushedRange) {
      brushLayer.call((brush as any).move, null);
      selRect.interrupt().transition().duration(200).ease(d3.easeCubicInOut).style("opacity", 0);
      return;
    }

    const [a, b] =
      +brushedRange[0] <= +brushedRange[1] ? brushedRange : [brushedRange[1], brushedRange[0]];

    brushLayer.call((brush as any).move, [x(a), x(b)]);

    selRect
      .interrupt()
      .transition()
      .duration(200)
      .ease(d3.easeCubicInOut)
      .style("opacity", 1)
      .attr("x", x(a))
      .attr("width", Math.max(0, x(b) - x(a)));
  }, [brushedRange, explicitFilter, width, height, data, extentX]);

  return (
    <div ref={wrapRef} className="viz">
      <svg ref={svgRef} />
    </div>
  );
}

