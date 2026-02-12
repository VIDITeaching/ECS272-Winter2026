import { Paper } from '@mui/material';
import * as d3 from 'd3';
import { sankey, SankeyGraph, sankeyLinkHorizontal } from 'd3-sankey';
import React, { useEffect, useRef, useState } from 'react';
import { useDebounceCallback, useResizeObserver } from 'usehooks-ts';

type Row = {
  explicit: string;
  artist_popularity: string;
  track_popularity: string;
};

type NodeDatum = { name: string };
type LinkDatum = { source: string; target: string; value: number };

function toNum(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function popBucket(n: number): string {
  if (n <= 10) return '0–10';
  if (n <= 20) return '11–20';
  if (n <= 30) return '21–30';
  if (n <= 40) return '31–40';
  if (n <= 50) return '41–50';
  if (n <= 60) return '51–60';
  if (n <= 70) return '61–70';
  if (n <= 80) return '71–80';
  if (n <= 90) return '81–90';
  return '91–100';
}

function normalizeExplicit(v: string): 'Explicit' | 'Not Explicit' | null {
  const s = (v ?? '').toString().trim().toLowerCase();
  if (s === 'true') return 'Explicit';
  if (s === 'false') return 'Not Explicit';
  return null;
}

const popularityOrder = [
  'Artist Popularity 91–100',
  'Artist Popularity 81–90',
  'Artist Popularity 71–80',
  'Artist Popularity 61–70',
  'Artist Popularity 51–60',
  'Artist Popularity 41–50',
  'Artist Popularity 31–40',
  'Artist Popularity 21–30',
  'Artist Popularity 11–20',
  'Artist Popularity 0–10',
  'Track Popularity 91–100',
  'Track Popularity 81–90',
  'Track Popularity 71–80',
  'Track Popularity 61–70',
  'Track Popularity 51–60',
  'Track Popularity 41–50',
  'Track Popularity 31–40',
  'Track Popularity 21–30',
  'Track Popularity 11–20',
  'Track Popularity 0–10',
];

const artistBucketColors: Record<string, string> = {
  '91–100': '#81C784',
  '81–90': '#9CCC65',
  '71–80': '#D4E157',
  '61–70': '#FFCA28',
  '51–60': '#FFB300',
  '41–50': '#FB8C00',
  '31–40': '#F4511E',
  '21–30': '#AB47BC',
  '11–20': '#7E57C2',
  '0–10': '#42A5F5',
};

const trackBucketColors: Record<string, string> = {
  '91–100': '#26A69A',
  '81–90': '#29B6F6',
  '71–80': '#5C6BC0',
  '61–70': '#8D6E63',
  '51–60': '#FFA726',
  '41–50': '#EC407A',
  '31–40': '#9C27B0',
  '21–30': '#5C6BC0',
  '11–20': '#1E88E5',
  '0–10': '#00ACC1',
};

function nodeFill(name: string): string {
  if (name === 'Explicit') return '#EF9A9A';
  if (name === 'Not Explicit') return '#90CAF9';

  if (name.startsWith('Artist Popularity ')) {
    const bucket = name.replace('Artist Popularity ', '');
    return artistBucketColors[bucket] ?? '#BDBDBD';
  }

  if (name.startsWith('Track Popularity ')) {
    const bucket = name.replace('Track Popularity ', '');
    return trackBucketColors[bucket] ?? '#BDBDBD';
  }

  return '#BDBDBD';
}

function linkStroke(sourceName: string): string {
  if (sourceName === 'Explicit') return '#E57373';
  if (sourceName === 'Not Explicit') return '#64B5F6';

  if (sourceName.startsWith('Artist Popularity ')) {
    const bucket = sourceName.replace('Artist Popularity ', '');
    return artistBucketColors[bucket] ?? '#999';
  }

  if (sourceName.startsWith('Track Popularity ')) {
    const bucket = sourceName.replace('Track Popularity ', '');
    return trackBucketColors[bucket] ?? '#999';
  }

  return '#999';
}

export default function GenreSankey() {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [rows, setRows] = useState<Row[]>([]);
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
      const data = await d3.csv<Row>('/data/track_data_final.csv', d => ({
        explicit: String((d as any).explicit ?? ''),
        artist_popularity: String((d as any).artist_popularity ?? ''),
        track_popularity: String((d as any).track_popularity ?? ''),
      }));

      const cleaned = data.filter(d => {
        const e = normalizeExplicit(d.explicit);
        const ap = toNum(d.artist_popularity);
        const tp = toNum(d.track_popularity);
        return e !== null && ap !== null && tp !== null;
      });

      setRows(cleaned);
    };

    load();
  }, []);

  useEffect(() => {
    if (!rows.length || !size.width || !size.height) return;
    draw();
  }, [rows, size]);

  function draw() {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = size.width;
    const height = size.height;

    const margin = { top: 44, right: 24, bottom: 20, left: 24 };

    const linkMap = new Map<string, number>();
    const nodesSet = new Set<string>();

    rows.forEach(r => {
      const e = normalizeExplicit(r.explicit);
      const ap = toNum(r.artist_popularity);
      const tp = toNum(r.track_popularity);
      if (e === null || ap === null || tp === null) return;

      const artistB = `Artist Popularity ${popBucket(ap)}`;
      const trackB = `Track Popularity ${popBucket(tp)}`;

      linkMap.set(`${e}|${artistB}`, (linkMap.get(`${e}|${artistB}`) ?? 0) + 1);
      linkMap.set(`${artistB}|${trackB}`, (linkMap.get(`${artistB}|${trackB}`) ?? 0) + 1);

      nodesSet.add(e);
      nodesSet.add(artistB);
      nodesSet.add(trackB);
    });

    const nodes: NodeDatum[] = Array.from(nodesSet).map(name => ({ name }));
    const links: LinkDatum[] = Array.from(linkMap, ([k, v]) => {
      const [source, target] = k.split('|');
      return { source, target, value: v };
    });

    const sankeyGen = sankey<NodeDatum, LinkDatum>()
      .nodeId(d => d.name)
      .nodeWidth(16)
      .nodePadding(12)
      .nodeSort((a, b) => {
        const ai = popularityOrder.indexOf(a.name);
        const bi = popularityOrder.indexOf(b.name);
        if (ai === -1 && bi === -1) return 0;
        if (ai === -1) return -1;
        if (bi === -1) return 1;
        return ai - bi;
      })
      .extent([
        [margin.left, margin.top],
        [width - margin.right, height - margin.bottom],
      ]);

    const graph: SankeyGraph<NodeDatum, LinkDatum> = sankeyGen({
      nodes: nodes.map(d => ({ ...d })),
      links: links.map(d => ({ ...d })),
    });

    svg
      .append('text')
      .attr('x', width / 2)
      .attr('y', 22)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 700)
      .text('Content Warning → Artist Popularity → Track Popularity');

    svg
      .append('g')
      .attr('fill', 'none')
      .attr('stroke-opacity', 0.55)
      .selectAll('path')
      .data(graph.links)
      .join('path')
      .attr('d', sankeyLinkHorizontal<NodeDatum, LinkDatum>())
      .attr('stroke', d => linkStroke((d.source as any).name))
      .attr('stroke-width', d => Math.max(1, d.width ?? 0));

    svg
      .append('g')
      .selectAll('rect')
      .data(graph.nodes)
      .join('rect')
      .attr('x', d => d.x0 ?? 0)
      .attr('y', d => d.y0 ?? 0)
      .attr('width', d => (d.x1 ?? 0) - (d.x0 ?? 0))
      .attr('height', d => (d.y1 ?? 0) - (d.y0 ?? 0))
      .attr('fill', d => nodeFill(d.name))
      .attr('stroke', '#555')
      .attr('stroke-width', 0.6);

    svg
      .append('g')
      .selectAll('text')
      .data(graph.nodes)
      .join('text')
      .attr('x', d =>
        (d.x0 ?? 0) < width / 2 ? (d.x1 ?? 0) + 6 : (d.x0 ?? 0) - 6
      )
      .attr('y', d => ((d.y0 ?? 0) + (d.y1 ?? 0)) / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', d => ((d.x0 ?? 0) < width / 2 ? 'start' : 'end'))
      .style('font-size', '11px')
      .style('fill', '#111')
      .text(d => d.name);
  }

  return (
    <Paper elevation={1} sx={{ height: '100%', p: 1 }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
        <svg ref={svgRef} width="100%" height="100%" />
      </div>
    </Paper>
  );
}
