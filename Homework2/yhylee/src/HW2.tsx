import React, { useEffect, useState } from 'react';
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

export default function HW2() {
  const [data, setData] = useState<BookRow[]>([]);

  useEffect(() => {
    const path = '/data/top_1000_most_swapped_books.csv';
    d3.csv(path).then(rows => {
      const parsed = rows.map(r => r as unknown as BookRow);
      setData(parsed);
    }).catch(err => console.error('CSV load error', err));
  }, []);

  // Viz1: Genre distribution - donut chart
  function renderViz1() {
    if (!data.length) return null;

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

    if (genreData.length === 0) return null;

    const width = 650, height = 500;
    const radius = Math.min(width / 2, height) / 2 - 30;
    const innerRadius = radius * 0.6;

    const svg = d3.create('svg')
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('preserveAspectRatio', 'xMidYMid meet')
      .attr('style', 'width: 100%; height: 100%;');

    const g = svg.append('g')
      .attr('transform', `translate(${width / 2 - 80}, ${height / 2})`);

    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B88B', '#B19CD9'];
    const color = d3.scaleOrdinal<string>()
      .domain(topGenres)
      .range(colors);

    const pie = d3.pie<typeof genreData[0]>()
      .value(d => d.count)
      .sort(null);

    const arc = d3.arc<any>()
      .innerRadius(innerRadius)
      .outerRadius(radius);

    const arcs = g.selectAll('arc')
      .data(pie(genreData))
      .join('g')
      .attr('class', 'arc');

    arcs.append('path')
      .attr('d', arc)
      .attr('fill', d => color(d.data.genre) as string)
      .attr('stroke', '#fff')
      .attr('stroke-width', 2);

    // Add percentage labels on each arc
    const total = genreData.reduce((sum, d) => sum + d.count, 0);
    arcs.append('text')
      .attr('transform', d => `translate(${arc.centroid(d)})`)
      .attr('text-anchor', 'middle')
      .attr('font-size', 13)
      .attr('font-weight', '700')
      .attr('fill', '#333')
      .attr('stroke', 'white')
      .attr('stroke-width', 3)
      .attr('paint-order', 'stroke')
      .text(d => {
        const percentage = (d.data.count / total * 100).toFixed(1);
        return `${percentage}%`;
      });

    // Center text
    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', -5)
      .attr('font-size', 18)
      .attr('font-weight', 'bold')
      .attr('fill', '#333')
      .text('Top 10');

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', 15)
      .attr('font-size', 18)
      .attr('font-weight', 'bold')
      .attr('fill', '#333')
      .text('Genres');

    // Legend
    const legend = svg.append('g')
      .attr('transform', `translate(${width - 230}, 120)`);

    // Note about ranking
    svg.append('text')
      .attr('x', width / 2 - 80)
      .attr('y', 290)
      .attr('text-anchor', 'middle')
      .attr('font-size', 13)
      .attr('font-weight', '700')
      .attr('font-style', 'italic')
      .attr('fill', '#666')
      .text('by Book Count');

    genreData.forEach((d, i) => {
      const percentage = (d.count / total * 100).toFixed(1);
      const legendRow = legend.append('g')
        .attr('transform', `translate(0, ${i * 22})`);

      legendRow.append('rect')
        .attr('width', 12)
        .attr('height', 12)
        .attr('fill', color(d.genre) as string);

      legendRow.append('text')
        .attr('x', 18)
        .attr('y', 11)
        .attr('font-size', 12)
        .attr('font-weight', '500')
        .text(`${i + 1}. ${d.genre} (${percentage}%)`);
    });

    return <div dangerouslySetInnerHTML={{__html: svg.node()!.outerHTML}} />;
  }

  // Viz2: Genre publication year trends
  function renderViz2() {
    if (!data.length) return null;

    // Get top 10 genres (same as viz1)
    const genreCounts = new Map<string, number>();
    data.forEach(d => {
      const genre = d.genre || 'Unknown';
      genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
    });
    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(d => d[0]);

    // Aggregate by year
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
    if (years.length === 0) return null;

    // Build stack data
    const stackData: any[] = years.map(year => {
      const row: any = { year };
      topGenres.forEach(g => {
        row[g] = yearGenreCounts.get(year)?.get(g) || 0;
      });
      return row;
    });

    const width = 1200, height = 500, margin = { top: 40, right: 200, bottom: 60, left: 60 };
    const svg = d3.create('svg')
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

    const area = d3.area<any>()
      .x(d => x(d.data.year))
      .y0(d => y(d[0]))
      .y1(d => y(d[1]))
      .curve(d3.curveBasis);

    svg.append('g')
      .selectAll('path')
      .data(series)
      .join('path')
      .attr('fill', d => color(d.key))
      .attr('d', area)
      .attr('opacity', 0.8);

    // Genre labels - place at first appearance with collision avoidance
    const labelPositions: {x: number, y: number, genre: string}[] = [];
    const minLabelSpacing = 25; // Minimum vertical spacing between labels
    
    series.forEach(s => {
      // Find first year where this genre appears (count > 0)
      const firstIndex = s.findIndex(d => (d[1] - d[0]) > 0);
      if (firstIndex >= 0) {
        const d = s[firstIndex];
        let xPos = x(d.data.year);
        let yPos = y((d[0] + d[1]) / 2);
        
        // Check for collisions with existing labels at similar x positions
        const nearbyLabels = labelPositions.filter(lp => Math.abs(lp.x - xPos) < 100);
        if (nearbyLabels.length > 0) {
          // Adjust y position to avoid overlap
          nearbyLabels.sort((a, b) => a.y - b.y);
          let adjusted = false;
          for (let i = 0; i < nearbyLabels.length; i++) {
            if (Math.abs(nearbyLabels[i].y - yPos) < minLabelSpacing) {
              // Try to place above or below
              const aboveY = nearbyLabels[i].y - minLabelSpacing;
              const belowY = nearbyLabels[i].y + minLabelSpacing;
              
              // Check which position is better (within chart bounds)
              if (aboveY > margin.top && !nearbyLabels.some(lp => Math.abs(lp.y - aboveY) < minLabelSpacing)) {
                yPos = aboveY;
                adjusted = true;
                break;
              } else if (belowY < height - margin.bottom && !nearbyLabels.some(lp => Math.abs(lp.y - belowY) < minLabelSpacing)) {
                yPos = belowY;
                adjusted = true;
                break;
              }
            }
          }
        }
        
        labelPositions.push({x: xPos, y: yPos, genre: s.key});
        
        svg.append('text')
          .attr('x', xPos)
          .attr('y', yPos)
          .attr('text-anchor', 'start')
          .attr('font-size', 13)
          .attr('font-weight', '700')
          .attr('fill', '#333')
          .attr('stroke', 'white')
          .attr('stroke-width', 3)
          .attr('paint-order', 'stroke')
          .text(s.key);
      }
    });

    // X axis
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

    // Y label
    svg.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -(height / 2))
      .attr('y', 15)
      .attr('text-anchor', 'middle')
      .attr('font-size', 14)
      .attr('font-weight', 'bold')
      .text('Books Published');

    // Title
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', 60)
      .attr('text-anchor', 'middle')
      .attr('font-size', 18)
      .attr('font-weight', 'bold')
      .text('Genre Publication Trends Over Time');

    // Note about label positions and data selection
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', 82)
      .attr('text-anchor', 'middle')
      .attr('font-size', 13)
      .attr('font-weight', '700')
      .attr('font-style', 'italic')
      .attr('fill', '#666')
      .text('Note: Top 10 genres | Label positions indicate their first publication year in the dataset');

    // Legend
    const legend = svg.append('g').attr('transform', `translate(${width - margin.right + 20}, ${margin.top + 30})`);
    topGenres.forEach((g, i) => {
      const gy = i * 28;
      legend.append('rect').attr('y', gy).attr('width', 18).attr('height', 18).attr('fill', color(g)).attr('opacity', 0.8);
      legend.append('text').attr('x', 24).attr('y', gy + 14).attr('font-size', 14).attr('font-weight', '500').text(g);
    });

    return <div dangerouslySetInnerHTML={{ __html: svg.node()!.outerHTML }} />;
  }

  // Viz3: Country-Genre Sankey
  function renderViz3() {
    if (!data.length) return null;

    // Get top 8 countries
    const countryCounts = new Map<string, number>();
    data.forEach(d => {
      const country = d.most_popular_country || 'Unknown';
      countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
    });
    const topCountries = Array.from(countryCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(d => d[0]);

    // Get top 10 genres
    const genreCounts = new Map<string, number>();
    data.forEach(d => {
      const genre = d.genre || 'Unknown';
      genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
    });
    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(d => d[0]);

    // Build country-genre connections
    const connections = new Map<string, number>();
    data.forEach(d => {
      const country = d.most_popular_country || 'Unknown';
      const genre = d.genre || 'Unknown';
      if (topCountries.includes(country) && topGenres.includes(genre)) {
        const key = `${country}→${genre}`;
        connections.set(key, (connections.get(key) || 0) + 1);
      }
    });

    const width = 800, height = 700, margin = { top: 80, right: 200, bottom: 40, left: 150 };
    const svg = d3.create('svg')
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('preserveAspectRatio', 'xMidYMid meet')
      .attr('style', 'width: 100%; height: 100%;');

    // Position nodes
    const countryX = margin.left;
    const genreX = width - margin.right;
    const countryScale = d3.scaleBand().domain(topCountries).range([margin.top, height - margin.bottom]).padding(0.2);
    const genreScale = d3.scaleBand().domain(topGenres).range([margin.top, height - margin.bottom]).padding(0.2);

    // Color scales
    const countryColors = d3.scaleOrdinal(d3.schemeCategory10).domain(topCountries);
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B88B', '#B19CD9'];
    const genreColors = d3.scaleOrdinal<string>().domain(topGenres).range(colors);

    // Draw links
    const maxConnection = d3.max(Array.from(connections.values())) || 1;
    connections.forEach((count, key) => {
      const [country, genre] = key.split('→');
      const y1 = (countryScale(country) || 0) + countryScale.bandwidth() / 2;
      const y2 = (genreScale(genre) || 0) + genreScale.bandwidth() / 2;
      const thickness = (count / maxConnection) * 30 + 2;

      // Curved path
      const path = d3.path();
      path.moveTo(countryX + 80, y1);
      const midX = (countryX + 80 + genreX - 80) / 2;
      path.bezierCurveTo(midX, y1, midX, y2, genreX - 80, y2);

      svg.append('path')
        .attr('d', path.toString())
        .attr('fill', 'none')
        .attr('stroke', countryColors(country) as string)
        .attr('stroke-width', thickness)
        .attr('opacity', 0.3);
    });

    // Draw country nodes
    topCountries.forEach(country => {
      const y = (countryScale(country) || 0);
      const h = countryScale.bandwidth();

      svg.append('rect')
        .attr('x', countryX)
        .attr('y', y)
        .attr('width', 70)
        .attr('height', h)
        .attr('fill', countryColors(country) as string)
        .attr('rx', 4);

      svg.append('text')
        .attr('x', countryX + 35)
        .attr('y', y + h / 2)
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .attr('font-family', 'Segoe UI, Roboto, Arial, sans-serif')
        .attr('font-size', 13)
        .attr('font-weight', '700')
        .attr('fill', '#333')
        .attr('stroke', 'white')
        .attr('stroke-width', 3)
        .attr('paint-order', 'stroke')
        .text(country);
    });

    // Draw genre nodes
    topGenres.forEach(genre => {
      const y = (genreScale(genre) || 0);
      const h = genreScale.bandwidth();

      svg.append('rect')
        .attr('x', genreX - 120)
        .attr('y', y)
        .attr('width', 120)
        .attr('height', h)
        .attr('fill', genreColors(genre) as string)
        .attr('rx', 4);

      svg.append('text')
        .attr('x', genreX - 60)
        .attr('y', y + h / 2)
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .attr('font-family', 'Segoe UI, Roboto, Arial, sans-serif')
        .attr('font-size', 12)
        .attr('font-weight', '700')
        .attr('fill', '#333')
        .attr('stroke', 'white')
        .attr('stroke-width', 3)
        .attr('paint-order', 'stroke')
        .text(genre);
    });

    // Labels
    svg.append('text')
      .attr('x', countryX + 35)
      .attr('y', margin.top - 20)
      .attr('text-anchor', 'middle')
      .attr('font-size', 14)
      .attr('font-weight', 'bold')
      .text('Country');

    svg.append('text')
      .attr('x', genreX - 60)
      .attr('y', margin.top - 20)
      .attr('text-anchor', 'middle')
      .attr('font-size', 14)
      .attr('font-weight', 'bold')
      .text('Genre');

    // Title
    svg.append('text')
      .attr('x', width / 2 - 30)
      .attr('y', 20)
      .attr('text-anchor', 'middle')
      .attr('font-size', 18)
      .attr('font-weight', 'bold')
      .text('Popular Genres by Country');

    // Note about data selection
    svg.append('text')
      .attr('x', width / 2 - 30)
      .attr('y', 42)
      .attr('text-anchor', 'middle')
      .attr('font-size', 13)
      .attr('font-weight', '700')
      .attr('font-style', 'italic')
      .attr('fill', '#666')
      .text('Top 10 genres | Top 8 countries');

    return <div dangerouslySetInnerHTML={{ __html: svg.node()!.outerHTML }} />;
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
      {/* Header */}
      <div style={{
        padding: '12px 16px',
        backgroundColor: '#fff',
        borderBottom: '1px solid #ddd',
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
      }}>
        <h2 style={{margin: '0', fontSize: '20px', fontWeight: '600', color: '#333'}}>Homework 2: Visualization Dashboard: Layout Design + Visual Encoding</h2>
        <p style={{margin: '6px 0 0 0', fontSize: '16px', fontWeight: '500', color: '#555'}}>Dataset: Book Popularity for Exchanging</p>
        <p style={{margin: '8px 0 0 0', fontSize: '14px', fontWeight: '600', color: '#444'}}>This dashboard intends to explore popular genres in terms of genre distribution, publication trends over time, and geographic preferences.</p>
      </div>

      {/* Dashboard Grid */}
      <div style={{
        flex: 1,
        display: 'grid',
        gridTemplateColumns: '3fr 2fr',
        gridTemplateRows: '4fr 6fr',
        gap: '8px',
        padding: '8px',
        overflow: 'hidden',
        minHeight: 0
      }}>
        {/* Viz1: Donut Chart */}
        <div style={{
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
          <h3 style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '600', color: '#333', flexShrink: 0}}>Visualization 1: Popular Book Genre Distribution</h3>
          <div style={{flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0}}>{renderViz1()}</div>
        </div>

        {/* Viz3: Sankey */}
        <div style={{
          gridColumn: '2 / 3',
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
          <h3 style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '600', color: '#333', flexShrink: 0}}>Visualization 3: Country-Genre Flow</h3>
          <div style={{flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0}}>{renderViz3()}</div>
        </div>

        {/* Viz2: Streamgraph */}
        <div style={{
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
          <h3 style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '600', color: '#333', flexShrink: 0}}>Visualization 2: Genre Publication Trends</h3>
          <div style={{flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0}}>{renderViz2()}</div>
        </div>
      </div>
    </div>
  );
}
