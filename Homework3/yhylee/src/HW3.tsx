import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';

type BookRow = {
  id: string;
  title: string;
  author: string;
  genre: string;
  language: string;
  publicationYear: string;
  publisher: string;
  description: string;
  pageCount: string;
  tags: string;
  rating_average: string;
  most_popular_country: string;
  bestseller_status: string;
  awards: string;
  age_category: string;
  adapted_to_movie: string;
  movie_release_year: string;
  isbn: string;
};

export default function HW3() {
  const [data, setData] = useState<BookRow[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const showTooltip = (event: MouseEvent, text: string) => {
    if (!tooltipRef.current) return;
    d3.select(tooltipRef.current)
      .style('opacity', 1)
      .style('left', `${event.pageX}px`)
      .style('top', `${event.pageY - 40}px`)
      .text(text);
  };

  const hideTooltip = () => {
    if (!tooltipRef.current) return;
    d3.select(tooltipRef.current).style('opacity', 0);
  };

  useEffect(() => {
    const path = '/data/top_1000_most_swapped_books.csv';
    d3.csv(path).then(rows => {
      const parsed = rows.map(r => r as unknown as BookRow);
      setData(parsed);
    }).catch(err => console.error('CSV load error', err));
  }, []);

  
  function renderViz1() {
    const containerRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
      if (!data.length || !containerRef.current) return;

      
      d3.select(containerRef.current).selectAll('*').remove();

      const genreCounts = new Map<string, number>();
      data.forEach(d => {
        const genre = d.genre || 'Unknown';
        genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
      });

      const topGenres = Array.from(genreCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(d => d[0]);

      const genreData = topGenres.map(genre => ({
        genre,
        count: genreCounts.get(genre) || 0
      }));

      if (genreData.length === 0) return;

      
      const ageCategoryCounts = new Map<string, {total: number, adapted: number, notAdapted: number}>();
      const filteredData = selectedGenre ? data.filter(d => d.genre === selectedGenre) : data;
      filteredData.forEach(d => {
        const age = d.age_category || 'Unknown';
        const current = ageCategoryCounts.get(age) || {total: 0, adapted: 0, notAdapted: 0};
        current.total++;
        const adaptedValue = (d.adapted_to_movie || '').trim().toLowerCase();
        const isAdapted = adaptedValue === 'yes' || adaptedValue === 'true' || adaptedValue === '1' || adaptedValue === 'y';
        if (isAdapted) {
          current.adapted++;
        } else {
          current.notAdapted++;
        }
        ageCategoryCounts.set(age, current);
      });
      const ageData = Array.from(ageCategoryCounts.entries())
        .map(([category, counts]) => ({ category, total: counts.total, adapted: counts.adapted, notAdapted: counts.notAdapted }))
        .sort((a, b) => b.total - a.total);

      const parentEl = containerRef.current as HTMLElement;
      const rect = parentEl.getBoundingClientRect();
      const width = Math.max(360, Math.floor(rect.width));
      const height = Math.max(300, Math.floor(rect.height));

      
      const donutAreaWidth = Math.max(260, Math.floor(width * 0.6));
      const donutCenterX = Math.floor(donutAreaWidth / 2);
      const donutCenterY = Math.floor(Math.max(180, height * 0.35));
      const radius = Math.min( Math.floor(Math.min(donutAreaWidth, height) * 0.36), 220 );
      const innerRadius = Math.floor(radius * 0.55);

      const svg = d3.select(containerRef.current)
        .append('svg')
        .attr('width', width)
        .attr('height', height)
        .attr('viewBox', `0 0 ${width} ${height}`)
        .attr('preserveAspectRatio', 'xMidYMid meet')
        .attr('style', 'width: 100%; height: 100%;');

      
      const donutG = svg.append('g')
        .attr('transform', `translate(${donutCenterX}, ${donutCenterY})`)
        .style('cursor', 'pointer')
        .on('click', () => setSelectedGenre(null));

      const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B88B', '#B19CD9'];
      const color = d3.scaleOrdinal<string>()
        .domain(topGenres)
        .range(colors);

      const t = d3.transition().duration(650).ease(d3.easeCubicOut);

      const pie = d3.pie<typeof genreData[0]>()
        .value(d => d.count)
        .sort(null);

      const arc = d3.arc<any>()
        .innerRadius(innerRadius)
        .outerRadius(radius);

      const arcs = donutG.selectAll('arc')
        .data(pie(genreData))
        .join('g')
        .attr('class', 'arc');

      const total = genreData.reduce((sum, d) => sum + d.count, 0);

      const arcPaths = arcs.append('path')
        .attr('d', arc)
        .attr('fill', d => color(d.data.genre) as string)
        .attr('stroke', '#fff')
        .attr('stroke-width', 2)
        .style('cursor', 'pointer')
        .on('click', (event, d) => {
          event.stopPropagation();
          setSelectedGenre(prev => prev === d.data.genre ? null : d.data.genre);
        })
        .on('mouseover', (event, d) => {
          const percentage = (d.data.count / total * 100).toFixed(1);
          const tooltipText = `${d.data.genre}: ${d.data.count} books (${percentage}%)`;
          showTooltip(event, tooltipText);
        })
        .on('mouseout', () => {
          hideTooltip();
        });

      arcPaths
        .attr('opacity', 0)
        .attr('transform', 'scale(0.98)')
        .transition(t)
        .attr('opacity', d => selectedGenre === null || d.data.genre === selectedGenre ? 1 : 0.3)
        .attr('transform', d => (selectedGenre && d.data.genre === selectedGenre) ? 'scale(1.04)' : 'scale(1)');

      
      const arcLabels = arcs.append('text')
        .attr('transform', d => `translate(${arc.centroid(d)})`)
        .attr('text-anchor', 'middle')
        .attr('font-size', 11)
        .attr('font-weight', '700')
        .attr('fill', '#333')
        .attr('stroke', 'white')
        .attr('stroke-width', 3)
        .attr('paint-order', 'stroke')
        .style('pointer-events', 'none')
        .text(d => {
          const percentage = (d.data.count / total * 100).toFixed(0);
          return `${percentage}%`;
        });

      arcLabels
        .attr('opacity', 0)
        .transition(t)
        .attr('opacity', d => selectedGenre === null || d.data.genre === selectedGenre ? 1 : 0.2);

      
      donutG.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', -10)
        .attr('font-size', 18)
        .attr('font-weight', 'bold')
        .attr('fill', '#333')
        .text('Top 10');

      donutG.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 15)
        .attr('font-size', 18)
        .attr('font-weight', 'bold')
        .attr('fill', '#333')
        .text('Genre');

      
      const legend = svg.append('g')
        .attr('transform', `translate(0, ${donutCenterY + radius + 20})`);

      genreData.forEach((d, i) => {
        const percentage = (d.count / total * 100).toFixed(1);
        const row = Math.floor(i / 3);
        const col = i % 3;
        const legendRow = legend.append('g')
          .attr('transform', `translate(${col * 140}, ${row * 24})`);

        
        const legendRect = legendRow.append('rect')
          .attr('width', 14)
          .attr('height', 14)
          .attr('fill', color(d.genre) as string)
          .attr('rx', 3)
          .style('cursor', 'pointer')
          .on('click', (event) => {
            event.stopPropagation();
            setSelectedGenre(prev => prev === d.genre ? null : d.genre);
          });

        legendRect
          .attr('opacity', 0)
          .transition(t)
          .attr('opacity', selectedGenre === null || selectedGenre === d.genre ? 1 : 0.3);

        
        const legendText = legendRow.append('text')
          .attr('x', 18)
          .attr('y', 12)
          .attr('font-size', 12)
          .attr('font-weight', selectedGenre === d.genre ? '700' : '500')
          .attr('fill', selectedGenre === null || selectedGenre === d.genre ? '#111' : '#bbb')
          .style('cursor', 'pointer')
          .text(d.genre)
          .on('click', (event) => {
            event.stopPropagation();
            setSelectedGenre(prev => prev === d.genre ? null : d.genre);
          });

        legendText
          .attr('opacity', 0)
          .transition(t)
          .attr('opacity', selectedGenre === null || selectedGenre === d.genre ? 1 : 0.35);
      });

      
      try {
        const bbox = (legend.node() as SVGGElement).getBBox();
        legend.attr('transform', `translate(${donutCenterX - bbox.width / 2}, ${donutCenterY + radius + 20})`);
      } catch (e) {
        
        legend.attr('transform', `translate(${donutCenterX + 40}, ${donutCenterY + radius + 20})`);
      }

      
      const barMargin = { top: Math.floor(height * 0.14), right: 40, bottom: Math.floor(height * 0.12), left: donutAreaWidth + 20 };
      const barWidth = width - barMargin.left - barMargin.right;
      const barHeight = height - barMargin.top - barMargin.bottom;

      const barG = svg.append('g')
        .attr('transform', `translate(${barMargin.left}, ${barMargin.top})`);

      
      svg.append('text')
        .attr('x', barMargin.left + barWidth / 2)
        .attr('y', barMargin.top - 35)
        .attr('text-anchor', 'middle')
        .attr('font-size', 18)
        .attr('font-weight', 'bold')
        .attr('fill', '#333')
        .text(selectedGenre ? `Age Category & Movie Adaptation: ${selectedGenre}` : 'Age Category & Movie Adaptation: All Genres');

      
      const barLegend = svg.append('g')
        .attr('transform', `translate(${barMargin.left + barWidth - 150}, ${barMargin.top - 15})`);

      const adaptedColor = selectedGenre ? (color(selectedGenre) as string) : '#4ECDC4';
      const notAdaptedColor = selectedGenre ? (d3.color(color(selectedGenre) as string)?.brighter(1.5)?.toString() || '#B0BEC5') : '#B0BEC5';

      barLegend.append('rect')
        .attr('width', 14)
        .attr('height', 14)
        .attr('fill', adaptedColor)
        .attr('opacity', 0.9);

      barLegend.append('text')
        .attr('x', 18)
        .attr('y', 11)
        .attr('font-size', 11)
        .attr('fill', '#333')
        .text('Adapted');

      barLegend.append('rect')
        .attr('x', 75)
        .attr('width', 14)
        .attr('height', 14)
        .attr('fill', notAdaptedColor)
        .attr('opacity', 0.7);

      barLegend.append('text')
        .attr('x', 93)
        .attr('y', 11)
        .attr('font-size', 11)
        .attr('fill', '#333')
        .text('Not Adapted');

      const x = d3.scaleBand()
        .domain(ageData.map(d => d.category))
        .range([0, barWidth])
        .padding(0.2);

      const maxAge = d3.max(ageData, d => d.total) || 0;
      const y = d3.scaleLinear()
        .domain([0, maxAge])
        .range([barHeight, 0]);

      
      barG.selectAll('rect.not-adapted')
        .data(ageData)
        .join('rect')
        .attr('class', 'not-adapted')
        .attr('x', d => x(d.category) || 0)
        .attr('y', barHeight) 
        .attr('width', x.bandwidth())
        .attr('height', 0)
        .attr('fill', notAdaptedColor)
        .attr('stroke', '#333')
        .attr('stroke-width', 1)
        .attr('opacity', 0.85)
        .style('cursor', 'pointer')
        .on('mouseover', (event, d) => {
          const ageTotal = ageData.reduce((sum, a) => sum + a.total, 0);
          const percentage = ((d.total / ageTotal) * 100).toFixed(1);
          showTooltip(event, `${d.category}: ${d.total} books (${percentage}%) | ${d.adapted} adapted (${((d.adapted/d.total)*100).toFixed(1)}%)`);
        })
        .on('mouseout', () => {
          hideTooltip();
        })
        .transition(t)
        .attr('y', d => y(d.notAdapted))
        .attr('height', d => Math.max(0, barHeight - y(d.notAdapted)));

      
      barG.selectAll('rect.adapted')
        .data(ageData)
        .join('rect')
        .attr('class', 'adapted')
        .attr('x', d => x(d.category) || 0)
        .attr('y', barHeight) 
        .attr('width', x.bandwidth())
        .attr('height', 0)
        .attr('fill', adaptedColor)
        .attr('stroke', '#333')
        .attr('stroke-width', 1)
        .attr('opacity', 0.95)
        .style('cursor', 'pointer')
        .on('mouseover', (event, d) => {
          const ageTotal = ageData.reduce((sum, a) => sum + a.total, 0);
          const percentage = ((d.total / ageTotal) * 100).toFixed(1);
          showTooltip(event, `${d.category}: ${d.total} books (${percentage}%) | ${d.adapted} adapted (${((d.adapted/d.total)*100).toFixed(1)}%)`);
        })
        .on('mouseout', () => {
          hideTooltip();
        })
        .transition(t)
        .attr('y', d => y(d.total))
        .attr('height', d => Math.max(0, y(d.notAdapted) - y(d.total)));

      
      barG.append('g')
        .attr('transform', `translate(0, ${barHeight})`)
        .call(d3.axisBottom(x))
        .selectAll('text')
        .attr('font-size', 11)
        .attr('transform', 'rotate(-20)')
        .attr('text-anchor', 'end');

      
      barG.append('g')
        .call(d3.axisLeft(y).ticks(5))
        .selectAll('text')
        .attr('font-size', 11);

      
      const instruction = svg.append('text')
        .attr('x', donutCenterX)
        .attr('y', 30)
        .attr('text-anchor', 'middle')
        .attr('font-size', 13)
        .attr('font-weight', '700')
        .attr('letter-spacing', 0.5)
        .attr('fill', selectedGenre ? '#1E88E5' : '#E53935')
        .attr('stroke', '#FFFFFF')
        .attr('stroke-width', 3)
        .attr('paint-order', 'stroke')
        .text(selectedGenre ? `✓ Selected: ${selectedGenre}` : '💡 Click genre to filter');

      instruction
        .attr('opacity', 0)
        .transition(t)
        .attr('opacity', 1);

    }, [data, selectedGenre]);

    return <div ref={containerRef} style={{width: '100%', height: '100%'}} />;
  }

  
  function renderViz2() {
    const containerRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
      if (!data.length || !containerRef.current) return;

      d3.select(containerRef.current).selectAll('*').remove();

      
      const genreCounts = new Map<string, number>();
      data.forEach(d => {
        const genre = d.genre || 'Unknown';
        genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
      });
      const topGenres = Array.from(genreCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(d => d[0]);

      
      const yearGenreCounts = new Map<number, Map<string, number>>();
      data.forEach(d => {
        const year = parseInt(d.publicationYear);
        if (isNaN(year) || year < 1800 || year > 2025) return;
        const genre = d.genre || 'Unknown';
        if (!topGenres.includes(genre)) return;

        if (!yearGenreCounts.has(year)) yearGenreCounts.set(year, new Map());
        const genreMap = yearGenreCounts.get(year)!;
        genreMap.set(genre, (genreMap.get(genre) || 0) + 1);
      });

      const years = Array.from(yearGenreCounts.keys()).sort((a, b) => a - b);
      if (years.length === 0) return;

      
      const stackData: any[] = years.map(year => {
        const row: any = { year };
        topGenres.forEach(g => {
          row[g] = yearGenreCounts.get(year)?.get(g) || 0;
        });
        return row;
      });

      const parentEl = containerRef.current as HTMLElement;
      const rect = parentEl.getBoundingClientRect();
      const width = Math.max(300, Math.floor(rect.width));
      const height = Math.max(200, Math.floor(rect.height));
      const margin = { top: 40, right: 200, bottom: 60, left: 60 };
      const svg = d3.select(containerRef.current)
        .append('svg')
        .attr('width', width)
        .attr('height', height)
        .attr('viewBox', `0 0 ${width} ${height}`)
        .attr('preserveAspectRatio', 'xMinYMin meet')
        .attr('style', 'width: 100%; height: 100%;');

      svg.append('rect').attr('width', width).attr('height', height).attr('fill', '#fafafa');

      const x = d3.scaleLinear()
        .domain([years[0], years[years.length - 1]])
        .range([margin.left, width - margin.right]);

      const stack = d3.stack()
        .keys(topGenres)
        .offset(d3.stackOffsetWiggle)
        .order(d3.stackOrderInsideOut);

      const series = stack(stackData);

      const y = d3.scaleLinear()
        .domain([
          d3.min(series, s => d3.min(s, d => d[0])) || 0,
          d3.max(series, s => d3.max(s, d => d[1])) || 0
        ])
        .range([height - margin.bottom, margin.top]);

      const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B88B', '#B19CD9'];
      const color = d3.scaleOrdinal<string>().domain(topGenres).range(colors);

      const clipId = (key: string) => `clip-${key.replace(/[^a-zA-Z0-9]/g, '')}`;
      const defs = svg.append('defs');
      if (selectedGenre) {
        const id = clipId(selectedGenre);
        const clip = defs.append('clipPath').attr('id', id);
        const clipRect = clip.append('rect')
          .attr('x', margin.left)
          .attr('y', margin.top)
          .attr('width', 0)
          .attr('height', height - margin.top - margin.bottom);

        clipRect.append('animate')
          .attr('attributeName', 'width')
          .attr('from', 0)
          .attr('to', width - margin.left - margin.right)
          .attr('dur', '0.8s')
          .attr('fill', 'freeze')
          .attr('begin', '0s');
      }

      const area = d3.area<any>()
        .x(d => x(d.data.year))
        .y0(d => y(d[0]))
        .y1(d => y(d[1]))
        .curve(d3.curveBasis);

      const paths = svg.append('g')
        .selectAll('path')
        .data(series)
        .join('path')
        .attr('fill', d => color(d.key))
        .attr('d', area)
        .attr('opacity', d => {
          if (selectedGenre === null) return 0.9;
          return d.key === selectedGenre ? 0.95 : 0.05;
        })
        .attr('clip-path', d => (selectedGenre && selectedGenre === d.key) ? `url(#${clipId(d.key)})` : null)
        .style('cursor', 'pointer')
        .on('click', (event, d) => {
          setSelectedGenre(prev => prev === d.key ? null : d.key);
        })
        .on('mousemove', (event, d) => {
          const [px] = d3.pointer(event, svg.node() as any);
          const year = years.reduce((prev, curr) => {
            return Math.abs(curr - x.invert(px)) < Math.abs(prev - x.invert(px)) ? curr : prev;
          }, years[0]);
          const row = yearGenreCounts.get(year);
          const count = row ? (row.get(d.key) || 0) : 0;
          showTooltip(event, `${d.key} | ${year}: ${count} books`);
        })
        .on('mouseout', () => {
          hideTooltip();
        })
        .each(function(d) {
          const targetOpacity = selectedGenre === null ? 0.9 : (d.key === selectedGenre ? 0.95 : 0.05);
          d3.select(this)
            .append('animate')
            .attr('attributeName', 'opacity')
            .attr('from', 0)
            .attr('to', targetOpacity)
            .attr('dur', '0.6s')
            .attr('fill', 'freeze');
        });

      if (selectedGenre) {
        paths.filter(d => d.key === selectedGenre).raise();
      }

      
      const labelPositions: {x: number, y: number, genre: string}[] = [];
      const minLabelSpacing = 25;

      series.forEach(s => {
        const firstIndex = s.findIndex(d => (d[1] - d[0]) > 0);
        if (firstIndex >= 0) {
          const d = s[firstIndex];
          let xPos = x(d.data.year);
          let yPos = y((d[0] + d[1]) / 2);

          const nearbyLabels = labelPositions.filter(lp => Math.abs(lp.x - xPos) < 100);
          if (nearbyLabels.length > 0) {
            nearbyLabels.sort((a, b) => a.y - b.y);
            for (let i = 0; i < nearbyLabels.length; i++) {
              if (Math.abs(nearbyLabels[i].y - yPos) < minLabelSpacing) {
                const aboveY = nearbyLabels[i].y - minLabelSpacing;
                const belowY = nearbyLabels[i].y + minLabelSpacing;

                if (aboveY > margin.top && !nearbyLabels.some(lp => Math.abs(lp.y - aboveY) < minLabelSpacing)) {
                  yPos = aboveY;
                  break;
                } else if (belowY < height - margin.bottom && !nearbyLabels.some(lp => Math.abs(lp.y - belowY) < minLabelSpacing)) {
                  yPos = belowY;
                  break;
                }
              }
            }
          }

          labelPositions.push({x: xPos, y: yPos, genre: s.key});

          const label = svg.append('text')
            .attr('x', xPos)
            .attr('y', yPos)
            .attr('text-anchor', 'start')
            .attr('font-size', 13)
            .attr('font-weight', selectedGenre === s.key ? '800' : '700')
            .attr('fill', (selectedGenre === null || selectedGenre === s.key) ? '#333' : '#bbb')
            .attr('stroke', 'white')
            .attr('stroke-width', 3)
            .attr('paint-order', 'stroke')
            .style('cursor', 'pointer')
            .on('click', () => setSelectedGenre(prev => prev === s.key ? null : s.key))
            .text(s.key);

          label.append('animate')
            .attr('attributeName', 'opacity')
            .attr('from', 0)
            .attr('to', selectedGenre === null || selectedGenre === s.key ? 1 : 0.3)
            .attr('dur', '0.6s')
            .attr('fill', 'freeze');
        }
      });

      
      const xAxis = d3.axisBottom(x).tickFormat(d => d.toString());
      svg.append('g')
        .attr('transform', `translate(0,${height - margin.bottom})`)
        .call(xAxis as any);

      svg.append('text')
        .attr('x', width / 2)
        .attr('y', height - 5)
        .attr('text-anchor', 'middle')
        .attr('font-size', 14)
        .attr('font-weight', 'bold')
        .text('Publication Year');

      
      svg.append('text')
        .attr('transform', 'rotate(-90)')
        .attr('x', -(height / 2))
        .attr('y', 15)
        .attr('text-anchor', 'middle')
        .attr('font-size', 14)
        .attr('font-weight', 'bold')
        .text('Books Published');

      
      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 60)
        .attr('text-anchor', 'middle')
        .attr('font-size', 18)
        .attr('font-weight', 'bold')
        .text('Genre Publication Trends Over Time');

      
      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 82)
        .attr('text-anchor', 'middle')
        .attr('font-size', 13)
        .attr('font-weight', '700')
        .attr('font-style', 'italic')
        .attr('fill', '#666')
        .text('Note: Top 10 genres | Label positions indicate their first publication year in the dataset');

      
      const legend = svg.append('g').attr('transform', `translate(${width - margin.right + 20}, ${margin.top + 30})`);
      topGenres.forEach((g, i) => {
        const gy = i * 28;
        const legendRect = legend.append('rect')
          .attr('y', gy)
          .attr('width', 18)
          .attr('height', 18)
          .attr('fill', color(g))
          .style('cursor', 'pointer')
          .on('click', () => setSelectedGenre(prev => prev === g ? null : g));

        legendRect.append('animate')
          .attr('attributeName', 'opacity')
          .attr('from', 0)
          .attr('to', (selectedGenre === null || selectedGenre === g) ? 1 : 0.25)
          .attr('dur', '0.6s')
          .attr('fill', 'freeze');

        const legendText = legend.append('text')
          .attr('x', 24)
          .attr('y', gy + 14)
          .attr('font-size', 14)
          .attr('font-weight', selectedGenre === g ? '700' : '500')
          .attr('fill', (selectedGenre === null || selectedGenre === g) ? '#111' : '#bbb')
          .style('cursor', 'pointer')
          .on('click', () => setSelectedGenre(prev => prev === g ? null : g))
          .text(g);

        legendText.append('animate')
          .attr('attributeName', 'opacity')
          .attr('from', 0)
          .attr('to', selectedGenre === null || selectedGenre === g ? 1 : 0.3)
          .attr('dur', '0.6s')
          .attr('fill', 'freeze');
      });
    }, [data, selectedGenre]);

    return <div ref={containerRef} style={{width: '100%', height: '100%'}} />;
  }

  
  function renderViz3() {
    const containerRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
      if (!data.length || !containerRef.current) return;

      d3.select(containerRef.current).selectAll('*').remove();

      
      const countryCounts = new Map<string, number>();
      data.forEach(d => {
        const country = d.most_popular_country || 'Unknown';
        countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
      });
      const topCountries = Array.from(countryCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(d => d[0]);

      
      const genreCounts = new Map<string, number>();
      data.forEach(d => {
        const genre = d.genre || 'Unknown';
        genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
      });
      const topGenres = Array.from(genreCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(d => d[0]);

      
      const stackedRows = topCountries.map(country => {
        const row: Record<string, number | string> = { country };
        topGenres.forEach(genre => {
          row[genre] = 0;
        });
        return row;
      });

      const rowByCountry = new Map<string, Record<string, number | string>>(
        stackedRows.map(row => [row.country as string, row])
      );

      data.forEach(d => {
        const country = d.most_popular_country || 'Unknown';
        const genre = d.genre || 'Unknown';
        if (!topCountries.includes(country) || !topGenres.includes(genre)) return;
        const row = rowByCountry.get(country);
        if (!row) return;
        row[genre] = (row[genre] as number) + 1;
      });

      const parentEl = containerRef.current as HTMLElement;
      const rect = parentEl.getBoundingClientRect();
      const width = Math.max(300, Math.floor(rect.width));
      const height = Math.max(200, Math.floor(rect.height));
      const margin = { top: 70, right: 220, bottom: 80, left: 80 };
      const svg = d3.select(containerRef.current)
        .append('svg')
        .attr('width', width)
        .attr('height', height)
        .attr('viewBox', `0 0 ${width} ${height}`)
        .attr('preserveAspectRatio', 'xMidYMid meet')
        .attr('style', 'width: 100%; height: 100%;');

      svg.append('rect').attr('width', width).attr('height', height).attr('fill', '#fafafa');

      const x = d3.scaleBand()
        .domain(topCountries)
        .range([margin.left, width - margin.right])
        .padding(0.2);

      const stack = d3.stack<Record<string, number | string>>()
        .keys(topGenres)
        .value((d, key) => (d[key] as number) || 0);

      const series = stack(stackedRows);
      const maxTotal = d3.max(stackedRows, row => {
        return topGenres.reduce((sum, g) => sum + ((row[g] as number) || 0), 0);
      }) || 0;

      const y = d3.scaleLinear()
        .domain([0, maxTotal])
        .range([height - margin.bottom, margin.top]);

      const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B88B', '#B19CD9'];
      const genreColors = d3.scaleOrdinal<string>().domain(topGenres).range(colors);

      
      const t = d3.transition().duration(800).ease(d3.easeCubicOut);
      const bandGroups = svg.append('g')
        .selectAll('g')
        .data(series)
        .join('g')
        .attr('fill', d => genreColors(d.key) as string)
        .style('cursor', 'pointer')
        .on('click', (_, d) => setSelectedGenre(prev => prev === d.key ? null : d.key));

      
      if (selectedGenre) {
        bandGroups
          .attr('opacity', 0)
          .attr('pointer-events', 'none');
      } else {
        bandGroups
          .attr('opacity', d => (selectedGenre === null || selectedGenre === d.key) ? 0.95 : 0.15)
          .attr('pointer-events', null);
      }
      const rects = bandGroups.selectAll('rect')
        .data(d => d.map(v => ({
          key: d.key,
          country: (v.data as any).country as string,
          value: (v.data as any)[d.key] as number,
          y0: v[0],
          y1: v[1]
        })))
        .join('rect')
        .attr('x', d => x(d.country) || 0)
        
        .attr('y', d => y(d.y0))
        .attr('width', x.bandwidth())
        .attr('height', 0)
        .on('mousemove', (event, d) => {
          showTooltip(event, `${d.country} | ${d.key}: ${d.value} books`);
        })
        .on('mouseout', () => {
          hideTooltip();
        })
        .on('mouseover', function(event) {
          d3.select(this)
            .transition(t)
            .attr('opacity', 1)
            .attr('stroke', '#222')
            .attr('stroke-width', 1.5)
            .attr('transform', 'translate(0,-4)');
        })
        .on('mouseout', function() {
          d3.select(this)
            .transition(t)
            .attr('opacity', 1)
            .attr('stroke-width', 0)
            .attr('transform', 'translate(0,0)');
        });

      
      rects.transition(t)
        .attr('y', d => y(d.y1))
        .attr('height', d => Math.max(0, y(d.y0) - y(d.y1)))
        .attr('opacity', d => (selectedGenre === null || selectedGenre === d.key) ? 0.95 : 0.15);

      
      svg.append('g')
        .attr('transform', `translate(0, ${height - margin.bottom})`)
        .call(d3.axisBottom(x))
        .selectAll('text')
        .attr('transform', 'rotate(-25)')
        .attr('text-anchor', 'end');

      svg.append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(y).ticks(6));

      
      if (selectedGenre) {
        const genre = selectedGenre;
        const counts = topCountries.map(country => {
          const row = rowByCountry.get(country);
          return { country, count: row ? ((row[genre] as number) || 0) : 0 };
        });

        const fb = svg.append('g').attr('class', 'filtered-bars');
        const barW = x.bandwidth();

        
        fb.selectAll('rect')
          .data(counts)
          .join('rect')
          .attr('x', d => x(d.country) || 0)
          .attr('y', height - margin.bottom)
          .attr('width', barW)
          .attr('height', 0)
          .attr('fill', (d3.color(genreColors(genre) as string)?.darker(0.6) as any) || '#333')
          .attr('opacity', 0.95)
          .attr('stroke', '#222')
          .attr('stroke-width', 1)
          .style('cursor', 'pointer')
          .on('mousemove', (event, d) => showTooltip(event, `${d.country} | ${genre}: ${d.count} books`))
          .on('mouseout', () => hideTooltip())
          .transition(t)
          .attr('y', d => y(d.count))
          .attr('height', d => Math.max(0, (height - margin.bottom) - y(d.count)));
      }

      
      const legend = svg.append('g')
        .attr('transform', `translate(${width - margin.right + 20}, ${margin.top})`);

      topGenres.forEach((genre, i) => {
        const row = legend.append('g')
          .attr('transform', `translate(0, ${i * 28})`)
          .style('cursor', 'pointer')
          .on('click', () => setSelectedGenre(prev => prev === genre ? null : genre));

        row.append('rect')
          .attr('width', 18)
          .attr('height', 18)
          .attr('rx', 2)
          .attr('fill', genreColors(genre) as string)
          .attr('opacity', selectedGenre === null || selectedGenre === genre ? 1 : 0.3);

        row.append('text')
          .attr('x', 24)
          .attr('y', 14)
          .attr('font-size', 14)
          .attr('font-weight', selectedGenre === genre ? '700' : '500')
          .attr('fill', selectedGenre === null || selectedGenre === genre ? '#222' : '#888')
          .text(genre);
      });

      
      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 24)
        .attr('text-anchor', 'middle')
        .attr('font-size', 18)
        .attr('font-weight', 'bold')
        .text('Popular Genres by Country (Stacked)');

      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 46)
        .attr('text-anchor', 'middle')
        .attr('font-size', 13)
        .attr('font-weight', '700')
        .attr('font-style', 'italic')
        .attr('fill', '#666')
        .text('Top 10 genres | Top 8 countries');
    }, [data, selectedGenre]);

    return <div ref={containerRef} style={{width: '100%', height: '100%'}} />;
  }

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      margin: 0,
      padding: 0,
      fontFamily: 'Arial, sans-serif',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: '#f5f5f5',
      overflow: 'hidden'
    }}>
      {}
      <div style={{
        padding: '12px 16px',
        backgroundColor: '#fff',
        borderBottom: '1px solid #ddd',
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
      }}>
        <h2 style={{margin: '0', fontSize: '20px', fontWeight: '600', color: '#333'}}>Homework 3: Visualization Dashboard Pt 2 (Interactivity)</h2>
        <p style={{margin: '6px 0 0 0', fontSize: '16px', fontWeight: '500', color: '#555'}}>Dataset: Book Popularity for Exchanging</p>
        <p style={{margin: '8px 0 0 0', fontSize: '14px', fontWeight: '600', color: '#444'}}>
          This dashboard explores popular book genres by distribution, publication trends over time, and geographic preferences —
          including age-category readership and movie adaptation insights. Click any genre to filter across all views; hover for
          tooltips and animated transitions that reveal details.
        </p>
      </div>

      {}
      <div style={{
        flex: 1,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gridTemplateRows: '1fr 1fr',
        gap: '8px',
        padding: '8px',
        overflow: 'hidden',
        minHeight: 0
      }}>
        {}
        <div style={{
          gridColumn: '2 / 3',
          gridRow: '2 / 3',
          backgroundColor: '#fff',
          border: '1px solid #ddd',
          borderRadius: '4px',
          padding: '12px',
          overflow: 'auto',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0
        }}>
          
          <div style={{flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0}}>{renderViz3()}</div>
        </div>

        {}
        <div style={{
          gridColumn: '1 / 2',
          gridRow: '1 / 3',
          backgroundColor: '#fff',
          border: '1px solid #ddd',
          borderRadius: '4px',
          padding: '12px',
          overflow: 'auto',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0
        }}>
          
          <div style={{flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0}}>{renderViz1()}</div>
        </div>

        {}
        <div style={{
          gridColumn: '2 / 3',
          gridRow: '1 / 2',
          backgroundColor: '#fff',
          border: '1px solid #ddd',
          borderRadius: '4px',
          padding: '12px',
          overflow: 'auto',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0
        }}>
          
          <div style={{flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0}}>{renderViz2()}</div>
        </div>
      </div>

      {}
      <div ref={tooltipRef} style={{
        position: 'fixed',
        left: 0,
        top: 0,
        backgroundColor: '#333',
        color: '#fff',
        padding: '8px 12px',
        borderRadius: '4px',
        fontSize: '12px',
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        zIndex: 1000,
        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
        opacity: 0
      }} />
    </div>
  );
}
