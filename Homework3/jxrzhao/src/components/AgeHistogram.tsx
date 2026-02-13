import React, { useEffect, useState, useRef } from 'react';
import * as d3 from 'd3';
import { isEmpty } from 'lodash';
import { useResizeObserver, useDebounceCallback } from 'usehooks-ts';
import { Select, MenuItem, FormControl, InputLabel, SelectChangeEvent, ToggleButton, ToggleButtonGroup } from '@mui/material';

import { ComponentSize, Margin } from '../types';

interface Person {
  age: number;
  country: string;
}

interface Props {
  selectedCountry: string | null;
  setSelectedCountry: (country: string | null) => void;
}

const gameDate = new Date("2024-07-26");

function ageDuringGame(birth: Date) : number {
    let years = gameDate.getFullYear() - birth.getFullYear();

    const hasPastBirthday = gameDate.getMonth() > birth.getMonth() || 
        (gameDate.getMonth() === birth.getMonth() && gameDate.getDate() >= birth.getDate())
    return hasPastBirthday ? years + 1 : years;
}

export default function AgeHistogram({ selectedCountry, setSelectedCountry }: Props) {
  const [allData, setAllData] = useState<Person[]>([]);
  const [bins, setBins] = useState<d3.Bin<number, number>[]>([]);
  const [selectedBins, setSelectedBins] = useState<d3.Bin<number, number>[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'all' | 'country'>('all');
  const barRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
  const margin: Margin = { top: 40, right: 20, bottom: 80, left: 60 };
  const onResize = useDebounceCallback((size: ComponentSize) => setSize(size), 200)

  // Tooltip state
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    content: string;
  }>({ visible: false, x: 0, y: 0, content: '' });

  useResizeObserver({ ref: barRef as React.RefObject<HTMLDivElement>, onResize });
  
  useEffect(() => {
    const dataFromCSV = async () => {
      try {
        const csvData = await d3.csv('../../data/athletes.csv', d => {
            return {
                age: ageDuringGame(new Date(d.birth_date)),
                country: d.country
            }
        });
        
        setAllData(csvData);
        
        // Extract unique countries
        const uniqueCountries = Array.from(new Set(csvData.map(d => d.country))).filter(Boolean).sort();
        setCountries(uniqueCountries);

        const age = csvData.map(d => d.age);
        const binGenerator = d3.bin()
            .domain(d3.extent(age) as [number, number])
            .thresholds([18, ...d3.range(18, 41, 2), 40]);

        const bins = binGenerator(age);
        setBins(bins);
      } catch (error) {
        console.error('Error loading CSV:', error);
      }
    } 
    dataFromCSV();
  }, [])

  useEffect(() => {
    if (isEmpty(allData)) return;
    
    if (selectedCountry) {
        const countryData = allData.filter(d => d.country === selectedCountry);
        const age = countryData.map(d => d.age);
        const binGenerator = d3.bin()
            .domain(d3.extent(allData.map(d => d.age)) as [number, number]) // Use same domain as all data
            .thresholds([18, ...d3.range(18, 41, 2), 40]);
        
        const countryBins = binGenerator(age);
        setSelectedBins(countryBins);
    } else {
        setSelectedBins([]);
    }
  }, [selectedCountry, allData]);

  useEffect(() => {
    if (isEmpty(bins)) return;
    if (size.width === 0 || size.height === 0) return;
    d3.select('#bar-svg').selectAll('*').remove();
    initChart();
  }, [bins, selectedBins, size, viewMode])

  function initChart() {
    let chartContainer = d3.select('#bar-svg')

    let xMin = bins[0].x0 || 0;
    let xMax = bins[bins.length - 1].x1 || 0;
    
    // Determine which bins to use based on viewMode
    let currentBins = viewMode === 'all' ? bins : selectedBins;
    
    // Calculate max count for y-axis based on current view
    let yMax = d3.max(currentBins, d => d.length) || 0;

    let xScale = d3.scaleLinear()
      .range([margin.left, margin.left + 50, size.width - margin.right - 50, size.width - margin.right])
      .domain([xMin, 18, 40, xMax])

    let yScale = d3.scaleLinear()
      .range([size.height - margin.bottom, margin.top]) 
      .domain([0, yMax])

    const xAxis = chartContainer.append('g')
      .attr('transform', `translate(0, ${size.height - margin.bottom})`)
      .call(d3.axisBottom(xScale).tickValues([18, 19, 21, 23, 25, 27, 29, 31, 33, 35, 37, 39, 40]))

    // Add break symbol at 40 to indicate distortion (strictly, this is not a histogram)
    const breakSymbol40 = chartContainer.append('g')
      .attr('transform', `translate(${xScale(40)}, ${size.height - margin.bottom})`);

    breakSymbol40.append('rect')
      .attr('x', -10)
      .attr('y', -10)
      .attr('width', 20)
      .attr('height', 20)
      .attr('fill', 'white');

    breakSymbol40.append('path')
      .attr('d', 'M -6 8 L -2 -8 M 2 8 L 6 -8')
      .attr('stroke', 'black')
      .attr('stroke-width', 1.5)
      .attr('fill', 'none');

    // Add break symbol at 18 to indicate distortion (strictly, this is not a histogram)
    const breakSymbol18 = chartContainer.append('g')
      .attr('transform', `translate(${xScale(18)}, ${size.height - margin.bottom})`);

    breakSymbol18.append('rect')
      .attr('x', -10)
      .attr('y', -10)
      .attr('width', 20)
      .attr('height', 20)
      .attr('fill', 'white');

    breakSymbol18.append('path')
      .attr('d', 'M -6 8 L -2 -8 M 2 8 L 6 -8')
      .attr('stroke', 'black')
      .attr('stroke-width', 1.5)
      .attr('fill', 'none');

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
    
    // Render bars
    chartContainer.append('g')
      .selectAll('rect')
      .data(currentBins)
      .join('rect')
      .attr('x', d => xScale(d.x0 || 0))
      .attr('width', d => Math.max(0, xScale(d.x1 || 0) - xScale(d.x0 || 0)))
      .attr('y', d => yScale(d.length))
      .attr('height', d => yScale(0) - yScale(d.length))
      .attr('fill', viewMode === 'all' ? '#69b3a2' : '#ff6347')
      .attr('opacity', 0.8)
      .attr('stroke', 'white')
      .attr('stroke-width', 1)
      .on('mouseenter', (event, d) => {
        setTooltip({
          visible: true,
          x: event.clientX,
          y: event.clientY,
          content: `${d.x0}-${d.x1} age: ${d.length} athletes`
        });
        d3.select(event.currentTarget).attr('opacity', 1);
      })
      .on('mousemove', (event) => {
        setTooltip(prev => ({
          ...prev,
          x: event.clientX,
          y: event.clientY
        }));
      })
      .on('mouseleave', (event) => {
        setTooltip(prev => ({ ...prev, visible: false }));
        d3.select(event.currentTarget).attr('opacity', 0.8);
      });

    const title = chartContainer.append('g')
      .append('text') 
      .attr('transform', `translate(${size.width / 2}, ${margin.top / 2})`)
      .style('text-anchor', 'middle')
      .style('font-weight', 'bold')
      .style('font-size', '16px')
      .text(viewMode === 'all' ? "Age Distribution of All Athletes" : `Age Distribution of ${selectedCountry}`);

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

  const handleCountryChange = (event: SelectChangeEvent) => {
    setSelectedCountry(event.target.value);
  };

  const handleViewModeChange = (event: React.MouseEvent<HTMLElement>, newMode: 'all' | 'country' | null) => {
    if (newMode !== null) {
      setViewMode(newMode);
      if (newMode === 'all') {
        setSelectedCountry(null);
      } else if (newMode === 'country' && !selectedCountry) {
        setSelectedCountry('United States');
      }
    }
  };

  return (
    <>
      <div style={{ padding: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <ToggleButtonGroup
          value={viewMode}
          exclusive
          onChange={handleViewModeChange}
          aria-label="view mode"
          size="small"
        >
          <ToggleButton value="all" aria-label="all athletes">
            Show All
          </ToggleButton>
          <ToggleButton value="country" aria-label="show country">
            Show Country
          </ToggleButton>
        </ToggleButtonGroup>

        {viewMode === 'country' && (
            <FormControl size="small" style={{ minWidth: 150 }}>
                <InputLabel id="country-select-label">Country</InputLabel>
                <Select
                    labelId="country-select-label"
                    id="country-select"
                    value={selectedCountry || ''}
                    label="Country"
                    onChange={handleCountryChange}
                >
                    {countries.map((country) => (
                        <MenuItem key={country} value={country}>
                            {country}
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>
        )}
      </div>
      <div ref={barRef} className='chart-container' style={{ position: 'relative' }}>
        <svg id='bar-svg' width='100%' height='100%'></svg>
        {tooltip.visible && (
          <div
            style={{
              position: 'fixed',
              left: tooltip.x + 10,
              top: tooltip.y - 10,
              backgroundColor: 'rgba(0, 0, 0, 0.8)',
              color: 'white',
              padding: '5px 10px',
              borderRadius: '4px',
              pointerEvents: 'none',
              fontSize: '12px',
              zIndex: 1000,
            }}
          >
            {tooltip.content}
          </div>
        )}
      </div>
    </>
  )
}
