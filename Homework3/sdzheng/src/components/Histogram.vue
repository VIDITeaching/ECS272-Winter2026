<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import * as d3 from 'd3'
import { isEmpty } from 'lodash'

const data = ref<number[]>([])
const size = ref({ width: 0, height: 0 })
const margin = { left: 60, right: 30, top: 40, bottom: 60 }
const chartContainer = ref<HTMLElement | null>(null)

async function read() {
    try {
        const dataPath = new URL('../../data/top_1000_most_swapped_books.csv', import.meta.url).href;
        const csvData = await d3.csv(dataPath, (d) => ({
            pageCount: +d.pageCount!
        }))
        
        data.value = csvData
            .map(d => d.pageCount)
            .filter(val => !isNaN(val))
            
    } catch (e) {
        console.error("Error loading CSV:", e)
    }
}

function onResize() {
    if (!chartContainer.value) return
    size.value = { 
        width: chartContainer.value.clientWidth, 
        height: chartContainer.value.clientHeight || 400 
    }
}

function initChart() {
    if (isEmpty(data.value)) return

    const svg = d3.select(chartContainer.value).select('#histogram-svg')
    svg.selectAll('*').remove()

    // Scales
    const x = d3.scaleLinear()
        .domain([0, d3.max(data.value) || 1000])
        .range([margin.left, size.value.width - margin.right])
        .nice()

    const bins = d3.bin()
        .domain(x.domain() as [number, number])
        .thresholds(x.ticks(30))(data.value)

    const y = d3.scaleLinear()
        .domain([0, d3.max(bins, d => d.length) || 0])
        .range([size.value.height - margin.bottom, margin.top])
        .nice()

    // Bottom Axis
    svg.append('g')
        .attr('transform', `translate(0, ${size.value.height - margin.bottom})`)
        .call(d3.axisBottom(x).ticks(20))
        .append('text')
        .attr('x', size.value.width / 2)
        .attr('y', 45)
        .attr('fill', 'black')
        .text('Page Count')
        .style('font-size', '18px')
        .style('font-weight', 'bold')

    // Left Axis
    svg.append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(y))
        .append('text')
        .attr('transform', 'rotate(-90)')
        .attr('y', -45)
        .attr('x', -size.value.height / 2)
        .attr('fill', 'black')
        .text('Frequency')
        .style('font-size', '18px')
        .style('font-weight', 'bold')

    // Animation for bars
    const maxVal = d3.max(bins, d => d.length); 

    const bars = svg.append('g')
        .selectAll('rect')
        .data(bins)
        .join('rect')
        .attr('class', 'hist-bar')
        .attr('x', d => x(d.x0!) + 1)
        .attr('width', d => Math.max(0, x(d.x1!) - x(d.x0!) - 1))
        .attr('y', y(0))
        .attr('height', 0)
        .attr('fill', '#4CAF50')
        .style('cursor', 'pointer')

    bars.transition()
        .duration(800)
        .delay((d, i) => i * 20)
        .ease(d3.easeCubicOut)
        .attr('y', d => y(d.length))
        .attr('height', d => y(0) - y(d.length))
        .attr('fill', d => d.length === maxVal ? '#FF5252' : '#4CAF50');

    // Interaction on click
    bars.on('click', function(event, d) {
            d3.selectAll('.hist-bar').attr('opacity', 0.4).style('stroke', 'none')
            d3.select(this).attr('opacity', 1).style('stroke', 'black').style('stroke-width', '2px')

            window.dispatchEvent(new CustomEvent('filter-by-page-range', { 
                detail: { min: d.x0, max: d.x1 } 
            }));
        })
        .on('mouseover', function() {
            d3.select(this).attr('fill', '#FFD700');
        })
        .on('mouseleave', function(event, d) {
            d3.select(this).attr('fill', d.length === maxVal ? '#FF5252' : '#4CAF50');
        });
}

watch([data, size], () => {
    if (data.value.length > 0 && size.value.width > 0 && size.value.height > 0) {
        initChart()
    }
}, { deep: true })

onMounted(() => {
    read()
    onResize()
    window.addEventListener('resize', onResize)
})

onUnmounted(() => {
    window.removeEventListener('resize', onResize)
})
</script>

<template>
    <div class="chart-wrapper" ref="chartContainer">
        <svg id="histogram-svg" width="100%" height="100%"></svg>
    </div>
</template>

<style scoped>
.chart-wrapper {
    width: 100%;
    height: 100%; /* Back to 100% to fill parent container */
    min-height: 400px; /* Matching previous styling */
}
</style>