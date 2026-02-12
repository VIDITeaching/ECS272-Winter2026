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
      try {
        const csvData = await d3.csv<Row>('/data/track_data_final.csv', d => ({
          album_release_date: String(d.album_release_date ?? ''),
          track_popularity: Number(d.track_popularity),
        }));

        const cleaned = csvData.filter(r => {
          const y = Number(String(r.album_release_date).slice(0, 4));
          return (
            Number.isFinite(y) &&
            y >= 2009 &&
            y <= 2023 &&
            Number.isFinite(r.track_popularity)
          );
        });

        setRows(cleaned);
      } catch (error) {
        console.error('Error loading CSV:', error);
      }
    };

    dataFromCSV();
  }, []);

  useEffect(() => {
    if (!rows.length || !size.width || !size.height) return;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, size]);

  function draw() {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = size.width;
    const height = size.height;

    const margin = { top: 34, right: 18, bottom: 46, left: 64 };

    const binSize = 10;
    const popBins = d3.range(0, 101, binSize);

    const years = rows
      .map(r => Number(String(r.album_release_date).slice(0, 4)))
      .filter(y => Number.isFinite(y) && y >= 2009 && y <= 2023);

    const yearBins = Array.from(new Set(years)).sort((a, b) => a - b);

    const counts = new Map<string, number>();
    for (const r of rows) {
      const y = Number(String(r.album_release_date).slice(0, 4));
      const p = r.track_popularity;
      const b = Math.min(100, Math.max(0, Math.floor(p / binSize) * binSize));
      const key = `${y}|${b}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const cells: Cell[] = [];
    for (const yv of yearBins) {
      for (const bv of popBins) {
        cells.push({ year: yv, popBin: bv, count: counts.get(`${yv}|${bv}`) ?? 0 });
      }
    }

    const maxCount = d3.max(cells, d => d.count) ?? 1;

    const x = d3.scaleBand<number>()
      .domain(yearBins)
      .range([margin.left, width - margin.right])
      .paddingInner(0.08);

    const y = d3.scaleBand<number>()
      .domain(popBins)
      .range([height - margin.bottom, margin.top])
      .paddingInner(0.08);

    const color = d3.scaleSequential(d3.interpolateBlues).domain([0, maxCount]);

    svg.append('text')
      .attr('x', width / 2)
      .attr('y', 18)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 700)
      .text('Spotify Track Popularity Distribution by Release Year (2009-2023)');

    svg.append('g')
      .selectAll('rect')
      .data(cells)
      .join('rect')
      .attr('x', d => x(d.year)!)
      .attr('y', d => y(d.popBin)!)
      .attr('width', x.bandwidth())
      .attr('height', y.bandwidth())
      .attr('fill', d => color(d.count));

    const xTickVals = yearBins;

    svg.append('g')
      .attr('transform', `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).tickValues(xTickVals as any))
      .selectAll('text')
      .attr('transform', 'rotate(-40)')
      .style('text-anchor', 'end');

    svg.append('g')
      .attr('transform', `translate(${margin.left},0)`)
      .call(
        d3.axisLeft(y).tickFormat((b: any) => `${b}–${Math.min(100, Number(b) + binSize - 1)}`)
      );

    svg.append('text')
      .attr('x', (margin.left + (width - margin.right)) / 2)
      .attr('y', height - 6)
      .attr('text-anchor', 'middle')
      .style('font-size', '12px')
      .text('Album Release Year');

    svg.append('text')
      .attr(
        'transform',
        `translate(14, ${(margin.top + (height - margin.bottom)) / 2}) rotate(-90)`
      )
      .attr('text-anchor', 'middle')
      .style('font-size', '12px')
      .text('Track Popularity (binned)');

    const legendW = 150;
    const legendH = 10;
    const lx = width - margin.right - legendW;
    const ly = margin.top - 22;

    const defs = svg.append('defs');
    const grad = defs.append('linearGradient')
      .attr('id', 'heat-legend')
      .attr('x1', '0%')
      .attr('x2', '100%')
      .attr('y1', '0%')
      .attr('y2', '0%');

    const stops = d3.range(0, 1.0001, 0.1);
    grad.selectAll('stop')
      .data(stops)
      .join('stop')
      .attr('offset', d => `${d * 100}%`)
      .attr('stop-color', d => color(d * maxCount));

    svg.append('rect')
      .attr('x', lx)
      .attr('y', ly)
      .attr('width', legendW)
      .attr('height', legendH)
      .attr('fill', 'url(#heat-legend)')
      .attr('stroke', '#999');

    const legendScale = d3.scaleLinear()
      .domain([0, maxCount])
      .range([lx, lx + legendW]);

    svg.append('g')
      .attr('transform', `translate(0,${ly + legendH})`)
      .call(d3.axisBottom(legendScale).ticks(4).tickSize(3));

    svg.append('text')
      .attr('x', lx)
      .attr('y', ly - 4)
      .style('font-size', '11px')
      .text('# Tracks');
  }

  return (
    <Paper elevation={1} sx={{ height: '100%', p: 1 }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
        <svg ref={svgRef} width="100%" height="100%" />
      </div>
    </Paper>
  );
}
