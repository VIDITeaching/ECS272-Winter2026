import React, { useEffect, useState, useRef } from 'react';
import * as d3 from 'd3';
import dataFromJson from '../../data/demo.json';
import { isEmpty } from 'lodash';
import { useResizeObserver, useDebounceCallback } from 'usehooks-ts';

import { Bar, ComponentSize, Margin } from '../types';
// A "extends" B means A inherits the properties and methods from B.
interface CategoricalBar extends Bar {
    category: string
}

interface Person {
  age: number;
}

const gameDate = new Date("2024-07-26");

function ageDuringGame(birth: Date) : number {
    let years = gameDate.getFullYear() - birth.getFullYear();

    const hasPastBirthday = gameDate.getMonth() > birth.getMonth() || 
        (gameDate.getMonth() === birth.getMonth() && gameDate.getDate() >= birth.getDate())
    return hasPastBirthday ? years + 1 : years;
}

export default function AgeBarChart() {
  const [data, setData] = useState<Person[]>([]);
  const [bars, setBars] = useState<CategoricalBar[]>([]);
  const barRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const margin: Margin = { top: 40, right: 20, bottom: 80, left: 60 };
  const onResize = useDebounceCallback((size: ComponentSize) => setSize(size), 200)

  useResizeObserver({ ref: barRef as React.RefObject<HTMLDivElement>, onResize });
  
  useEffect(() => {
    // For reading json file
    /*if (isEmpty(dataFromJson)) return;
    setBars(dataFromJson.data);*/
    
    // For reading csv file
    const dataFromCSV = async () => {
      try {
        const csvData = await d3.csv('../../data/athletes.csv', d => {
            return {
                age: ageDuringGame(new Date(d.birth_date))
            }
        }
        );
        setData(csvData);
        const age = csvData.map(d => d.age);
        const binGenerator = d3.bin()
            .domain(d3.extent(age) as [number, number])
            .thresholds(20);

        const bins = binGenerator(age);

        const aggregatedData: CategoricalBar[] = bins.map(bin => ({
            category : `${bin.x0}-${bin.x1}`,
            value : bin.length
        }))
        setBars(aggregatedData);
      } catch (error) {
        console.error('Error loading CSV:', error);
      }
    } 
    dataFromCSV();
  }, [])

  useEffect(() => {
    if (isEmpty(bars)) return;
    if (size.width === 0 || size.height === 0) return;
    d3.select('#bar-svg').selectAll('*').remove();
    initChart();
  }, [bars, size, data])

  function initChart() {
    let chartContainer = d3.select('#bar-svg')

    let yExtents = d3.extent(bars.map((d: CategoricalBar) => d.value as number)) as [number, number]
    let xCategories: string[] = [ ...new Set(bars.map((d: CategoricalBar) => d.category as string))]
    let xScale = d3.scaleBand()
      .rangeRound([margin.left, size.width - margin.right])
      .domain(xCategories)
      .padding(0.1) 

    let yScale = d3.scaleLinear()
      .range([size.height - margin.bottom, margin.top]) 
      .domain([0, yExtents[1]])

    const xAxis = chartContainer.append('g')
      .attr('transform', `translate(0, ${size.height - margin.bottom})`)
      .call(d3.axisBottom(xScale))

    const yAxis = chartContainer.append('g')
      .attr('transform', `translate(${margin.left}, 0)`)
      .call(d3.axisLeft(yScale))

    const yLabel = chartContainer.append('g')
      .attr('transform', `translate(${margin.left / 2}, ${size.height / 2}) rotate(-90)`)
      .append('text')
      .text('Number of Athletes')
      .style('text-anchor', 'middle')
      .attr('class', 'axis-label')
      

    const xLabel = chartContainer.append('g')
      .attr('transform', `translate(${(size.width - margin.left) / 2}, ${size.height - margin.top})`)
      .append('text')
      .text('Ages')
      .attr('class', 'axis-label')
    
    const chartBars = chartContainer.append('g')
      .selectAll('rect')
      .data<CategoricalBar>(bars)
      .join('rect')
      .attr('x', (d: CategoricalBar) => xScale(d.category) as number)
      .attr('y', (d: CategoricalBar) => yScale(d.value) as number)
      .attr('width', xScale.bandwidth())
      .attr('height', (d: CategoricalBar) => Math.abs(yScale(0) - yScale(d.value)))
      .attr('fill', '#69b3a2')
      .attr('rx', 4); 

    const title = chartContainer.append('g')
      .append('text') 
      .attr('transform', `translate(${size.width / 2}, ${margin.top / 2})`)
      .style('text-anchor', 'middle')
      .style('font-weight', 'bold')
      .style('font-size', '16px')
      .text("Age Distribution of All Athletes");

    const yAxisGrid = d3.axisLeft(yScale)
        .tickSize(-size.width + margin.left + margin.right)
        .tickFormat(() => '')
        .ticks(10);
        
    chartContainer.append('g')
        .attr('class', 'grid')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(yAxisGrid)
        .style('stroke-dasharray', '3 3')
        .style('opacity', 0.3);

  }

  return (
    <>
      <div ref={barRef} className='chart-container'>
        <svg id='bar-svg' width='100%' height='100%'></svg>
      </div>
    </>
  )
}
