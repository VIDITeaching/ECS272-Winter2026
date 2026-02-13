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

interface CountryAgeProfile {
    country: string;
    "15-20": number;
    "21-25": number;
    "26-30": number;
    "31-35": number;
    "36+": number;
}

function processData(rawData: any[]): { finalData: CountryAgeProfile[], sortedCountries: string[] } {
    const processed: Athlete[] = [];
    const countryCounts = new Map<string, number>();

    rawData.forEach(d => {
         if (!d.disciplines || !d.country || !d.birth_date) return;
        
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

         countryCounts.set(d.country, (countryCounts.get(d.country) || 0) + 1);
    });

    const sortedCountries = Array.from(countryCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(d => d[0]);

    const filteredData = processed.filter(d => sortedCountries.includes(d.country));

    const aggregatedMap = new Map<string, { [key: string]: number }>();
    
    sortedCountries.forEach(country => {
        aggregatedMap.set(country, {
            "15-20": 0,
            "21-25": 0,
            "26-30": 0,
            "31-35": 0,
            "36+": 0,
            total: 0
        });
    });

    filteredData.forEach(d => {
        const countryStats = aggregatedMap.get(d.country);
        if (countryStats) {
            countryStats.total += 1;
            if (d.age >= 15 && d.age <= 20) countryStats["15-20"]++;
            else if (d.age >= 21 && d.age <= 25) countryStats["21-25"]++;
            else if (d.age >= 26 && d.age <= 30) countryStats["26-30"]++;
            else if (d.age >= 31 && d.age <= 35) countryStats["31-35"]++;
            else if (d.age >= 36) countryStats["36+"]++;
        }
    });

    const finalData: CountryAgeProfile[] = [];
    aggregatedMap.forEach((stats, country) => {
        if (stats.total > 0) {
            finalData.push({
                country: country,
                "15-20": stats["15-20"] / stats.total,
                "21-25": stats["21-25"] / stats.total,
                "26-30": stats["26-30"] / stats.total,
                "31-35": stats["31-35"] / stats.total,
                "36+": stats["36+"] / stats.total
            });
        }
    });

    return { finalData, sortedCountries };
}

export default function AgeParallel() {
  const [data, setData] = useState<CountryAgeProfile[]>([]);
  const [topCountry, setTopCountry] = useState<string[]>([]);
  const barRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const margin: Margin = { top: 40, right: 20, bottom: 50, left: 120 };
  const onResize = useDebounceCallback((size: ComponentSize) => setSize(size), 200)

  useResizeObserver({ ref: barRef as React.RefObject<HTMLDivElement>, onResize });
  
  useEffect(() => {
    const dataFromCSV = async () => {
      try {
        const rawData = await d3.csv('../../data/athletes.csv');
        const { finalData, sortedCountries } = processData(rawData);

        console.log("Top 5 Countries:", sortedCountries);
        console.log("Aggregated Age Ratios:", finalData);
        
        setData(finalData);
        setTopCountry(sortedCountries);

      } catch (error) {
        console.error("Error loading CSV", error);
      }
    } 
    dataFromCSV();
  }, [])

  useEffect(() => {
    if (isEmpty(data) || size.width === 0 || size.height === 0) return;
    d3.select('#bee-parallel').selectAll('*').remove();
    initChart();
  }, [data, size])

  function initChart() {
    const chartContainer = d3.select('#bee-parallel');
    const { width, height } = size;

    const dimensions = ["15-20", "21-25", "26-30", "31-35", "36+"]

    const xScale = d3.scalePoint()
        .domain(dimensions)
        .range([margin.left, width - margin.left])
        .padding(0.5);

    const maxRatio = d3.max(data, d => Math.max(d["15-20"], d["21-25"], d["26-30"], d["31-35"], d["36+"])) || 1;
    const minRatio = d3.min(data, d => Math.min(d["15-20"], d["21-25"], d["26-30"], d["31-35"], d["36+"])) || 1;

    const yScale = d3.scaleLinear()
        .domain([minRatio, maxRatio])
        .range([height - margin.bottom, margin.top]);
    
    const colorScale = d3.scaleOrdinal(d3.schemeCategory10)
        .domain(topCountry);

    
    const path = (d: CountryAgeProfile) => {
        const line = d3.line<[number, number]>()
            .x(p => p[0])
            .y(p => p[1]);

        const points: [number, number][] = dimensions.map(p => [
            xScale(p) || 0, 
            yScale(d[p as keyof CountryAgeProfile] as number)
        ]);
        
        return line(points);
    };

    chartContainer.append("g")
        .selectAll("path")
        .data(data)
        .join("path")
        .attr("d", d => path(d))
        .style("fill", "none")
        .style("stroke", d => colorScale(d.country))
        .style("stroke-width", 2.5)
        .style("opacity", 0.8)

    chartContainer.selectAll("myAxis")
        .data(dimensions)
        .enter()
        .append("g")
        .attr("transform", d => `translate(${xScale(d)},0)`)
        .each(function(d) { d3.select(this).call(d3.axisLeft(yScale)); })
        .append("text")
        .text(d => d)
        .style("fill", "black")
        .style("font-size", "12px")
        .style("text-anchor", "middle")
        .attr("y", height - margin.bottom + 15);

    
    chartContainer.append('text')
        .attr('x', width / 2)
        .attr('y', margin.top / 2)
        .attr('text-anchor', 'middle')
        .style('font-weight', 'bold')
        .text('Age Distribution by Country (Top 5)');
        
        const legend = chartContainer.append('g')
        .attr('transform', `translate(${width - margin.right - 70}, ${margin.top})`);
    
    topCountry.forEach((country, i) => {
        const row = legend.append('g').attr('transform', `translate(0, ${i * 20})`);
        row.append('rect').attr('width', 10).attr('height', 10).attr('fill', colorScale(country));
        row.append('text').attr('x', 15).attr('y', 10).text(country).style('font-size', '10px');
    });
  }

  return (
    <>
      <div ref={barRef} className='chart-container' style={{width: '100%', height: '100%'}}>
        <svg id='bee-parallel' width='100%' height='100%'></svg>
      </div>
    </>
  )
}

