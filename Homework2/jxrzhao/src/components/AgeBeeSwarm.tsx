import React, { useEffect, useState, useRef } from 'react';
import * as d3 from 'd3';
import { isEmpty } from 'lodash';
import { useResizeObserver, useDebounceCallback } from 'usehooks-ts';
import {Athlete, ComponentSize, Margin } from '../types';



const gameDate = new Date("2024-07-26"); // Assume all games happen on 07/26

function ageDuringGame(birth: Date) : number {
    let years = gameDate.getFullYear() - birth.getFullYear();
    const hasPastBirthday = gameDate.getMonth() > birth.getMonth() || 
        (gameDate.getMonth() === birth.getMonth() && gameDate.getDate() >= birth.getDate())
    return hasPastBirthday ? years + 1 : years;
}

export default function AgeBeeSwarm() {
  const [data, setData] = useState<Athlete[]>([]);
  const [topSports, setTopSports] = useState<string[]>([]);
  const barRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const margin: Margin = { top: 40, right: 20, bottom: 50, left: 120 };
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
             
             processed.push({
                 id: d.code,
                 name: d.name,
                 country: d.country,
                 sport: sport,
                 gender: d.gender,
                 age: age
             });

             sportCounts.set(sport, (sportCounts.get(sport) || 0) + 1);
        });

        const sortedSports = Array.from(sportCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(d => d[0]); // Top 10. entries: [name, numb]


        const filteredData = processed.filter(d => sortedSports.includes(d.sport));
        
        setData(filteredData);
        setTopSports(sortedSports);

      } catch (error) {
        console.error("Error loading CSV", error);
      }
    } 
    dataFromCSV();
  }, [])

  useEffect(() => {
    if (isEmpty(data) || size.width === 0 || size.height === 0) return;
    d3.select('#bee-svg').selectAll('*').remove();
    initChart();
  }, [data, size])

  function initChart() {
    const chartContainer = d3.select('#bee-svg');
    const { width, height } = size;

    const yScale = d3.scalePoint()
        .domain(topSports)
        .range([margin.top, height - margin.bottom])
        .padding(0.5);

    const xScale = d3.scaleLinear()
        .domain(d3.extent(data, d => d.age) as [number, number])
        .range([margin.left, width - margin.right])
        .nice();

    const xAxis = d3.axisBottom(xScale);
    const yAxis = d3.axisLeft(yScale);

    chartContainer.append('g')
        .attr('transform', `translate(0, ${height - margin.bottom})`)
        .call(xAxis)
        .append('text')
        .attr('x', width / 2)
        .attr('y', 40)
        .text('Age')
        .attr('class', 'axis-label');

    chartContainer.append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(yAxis)
        .style('font-size', '12px');

    chartContainer.append('g')
        .selectAll('line')
        .data(topSports)
        .join('line')
        .attr('x1', margin.left)
        .attr('x2', width - margin.right)
        .attr('y1', d => yScale(d)!)
        .attr('y2', d => yScale(d)!)
        .attr('stroke', '#e0e0e0')
        .attr('stroke-width', 1);

    const simulationNodes = data.map(d => ({...d})); 

    const simulation = d3.forceSimulation(simulationNodes)
        .force("x", d3.forceX((d: Athlete) => xScale(d.age)).strength(1))
        .force("y", d3.forceY((d: Athlete) => yScale(d.sport!)!).strength(0.8)) 
        .force("collide", d3.forceCollide(3))
        .stop();

    for (let i = 0; i < 120; ++i) simulation.tick();

    chartContainer.append('g')
        .selectAll('circle')
        .data(simulationNodes)
        .join('circle')
        .attr('cx', d => d.x!)
        .attr('cy', d => d.y!)
        .attr('r', 2.5)
        .attr('fill', d => d.gender === 'Female' ? '#d62728' : '#1f77b4')
        .attr('opacity', 0.6);

    chartContainer.append('text')
        .attr('x', width / 2)
        .attr('y', margin.top / 2)
        .attr('text-anchor', 'middle')
        .style('font-weight', 'bold')
        .text('Age Distribution by Sport (Top 10)');

    const legend = chartContainer.append('g')
        .attr('transform', `translate(${width - margin.right - 80}, ${margin.top})`);
    
    legend.append('circle').attr('r', 4).attr('fill', '#d62728').attr('cy', 0);
    legend.append('text').text('Female').attr('x', 10).attr('y', 4).style('font-size', '10px');
    
    legend.append('circle').attr('r', 4).attr('fill', '#1f77b4').attr('cy', 15);
    legend.append('text').text('Male').attr('x', 10).attr('y', 19).style('font-size', '10px');
  }

  return (
    <>
      <div ref={barRef} className='chart-container' style={{width: '100%', height: '100%'}}>
        <svg id='bee-svg' width='100%' height='100%'></svg>
      </div>
    </>
  )
}
