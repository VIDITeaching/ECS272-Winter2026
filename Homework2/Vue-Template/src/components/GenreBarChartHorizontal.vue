<script setup lang="ts">
import * as d3 from 'd3'
import { debounce, isEmpty } from 'lodash'
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'

import { Bar, ComponentSize, Margin } from '../types'

interface GenreBar extends Bar {
    genre: string
}

const bars = ref<GenreBar[]>([])
const coveragePercent = ref(0)
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 170, right: 40, top: 30, bottom: 60 }

const barContainer = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)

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

    const totalCount = d3.sum(sorted, (d) => d.value)
    const topTen = sorted.slice(0, 10)
    const topCount = d3.sum(topTen, (d) => d.value)
    coveragePercent.value = totalCount > 0 ? (topCount / totalCount) * 100 : 0

    bars.value = topTen
}

function onResize() {
    const target = barContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chartContainer = d3.select('#genre-bar-horizontal-svg')
    const xMax = d3.max(bars.value, (d) => d.value) ?? 0
    const yCategories: string[] = bars.value.map((d) => d.genre)

    const yScale = d3
        .scaleBand<string>()
        .rangeRound([margin.top, size.value.height - margin.bottom])
        .domain(yCategories)
        .padding(0.3)

    const xScale = d3
        .scaleLinear()
        .range([margin.left, size.value.width - margin.right])
        .domain([0, xMax])
        .nice()

    const pastel = d3.schemePastel1

    chartContainer
        .append('g')
        .attr('transform', `translate(0, ${size.value.height - margin.bottom})`)
        .call(d3.axisBottom(xScale))
        .selectAll('text')
        .style('font-size', '0.9rem')

    chartContainer
        .append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(yScale))
        .selectAll('text')
        .style('font-size', '0.9rem')

    chartContainer
        .append('g')
        .attr('transform', `translate(${size.value.width / 2}, ${size.value.height - margin.bottom + 40})`)
        .append('text')
        .text('Number of Books')
        .style('font-size', '1rem')
        .style('font-weight', 'bold')

    chartContainer
        .append('g')
        .attr('transform', `translate(${margin.left - 140}, ${size.value.height / 2}) rotate(-90)`)
        .append('text')
        .text('Genre')
        .style('font-size', '1rem')
        .style('font-weight', 'bold')

    chartContainer
        .append('g')
        .selectAll('rect')
        .data<GenreBar>(bars.value)
        .join('rect')
        .attr('y', (d) => yScale(d.genre) as number)
        .attr('x', xScale(0))
        .attr('height', yScale.bandwidth())
        .attr('width', (d) => xScale(d.value) - xScale(0))
        .attr('fill', (_, i) => pastel[i % pastel.length])
        .attr('stroke', 'rgba(0, 0, 0, 0.15)')
        .attr('stroke-width', 0.5)
}

watch(
    [bars, size],
    ([barsVal, sizeVal]) => {
        if (!isEmpty(barsVal) && sizeVal.width > 0 && sizeVal.height > 0) {
            d3.select('#genre-bar-horizontal-svg').selectAll('*').remove()
            initChart()
        }
    },
    { deep: true }
)

const debouncedOnResize = debounce(onResize, 100)

onMounted(() => {
    read()
    if (barContainer.value) {
        resizeObserver.value = new ResizeObserver(() => onResize())
        resizeObserver.value.observe(barContainer.value)
    }
    window.addEventListener('resize', debouncedOnResize)
    onResize()
})

onBeforeUnmount(() => {
    resizeObserver.value?.disconnect()
    window.removeEventListener('resize', debouncedOnResize)
})
</script>

<template>
    <div class="chart-wrapper">
        <div class="chart-header">
            <h2>Top 10 Genres by Number of Swapped Books (Horizontal)</h2>
            <p>Covers {{ coveragePercent.toFixed(1) }}% of the data.</p>
        </div>
        <div class="chart-container d-flex" ref="barContainer">
            <svg id="genre-bar-horizontal-svg" width="100%" height="100%"></svg>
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
    font-size: 1.3rem;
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
    min-height: 420px;
    background: #ffffff;
    border-radius: 10px;
    border: 1px solid #e6e8ee;
}
</style>
