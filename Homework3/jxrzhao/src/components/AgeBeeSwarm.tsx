import React, { useEffect, useState, useRef } from 'react';
import * as d3 from 'd3';
import { isEmpty } from 'lodash';
import { useResizeObserver, useDebounceCallback } from 'usehooks-ts';
import { Pagination, Stack } from '@mui/material';
import { Athlete, ComponentSize, Margin } from '../types';

const gameDate = new Date("2024-07-26"); // Assume all games happen on 07/26

function ageDuringGame(birth: Date) : number {
    let years = gameDate.getFullYear() - birth.getFullYear();
    const hasPastBirthday = gameDate.getMonth() > birth.getMonth() || 
        (gameDate.getMonth() === birth.getMonth() && gameDate.getDate() >= birth.getDate())
    return hasPastBirthday ? years + 1 : years;
}

interface Props {
  selectedCountry: string | null;
}

export default function AgeBeeSwarm({ selectedCountry }: Props) {
  const [data, setData] = useState<Athlete[]>([]);
  const [allSports, setAllSports] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const itemsPerPage = 6;
  
  const barRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const margin: Margin = { top: 40, right: 20, bottom: 50, left: 150 };
  const onResize = useDebounceCallback((size: ComponentSize) => setSize(size), 200)

  useResizeObserver({ ref: barRef as React.RefObject<HTMLDivElement>, onResize });
  
  useEffect(() => {
    const dataFromCSV = async () => {
      try {
        const rawData = await d3.csv('../../data/athletes.csv');
        
        const processed: Athlete[] = [];
        const sportCounts = new Map<string, number>();

        rawData.forEach(d => {
             if (!d.disciplines || !d.birth_date) return;
            
             let sport = d.disciplines.replace(/[\[\]']/g, ""); // Clean sport name
             if (sport.includes(',')) sport = sport.split(',')[0].trim();

             const birth = new Date(d.birth_date);
             if (isNaN(birth.getTime())) return;

             let age = ageDuringGame(birth);
             
             // Count sports
             sportCounts.set(sport, (sportCounts.get(sport) || 0) + 1);

             processed.push({
                 id: d.code,
                 name: d.name,
                 country: d.country,
                 sport: sport,
                 gender: d.gender,
                 age: age
             });
        });

        const sortedSports = Array.from(sportCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .map(d => d[0]);

        setAllSports(sortedSports);
        // Don't set data here, we'll use raw data and re-sort in useEffect
        
        setData(processed);
      } catch (error) {
        console.error("Error loading CSV", error);
      }
    } 
    dataFromCSV();
  }, [])

  useEffect(() => {
    if (isEmpty(data)) return;

    const sportCounts = new Map<string, number>();
    
    // Initialize all sports with 0
    const uniqueSports = Array.from(new Set(data.map(d => d.sport)));
    uniqueSports.forEach(s => sportCounts.set(s, 0));

    data.forEach(d => {
        if (!selectedCountry || d.country === selectedCountry) {
            sportCounts.set(d.sport, (sportCounts.get(d.sport) || 0) + 1);
        }
    });

    // Sort sports by count descending and filter out sports with 0 count
    const sortedSports = Array.from(sportCounts.entries())
        .filter(([_, count]) => count > 0)
        .sort((a, b) => b[1] - a[1])
        .map(d => d[0]);

    setAllSports(sortedSports);
    setPage(1); // Reset to first page when sorting changes

  }, [data, selectedCountry]);

  useEffect(() => {
    if (isEmpty(data) || size.width === 0) return; 
    d3.select('#bee-svg').selectAll('*').remove();
    initChart();
  }, [data, allSports, size.width, page, selectedCountry])

  function initChart() {
    const startIndex = (page - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const visibleSports = allSports.slice(startIndex, endIndex);
    

    const visibleData = data.filter(d => visibleSports.includes(d.sport));

    const rowHeight = 60;
    const totalHeight = Math.max(size.height, visibleSports.length * rowHeight + margin.top + margin.bottom);
    
    const chartContainer = d3.select('#bee-svg')
        .attr('height', totalHeight);

    const { width } = size; 

    const yScale = d3.scalePoint()
        .domain(visibleSports)
        .range([margin.top, totalHeight - margin.bottom])
        .padding(0.5);

    const xScale = d3.scaleLinear()
        .domain(d3.extent(data, d => d.age) as [number, number]) // Keep global x-domain for consistency
        .range([margin.left, width - margin.right])
        .nice();

    const xAxis = d3.axisBottom(xScale);
    const yAxis = d3.axisLeft(yScale);

    // X Axis
    chartContainer.append('g')
        .attr('transform', `translate(0, ${totalHeight - margin.bottom})`)
        .call(xAxis)
        .append('text')
        .attr('x', width / 2)
        .attr('y', 40)
        .attr('fill', 'black')
        .text('Age')
        .attr('class', 'axis-label');

    // Y Axis
    chartContainer.append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(yAxis)
        .style('font-size', '12px');

    // Grid lines
    chartContainer.append('g')
        .selectAll('line')
        .data(visibleSports)
        .join('line')
        .attr('x1', margin.left)
        .attr('x2', width - margin.right)
        .attr('y1', d => yScale(d)!)
        .attr('y2', d => yScale(d)!)
        .attr('stroke', '#e0e0e0')
        .attr('stroke-width', 1);

    const simulationNodes = visibleData.map(d => ({...d, x: xScale(d.age), y: yScale(d.sport!)! }));

    const simulation = d3.forceSimulation(simulationNodes)
        .force("x", d3.forceX((d: any) => xScale(d.age)).strength(1))
        .force("y", d3.forceY((d: any) => yScale(d.sport!)!).strength(1)) 
        .force("collide", d3.forceCollide(3))
        .stop();

    for (let i = 0; i < 60; ++i) simulation.tick(); 

    chartContainer.append('g')
        .selectAll('circle')
        .data(simulationNodes)
        .join('circle')
        .attr('cx', (d: any) => d.x!)
        .attr('cy', (d: any) => d.y!)
        .attr('r', 2.5)
        .attr('fill', (d: any) => d.gender === 'Female' ? '#d62728' : '#1f77b4')
        .attr('opacity', (d: any) => selectedCountry ? (d.country === selectedCountry ? 1 : 0.1) : 0.6);

    chartContainer.append('text')
        .attr('x', width / 2)
        .attr('y', margin.top / 2)
        .attr('text-anchor', 'middle')
        .style('font-weight', 'bold')
        .text(`Age Distribution by Sport Ranked by Participation in ${selectedCountry || 'All Countries'}`);

    // Legend
    const legend = chartContainer.append('g')
        .attr('transform', `translate(${width - margin.right - 80}, ${margin.top})`);
    
    legend.append('circle').attr('r', 4).attr('fill', '#d62728').attr('cy', 0);
    legend.append('text').text('Female').attr('x', 10).attr('y', 4).style('font-size', '10px').attr('fill', 'black');
    
    legend.append('circle').attr('r', 4).attr('fill', '#1f77b4').attr('cy', 15);
    legend.append('text').text('Male').attr('x', 10).attr('y', 19).style('font-size', '10px').attr('fill', 'black');
  }

  const handlePageChange = (event: React.ChangeEvent<unknown>, value: number) => {
    setPage(value);
  };

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div ref={barRef} className='chart-container' style={{flex: 1, overflow: 'hidden'}}>
        <svg id='bee-svg' width='100%'></svg>
      </div>
      <Stack spacing={2} alignItems="center" sx={{ p: 1 }}>
        <Pagination 
            count={Math.ceil(allSports.length / itemsPerPage)} 
            page={page} 
            onChange={handlePageChange} 
            color="primary" 
            size="small"
        />
      </Stack>
    </div>
  )
}
