import React from 'react';
import { useEffect, useState, useRef } from 'react';
import * as d3 from 'd3';
import { isEmpty } from 'lodash';
import { useResizeObserver, useDebounceCallback } from 'usehooks-ts';

import { ComponentSize, Margin } from '../types';

interface ScatterPoint {
  year: number;
  rating: number;
  genre: string;
  adapted: boolean;
  title?: string;
  movie_release_year?: number | null;
  bestseller_status?: string;
}

interface ScatterPlotProps {
  selectedGenres: Set<string>;
}

export default function ScatterPlot({ selectedGenres }: ScatterPlotProps) {
  const [points, setPoints] = useState<ScatterPoint[]>([]);
  const scatterRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const base = Math.min(size.width, size.height);
  const margin: Margin = {
    top:    Math.max(50, base * 0.12),
    right:  Math.max(60, base * 0.35),
    bottom: Math.max(80, base * 0.30),
    left:   Math.max(80, base * 0.30)
  };

  const onResize = useDebounceCallback(
    (size: ComponentSize) => setSize(size),
    200
  );

  useResizeObserver({
    ref: scatterRef as React.RefObject<HTMLDivElement>,
    onResize
  });

  useEffect(() => {
    const loadCSV = async () => {
      const raw = await d3.csv(
        '../../data/top_1000_most_swapped_books.csv',
        d3.autoType
      );

      const data: ScatterPoint[] = (raw as any[])
        .filter(d => d.genre && d.publicationYear && d.rating_average)
        .filter(d =>
          d.genre
            .split(',')
            .map((g: string) => g.trim())
            .some((g: string) => selectedGenres.has(g))
        )
        .map(d => ({
          year: d.publicationYear,
          rating: d.rating_average,
          genre: d.genre.split(',')[0].trim(),
          adapted: d.adapted_to_movie === 'TRUE',
          title: d.title,
          movie_release_year: d.movie_release_year ?? null,
          bestseller_status: d.bestseller_status ?? 'Unknown'
        }));

      setPoints(data);
    };

    loadCSV();
  }, [selectedGenres]);

  useEffect(() => {
    if (isEmpty(points)) return;
    if (size.width === 0 || size.height === 0) return;
    initChart();
  }, [points, size]);

  function initChart() {
    const svg = d3.select('#scatter-svg');
    svg.selectAll('*').remove();
    d3.select(scatterRef.current).selectAll('.tooltip').remove();
    const tooltip = d3.select(scatterRef.current)
      .append('div')
      .attr('class', 'tooltip')
      .style('position', 'absolute')
      .style('pointer-events', 'none')
      .style('background', '#fff')
      .style('border', '1px solid #ccc')
      .style('border-radius', '6px')
      .style('padding', '6px 8px')
      .style('font-size', '12px')
      .style('opacity', 0);

    const showTooltip = (event: MouseEvent, d: ScatterPoint) => {
      tooltip
        .html(
          `<strong>${d.title ?? 'Unknown title'}</strong><br/>
           Bestseller: ${d.bestseller_status ?? 'Unknown'}<br/>
           Movie year: ${d.movie_release_year ?? 'N/A'}`
        )
        .style('left', `${event.offsetX + 12}px`)
        .style('top', `${event.offsetY + 12}px`)
        .style('opacity', 1);
    };

    const moveTooltip = (event: MouseEvent) => {
      tooltip
        .style('left', `${event.offsetX + 12}px`)
        .style('top', `${event.offsetY + 12}px`);
    };

    const hideTooltip = () => tooltip.style('opacity', 0);
    svg.append('rect')
      .attr('width', size.width)
      .attr('height', size.height)
      .attr('fill', '#e4e3e3ff')
      .attr('rx', 8)
      .attr('ry', 8);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)
      .style('font-family', 'sans-serif');

    const innerWidth = size.width - margin.left - margin.right - 20;
    const innerHeight = size.height - margin.top - margin.bottom;
    const base = Math.min(innerWidth, innerHeight);
    const axisFont  = Math.max(12, base * 0.045);
    const labelFont = Math.max(14, base * 0.055);
    const titleFont = Math.max(18, base * 0.075);

    const xScale = d3.scaleLinear()
      .domain(d3.extent(points, d => d.year) as [number, number])
      .nice()
      .range([0, innerWidth]);

    const yScale = d3.scaleLinear()
      .domain(d3.extent(points, d => d.rating) as [number, number])
      .nice()
      .range([innerHeight, 0]);

    const xScaleOriginal = xScale.copy();
    const yScaleOriginal = yScale.copy();

    const color = d3.scaleOrdinal<string, string>()
      .domain([...selectedGenres])
      .range(d3.schemeTableau10);

    const xAxis = g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).tickFormat(d3.format('d')));

    const yAxis = g.append('g')
      .call(d3.axisLeft(yScale));

    const pointsG = g.append('g').attr('class', 'points-layer');
    xAxis.selectAll('text').style('font-size', `${axisFont}px`);
    yAxis.selectAll('text').style('font-size', `${axisFont}px`);

    pointsG.selectAll('circle')
      .data(points.filter(d => !d.adapted))
      .join('circle')
      .attr('cy', d => yScale(d.rating))
      .attr('r', 4)
      .attr('fill', d => color(d.genre))
      .attr('opacity', 0.6)
      .on('mouseover', showTooltip)
      .on('mousemove', moveTooltip)
      .on('mouseout', hideTooltip)
      .transition()
      .duration(1000)
      .attr("cx", d => xScale(d.year)!);

    const star = d3.symbol().type(d3.symbolStar).size(90);

    pointsG.selectAll('path')
      .data(points.filter(d => d.adapted))
      .join('path')
      .attr('d', star)
      .attr('transform', d => `translate(${innerWidth},${yScale(d.rating)})`)
      .attr('fill', d => color(d.genre))
      .attr('opacity', 0.85)
      .on('mouseover', showTooltip)
      .on('mousemove', moveTooltip)
      .on('mouseout', hideTooltip)
      .transition()
      .duration(1000)
      .attr('transform', d => `translate(${xScale(d.year)},${yScale(d.rating)})`);

    const zoomed = (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
      const zx = event.transform.rescaleX(xScaleOriginal);
      const zy = event.transform.rescaleY(yScaleOriginal);
      xAxis.call(d3.axisBottom(zx).tickFormat(d3.format('d')));
      yAxis.call(d3.axisLeft(zy));
      xAxis.selectAll('text').style('font-size', `${axisFont}px`);
      yAxis.selectAll('text').style('font-size', `${axisFont}px`);
      pointsG.selectAll<SVGCircleElement, ScatterPoint>('circle')
        .attr('cx', d => zx(d.year))
        .attr('cy', d => zy(d.rating));

      pointsG.selectAll<SVGPathElement, ScatterPoint>('path')
        .attr('transform', d => `translate(${zx(d.year)},${zy(d.rating)})`);
    };

    svg.call(
      d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([1, 8])
        .extent([[0, 0], [size.width, size.height]])
        .translateExtent([[0, 0], [size.width, size.height]])
        .on('zoom', zoomed)
    );
        const shapeLegend = g.append('g')
      .attr('transform', `translate(${innerWidth})`);

    g.append('text')
      .attr('x', innerWidth / 2)
      .attr('y', innerHeight + labelFont * 2.5)
      .attr('text-anchor', 'middle')
      .style('font-size', `${labelFont}px`)
      .style('font-weight', '600')
      .text('Publication Year');

    g.append('text')
      .attr('x', innerWidth / 2)
      .attr('y', innerHeight + labelFont * 4)
      .attr('text-anchor', 'middle')
      .style('font-size', `${Math.max(10, labelFont - 10)}px`)
      .style('font-weight', '400')
      .text('Zoom in to inspect data');

    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -innerHeight / 2)
      .attr('y', -labelFont * 2.5)
      .attr('text-anchor', 'middle')
      .style('font-size', `${labelFont}px`)
      .style('font-weight', '600')
      .text('Average Rating');

    g.append('text')
      .attr('x', 0)
      .attr('y', -titleFont * 0.6)
      .attr('text-anchor', 'start')
      .style('font-size', `${titleFont}px`)
      .style('font-weight', 'bold')
      .text('Ratings vs Publication Year');


    shapeLegend.append('circle')
      .attr('cx', 0)
      .attr('cy', 0)
      .attr('r', 5)
      .attr('fill', '#555')
      .attr('opacity', 0.6);

    shapeLegend.append('text')
      .attr('x', 12)
      .attr('y', 4)
      .style('font-size', `${axisFont}px`)
      .text('No Movie Adaptation');

    const starSymbol = d3.symbol().type(d3.symbolStar).size(90);

    shapeLegend.append('path')
      .attr('d', starSymbol)
      .attr('transform', 'translate(2, 22)')
      .attr('fill', '#555')
      .attr('opacity', 0.85);

    shapeLegend.append('text')
      .attr('x', 12)
      .attr('y', 26)
      .style('font-size', `${axisFont}px`)
      .text('Movie Adaptation');
    
    const genreLegend = g.append('g')
      .attr('transform', `translate(${innerWidth}, 50)`);

    Array.from(selectedGenres).forEach((genre, i) => {
      const row = genreLegend.append('g')
        .attr('transform', `translate(0, ${i * 18})`);

      row.append('rect')
        .attr('width', 10)
        .attr('height', 10)
        .attr('rx', 2)
        .attr('ry', 2)
        .attr('fill', color(genre));

      row.append('text')
        .attr('x', 14)
        .attr('y', 9)
        .style('font-size', `${axisFont}px`)
        .text(genre);
    });

  }

  return (
    <div
      ref={scatterRef}
      className="chart-container"
      style={{ position: 'relative' }}
    >
      <svg id="scatter-svg" width="100%" height="100%" />
    </div>
  );
}
