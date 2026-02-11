import React, { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { useResizeObserver, useDebounceCallback } from "usehooks-ts";
import { ComponentSize, Margin } from "../types";

import {
  loadMedallistsCached,
  computeCountryMedalsDDI,
  CountryMedalsDDI,
  MEDALS,
} from "../utils/etl";

type MedalStackedBarDDIProps = {
  selectedDateRange?: [Date, Date] | null;
};

type BarDatum = d3.SeriesPoint<CountryMedalsDDI> & { key: string };

function normalizeDayRange(range: [Date, Date]): [Date, Date] {
  const a = d3.utcDay.floor(range[0]);
  const b = d3.utcDay.floor(range[1]);
  return a <= b ? [a, b] : [b, a];
}

function clampTooltipToContainer(
  tooltip: HTMLDivElement,
  containerRect: DOMRect,
  mx: number,
  my: number,
) {
  const pad = 12;

  tooltip.style.opacity = "1";
  tooltip.style.left = "0px";
  tooltip.style.top = "0px";

  const tipW = tooltip.offsetWidth;
  const tipH = tooltip.offsetHeight;

  const maxLeft = Math.max(4, containerRect.width - tipW - 4);
  const maxTop = Math.max(4, containerRect.height - tipH - 4);

  let left = mx + pad;
  let top = my + pad;

  if (left > maxLeft) left = mx - tipW - pad;
  if (top > maxTop) top = my - tipH - pad;

  left = Math.max(4, Math.min(maxLeft, left));
  top = Math.max(4, Math.min(maxTop, top));

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

export default function MedalStackedBarDDI({
  selectedDateRange = null,
}: MedalStackedBarDDIProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const [data, setData] = useState<CountryMedalsDDI[]>([]);

  const margin: Margin = { top: 52, right: 10, bottom: 70, left: 60 };

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const onResize = useDebounceCallback((s: ComponentSize) => setSize(s), 200);

  useResizeObserver({
    ref: containerRef as React.RefObject<HTMLDivElement>,
    onResize,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    el.style.position = "relative";

    const tip = document.createElement("div");
    tip.style.position = "absolute";
    tip.style.pointerEvents = "none";
    tip.style.opacity = "0";
    tip.style.background = "rgba(0,0,0,0.85)";
    tip.style.color = "white";
    tip.style.padding = "6px 8px";
    tip.style.borderRadius = "6px";
    tip.style.fontSize = "12px";
    tip.style.lineHeight = "1.2";
    tip.style.whiteSpace = "nowrap";
    tip.style.zIndex = "10";

    el.appendChild(tip);
    tooltipRef.current = tip;

    return () => {
      tip.remove();
      tooltipRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const rows = await loadMedallistsCached();
      let filtered = rows;

      if (selectedDateRange) {
        const [s, e] = normalizeDayRange(selectedDateRange);

        filtered = rows.filter((r: any) => {
          const dt = d3.utcDay.floor(r.medal_date);
          return dt >= s && dt <= e;
        });
      }

      const top = computeCountryMedalsDDI(filtered, 12);
      if (!cancelled) setData(top);
    };

    run().catch(console.error);

    return () => {
      cancelled = true;
    };
  }, [selectedDateRange]);

  useEffect(() => {
    const svgEl = svgRef.current;
    const containerEl = containerRef.current;
    if (!svgEl || !containerEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll("*").interrupt();
    svg.selectAll("*").remove();

    if (!size.width || !size.height || data.length === 0) return;

    const width = size.width;
    const height = size.height;

    const innerW = Math.max(0, width - margin.left - margin.right);
    const innerH = Math.max(0, height - margin.top - margin.bottom + 35);

    const g = svg
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const xBand = d3
      .scaleBand<string>()
      .domain(data.map((d) => d.country))
      .range([0, innerW])
      .padding(0.2);

    const yLin = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => d.total) ?? 0])
      .nice()
      .range([innerH, 0]);

    const stacked = d3.stack<CountryMedalsDDI>().keys(MEDALS as any)(
      data as any,
    );

    const color = d3
      .scaleOrdinal<string, string>()
      .domain(MEDALS as any)
      .range(["#D4AF37", "#C0C0C0", "#CD7F32"]);

    const tooltip = tooltipRef.current;
    const fmtNum = d3.format(",");
    const fmtDDI = (v: number) => v.toFixed(2);

    const medalGroups = g
      .append("g")
      .attr("class", "bars")
      .selectAll("g")
      .data(stacked)
      .join("g")
      .attr("fill", (d: any) => color(d.key));

    const rects = medalGroups
      .selectAll<SVGRectElement, BarDatum>("rect")
      .data((series: any) =>
        series.map((pt: any) => ({ ...pt, key: series.key })),
      )
      .join("rect")
      .attr("x", (d) => xBand(d.data.country) ?? 0)
      .attr("width", xBand.bandwidth())
      .attr("y", innerH)
      .attr("height", 0)
      .style("cursor", "default");

    rects
      .transition()
      .duration(850)
      .ease(d3.easeCubicInOut)
      .attr("y", (d) => yLin(d[1]))
      .attr("height", (d) => Math.max(0, yLin(d[0]) - yLin(d[1])));

    rects
      .on("mousemove", function (event, d) {
        if (!tooltip) return;

        g.selectAll<SVGRectElement, unknown>("rect").attr("opacity", 0.85);
        d3.select(this).attr("opacity", 1);

        const medalCount = Math.max(0, d[1] - d[0]);
        tooltip.innerHTML = `${d.data.country}<br/>${d.key}: ${fmtNum(
          medalCount,
        )}<br/>Total: ${fmtNum(d.data.total)}<br/>DDI: ${fmtDDI(d.data.ddi)}`;

        const containerRect = containerEl.getBoundingClientRect();
        const mx = event.clientX - containerRect.left;
        const my = event.clientY - containerRect.top;

        clampTooltipToContainer(tooltip, containerRect, mx, my);
      })
      .on("mouseleave", () => {
        if (tooltip) tooltip.style.opacity = "0";
        g.selectAll<SVGRectElement, unknown>("rect").attr("opacity", 1);
      });

    g.append("g").call(d3.axisLeft(yLin).ticks(6));

    const gx = g
      .append("g")
      .attr("transform", `translate(0,${innerH})`)
      .call(d3.axisBottom(xBand));

    const labelFontSize =
      innerW < 600 ? 8 : innerW < 900 ? 9 : innerW < 1200 ? 9.5 : 11;

    gx.selectAll("text")
      .attr("text-anchor", "middle")
      .attr("font-size", labelFontSize)
      .attr("dy", "0.9em");

    const ddiRowY = innerH + 30;
    const ddiTexts = g
      .append("g")
      .selectAll("text.ddi")
      .data(data)
      .join("text")
      .attr("class", "ddi")
      .attr("x", (d) => (xBand(d.country) ?? 0) + xBand.bandwidth() / 2)
      .attr("y", ddiRowY)
      .attr("text-anchor", "middle")
      .attr("font-size", 10)
      .attr("opacity", 0)
      .text((d) => `DDI ${d.ddi.toFixed(2)}`);

    ddiTexts
      .transition()
      .duration(650)
      .ease(d3.easeCubicInOut)
      .attr("opacity", 0.8);

    const headerG = svg
      .append("g")
      .attr("transform", `translate(${margin.left}, ${12})`);

    if (selectedDateRange) {
      const fmt = d3.utcFormat("%b %d");
      const [s, e] = normalizeDayRange(selectedDateRange);

      headerG
        .append("text")
        .attr("x", 0)
        .attr("y", 10)
        .attr("font-size", 11)
        .attr("font-weight", 700)
        .attr("opacity", 0.8)
        .text(`Filtered from ${fmt(s)} to ${fmt(e)}`);
    }

    const legend = headerG
      .append("g")
      .attr("transform", `translate(${Math.max(0, innerW - 260)}, 0)`);

    legend
      .append("text")
      .attr("x", 75)
      .attr("y", 4)
      .attr("font-size", 11)
      .attr("font-weight", 650)
      .attr("opacity", 0.9)
      .text("Medal type");

    const startX = 0;
    const startY = 18;
    const itemGap = 78;

    (MEDALS as readonly string[]).forEach((m, i) => {
      const item = legend
        .append("g")
        .attr("transform", `translate(${startX + i * itemGap}, ${startY})`);

      item
        .append("rect")
        .attr("x", 0)
        .attr("y", -10)
        .attr("width", 12)
        .attr("height", 12)
        .attr("rx", 2)
        .attr("ry", 2)
        .attr("fill", color(m));

      item
        .append("text")
        .attr("x", 18)
        .attr("y", 0)
        .attr("font-size", 11)
        .attr("dominant-baseline", "middle")
        .text(m);
    });
  }, [size, data, selectedDateRange]);

  return (
    <div ref={containerRef} className="chart-container">
      <svg ref={svgRef} width="100%" height="100%" />
    </div>
  );
}
