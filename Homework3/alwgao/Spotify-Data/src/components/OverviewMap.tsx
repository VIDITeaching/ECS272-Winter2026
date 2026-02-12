import { Paper } from '@mui/material';
import * as d3 from 'd3';
import React, { useEffect, useRef, useState } from 'react';
import { useDebounceCallback, useResizeObserver } from 'usehooks-ts';

type Row = {
  album_release_date: string;
  track_popularity: number;
};

type Cell = {
  year: number;
  popBin: number;
  count: number;
};

export default function OverviewMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [rows, setRows] = useState<Row[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  const onResize = useDebounceCallback((s: { width?: number; height?: number }) => {
    setSize(prev => ({
      width: s.width ?? prev.width,
      height: s.height ?? prev.height,
    }));
  }, 150);

  useResizeObserver({
    ref: containerRef as React.RefObject<HTMLDivElement>,
    onResize,
  });

  useEffect(() => {
    const dataFromCSV = async () => {
      const csvData = await d3.csv<Row>('/data/track_data_final.csv', d => ({
        album_release_date: String(d.album_release_date ?? ''),
        track_popularity: Number(d.track_popularity),
      }));

      const cleaned = csvData.filter(r => {
        const y = Number(String(r.album_release_date).slice(0, 4));
        return Number.isFinite(y) && y >= 2000 && y <= 2025 && Number.isFinite(r.track_popularity);
      });

      setRows(cleaned);
    };

    dataFromCSV();
  }, []);

  useEffect(() => {
    if (!rows.length || !size.width || !size.height) return;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, size, selectedYear]);

  function draw() {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = size.width;
    const height = size.height;

    const margin = { top: 44, right: 18, bottom: 46, left: 64 };

    const plotLeft = margin.left;
    const plotRight = width - margin.right;
    const plotTop = margin.top;
    const plotBottom = height - margin.bottom;

    const binSize = 10;
    const popBins = d3.range(0, 101, binSize);

    const years = rows
      .map(r => Number(String(r.album_release_date).slice(0, 4)))
      .filter(y => Number.isFinite(y) && y >= 2000 && y <= 2025);

    const yearBins = Array.from(new Set(years)).sort((a, b) => a - b);

    const counts = new Map<string, number>();
    for (const r of rows) {
      const yv = Number(String(r.album_release_date).slice(0, 4));
      const p = r.track_popularity;
      const bv = Math.min(100, Math.max(0, Math.floor(p / binSize) * binSize));
      const key = `${yv}|${bv}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const cells: Cell[] = [];
    for (const yv of yearBins) {
      for (const bv of popBins) {
        cells.push({ year: yv, popBin: bv, count: counts.get(`${yv}|${bv}`) ?? 0 });
      }
    }

    const maxCount = d3.max(cells, d => d.count) ?? 1;

    const x = d3
      .scaleBand<number>()
      .domain(yearBins)
      .range([margin.left, width - margin.right])
      .paddingInner(0.08);

    const y = d3
      .scaleBand<number>()
      .domain(popBins)
      .range([height - margin.bottom, margin.top])
      .paddingInner(0.08);

    const color = d3.scaleSequential(d3.interpolateBlues).domain([0, maxCount]);

    svg
      .append('text')
      .attr('x', width / 2)
      .attr('y', 18)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 700)
      .text('Spotify Track Popularity Distribution by Release Year (2000–2025)');

    svg
      .append('text')
      .attr('x', width / 2)
      .attr('y', 34)
      .attr('text-anchor', 'middle')
      .style('font-size', '12px')
      .style('fill', '#666')
      .text('Tip: click a year label to filter. Click again to clear.');

    if (selectedYear != null) {
      const x0 = x(selectedYear);
      if (x0 != null) {
        svg
          .append('rect')
          .attr('class', 'year-highlight')
          .attr('x', x0)
          .attr('y', plotTop)
          .attr('width', x.bandwidth())
          .attr('height', plotBottom - plotTop)
          .attr('fill', '#FFEB3B')
          .attr('opacity', 0.18)
          .attr('stroke', '#F57F17')
          .attr('stroke-width', 2);
      }
    }

    const cellsG = svg.append('g').attr('class', 'cells');

    cellsG
      .selectAll('rect')
      .data(cells.filter(d => d.count > 0))
      .join('rect')
      .attr('x', d => x(d.year)!)
      .attr('y', d => y(d.popBin)!)
      .attr('width', x.bandwidth())
      .attr('height', y.bandwidth())
      .attr('fill', d => color(d.count))
      .style('cursor', 'default');

    const xAxisG = svg
      .append('g')
      .attr('transform', `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x));

    const applyTickUI = () => {
      xAxisG.selectAll<SVGGElement, number>('g.tick').each(function (yr) {
        const tick = d3.select(this);
        const t = tick.select<SVGTextElement>('text');

        t.attr('transform', 'rotate(-40)').style('text-anchor', 'end');

        if (selectedYear != null && yr === selectedYear) {
          t.text('✕')
            .style('fill', '#D32F2F')
            .style('font-weight', '800')
            .style('font-size', '13px')
            .style('cursor', 'pointer')
            .on('click', () => {
              setSelectedYear(null);
              window.dispatchEvent(new CustomEvent('yearSelected', { detail: { year: null } }));
            });
        } else {
          t.text(String(yr))
            .style('fill', null)
            .style('font-weight', null)
            .style('font-size', null)
            .style('cursor', 'pointer')
            .on('click', () => {
              setSelectedYear(yr);
              window.dispatchEvent(new CustomEvent('yearSelected', { detail: { year: yr } }));
            });
        }
      });
    };

    applyTickUI();

    svg
      .append('g')
      .attr('transform', `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).tickFormat((b: any) => `${b}–${Math.min(100, Number(b) + binSize - 1)}`));

    svg
      .append('text')
      .attr('x', (margin.left + (width - margin.right)) / 2)
      .attr('y', height - 6)
      .attr('text-anchor', 'middle')
      .style('font-size', '12px')
      .text('Album Release Year');

    svg
      .append('text')
      .attr('transform', `translate(14, ${(margin.top + (height - margin.bottom)) / 2}) rotate(-90)`)
      .attr('text-anchor', 'middle')
      .style('font-size', '12px')
      .text('Track Popularity (binned)');

    const legendW = 150;
    const legendH = 10;
    const lx = width - margin.right - legendW;
    const ly = margin.top - 22;

    const defs = svg.append('defs');
    const grad = defs
      .append('linearGradient')
      .attr('id', 'heat-legend')
      .attr('x1', '0%')
      .attr('x2', '100%')
      .attr('y1', '0%')
      .attr('y2', '0%');

    const stops = d3.range(0, 1.0001, 0.1);
    grad
      .selectAll('stop')
      .data(stops)
      .join('stop')
      .attr('offset', d => `${d * 100}%`)
      .attr('stop-color', d => color(d * maxCount));

    svg
      .append('rect')
      .attr('x', lx)
      .attr('y', ly)
      .attr('width', legendW)
      .attr('height', legendH)
      .attr('fill', 'url(#heat-legend)')
      .attr('stroke', '#999');

    const legendScale = d3.scaleLinear().domain([0, maxCount]).range([lx, lx + legendW]);

    svg
      .append('g')
      .attr('transform', `translate(0,${ly + legendH})`)
      .call(d3.axisBottom(legendScale).ticks(4).tickSize(3));

    svg
      .append('text')
      .attr('x', lx)
      .attr('y', ly - 4)
      .style('font-size', '11px')
      .text('# Tracks');

    const tooltipG = svg.append('g').attr('class', 'tooltip').style('pointer-events', 'none');
    const tooltipBg = tooltipG
      .append('rect')
      .attr('rx', 6)
      .attr('ry', 6)
      .attr('fill', '#111')
      .attr('opacity', 0.9);

    const tooltipText = tooltipG
      .append('text')
      .style('font-size', '12px')
      .style('fill', '#fff')
      .attr('x', 8)
      .attr('y', 18);

    tooltipG.style('display', 'none');

    const showTooltip = (evt: PointerEvent, d: Cell) => {
      tooltipG.raise();

      const popLabel = `${d.popBin}–${Math.min(100, d.popBin + binSize - 1)}`;
      tooltipText.text(`${d.year} • Popularity ${popLabel} • # Tracks: ${d.count.toLocaleString()}`);

      const bbox = (tooltipText.node() as SVGTextElement).getBBox();
      tooltipBg.attr('width', bbox.width + 16).attr('height', 26);

      const pad = 10;
      let tx = evt.offsetX + 12;
      let ty = evt.offsetY - 10;

      const tw = bbox.width + 16;
      const th = 26;

      if (tx + tw > width - pad) tx = width - pad - tw;
      if (ty + th > height - pad) ty = height - pad - th;
      if (ty < pad) ty = pad;

      tooltipG.attr('transform', `translate(${tx},${ty})`).style('display', null);
    };

    const hideTooltip = () => {
      tooltipG.style('display', 'none');
    };

    cellsG
      .selectAll<SVGRectElement, Cell>('rect')
      .on('pointerenter', function (evt, d) {
        d3.select(this).attr('stroke', '#111').attr('stroke-width', 1);
        showTooltip(evt as any, d);
      })
      .on('pointermove', function (evt, d) {
        showTooltip(evt as any, d);
      })
      .on('pointerleave', function () {
        d3.select(this).attr('stroke', null).attr('stroke-width', null);
        hideTooltip();
      });
  }

  return (
    <Paper elevation={1} sx={{ height: '100%', p: 1 }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
        <svg ref={svgRef} width="100%" height="100%" />
      </div>
    </Paper>
  );
}
