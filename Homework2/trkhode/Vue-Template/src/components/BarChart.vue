<script setup lang="ts">
import * as d3 from 'd3'
import { debounce, isEmpty } from 'lodash'
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'

import { Bar, ComponentSize, Margin } from '../types'

interface GenreBar extends Bar {
    genre: string
    adapted: number
    notAdapted: number
    total: number
}

const bars = ref<GenreBar[]>([])
const coveragePercent = ref(0)
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 170, right: 40, top: 30, bottom: 60 }

const barContainer = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)

async function read() {
    // Use the dataset that actually ships with the repo
    const dataUrl = new URL('../../data/top_1000_most_swapped_books.csv', import.meta.url).href

    try {
        const rows = await d3.csv(dataUrl)
        const cleaned = rows
            .map((d) => ({
                genre: (d.genre ?? '').trim(),
                adapted: (d.adapted_to_movie ?? '').trim().toLowerCase() === 'true',
            }))
            .filter((d) => d.genre.length > 0)

        const counts = d3.rollups(
            cleaned,
            (group) => {
                const adaptedCount = group.filter((d) => d.adapted).length
                return { adapted: adaptedCount, notAdapted: group.length - adaptedCount }
            },
            (d) => d.genre
        )

        const sorted = counts
            .map(([genre, count]) => ({
                genre,
                adapted: count.adapted,
                notAdapted: count.notAdapted,
                total: count.adapted + count.notAdapted,
                value: count.adapted + count.notAdapted,
            }))
            .sort((a, b) => d3.descending(a.total, b.total))

        const totalCount = d3.sum(sorted, (d) => d.total)
        const topTen = sorted.slice(0, 25)
        const topCount = d3.sum(topTen, (d) => d.total)
        coveragePercent.value = totalCount > 0 ? (topCount / totalCount) * 100 : 0

        bars.value = topTen
    } catch (err) {
        console.error('Failed to load top_1000_most_swapped_books.csv for GenreBarChartHorizontal', err)
        bars.value = []
    }
}

function onResize() {
    const target = barContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chartContainer = d3.select('#genre-bar-horizontal-svg')
    const xMax = d3.max(bars.value, (d) => d.total) ?? 0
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

    // Custom palette: blue for adapted, yellow for not adapted
    const adaptedColor = '#1e88e5'
    const notAdaptedColor = '#fdd835'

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

    const stack = d3.stack<GenreBar>().keys(['adapted', 'notAdapted'])
    const layers = stack(bars.value)

    chartContainer
        .append('g')
        .selectAll('g')
        .data(layers)
        .join('g')
        .attr('fill', (d) => (d.key === 'adapted' ? adaptedColor : notAdaptedColor))
        .selectAll('rect')
        .data((d) => d)
        .join('rect')
        .attr('y', (d) => yScale(d.data.genre) as number)
        .attr('x', (d) => xScale(d[0]))
        .attr('height', yScale.bandwidth())
        .attr('width', (d) => xScale(d[1]) - xScale(d[0]))
        .attr('stroke', '#000000')
        .attr('stroke-width', 1)

    const legendX = size.value.width - margin.right - 180
    const legendY = size.value.height - margin.bottom - 50
    const legend = chartContainer.append('g').attr('transform', `translate(${legendX}, ${legendY})`)

    legend
        .append('rect')
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', 14)
        .attr('height', 14)
        .attr('fill', adaptedColor)
        .attr('stroke', '#000000')

    legend
        .append('text')
        .attr('x', 20)
        .attr('y', 12)
        .style('font-size', '0.9rem')
        .text('Movie Adaption')

    legend
        .append('rect')
        .attr('x', 0)
        .attr('y', 20)
        .attr('width', 14)
        .attr('height', 14)
        .attr('fill', notAdaptedColor)
        .attr('stroke', '#000000')

    legend
        .append('text')
        .attr('x', 20)
        .attr('y', 32)
        .style('font-size', '0.9rem')
        .text('No Movie Adaption')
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
            <h2>Top 25 Genres</h2>
            <!-- <p>Covers {{ coveragePercent.toFixed(1) }}% of the data.</p> -->
            <p>Which are the most popular book genres?</p>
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
    min-height: 260px;
    background: #ffffff;
    border-radius: 10px;
    border: 1px solid #e6e8ee;
}
</style>
