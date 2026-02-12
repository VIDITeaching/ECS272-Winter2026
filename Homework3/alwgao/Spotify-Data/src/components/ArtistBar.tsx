import { Paper } from '@mui/material';
import * as d3 from 'd3';
import React, { useEffect, useRef, useState } from 'react';
import { useDebounceCallback, useResizeObserver } from 'usehooks-ts';

function escapeHtml(s: string) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

type Row = {
  artist_name: string;
  track_name: string;
  track_popularity: number;
  album_release_date: string;
  artist_genres: string;
};

type TrackLite = {
  track_name: string;
  track_popularity: number;
  year: number;
};

type ArtistAgg = {
  artist: string;
  trackCount: number;
  avgPopularity: number;
  yearMin: number;
  yearMax: number;
  genres: string[];
  topTracks: TrackLite[];
};

function parseYear(dateStr: string): number | null {
  const y = Number(String(dateStr ?? '').slice(0, 4));
  return Number.isFinite(y) ? y : null;
}

function parseGenres(v: string): string[] {
  const s = String(v ?? '').trim();
  if (!s) return [];
  try {
    const maybe = JSON.parse(s.replace(/'/g, '"'));
    if (Array.isArray(maybe)) return maybe.map(x => String(x)).filter(Boolean);
  } catch {
    // ignore
  }
  return s
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map(t => t.replace(/['"]/g, '').trim())
    .filter(Boolean);
}

function sampleGenres(genres: string[], k: number): string[] {
  if (genres.length <= k) return genres;
  const copy = [...genres];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, k);
}

export default function ArtistBar() {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [data, setData] = useState<ArtistAgg[]>([]);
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
    const load = async () => {
      try {
        const rows = await d3.csv<Row>('/data/track_data_final.csv', d => ({
          artist_name: String((d as any).artist_name ?? ''),
          track_name: String((d as any).track_name ?? ''),
          track_popularity: Number((d as any).track_popularity),
          album_release_date: String((d as any).album_release_date ?? ''),
          artist_genres: String((d as any).artist_genres ?? ''),
        }));

        const cleaned = rows.filter(r => {
          const y = parseYear(r.album_release_date);
          return r.artist_name && r.track_name && Number.isFinite(r.track_popularity) && y !== null;
        });

        const grouped = d3.group(cleaned, d => d.artist_name);

        const aggregated: ArtistAgg[] = Array.from(grouped, ([artist, tracks]) => {
          const years = tracks
            .map(t => parseYear(t.album_release_date))
            .filter((y): y is number => y !== null);

          const yearMin = d3.min(years) ?? 0;
          const yearMax = d3.max(years) ?? 0;

          const allGenres = tracks.flatMap(t => parseGenres(t.artist_genres));
          const uniqGenres = Array.from(new Set(allGenres)).filter(Boolean);

          const topTracks: TrackLite[] = tracks
            .map(t => ({
              track_name: t.track_name,
              track_popularity: t.track_popularity,
              year: parseYear(t.album_release_date) ?? 0,
            }))
            .sort((a, b) => b.track_popularity - a.track_popularity)
            .slice(0, 10);

          return {
            artist,
            trackCount: tracks.length,
            avgPopularity: d3.mean(tracks, t => t.track_popularity) ?? 0,
            yearMin,
            yearMax,
            genres: sampleGenres(uniqGenres, 4),
            topTracks,
          };
        })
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, size]);

  function draw() {
    if (!svgRef.current) return;

    const rootEl = containerRef.current;
    if (!rootEl) return;

    const root = d3.select(rootEl);
    root.selectAll('div.artist-tooltip').remove();

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = size.width;
    const height = size.height;

    const margin = { top: 72, right: 120, bottom: 56, left: 200 };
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
      .attr('y', 36)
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

    const tooltip = root
      .append('div')
      .attr('class', 'artist-tooltip')
      .style('position', 'absolute')
      .style('pointer-events', 'none')
      .style('opacity', '0')
      .style('background', 'rgba(255,255,255,0.98)')
      .style('border', '1px solid #ddd')
      .style('border-radius', '8px')
      .style('padding', '10px 12px')
      .style('box-shadow', '0 4px 14px rgba(0,0,0,0.12)')
      .style('font-size', '12px')
      .style('max-width', '340px')
      .style('z-index', '10');

    const barG = svg.append('g');

    barG
      .selectAll('rect')
      .data(data)
      .join('rect')
      .attr('x', margin.left)
      .attr('y', d => y(d.artist)!)
      .attr('height', y.bandwidth())
      .attr('width', d => x(d.trackCount) - margin.left)
      .attr('fill', d => color(d.avgPopularity))
      .attr('stroke', '#2E7D32')
      .attr('stroke-width', 0.5)
      .on('mouseenter', (_event, d) => {
        const genres = d.genres.length ? d.genres.join(', ') : 'not available';
        const tracksHtml =
          d.topTracks.length === 0
            ? '<div style="color:#666;">not available</div>'
            : `<ol style="margin:6px 0 0 18px; padding:0;">
                ${d.topTracks
                  .map(
                    t =>
                      `<li>${escapeHtml(t.track_name)} (${t.year}) - ${t.track_popularity}</li>`
                  )
                  .join('')}
              </ol>`;

        tooltip
          .style('opacity', '1')
          .html(`
            <div style="font-weight:700; font-size:13px; margin-bottom:4px;">
              ${escapeHtml(d.artist)}
            </div>
            <div style="color:#444; margin-bottom:6px;">
              Genres: <span style="color:#111;">${escapeHtml(genres)}</span>
            </div>
            <div style="color:#444; margin-bottom:6px;">
              Years: <span style="color:#111;">${d.yearMin}–${d.yearMax}</span>
              &nbsp;•&nbsp; Tracks: <span style="color:#111;">${d.trackCount}</span>
              &nbsp;•&nbsp; Avg pop: <span style="color:#111;">${d.avgPopularity.toFixed(1)}</span>
            </div>
            <div style="font-weight:600; margin-top:6px;">Top 10 tracks (Year) - Popularity Score</div>
            ${tracksHtml}
          `);
      })
      .on('mousemove', (event) => {
        const rect = rootEl.getBoundingClientRect();

        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;

        const tooltipNode = tooltip.node();
        const tipW = tooltipNode ? tooltipNode.getBoundingClientRect().width : 340;
        const tipH = tooltipNode ? tooltipNode.getBoundingClientRect().height : 160;

        const pad = 12;

        let tx = mouseX + 14;
        if (tx + tipW + pad > rect.width) tx = rect.width - tipW - pad;
        if (tx < pad) tx = pad;

        let ty = mouseY - tipH - 14;
        if (ty < pad) ty = pad;

        tooltip.style('left', `${tx}px`).style('top', `${ty}px`);
      })
      .on('mouseleave', () => {
        tooltip.style('opacity', '0');
      });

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

    svg.append('g').attr('transform', `translate(${margin.left},0)`).call(d3.axisLeft(y));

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
    <Paper elevation={1} sx={{ height: '100%', p: 1, position: 'relative' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
        <svg ref={svgRef} width="100%" height="100%" />
      </div>
    </Paper>
  );
}
