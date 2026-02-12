import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { useResizeObserver, useDebounceCallback } from "usehooks-ts";
import { ComponentSize, Margin } from "../types";

import {
  loadMedallistsCached,
  topCountriesByTotal,
  buildDailyCounts,
  buildDailyStackMatrix,
} from "../utils/etl";

type MedalStreamgraphProps = {
  selectedDateRange?: [Date, Date] | null;
  onDateRangeChange?: (range: [Date, Date] | null) => void;
};

function normalizeRange(range: [Date, Date]): [Date, Date] {
  const a = range[0];
  const b = range[1];
  return a <= b ? [a, b] : [b, a];
}

function clampTooltip(
  tooltip: HTMLDivElement,
  containerRect: DOMRect,
  cursorX: number,
  cursorY: number,
) {
  const offset = 12;

  tooltip.style.opacity = "1";
  tooltip.style.left = "0px";
  tooltip.style.top = "0px";

  const tipW = tooltip.offsetWidth || 140;
  const tipH = tooltip.offsetHeight || 44;

  const maxLeft = Math.max(4, containerRect.width - tipW - 4);
  const maxTop = Math.max(4, containerRect.height - tipH - 4);

  let left =
    containerRect.width - cursorX > tipW + offset
      ? cursorX + offset
      : cursorX - tipW - offset;

  let top =
    containerRect.height - cursorY > tipH + offset
      ? cursorY + offset
      : cursorY - tipH - offset;

  left = Math.max(4, Math.min(maxLeft, left));
  top = Math.max(4, Math.min(maxTop, top));

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

export default function MedalStreamgraph({
  selectedDateRange = null,
  onDateRangeChange,
}: MedalStreamgraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const [rows, setRows] = useState<any[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [brushMode, setBrushMode] = useState(false);

  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const programmaticBrushRef = useRef(false);
  const didInitialAnimateRef = useRef(false);

  const xScaleRef = useRef<d3.ScaleTime<number, number> | null>(null);
  const brushGRef = useRef<SVGGElement | null>(null);
  const brushBehaviorRef = useRef<d3.BrushBehavior<any> | null>(null);

  const margin: Margin = { top: 5, right: 12, bottom: 65, left: 44 };

  const color = useMemo(() => {
    return d3
      .scaleOrdinal<string, string>()
      .domain(countries)
      .range(d3.schemeTableau10);
  }, [countries]);

  const onResize = useDebounceCallback((s: ComponentSize) => setSize(s), 150);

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
    tip.style.zIndex = "5";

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
      const med = await loadMedallistsCached();
      const top = topCountriesByTotal(med, 8).map((d) => d.country);
      const { days, dailyByCountry } = buildDailyCounts(med, top);
      const mat = buildDailyStackMatrix(days, dailyByCountry, top);

      if (cancelled) return;
      setCountries(top);
      setRows(mat);
    };

    run().catch(console.error);

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    const containerEl = containerRef.current;
    if (!svgEl || !containerEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll("*").interrupt();
    svg.selectAll("*").remove();

    xScaleRef.current = null;
    brushGRef.current = null;
    brushBehaviorRef.current = null;

    if (
      !size.width ||
      !size.height ||
      rows.length === 0 ||
      countries.length === 0
    )
      return;

    const width = size.width;
    const height = size.height;
    const innerW = Math.max(0, width - margin.left - margin.right);
    const innerH = Math.max(0, height - margin.top - margin.bottom);

    const g = svg
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleUtc()
      .domain(d3.extent(rows, (d: any) => d.day) as [Date, Date])
      .range([0, innerW]);

    xScaleRef.current = x as any;

    const stack = d3
      .stack<any>()
      .keys(countries)
      .offset(d3.stackOffsetWiggle)
      .order(d3.stackOrderInsideOut);

    const layers = stack(rows);

    const y = d3
      .scaleLinear()
      .domain([
        d3.min(layers, (layer) => d3.min(layer, (d) => d[0])) ?? 0,
        d3.max(layers, (layer) => d3.max(layer, (d) => d[1])) ?? 0,
      ])
      .range([innerH, 0]);

    const area = d3
      .area<any>()
      .x((d: any) => x(d.data.day))
      .y0((d: any) => y(d[0]))
      .y1((d: any) => y(d[1]))
      .curve(d3.curveCatmullRom);

    const areaFlat = d3
      .area<any>()
      .x((d: any) => x(d.data.day))
      .y0(() => y(0))
      .y1(() => y(0))
      .curve(d3.curveCatmullRom);

    const tooltip = tooltipRef.current;
    const dateFmtTooltip = d3.utcFormat("%b %d, %Y");
    const fmtNum = d3.format(",");

    const layerSel = g
      .selectAll<SVGPathElement, any>("path.layer")
      .data(layers, (d: any) => d.key)
      .join("path")
      .attr("class", "layer")
      .attr("fill", (d: any) => color(d.key))
      .attr("opacity", 0.9)
      .style("cursor", brushMode ? "crosshair" : "default");

    if (!didInitialAnimateRef.current) {
      didInitialAnimateRef.current = true;

      layerSel
        .attr("opacity", 0)
        .attr("d", (d: any) => areaFlat(d) as any)
        .transition()
        .duration(900)
        .ease(d3.easeCubicInOut)
        .delay((_d, i) => i * 70)
        .attr("opacity", 0.9)
        .attrTween("d", function (d: any) {
          const d0 = areaFlat(d) as string;
          const d1 = area(d) as string;
          return d3.interpolateString(d0, d1) as any;
        });
    } else {
      layerSel.attr("d", (d: any) => area(d) as any);
    }

    if (!brushMode) {
      layerSel
        .on("mouseenter", function () {
          g.selectAll("path.layer").attr("opacity", 0.18);
          d3.select(this).attr("opacity", 0.95);
        })
        .on("mousemove", function (event, layer: any) {
          if (!tooltip) return;

          const [mx] = d3.pointer(event, g.node() as any);
          const day = x.invert(mx);

          const bisect = d3.bisector((d: any) => d.day).left;
          const i = Math.max(0, Math.min(rows.length - 1, bisect(rows, day)));
          const r = rows[i];

          const v = Number(r?.[layer.key] ?? 0);

          tooltip.innerHTML = `${layer.key}<br/>${dateFmtTooltip(
            r.day,
          )}<br/>Daily medals: ${fmtNum(v)}`;

          const containerRect = containerEl.getBoundingClientRect();
          const cursorX = event.clientX - containerRect.left;
          const cursorY = event.clientY - containerRect.top;

          clampTooltip(tooltip, containerRect, cursorX, cursorY);
        })
        .on("mouseleave", () => {
          g.selectAll("path.layer").attr("opacity", 0.9);
          if (tooltip) tooltip.style.opacity = "0";
        });
    } else {
      layerSel
        .on("mouseenter", null)
        .on("mousemove", null)
        .on("mouseleave", null);
      if (tooltip) tooltip.style.opacity = "0";
      g.selectAll("path.layer").attr("opacity", 0.9);
    }

    const dateFmtAxis = d3.utcFormat("%b %d");

    g.append("g")
      .attr("transform", `translate(0,${innerH})`)
      .call(
        d3
          .axisBottom(x)
          .ticks(d3.timeDay.every(1))
          .tickFormat(dateFmtAxis as any),
      );

    g.append("g").call(d3.axisLeft(y).ticks(4));

    svg
      .append("text")
      .attr("x", margin.left + innerW / 2)
      .attr("y", height - 6)
      .attr("text-anchor", "middle")
      .attr("font-size", 11)
      .text("Medal date (binned daily)");

    svg
      .append("text")
      .attr(
        "transform",
        `translate(14, ${margin.top + innerH / 2}) rotate(-90)`,
      )
      .attr("text-anchor", "middle")
      .attr("font-size", 11)
      .text("Daily medals (stream offset)");

    if (onDateRangeChange && brushMode) {
      const brush = d3
        .brushX()
        .extent([
          [0, 0],
          [innerW, innerH],
        ])
        .on("end", (event) => {
          if (programmaticBrushRef.current) return;

          if (!event.selection) {
            onDateRangeChange(null);
            return;
          }

          const [a, b] = event.selection as [number, number];
          const start = x.invert(Math.min(a, b));
          const end = x.invert(Math.max(a, b));

          const ONE_DAY_MS = 24 * 60 * 60 * 1000;
          let s = start;
          let e = end;

          if (e.getTime() - s.getTime() < ONE_DAY_MS) {
            e = new Date(s.getTime() + ONE_DAY_MS);
            const domainMax = x.domain()[1];
            if (e > domainMax) {
              e = domainMax;
              s = new Date(e.getTime() - ONE_DAY_MS);
            }

            programmaticBrushRef.current = true;
            d3.select(brushGRef.current).call(brush.move as any, [x(s), x(e)]);
            programmaticBrushRef.current = false;
          }

          onDateRangeChange(normalizeRange([s, e]));
        });

      brushBehaviorRef.current = brush;

      const brushG = g.append("g").attr("class", "brush").call(brush);
      brushGRef.current = brushG.node();

      brushG
        .selectAll<SVGRectElement, unknown>(".selection")
        .attr("rx", 6)
        .attr("ry", 6)
        .attr("fill-opacity", 0.18)
        .attr("stroke", "rgba(37,99,235,0.0)")
        .attr("stroke-width", 1.1);

      brushG
        .selectAll<SVGRectElement, unknown>(".overlay")
        .attr("cursor", "crosshair");

      if (selectedDateRange) {
        const [s, e] = normalizeRange(selectedDateRange);
        programmaticBrushRef.current = true;
        brushG.call(brush.move as any, [x(s), x(e)]);
        programmaticBrushRef.current = false;
      }
    }
  }, [
    size,
    rows,
    countries,
    brushMode,
    color,
    onDateRangeChange,
    selectedDateRange,
  ]);

  useEffect(() => {
    const x = xScaleRef.current;
    const brush = brushBehaviorRef.current;
    const brushNode = brushGRef.current;

    if (!brushMode) return;
    if (!x || !brush || !brushNode) return;

    programmaticBrushRef.current = true;

    if (!selectedDateRange) {
      d3.select(brushNode).call(brush.move as any, null);
      programmaticBrushRef.current = false;
      return;
    }

    const [s, e] = normalizeRange(selectedDateRange);
    d3.select(brushNode).call(brush.move as any, [x(s), x(e)]);
    programmaticBrushRef.current = false;
  }, [selectedDateRange, brushMode]);

  useEffect(() => {
    if (brushMode) return;
    brushGRef.current = null;
    brushBehaviorRef.current = null;
  }, [brushMode]);

  return (
    <div
      ref={containerRef}
      className="chart-container"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        top: -15,
      }}
    >
      <div
        style={{
          flex: "0 0 44px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          padding: "6px 10px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          {countries.map((c) => (
            <div
              key={c}
              title={c}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                whiteSpace: "nowrap",
                flex: "0 0 auto",
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 10,
                  borderRadius: 2,
                  background: color(c),
                  display: "inline-block",
                }}
              />
              <span
                style={{
                  maxWidth: 110,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {c}
              </span>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            borderRadius: 12,
            background: "rgba(0,0,0,0.035)",
            border: "1px solid rgba(0,0,0,0.08)",
            boxShadow: "0 1px 0 rgba(0,0,0,0.03)",
            padding: "2px 10px",
          }}
        >
          <svg width="86" height="22" viewBox="0 0 86 22" aria-hidden="true">
            <defs>
              <linearGradient id="sgHint" x1="0" x2="1">
                <stop offset="0" stopColor="rgba(0,0,0,0.22)" />
                <stop offset="1" stopColor="rgba(0,0,0,0.06)" />
              </linearGradient>
            </defs>
            <path
              d="M0 14 C12 4, 22 18, 34 10 C46 3, 56 16, 68 9 C76 5, 82 10, 86 8 L86 22 L0 22 Z"
              fill="url(#sgHint)"
            />
            <path
              d="M0 14 C12 4, 22 18, 34 10 C46 3, 56 16, 68 9 C76 5, 82 10, 86 8"
              fill="none"
              stroke="rgba(0,0,0,0.28)"
              strokeWidth="1"
            />
          </svg>

          <button
            type="button"
            onClick={() => setBrushMode((b) => !b)}
            style={{
              padding: "6px 10px",
              borderRadius: 10,
              border: "1px solid rgba(0,0,0,0.18)",
              background: brushMode ? "rgba(0,0,0,0.10)" : "white",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 650,
              whiteSpace: "nowrap",
            }}
          >
            {brushMode ? "Brush mode: ON" : "Brush mode: OFF"}
          </button>

          {selectedDateRange && (
            <button
              type="button"
              onClick={() => onDateRangeChange?.(null)}
              style={{
                padding: "6px 10px",
                borderRadius: 10,
                border: "1px solid rgba(0,0,0,0.18)",
                background: "white",
                cursor: "pointer",
                fontSize: 12,
                whiteSpace: "nowrap",
              }}
            >
              Clear filter
            </button>
          )}
        </div>
      </div>

      <div style={{ flex: "1 1 auto", minHeight: 0 }}>
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          style={{ display: "block" }}
        />
      </div>
    </div>
  );
}
