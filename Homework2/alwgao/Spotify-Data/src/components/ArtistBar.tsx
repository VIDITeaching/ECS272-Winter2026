import { Paper } from '@mui/material';
import * as d3 from 'd3';
import React, { useEffect, useRef, useState } from 'react';
import { useDebounceCallback, useResizeObserver } from 'usehooks-ts';

type Row = {
  artist_name: string;
  track_popularity: number;
};

type ArtistAgg = {
  artist: string;
  trackCount: number;
  avgPopularity: number;
};

export default function ArtistBar() {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [data, setData] = useState<ArtistAgg[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const onResize = useDebounceCallback(
    (s: { width?: number; height?: number }) => {
      setSize(prev => ({
        width: s.width ?? prev.width,
        height: s.height ?? prev.height,
      }));
    },
    150
  );

  useResizeObserver({
    ref: containerRef as React.RefObject<HTMLDivElement>,
    onResize,
  });

  useEffect(() => {
    const load = async () => {
      try {
        const rows = await d3.csv<Row>('/data/track_data_final.csv', d => ({
          artist_name: String(d.artist_name ?? ''),
          track_popularity: Number(d.track_popularity),
        }));

        const grouped = d3.group(
          rows.filter(r => r.artist_name && Number.isFinite(r.track_popularity)),
          d => d.artist_name
        );

        const aggregated: ArtistAgg[] = Array.from(grouped, ([artist, tracks]) => ({
          artist,
          trackCount: tracks.length,
          avgPopularity: d3.mean(tracks, t => t.track_popularity) ?? 0,
        }))
          .sort((a, b) => b.trackCount - a.trackCount)
          .slice(0, 15);

        setData(aggregated);
      } catch (e) {
        console.error('Error loading CSV:', e);
      }
    };

    load();
  }, []);

  useEffect(() => {
    if (!data.length || !size.width || !size.height) return;
    draw();
  }, [data, size]);

  function draw() {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = size.width;
    const height = size.height;

    const margin = {
      top: 72,
      right: 120,
      bottom: 56,
      left: 200,
    };

    const maxBarX = width - margin.right;

    const x = d3
      .scaleLinear()
      .domain([0, d3.max(data, d => d.trackCount)!])
      .nice()
      .range([margin.left, maxBarX]);

    const y = d3
      .scaleBand<string>()
      .domain(data.map(d => d.artist))
      .range([margin.top, height - margin.bottom])
      .padding(0.15);

    const [minPop, maxPop] = d3.extent(data, d => d.avgPopularity) as [number, number];

    const color = d3
      .scaleLinear<string>()
      .domain([minPop, maxPop])
      .range(['#C8FACC', '#2E7D32']);

    svg
      .append('text')
      .attr('x', width / 2)
      .attr('y', 22)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 700)
      .text('Artists with Most Tracks and Their Average Popularity');

    svg
      .append('text')
      .attr('x', width / 2)
      .attr('y', 40)
      .attr('text-anchor', 'middle')
      .style('font-size', '11px')
      .style('fill', '#555')
      .text('Bar length = number of tracks • Color = average popularity');

    const legendW = 140;
    const legendH = 10;
    const legendX = width - margin.right - legendW;
    const legendY = 52;

    const defs = svg.append('defs');
    const gradId = 'avgPopularityLegendGradient';

    const lg = defs
      .append('linearGradient')
      .attr('id', gradId)
      .attr('x1', '0%')
      .attr('x2', '100%')
      .attr('y1', '0%')
      .attr('y2', '0%');

    lg.append('stop').attr('offset', '0%').attr('stop-color', '#C8FACC');
    lg.append('stop').attr('offset', '100%').attr('stop-color', '#2E7D32');

    svg
      .append('text')
      .attr('x', legendX)
      .attr('y', legendY - 6)
      .style('font-size', '10px')
      .style('fill', '#555')
      .text('Avg popularity');

    svg
      .append('rect')
      .attr('x', legendX)
      .attr('y', legendY)
      .attr('width', legendW)
      .attr('height', legendH)
      .attr('fill', `url(#${gradId})`)
      .attr('stroke', '#999')
      .attr('stroke-width', 0.5);

    svg
      .append('text')
      .attr('x', legendX)
      .attr('y', legendY + legendH + 12)
      .style('font-size', '10px')
      .style('fill', '#555')
      .text(minPop.toFixed(1));

    svg
      .append('text')
      .attr('x', legendX + legendW)
      .attr('y', legendY + legendH + 12)
      .attr('text-anchor', 'end')
      .style('font-size', '10px')
      .style('fill', '#555')
      .text(maxPop.toFixed(1));

    svg
      .append('g')
      .selectAll('rect')
      .data(data)
      .join('rect')
      .attr('x', margin.left)
      .attr('y', d => y(d.artist)!)
      .attr('height', y.bandwidth())
      .attr('width', d => x(d.trackCount) - margin.left)
      .attr('fill', d => color(d.avgPopularity))
      .attr('stroke', '#2E7D32')
      .attr('stroke-width', 0.5);

    svg
      .append('g')
      .selectAll('text.bar-label')
      .data(data)
      .join('text')
      .attr('class', 'bar-label')
      .attr('x', d => Math.min(x(d.trackCount) + 6, width - margin.right + 6))
      .attr('y', d => y(d.artist)! + y.bandwidth() / 2)
      .attr('dy', '0.35em')
      .style('font-size', '11px')
      .style('fill', '#000')
      .text(d => d.avgPopularity.toFixed(2));

    svg
      .append('g')
      .attr('transform', `translate(${margin.left},0)`)
      .call(d3.axisLeft(y));

    svg
      .append('g')
      .attr('transform', `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(5));

    svg
      .append('text')
      .attr('x', (margin.left + maxBarX) / 2)
      .attr('y', height - 12)
      .attr('text-anchor', 'middle')
      .style('font-size', '12px')
      .text('Number of Tracks');
  }

  return (
    <Paper elevation={1} sx={{ height: '100%', p: 1 }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
        <svg ref={svgRef} width="100%" height="100%" />
      </div>
    </Paper>
  );
}
