<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import * as d3 from 'd3'
import { isEmpty } from 'lodash'

const books = ref<any[]>([])
const masterData = ref<any[]>([])
const size = ref({ width: 0, height: 0 })
const margin = { left: 20, right: 250, top: 40, bottom: 40 }
const chartContainer = ref<HTMLElement | null>(null)

async function read() {
    try {
        const dataPath = new URL('../../data/top_1000_most_swapped_books.csv', import.meta.url).href;
        const csvData = await d3.csv(dataPath, (d) => ({
            genre: d.genre as string,
            pageCount: +d.pageCount!
        }))
        masterData.value = csvData
        books.value = csvData
    } catch (e) {
        console.error("Error loading CSV:", e)
    }
}

function onResize() {
    if (!chartContainer.value) return
    size.value = { 
        width: chartContainer.value.clientWidth, 
        height: 400 
    }
}

function initChart() {
    // Reset for every bar
    const svg = d3.select(chartContainer.value).select('svg');
    svg.selectAll('*').remove();
    const g = svg.append('g').attr('class', 'main-group');


    const genreCounts = d3.rollup(books.value, v => v.length, d => d.genre)
    const pieData = Array.from(genreCounts, ([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 15)

    const width = size.value.width
    const height = size.value.height
    const radius = Math.min(width - margin.right, height) / 2 - margin.top

    g.attr('transform', `translate(${(width - margin.right) / 2 + margin.left}, ${height / 2})`)

    const colorScale = d3.scaleSequential()
        .domain([0, d3.max(pieData, d => d.value) || 10])
        .interpolator(d3.interpolateReds)

    const pie = d3.pie<any>().value(d => d.value).sort(null)
    const arc = d3.arc<any>().innerRadius(0).outerRadius(radius)

    // Animation for pie chart
    const arcs = pie(pieData);

    const path = g.selectAll('path')
        .data(arcs, (d: any) => d.data.name)

    // Remove
    path.exit().transition().duration(500).attr('opacity', 0).remove()

    // Update new genres
    path.enter()
        .append('path')
        .attr('fill', d => colorScale(d.data.value))
        .attr('stroke', 'white')
        .style('stroke-width', '2px')
        .each(function(d) { 
            (this as any)._current = { startAngle: 0, endAngle: 0 }; 
        })
        .merge(path as any)
        .transition()
        .duration(1200) 
        .ease(d3.easeExpOut)
        .attrTween('d', function(d) {
            const interpolate = d3.interpolate((this as any)._current, d);
            (this as any)._current = interpolate(0);
            return (t) => arc(interpolate(t)) as string;
        })
        .attr('fill', d => colorScale(d.data.value));

    // Legend Refresh
    svg.select("g.legend").remove();
    const legend = svg.append('g').attr('class', 'legend')
        .attr('transform', `translate(${width - margin.right + 20}, ${margin.top})`);

    pieData.forEach((d, i) => {
        const row = legend.append('g').attr('transform', `translate(0, ${i * 22})`);
        row.append('rect').attr('width', 14).attr('height', 14).attr('fill', colorScale(d.value));
        row.append('text').attr('x', 24).attr('y', 12).style('font-size', '12px').text(`${d.name} (${d.value})`);
    });
}

const handleFilterEvent = (event: any) => {
    const { min, max } = event.detail
    books.value = masterData.value.filter(d => d.pageCount >= min && d.pageCount < max)
}

watch([books, size], () => {
    if (books.value.length > 0 && size.value.width > 0) initChart()
}, { deep: true })

onMounted(() => {
    read()
    onResize()
    window.addEventListener('resize', onResize)
    window.addEventListener('filter-by-page-range', handleFilterEvent)
})

onUnmounted(() => {
    window.removeEventListener('resize', onResize)
    window.removeEventListener('filter-by-page-range', handleFilterEvent)
})
</script>

<template>
    <div class="chart-wrapper" ref="chartContainer">
        <svg id="pie-svg" width="100%" height="100%"></svg>
    </div>
</template>

<style scoped>
.chart-wrapper {
    width: 100%;
    height: 400px;
}
</style>