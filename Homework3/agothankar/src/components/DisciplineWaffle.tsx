import React, { useEffect, useMemo, useRef, useState, useId } from "react";
import * as d3 from "d3";
import { useResizeObserver, useDebounceCallback } from "usehooks-ts";
import { ComponentSize, Margin } from "../types";

import {
  loadMedallistsCached,
  disciplineGenderBreakdownForCountry,
  DisciplineGenderCount,
} from "../utils/etl";

const DEFAULT_COUNTRY = "United States";

const GRID_COLS = 10;
const GRID_ROWS = 10;
const GRID_TOTAL = GRID_COLS * GRID_ROWS;

type WaffleCell =
  | {
      i: number;
      mode: "discipline";
      discipline: string;
      count: number;
      percent: number;
    }
  | {
      i: number;
      mode: "gender";
      discipline: string;
      genderLabel: "Men" | "Women" | "Unknown";
      count: number;
      percent: number;
    };

type DisciplineWaffleProps = {
  selectedDateRange?: [Date, Date] | null;
};

type Prepared =
  | {
      mode: "discipline";
      overallTotal: number;
      cells: WaffleCell[];
      legend: { label: string }[];
      isEmpty: boolean;
    }
  | {
      mode: "gender";
      overallTotal: number;
      zoomTotal: number;
      cells: WaffleCell[];
      legend: { label: string }[];
      isEmpty: boolean;
    };

function allocateTiles(raw: Array<{ exactTiles: number }>) {
  if (!raw.length) return new Array<number>(0);

  const base = raw.map((r) => Math.floor(r.exactTiles));
  const used = d3.sum(base);
  const missing = GRID_TOTAL - used;

  const remainders = raw
    .map((r, idx) => ({
      idx,
      rem: r.exactTiles - Math.floor(r.exactTiles),
    }))
    .sort((a, b) => b.rem - a.rem);

  const tiles = base.slice();

  if (missing > 0 && remainders.length) {
    for (let k = 0; k < missing; k++) {
      tiles[remainders[k % remainders.length].idx] += 1;
    }
  }
  return tiles;
}

export default function DisciplineWaffle({
  selectedDateRange = null,
}: DisciplineWaffleProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });

  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY);
  const [countries, setCountries] = useState<string[]>([]);

  const [discData, setDiscData] = useState<DisciplineGenderCount[]>([]);
  const [selectedDiscipline, setSelectedDiscipline] = useState<string | null>(
    null,
  );

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const didInitialAnimateRef = useRef(false);
  const lastDrawAtRef = useRef<number>(0);

  const reactId = useId();
  const shadowFilterId = `tileShadow-${reactId}`;

  const onResize = useDebounceCallback((s: ComponentSize) => setSize(s), 150);
  useResizeObserver({
    ref: containerRef as React.RefObject<HTMLDivElement>,
    onResize,
  });

  useEffect(() => {
    if (!containerRef.current) return;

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

    containerRef.current.style.position = "relative";
    containerRef.current.appendChild(tip);
    tooltipRef.current = tip;

    return () => {
      tip.remove();
      tooltipRef.current = null;
    };
  }, []);

  useEffect(() => {
    const run = async () => {
      const rows = await loadMedallistsCached();
      const set = new Set<string>();

      for (const r of rows as any[]) {
        const c = String((r as any).country ?? "").trim();
        if (c) set.add(c);
      }

      const arr = Array.from(set).sort((a, b) => a.localeCompare(b));
      const withDefault = arr.includes(DEFAULT_COUNTRY)
        ? [DEFAULT_COUNTRY, ...arr.filter((x) => x !== DEFAULT_COUNTRY)]
        : [DEFAULT_COUNTRY, ...arr];

      setCountries(withDefault);
      if (!set.has(country) && country !== DEFAULT_COUNTRY) {
        setCountry(DEFAULT_COUNTRY);
      }
    };

    run().catch(console.error);
  }, []);

  useEffect(() => {
    const run = async () => {
      const rows = await loadMedallistsCached();
      const d = disciplineGenderBreakdownForCountry(
        rows,
        country,
        selectedDateRange,
        12,
        true,
      );
      setDiscData(d);

      if (
        selectedDiscipline &&
        !d.some((x) => x.discipline === selectedDiscipline)
      ) {
        setSelectedDiscipline(null);
      }
    };

    run().catch(console.error);
  }, [country, selectedDateRange, selectedDiscipline]);

  const makeEmptyCells = (mode: "discipline" | "gender"): WaffleCell[] => {
    if (mode === "discipline") {
      return d3.range(GRID_TOTAL).map((i) => ({
        i,
        mode: "discipline" as const,
        discipline: "No medals",
        count: 0,
        percent: 0,
      }));
    }
    return d3.range(GRID_TOTAL).map((i) => ({
      i,
      mode: "gender" as const,
      discipline: selectedDiscipline ?? "No medals",
      genderLabel: "Unknown" as const,
      count: 0,
      percent: 0,
    }));
  };

  const prepared: Prepared = useMemo(() => {
    if (!discData.length) {
      return {
        mode: "discipline",
        overallTotal: 0,
        cells: makeEmptyCells("discipline"),
        legend: [],
        isEmpty: true,
      };
    }

    const perDiscipline = discData.map((d) => ({
      discipline: d.discipline,
      count: d.total,
      male: d.male,
      female: d.female,
      unknown: d.unknown,
    }));

    const overallTotal = d3.sum(perDiscipline, (d) => d.count);
    if (!overallTotal || overallTotal <= 0) {
      return {
        mode: "discipline",
        overallTotal: 0,
        cells: makeEmptyCells("discipline"),
        legend: [],
        isEmpty: true,
      };
    }

    if (selectedDiscipline) {
      const target = perDiscipline.find(
        (d) => d.discipline === selectedDiscipline,
      );

      if (!target) {
        return {
          mode: "gender",
          overallTotal,
          zoomTotal: 0,
          cells: makeEmptyCells("gender"),
          legend: [{ label: "Men" }, { label: "Women" }, { label: "Unknown" }],
          isEmpty: true,
        };
      }

      const parts = [
        { key: "Men" as const, count: target.male },
        { key: "Women" as const, count: target.female },
        { key: "Unknown" as const, count: target.unknown },
      ].filter((p) => p.count > 0);

      const total = d3.sum(parts, (p) => p.count);
      if (!total || total <= 0) {
        return {
          mode: "gender",
          overallTotal,
          zoomTotal: 0,
          cells: makeEmptyCells("gender"),
          legend: [{ label: "Men" }, { label: "Women" }, { label: "Unknown" }],
          isEmpty: true,
        };
      }

      const raw = parts.map((p) => ({
        genderLabel: p.key,
        count: p.count,
        exactTiles: (p.count / total) * GRID_TOTAL,
      }));

      const tiles = allocateTiles(raw);

      const cells: WaffleCell[] = [];
      let cursor = 0;

      for (let idx = 0; idx < raw.length; idx++) {
        const t = tiles[idx] ?? 0;
        const r = raw[idx];
        const percent = (r.count / total) * 100;

        for (let j = 0; j < t; j++) {
          cells.push({
            i: cursor++,
            mode: "gender",
            discipline: selectedDiscipline,
            genderLabel: r.genderLabel,
            count: r.count,
            percent,
          });
        }
      }

      while (cells.length < GRID_TOTAL) {
        cells.push({
          i: cells.length,
          mode: "gender",
          discipline: selectedDiscipline,
          genderLabel: "Unknown",
          count: 0,
          percent: 0,
        });
      }

      return {
        mode: "gender",
        overallTotal,
        zoomTotal: total,
        cells: cells.slice(0, GRID_TOTAL),
        legend: [{ label: "Men" }, { label: "Women" }, { label: "Unknown" }],
        isEmpty: false,
      };
    }

    const sorted = perDiscipline.slice().sort((a, b) => b.count - a.count);
    const total = d3.sum(sorted, (d) => d.count);

    if (!total || total <= 0) {
      return {
        mode: "discipline",
        overallTotal: 0,
        cells: makeEmptyCells("discipline"),
        legend: [],
        isEmpty: true,
      };
    }

    const raw = sorted.map((d) => ({
      discipline: d.discipline,
      count: d.count,
      exactTiles: (d.count / total) * GRID_TOTAL,
    }));

    const tiles = allocateTiles(raw);

    const cells: WaffleCell[] = [];
    let cursor = 0;

    for (let idx = 0; idx < raw.length; idx++) {
      const t = tiles[idx] ?? 0;
      const r = raw[idx];
      const percent = (r.count / total) * 100;

      for (let j = 0; j < t; j++) {
        cells.push({
          i: cursor++,
          mode: "discipline",
          discipline: r.discipline,
          count: r.count,
          percent,
        });
      }
    }

    while (cells.length < GRID_TOTAL) {
      cells.push({
        i: cells.length,
        mode: "discipline",
        discipline: "No medals",
        count: 0,
        percent: 0,
      });
    }

    return {
      mode: "discipline",
      overallTotal,
      cells: cells.slice(0, GRID_TOTAL),
      legend: sorted.map((d) => ({ label: d.discipline })),
      isEmpty: false,
    };
  }, [discData, selectedDiscipline, country]);

  useEffect(() => {
    const svgEl = svgRef.current;
    const tooltip = tooltipRef.current;
    if (!svgEl || !prepared || !size.width || !size.height) return;

    const svg = d3.select(svgEl);

    const now =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const rapid = now - (lastDrawAtRef.current || 0) < 700;
    lastDrawAtRef.current = now;

    const width = size.width;
    const height = size.height;

    const MIN_WAFFLE_PX = 360;
    const LEFT = 18;
    const TOP = 18;
    const BOTTOM = 34;
    const GAP_BETWEEN = 10;

    const maxLegend = 260;
    const minLegend = 110;

    const legendWidth = Math.max(
      minLegend,
      Math.min(maxLegend, width - LEFT - MIN_WAFFLE_PX - GAP_BETWEEN),
    );

    const margin: Margin = {
      top: TOP,
      right: Math.max(0, legendWidth),
      bottom: BOTTOM,
      left: LEFT,
    };

    const innerW = Math.max(0, width - margin.left - margin.right);
    const innerH = Math.max(0, height - margin.top - margin.bottom);

    const defs = svg.selectAll("defs").data([null]).join("defs");
    const filter = defs
      .selectAll<SVGFilterElement, null>(`filter#${shadowFilterId}`)
      .data([null])
      .join("filter")
      .attr("id", shadowFilterId)
      .attr("x", "-30%")
      .attr("y", "-30%")
      .attr("width", "160%")
      .attr("height", "160%");

    filter.selectAll("*").remove();
    filter
      .append("feDropShadow")
      .attr("dx", 0)
      .attr("dy", 2)
      .attr("stdDeviation", 2)
      .attr("floodOpacity", 0.22);

    const root = svg
      .selectAll<SVGGElement, null>("g.root")
      .data([null])
      .join("g")
      .attr("class", "root")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const compact = width < 720;
    const tiny = width < 620;
    const font = tiny ? 9 : compact ? 10 : 11;

    const gap = 2;
    const cellSize = Math.floor(
      Math.min(
        (innerW - gap * (GRID_COLS - 1)) / GRID_COLS,
        (innerH - gap * (GRID_ROWS - 1)) / GRID_ROWS,
      ),
    );

    const waffleLayer = root
      .selectAll<SVGGElement, null>("g.waffle-layer")
      .data([null])
      .join("g")
      .attr("class", "waffle-layer");

    waffleLayer.selectAll("*").interrupt();

    if (cellSize < 1) {
      waffleLayer.selectAll("*").remove();
      if (tooltip) tooltip.style.opacity = "0";
      return;
    }

    const gridH = cellSize * GRID_ROWS + gap * (GRID_ROWS - 1);
    const gridW = cellSize * GRID_COLS + gap * (GRID_COLS - 1);

    const gridX0 = 0;
    const gridY0 = Math.max(0, Math.floor((innerH - gridH) / 2));

    const xPos = (i: number) => gridX0 + (i % GRID_COLS) * (cellSize + gap);
    const yPos = (i: number) =>
      gridY0 + Math.floor(i / GRID_COLS) * (cellSize + gap);

    const cx = gridX0 + gridW / 2 - cellSize / 2;
    const cy = gridY0 + gridH / 2 - cellSize / 2;

    const waveDelay = (i: number) => {
      const col = i % GRID_COLS;
      const row = Math.floor(i / GRID_COLS);
      return Math.min(420, (row + col) * 14);
    };

    const disciplineLabels =
      prepared.mode === "discipline"
        ? Array.from(new Set(prepared.legend.map((d) => d.label)))
        : [];

    const disciplineColor = d3
      .scaleOrdinal<string, string>()
      .domain(disciplineLabels)
      .range(d3.schemeTableau10.concat(d3.schemeSet3 as any));

    const genderColor = (label: "Men" | "Women" | "Unknown") => {
      if (label === "Men") return "#3b82f6";
      if (label === "Women") return "#ec4899";
      return "rgba(0,0,0,0.35)";
    };

    const baseFill = (d: WaffleCell) => {
      if (!d.count || d.count <= 0) return "#f8fafc";
      if (d.mode === "gender") return genderColor(d.genderLabel);
      return disciplineColor(d.discipline);
    };

    const tiles = waffleLayer
      .selectAll<SVGRectElement, WaffleCell>("rect.tile")
      .data(prepared.cells, (d: any) => d.i)
      .join(
        (enter) => enter.append("rect").attr("class", "tile"),
        (update) => update,
        (exit) => exit.interrupt().remove(),
      );

    tiles
      .interrupt()
      .attr("width", cellSize)
      .attr("height", cellSize)
      .attr("rx", 2)
      .attr("ry", 2)
      .attr("stroke", "rgba(0,0,0,0.10)")
      .attr("stroke-width", 0.7)
      .attr("fill", baseFill as any);

    const initial = !didInitialAnimateRef.current;

    if (initial) {
      const t = tiles
        .attr("opacity", 0)
        .attr("x", cx)
        .attr("y", cy)
        .transition()
        .duration(1050)
        .ease(d3.easeCubicInOut)
        .delay((d) => waveDelay(d.i))
        .attr("opacity", 0.95)
        .attr("x", (d) => xPos(d.i))
        .attr("y", (d) => yPos(d.i));

      (t.end() as Promise<void>)
        .then(() => {
          didInitialAnimateRef.current = true;
        })
        .catch(() => {});
    } else {
      const settleDur = rapid ? 140 : 420;

      tiles
        .attr("opacity", 0.95)
        .attr("x", (d) => xPos(d.i))
        .attr("y", (d) => yPos(d.i));

      tiles
        .transition()
        .duration(settleDur)
        .ease(d3.easeCubicInOut)
        .attr("fill", baseFill as any);

      if (!rapid) {
        tiles
          .transition()
          .delay((d) => waveDelay(d.i) * 0.4)
          .duration(180)
          .ease(d3.easeCubicOut)
          .attr("stroke-width", 1.1)
          .transition()
          .duration(220)
          .ease(d3.easeCubicInOut)
          .attr("stroke-width", 0.7);
      }
    }

    tiles
      .on("mousemove", function (event, d) {
        if (!tooltip || !containerRef.current) return;

        d3.select(this)
          .attr("opacity", 1)
          .attr("stroke-width", 1.2)
          .attr("filter", `url(#${shadowFilterId})`);

        const containerRect = containerRef.current.getBoundingClientRect();
        const mouseX = event.clientX - containerRect.left;
        const mouseY = event.clientY - containerRect.top;

        tooltip.style.opacity = "1";
        tooltip.style.left = "0px";
        tooltip.style.top = "0px";

        const tipW = tooltip.offsetWidth || 140;
        const tipH = tooltip.offsetHeight || 48;
        const offset = 12;

        let left =
          containerRect.width - mouseX > tipW + offset
            ? mouseX + offset
            : mouseX - tipW - offset;

        let top =
          containerRect.height - mouseY > tipH + offset
            ? mouseY + offset
            : mouseY - tipH - offset;

        left = Math.max(4, Math.min(containerRect.width - tipW - 4, left));
        top = Math.max(4, Math.min(containerRect.height - tipH - 4, top));

        if (!d.count || d.count <= 0) {
          tooltip.innerHTML = `No medals`;
        } else if (d.mode === "discipline") {
          tooltip.innerHTML = `${d.discipline}<br/>Medals: ${d.count}<br/>Share: ${d.percent.toFixed(
            1,
          )}%`;
        } else {
          tooltip.innerHTML = `${d.discipline}<br/>${d.genderLabel}<br/>Medals: ${d.count}<br/>Share: ${d.percent.toFixed(
            1,
          )}%`;
        }

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
      })
      .on("mouseleave", function () {
        if (tooltip) tooltip.style.opacity = "0";
        d3.select(this)
          .attr("opacity", 0.95)
          .attr("stroke-width", 0.7)
          .attr("filter", null);
      });

    if (prepared.mode === "discipline" && !prepared.isEmpty) {
      tiles.style("cursor", "pointer").on("click", function (_event, d) {
        if (d.mode !== "discipline") return;
        if (!d.count || d.count <= 0) return;

        d3.select(this)
          .interrupt()
          .transition()
          .duration(90)
          .ease(d3.easeCubicOut)
          .attr("opacity", 1)
          .attr("stroke-width", 1.4)
          .transition()
          .duration(160)
          .ease(d3.easeBackOut.overshoot(1.9))
          .attr("opacity", 0.95)
          .attr("stroke-width", 0.7);

        setSelectedDiscipline(d.discipline);
        if (tooltip) tooltip.style.opacity = "0";
      });
    } else {
      tiles.style("cursor", "default").on("click", null);
    }

    const titleLayer = root
      .selectAll<SVGGElement, null>("g.title-layer")
      .data([null])
      .join("g")
      .attr("class", "title-layer");

    titleLayer.selectAll("*").remove();

    const fmtTitle = d3.utcFormat("%b %d");
    const filterPhrase = selectedDateRange
      ? ` filtered from ${fmtTitle(selectedDateRange[0])} to ${fmtTitle(
          selectedDateRange[1],
        )}`
      : "";

    const titleText =
      prepared.mode === "discipline"
        ? `${country}: medals by discipline${filterPhrase}${
            prepared.isEmpty
              ? " (no medals in this selection)"
              : " (click a sport to zoom)"
          }`
        : `${country}: ${selectedDiscipline} gender split (10x10)`;

    const titleFade = rapid ? 120 : 420;

    titleLayer
      .append("text")
      .attr("x", 0)
      .attr("y", -6)
      .attr("font-size", font)
      .attr("font-weight", 650)
      .attr("opacity", 0)
      .text(titleText)
      .transition()
      .duration(titleFade)
      .ease(d3.easeCubicInOut)
      .attr("opacity", 1);

    const footer = svg
      .selectAll<SVGTextElement, null>("text.footer")
      .data([null])
      .join("text")
      .attr("class", "footer");

    footer
      .attr("x", margin.left + gridW / 2 + 20)
      .attr("y", height - 6)
      .attr("text-anchor", "middle")
      .attr("font-size", font)
      .text("Each tile ≈ 1% of medals (medallists only)")
      .attr("opacity", 0)
      .transition()
      .duration(titleFade)
      .delay(rapid ? 0 : 120)
      .ease(d3.easeCubicInOut)
      .attr("opacity", 1);

    // ✅ NEW: totals moved below waffle (centered under the grid)
    const statsText =
      prepared.mode === "discipline"
        ? `Total medals: ${d3.format(",")(prepared.overallTotal)}`
        : `Sport medals: ${d3.format(",")((prepared as any).zoomTotal ?? 0)}`;

    const statsY = Math.min(
      height - 22,
      margin.top + gridY0 + gridH + 18,
    );

    const stats = svg
      .selectAll<SVGTextElement, string>("text.waffle-stats")
      .data([statsText])
      .join("text")
      .attr("class", "waffle-stats");

    stats
      .interrupt()
      .attr("x", margin.left + gridW / 2 + 20)
      .attr("y", statsY)
      .attr("text-anchor", "middle")
      .attr("font-size", font)
      .text((d) => d)
      .attr("opacity", 0)
      .transition()
      .duration(titleFade)
      .delay(rapid ? 0 : 140)
      .ease(d3.easeCubicInOut)
      .attr("opacity", 0.75);

    const backLayer = root
      .selectAll<SVGGElement, null>("g.back-layer")
      .data(prepared.mode === "gender" && !prepared.isEmpty ? [null] : [])
      .join("g")
      .attr("class", "back-layer");

    backLayer.selectAll("*").remove();

    if (prepared.mode === "gender" && !prepared.isEmpty) {
      const backG = backLayer
        .append("g")
        .attr("transform", `translate(${gridW + 10}, ${gridY0 + 20})`)
        .style("cursor", "pointer")
        .attr("opacity", 0)
        .on("click", () => setSelectedDiscipline(null));

      backG
        .transition()
        .duration(titleFade)
        .ease(d3.easeCubicInOut)
        .attr("opacity", 1);

      const closeIconG = backG.append("g").style("cursor", "pointer");

      closeIconG
        .append("rect")
        .attr("x", -12)
        .attr("y", -28)
        .attr("width", 40)
        .attr("height", 40)
        .attr("fill", "transparent");

      const closeIcon = closeIconG
        .append("path")
        .attr(
          "d",
          "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
        )
        .attr("transform", "translate(0,-16) scale(0.95)")
        .attr("fill", "rgba(0,0,0,0.75)")
        .style("transition", "fill 120ms ease");

      closeIconG
        .on("mouseenter", function () {
          closeIcon.attr("fill", "#2563eb");
        })
        .on("mouseleave", function () {
          closeIcon.attr("fill", "rgba(0,0,0,0.75)");
        })
        .on("click", function () {
          closeIcon.attr("fill", "#2563eb");
          setSelectedDiscipline(null);
        });
    }

    const legendLayer = svg
      .selectAll<SVGGElement, null>("g.legend-layer")
      .data([null])
      .join("g")
      .attr("class", "legend-layer")
      .attr(
        "transform",
        `translate(${margin.left + innerW + GAP_BETWEEN - 120}, ${
          margin.top + 60
        })`,
      );

    legendLayer.selectAll("*").remove();

    legendLayer
      .append("text")
      .attr("x", 0)
      .attr("y", -12)
      .attr("font-size", font)
      .attr("font-weight", 650)
      .attr("opacity", 0)
      .text(prepared.mode === "discipline" ? "Disciplines" : "Gender")
      .transition()
      .duration(titleFade)
      .ease(d3.easeCubicInOut)
      .attr("opacity", 0.85);

    const startY = 0;
    const rowH = tiny ? 12 : compact ? 14 : 16;
    const swatch = tiny ? 9 : 10;

    const legendCols = 2;
    const colGap = 16;
    const colW = 118;

    const rowsAll = prepared.legend.map((d) => d.label);

    const rows = legendLayer
      .selectAll<SVGGElement, string>("g.legend-row")
      .data(rowsAll, (d: any) => d)
      .join("g")
      .attr("class", "legend-row")
      .attr("transform", (_d, i) => {
        const col = i % legendCols;
        const row = Math.floor(i / legendCols);
        const x0 = col * (colW + colGap);
        const y0 = startY + row * rowH;
        return `translate(${x0 + 10}, ${y0})`;
      })
      .attr("opacity", 0);

    const legendDelay = rapid ? 0 : 50;
    const legendStagger = rapid ? 0 : 35;

    rows
      .transition()
      .duration(rapid ? 180 : 520)
      .ease(d3.easeCubicInOut)
      .delay((_d, i) => legendDelay + i * legendStagger)
      .attr("opacity", 1)
      .attr("transform", (_d, i) => {
        const col = i % legendCols;
        const row = Math.floor(i / legendCols);
        const x0 = col * (colW + colGap);
        const y0 = startY + row * rowH;
        return `translate(${x0}, ${y0})`;
      });

    rows
      .append("rect")
      .attr("x", 0)
      .attr("y", -(tiny ? 6 : 7))
      .attr("width", swatch)
      .attr("height", swatch)
      .attr("rx", 2)
      .attr("ry", 2)
      .attr("fill", (label) => {
        if (prepared.mode === "discipline") return disciplineColor(label);
        if (label === "Men") return genderColor("Men");
        if (label === "Women") return genderColor("Women");
        return genderColor("Unknown");
      });

    rows
      .append("text")
      .attr("x", swatch + 8)
      .attr("y", 0)
      .attr("font-size", font)
      .attr("opacity", 0.95)
      .text((label) => label);

    return () => {
      svg.selectAll("*").interrupt();
      if (tooltip) tooltip.style.opacity = "0";
    };
  }, [
    prepared,
    size.width,
    size.height,
    selectedDateRange,
    selectedDiscipline,
    country,
    shadowFilterId,
  ]);

  return (
    <div
      ref={containerRef}
      className="chart-container"
      style={{ position: "relative" }}
    >
      <div
        style={{
          position: "absolute",
          top: 12,
          left: "45%",
          transform: "translateY(10px)",
          zIndex: 6,
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "rgba(255,255,255,0.85)",
          border: "1px solid rgba(0,0,0,0.12)",
          borderRadius: 10,
          padding: "3px 7px",
          backdropFilter: "blur(4px)",
          maxWidth: "min(420px, 92%)",
        }}
      >
        <span style={{ fontSize: 10, opacity: 0.75, whiteSpace: "nowrap" }}>
          Country
        </span>
        <select
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setSelectedDiscipline(null);
          }}
          style={{
            fontSize: 10,
            padding: "4px 8px",
            borderRadius: 8,
            border: "1px solid rgba(0,0,0,0.18)",
            background: "white",
            maxWidth: 220,
          }}
        >
          {countries.length ? (
            countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))
          ) : (
            <option value={DEFAULT_COUNTRY}>{DEFAULT_COUNTRY}</option>
          )}
        </select>
      </div>

      <svg ref={svgRef} width="100%" height="100%" />
    </div>
  );
}
