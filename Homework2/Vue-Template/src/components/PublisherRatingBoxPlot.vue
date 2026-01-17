<script setup lang="ts">
import * as d3 from 'd3'
import { debounce, isEmpty } from 'lodash'
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'

import { ComponentSize, Margin } from '../types'

interface BoxStats {
    publisher: string
    values: number[]
    q1: number
    median: number
    q3: number
    iqr: number
    min: number
    max: number
}

const stats = ref<BoxStats[]>([])
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 70, right: 30, top: 30, bottom: 110 }

const plotContainer = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)

async function read() {
    const rows = await d3.csv('../../data/top_1000_most_swapped_books.csv')
    const cleaned = rows
        .map((d) => ({
            publisher: (d.publisher ?? '').trim(),
            rating: Number(d.rating_average),
        }))
        .filter((d) => d.publisher.length > 0 && Number.isFinite(d.rating))

    const byPublisher = d3.rollups(
        cleaned,
        (group) => group.map((d) => d.rating).sort(d3.ascending),
        (d) => d.publisher
    )

    const topPublishers = byPublisher
        .sort((a, b) => d3.descending(a[1].length, b[1].length))
        .slice(0, 10)

    stats.value = topPublishers.map(([publisher, values]) => {
        const q1 = d3.quantile(values, 0.25) ?? 0
        const median = d3.quantile(values, 0.5) ?? 0
        const q3 = d3.quantile(values, 0.75) ?? 0
        const iqr = q3 - q1
        const min = d3.max([d3.min(values) ?? q1, q1 - 1.5 * iqr]) ?? q1
        const max = d3.min([d3.max(values) ?? q3, q3 + 1.5 * iqr]) ?? q3

        return { publisher, values, q1, median, q3, iqr, min, max }
    })
}

function onResize() {
    const target = plotContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chart = d3.select('#publisher-boxplot-svg')
    const innerWidth = size.value.width - margin.left - margin.right
    const innerHeight = size.value.height - margin.top - margin.bottom

    const xScale = d3
        .scaleBand<string>()
        .domain(stats.value.map((d) => d.publisher))
        .range([margin.left, margin.left + innerWidth])
        .padding(0.35)

    const yScale = d3
        .scaleLinear()
        .domain(d3.extent(stats.value.flatMap((d) => [d.min, d.max])) as [number, number])
        .nice()
        .range([margin.top + innerHeight, margin.top])

    const pastel = d3.schemePastel1

    chart
        .append('g')
        .attr('transform', `translate(0, ${margin.top + innerHeight})`)
        .call(d3.axisBottom(xScale))
        .selectAll('text')
        .attr('text-anchor', 'middle')
        .attr('dx', '0em')
        .attr('dy', '0.6em')
        .style('font-size', '0.9rem')

    chart
        .append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(yScale))
        .selectAll('text')
        .style('font-size', '0.9rem')

    chart
        .append('g')
        .attr('transform', `translate(${size.value.width / 2}, ${size.value.height - margin.bottom + 85})`)
        .append('text')
        .text('Publisher')
        .style('font-size', '1rem')
        .style('font-weight', 'bold')

    chart
        .append('g')
        .attr('transform', `translate(${margin.left / 2}, ${size.value.height / 2}) rotate(-90)`)
        .append('text')
        .text('Rating')
        .style('font-size', '1rem')
        .style('font-weight', 'bold')

    const boxWidth = xScale.bandwidth()

    chart
        .append('g')
        .selectAll('line.whisker')
        .data(stats.value)
        .join('line')
        .attr('class', 'whisker')
        .attr('x1', (d) => (xScale(d.publisher) ?? 0) + boxWidth / 2)
        .attr('x2', (d) => (xScale(d.publisher) ?? 0) + boxWidth / 2)
        .attr('y1', (d) => yScale(d.min))
        .attr('y2', (d) => yScale(d.max))
        .attr('stroke', '#4b5563')
        .attr('stroke-width', 1)

    chart
        .append('g')
        .selectAll('rect.box')
        .data(stats.value)
        .join('rect')
        .attr('class', 'box')
        .attr('x', (d) => xScale(d.publisher) ?? 0)
        .attr('y', (d) => yScale(d.q3))
        .attr('width', boxWidth)
        .attr('height', (d) => yScale(d.q1) - yScale(d.q3))
        .attr('fill', (_, i) => pastel[i % pastel.length])
        .attr('stroke', 'rgba(0, 0, 0, 0.25)')

    chart
        .append('g')
        .selectAll('line.median')
        .data(stats.value)
        .join('line')
        .attr('class', 'median')
        .attr('x1', (d) => xScale(d.publisher) ?? 0)
        .attr('x2', (d) => (xScale(d.publisher) ?? 0) + boxWidth)
        .attr('y1', (d) => yScale(d.median))
        .attr('y2', (d) => yScale(d.median))
        .attr('stroke', '#1f2937')
        .attr('stroke-width', 2)

    chart
        .append('g')
        .selectAll('line.whisker-cap')
        .data(stats.value.flatMap((d) => [{ publisher: d.publisher, value: d.min }, { publisher: d.publisher, value: d.max }]))
        .join('line')
        .attr('class', 'whisker-cap')
        .attr('x1', (d) => (xScale(d.publisher) ?? 0) + boxWidth * 0.2)
        .attr('x2', (d) => (xScale(d.publisher) ?? 0) + boxWidth * 0.8)
        .attr('y1', (d) => yScale(d.value))
        .attr('y2', (d) => yScale(d.value))
        .attr('stroke', '#4b5563')
        .attr('stroke-width', 1)
}

watch(
    [stats, size],
    ([statsVal, sizeVal]) => {
        if (!isEmpty(statsVal) && sizeVal.width > 0 && sizeVal.height > 0) {
            d3.select('#publisher-boxplot-svg').selectAll('*').remove()
            initChart()
        }
    },
    { deep: true }
)

const debouncedOnResize = debounce(onResize, 100)

onMounted(() => {
    read()
    if (plotContainer.value) {
        resizeObserver.value = new ResizeObserver(() => onResize())
        resizeObserver.value.observe(plotContainer.value)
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
            <h2>Rating Distribution by Publisher</h2>
            <p>Box plots show median and whiskers for the top 10 publishers by count.</p>
        </div>
        <div class="chart-container d-flex" ref="plotContainer">
            <svg id="publisher-boxplot-svg" width="100%" height="100%"></svg>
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
