import { Paper } from '@mui/material';
import * as d3 from 'd3';
import { sankey, SankeyGraph, sankeyLinkHorizontal } from 'd3-sankey';
import React, { useEffect, useRef, useState } from 'react';
import { useDebounceCallback, useResizeObserver } from 'usehooks-ts';

type Row = {
  explicit: string;
  album_type: string;
  track_duration_ms: string;
  album_release_date: string;
};

type NodeDatum = { name: string };
type LinkDatum = { source: string; target: string; value: number };

function toNum(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeExplicit(v: string): 'Explicit' | 'Not Explicit' | null {
  const s = (v ?? '').toString().trim().toLowerCase();
  if (s === 'true') return 'Explicit';
  if (s === 'false') return 'Not Explicit';
  return null;
}

function normalizeAlbumType(v: string): 'Album' | 'Single' | 'Other' {
  const s = (v ?? '').toString().trim().toLowerCase();
  if (s === 'album') return 'Album';
  if (s === 'single') return 'Single';
  return 'Other';
}

function durationBucketFromMs(ms: number): string {
  const mins = ms / 60000;
  if (!Number.isFinite(mins) || mins < 0) return 'Unknown';
  if (mins < 2.0) return '< 2.0';
  if (mins >= 5.0) return '5.0+';
  const m = Math.max(2.0, Math.min(4.999999, mins));
  const i = Math.floor((m - 2.0) / 0.5);
  const lo = (2.0 + i * 0.5).toFixed(1);
  const hi = (2.0 + (i + 1) * 0.5).toFixed(1);
  return `${lo}–${hi}`;
}

const albumTypeOrder = ['Album', 'Single', 'Other'];
const durationOrder = [
  '< 2.0',
  '2.0–2.5',
  '2.5–3.0',
  '3.0–3.5',
  '3.5–4.0',
  '4.0–4.5',
  '4.5–5.0',
  '5.0+',
];

const durationMid: Record<string, number> = {
  '< 2.0': 1.0,
  '2.0–2.5': 2.25,
  '2.5–3.0': 2.75,
  '3.0–3.5': 3.25,
  '3.5–4.0': 3.75,
  '4.0–4.5': 4.25,
  '4.5–5.0': 4.75,
  '5.0+': 5.5,
};

const explicitColor: Record<'Explicit' | 'Not Explicit', string> = {
  Explicit: '#D32F2F',
  'Not Explicit': '#607D8B',
};

const albumTypeColor: Record<'Album' | 'Single' | 'Other', string> = {
  Album: '#2E7D32',
  Single: '#1565C0',
  Other: '#6D4C41',
};

const durationColor = d3.scaleSequential(d3.interpolateBlues).domain([0, 6]);

function nodeFill(name: string): string {
  if (name === 'Explicit') return explicitColor.Explicit;
  if (name === 'Not Explicit') return explicitColor['Not Explicit'];

  if (name.startsWith('Track Type: ')) {
    const t = name.replace('Track Type: ', '') as 'Album' | 'Single' | 'Other';
    return albumTypeColor[t] ?? '#BDBDBD';
  }

  if (name.startsWith('Duration ')) {
    const b = name.replace('Duration ', '');
    const mid = durationMid[b];
    return mid != null ? durationColor(mid) : '#BDBDBD';
  }

  return '#BDBDBD';
}

function linkStroke(sourceName: string): string {
  if (sourceName === 'Explicit') return explicitColor.Explicit;
  if (sourceName === 'Not Explicit') return explicitColor['Not Explicit'];

  if (sourceName.startsWith('Track Type: ')) {
    const t = sourceName.replace('Track Type: ', '') as 'Album' | 'Single' | 'Other';
    return albumTypeColor[t] ?? '#999';
  }

  if (sourceName.startsWith('Duration ')) {
    const b = sourceName.replace('Duration ', '');
    const mid = durationMid[b];
    return mid != null ? durationColor(mid) : '#999';
  }

  return '#999';
}

export default function GenreSankey() {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [rows, setRows] = useState<Row[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  const onResize = useDebounceCallback((s: { width?: number; height?: number }) => {
    setSize(prev => ({ width: s.width ?? prev.width, height: s.height ?? prev.height }));
  }, 150);

  useResizeObserver({
    ref: containerRef as React.RefObject<HTMLDivElement>,
    onResize,
  });

  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<{ year: number | null }>;
      setSelectedYear(ev.detail.year);
    };
    window.addEventListener('yearSelected', handler as EventListener);
    return () => window.removeEventListener('yearSelected', handler as EventListener);
  }, []);

  useEffect(() => {
    const load = async () => {
      const data = await d3.csv<Row>('/data/track_data_final.csv', d => ({
        explicit: String((d as any).explicit ?? ''),
        album_type: String((d as any).album_type ?? ''),
        track_duration_ms: String((d as any).track_duration_ms ?? ''),
        album_release_date: String((d as any).album_release_date ?? ''),
      }));

      const cleaned = data.filter(r => {
        const e = normalizeExplicit(r.explicit);
        const ms = toNum(r.track_duration_ms);
        const y = Number(String(r.album_release_date).slice(0, 4));
        return e !== null && ms !== null && Number.isFinite(y);
      });

      setRows(cleaned);
    };

    load();
  }, []);

  useEffect(() => {
    if (!rows.length || !size.width || !size.height) return;
    draw();
  }, [rows, size, selectedYear]);

  function draw() {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);

    const width = size.width;
    const height = size.height;

    const margin = { top: 56, right: 24, bottom: 20, left: 24 };

    const filtered =
      selectedYear == null
        ? rows
        : rows.filter(r => Number(String(r.album_release_date).slice(0, 4)) === selectedYear);

    const trackCount = filtered.length;

    const linkMap = new Map<string, number>();
    const nodesSet = new Set<string>();

    filtered.forEach(r => {
      const e = normalizeExplicit(r.explicit);
      const ms = toNum(r.track_duration_ms);
      if (e === null || ms === null) return;

      const at = normalizeAlbumType(r.album_type);
      const typeNode = `Track Type: ${at}`;
      const durNode = `Duration ${durationBucketFromMs(ms)}`;

      linkMap.set(`${e}|${typeNode}`, (linkMap.get(`${e}|${typeNode}`) ?? 0) + 1);
      linkMap.set(`${typeNode}|${durNode}`, (linkMap.get(`${typeNode}|${durNode}`) ?? 0) + 1);

      nodesSet.add(e);
      nodesSet.add(typeNode);
      nodesSet.add(durNode);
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
        const an = a.name;
        const bn = b.name;

        const explicitStage = ['Explicit', 'Not Explicit'];
        const aiE = explicitStage.indexOf(an);
        const biE = explicitStage.indexOf(bn);
        if (aiE !== -1 || biE !== -1)
          return (aiE === -1 ? 99 : aiE) - (biE === -1 ? 99 : biE);

        if (an.startsWith('Track Type: ') || bn.startsWith('Track Type: ')) {
          const at = an.replace('Track Type: ', '');
          const bt = bn.replace('Track Type: ', '');
          const ai = albumTypeOrder.indexOf(at);
          const bi = albumTypeOrder.indexOf(bt);
          return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
        }

        if (an.startsWith('Duration ') || bn.startsWith('Duration ')) {
          const ad = an.replace('Duration ', '');
          const bd = bn.replace('Duration ', '');
          const ai = durationOrder.indexOf(ad);
          const bi = durationOrder.indexOf(bd);
          return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
        }

        return 0;
      })
      .extent([
        [margin.left, margin.top],
        [width - margin.right, height - margin.bottom],
      ]);

    const graph: SankeyGraph<NodeDatum, LinkDatum> = sankeyGen({
      nodes: nodes.map(d => ({ ...d })),
      links: links.map(d => ({ ...d })),
    });

    const title =
      selectedYear == null
        ? 'Explicit → Track Type → Track Duration (minutes) (All Years)'
        : `Explicit → Track Type → Track Duration (minutes) (${selectedYear})`;

    svg
      .selectAll('text.sankey-title')
      .data([null])
      .join('text')
      .attr('class', 'sankey-title')
      .attr('x', width / 2)
      .attr('y', 22)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 700)
      .text(title);

    svg
      .selectAll('text.sankey-count')
      .data([null])
      .join('text')
      .attr('class', 'sankey-count')
      .attr('x', width / 2)
      .attr('y', 40)
      .attr('text-anchor', 'middle')
      .style('font-size', '12px')
      .style('fill', '#444')
      .text(`# Tracks: ${trackCount.toLocaleString()}`);

    const linkG = svg
      .selectAll<SVGGElement, null>('g.sankey-links')
      .data([null])
      .join('g')
      .attr('class', 'sankey-links')
      .attr('fill', 'none')
      .attr('stroke-opacity', 0.55);

    const nodeG = svg
      .selectAll<SVGGElement, null>('g.sankey-nodes')
      .data([null])
      .join('g')
      .attr('class', 'sankey-nodes');

    const labelG = svg
      .selectAll<SVGGElement, null>('g.sankey-labels')
      .data([null])
      .join('g')
      .attr('class', 'sankey-labels');

    const linkKey = (d: any) => `${(d.source as any).name}→${(d.target as any).name}`;

    const dur = 650;
    const ease = d3.easeCubicInOut;
    const t = svg.transition().duration(dur).ease(ease);

    linkG
      .selectAll<SVGPathElement, any>('path')
      .data(graph.links, linkKey as any)
      .join(
        enter =>
          enter
            .append('path')
            .attr('d', sankeyLinkHorizontal<NodeDatum, LinkDatum>())
            .attr('stroke', d => linkStroke((d.source as any).name))
            .attr('stroke-width', 0)
            .call(enter =>
              enter
                .transition(t as any)
                .attr('stroke-width', d => Math.max(1, d.width ?? 0))
            ),
        update =>
          update.call(update =>
            update
              .transition(t as any)
              .attr('d', sankeyLinkHorizontal<NodeDatum, LinkDatum>())
              .attr('stroke', d => linkStroke((d.source as any).name))
              .attr('stroke-width', d => Math.max(1, d.width ?? 0))
          ),
        exit => exit.call(exit => exit.transition(t as any).attr('stroke-width', 0).remove())
      );

    nodeG
      .selectAll<SVGRectElement, any>('rect')
      .data(graph.nodes, (d: any) => d.name)
      .join(
        enter =>
          enter
            .append('rect')
            .attr('x', d => d.x0 ?? 0)
            .attr('y', d => d.y0 ?? 0)
            .attr('width', d => (d.x1 ?? 0) - (d.x0 ?? 0))
            .attr('height', 0)
            .attr('fill', d => nodeFill(d.name))
            .attr('stroke', '#555')
            .attr('stroke-width', 0.6)
            .call(enter =>
              enter
                .transition(t as any)
                .attr('height', d => (d.y1 ?? 0) - (d.y0 ?? 0))
            ),
        update =>
          update.call(update =>
            update
              .transition(t as any)
              .attr('x', d => d.x0 ?? 0)
              .attr('y', d => d.y0 ?? 0)
              .attr('width', d => (d.x1 ?? 0) - (d.x0 ?? 0))
              .attr('height', d => (d.y1 ?? 0) - (d.y0 ?? 0))
              .attr('fill', d => nodeFill(d.name))
          ),
        exit => exit.call(exit => exit.transition(t as any).attr('height', 0).remove())
      );

    labelG
      .selectAll<SVGTextElement, any>('text')
      .data(graph.nodes, (d: any) => d.name)
      .join(
        enter =>
          enter
            .append('text')
            .style('font-size', '11px')
            .style('fill', '#111')
            .attr('dy', '0.35em')
            .attr('opacity', 0)
            .text((d: any) => d.name)
            .attr('x', (d: any) =>
              (d.x0 ?? 0) < width / 2 ? (d.x1 ?? 0) + 6 : (d.x0 ?? 0) - 6
            )
            .attr('y', (d: any) => ((d.y0 ?? 0) + (d.y1 ?? 0)) / 2)
            .attr('text-anchor', (d: any) => ((d.x0 ?? 0) < width / 2 ? 'start' : 'end'))
            .call(enter => enter.transition(t as any).attr('opacity', 1)),
        update =>
          update.call(update =>
            update
              .transition(t as any)
              .attr('x', (d: any) =>
                (d.x0 ?? 0) < width / 2 ? (d.x1 ?? 0) + 6 : (d.x0 ?? 0) - 6
              )
              .attr('y', (d: any) => ((d.y0 ?? 0) + (d.y1 ?? 0)) / 2)
              .attr('text-anchor', (d: any) => ((d.x0 ?? 0) < width / 2 ? 'start' : 'end'))
              .attr('opacity', 1)
          ),
        exit => exit.call(exit => exit.transition(t as any).attr('opacity', 0).remove())
      );
  }

  return (
    <Paper elevation={1} sx={{ height: '100%', p: 1 }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
        <svg ref={svgRef} width="100%" height="100%" />
      </div>
    </Paper>
  );
}
