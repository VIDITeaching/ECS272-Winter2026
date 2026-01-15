
<script setup lang="ts">
import * as d3 from 'd3'
import { isEmpty, debounce } from 'lodash'
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'

import { Bar, ComponentSize, Margin } from '../types'

// A "extends" B means A inherits the properties and methods from B.
interface GenreBar extends Bar {
    genre: string
}

const bars = ref<GenreBar[]>([])
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 60, right: 20, top: 20, bottom: 140 }

const barContainer = ref<HTMLElement | null>(null)

// Re-render when there is data and the size is set
const canRender = computed(() => !isEmpty(bars.value) && size.value.width > 0 && size.value.height > 0)

async function read() {
    const rows = await d3.csv('../../data/top_1000_most_swapped_books.csv')
    const counts = d3.rollups(
        rows,
        (group) => group.length,
        (d) => (d.genre ?? '').trim()
    )

    const sorted = counts
        .filter(([genre]) => genre.length > 0)
        .map(([genre, count]) => ({ genre, value: count }))
        .sort((a, b) => d3.descending(a.value, b.value))

    const top = sorted.slice(0, 45)
    const restTotal = d3.sum(sorted.slice(45), (d) => d.value)
    if (restTotal > 0) {
        top.push({ genre: 'Miscellaneous', value: restTotal })
    }

    bars.value = top
}

function onResize() {
    const target = barContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chartContainer = d3.select('#bar-svg')

    const yExtents = d3.extent(bars.value.map((d) => d.value as number)) as [number, number]
    const xCategories: string[] = bars.value.map((d) => d.genre as string)

    const xScale = d3
        .scaleBand<string>()
        .rangeRound([margin.left, size.value.width - margin.right])
        .domain(xCategories)
        .padding(0.1)

    const yScale = d3
        .scaleLinear()
        .range([size.value.height - margin.bottom, margin.top])
        .domain([0, yExtents[1]])

    chartContainer
        .append('g')
        .attr('transform', `translate(0, ${size.value.height - margin.bottom})`)
        .call(d3.axisBottom(xScale))
        .selectAll('text')
        .attr('text-anchor', 'end')
        .attr('transform', 'rotate(-40)')
        .attr('dx', '-0.6em')
        .attr('dy', '0.2em')

    chartContainer.append('g').attr('transform', `translate(${margin.left}, 0)`).call(d3.axisLeft(yScale))

    chartContainer
        .append('g')
        .attr('transform', `translate(${margin.left / 2}, ${size.value.height / 2}) rotate(-90)`)
        .append('text')
        .text('Books')
        .style('font-size', '.95rem')
        .style('font-weight', 'bold')

    chartContainer
        .append('g')
        .attr('transform', `translate(${size.value.width / 2 - margin.left}, ${size.value.height - margin.top - 40})`)
        .append('text')
        .text('Genres')
        .style('font-size', '.95rem')
        .style('font-weight', 'bold')

    chartContainer
        .append('g')
        .selectAll('rect')
        .data<GenreBar>(bars.value)
        .join('rect')
        .attr('x', (d) => (xScale(d.genre) as number))
        .attr('y', (d) => yScale(d.value) as number)
        .attr('width', xScale.bandwidth())
        .attr('height', (d) => Math.abs(yScale(0) - yScale(d.value)))
        .attr('fill', 'teal')

}

// Watch for data and size changes to re-render
watch(
    [bars, size],
    ([barsVal, sizeVal]) => {
        if (!isEmpty(barsVal) && sizeVal.width > 0 && sizeVal.height > 0) {
            d3.select('#bar-svg').selectAll('*').remove()
            initChart()
        }
    },
    { deep: true }
)

// Debounced resize handler needs to be the same reference to remove later
const debouncedOnResize = debounce(onResize, 100)

onMounted(() => {
    read()
    window.addEventListener('resize', debouncedOnResize)
    // initial sizing
    onResize()
})

onBeforeUnmount(() => {
    window.removeEventListener('resize', debouncedOnResize)
})

</script>

<!-- "ref" registers a reference to the HTML element so that we can access it via the reference in Vue.  -->
<!-- We use flex (d-flex) to arrange the layout-->
<template>
    <div class="chart-wrapper">
        <div class="chart-header">
            <h2>Most Swapped Books by Genre</h2>
            <p>Top 15 genres with all others grouped as Miscellaneous.</p>
        </div>
        <div class="chart-container d-flex" ref="barContainer">
            <svg id="bar-svg" width="100%" height="100%"></svg>
        </div>
    </div>
</template>

<style scoped>
.chart-wrapper {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 0.75rem;
    background: #f6f7fb;
    border-radius: 12px;
    box-shadow: 0 8px 24px rgba(16, 24, 40, 0.08);
}

.chart-header h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    color: #121826;
}

.chart-header p {
    margin: 0.25rem 0 0 0;
    font-size: 0.95rem;
    color: #5b6474;
}

.chart-container {
    height: 100%;
    flex: 1 1 auto;
    background: #ffffff;
    border-radius: 10px;
    border: 1px solid #e6e8ee;
}
</style>
