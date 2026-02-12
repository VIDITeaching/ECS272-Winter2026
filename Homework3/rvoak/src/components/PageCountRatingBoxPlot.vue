<script setup lang="ts">
import * as d3 from 'd3'
import { debounce, isEmpty } from 'lodash'
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { useStore } from '../stores/exampleStore'

import { ComponentSize, Margin } from '../types'

interface BoxStats {
    binLabel: string
    binStart: number
    values: number[]
    q1: number
    median: number
    mean: number
    std: number
    q3: number
    iqr: number
    min: number
    max: number
}

interface BookRow {
    genre: string
    pageCount: number
    rating: number
}

const stats = ref<BoxStats[]>([])
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 70, right: 30, top: 30, bottom: 90 }

const store = useStore()
const selectedGenre = computed(() => store.genreFilter)
const titleText = computed(() =>
    selectedGenre.value ? `Ratings vs Book Length: ${selectedGenre.value}` : 'Ratings vs Book Length'
)
const lastGenre = ref<string | null>(selectedGenre.value)
const allRows = ref<BookRow[]>([])

const plotContainer = ref<HTMLElement | null>(null)
const tooltip = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)

function binLabel(value: number, binSize: number) {
    const start = Math.floor((value - 1) / binSize) * binSize + 1
    const end = start + binSize - 1
    return { label: `${start}-${end}`, start }
}

function computeStats(rows: BookRow[]) {
    if (rows.length === 0) {
        stats.value = []
        return
    }
    const binSize = 100
    const grouped = new Map<number, number[]>()

    rows.forEach((d) => {
        const { start } = binLabel(d.pageCount, binSize)
        if (!grouped.has(start)) grouped.set(start, [])
        grouped.get(start)?.push(d.rating)
    })

    const entries = Array.from(grouped.entries()).sort((a, b) => d3.ascending(a[0], b[0]))

    stats.value = entries.map(([start, values]) => {
        const sorted = values.slice().sort(d3.ascending)
        const q1 = d3.quantile(sorted, 0.25) ?? 0
        const median = d3.quantile(sorted, 0.5) ?? 0
        const q3 = d3.quantile(sorted, 0.75) ?? 0
        const mean = d3.mean(sorted) ?? 0
        const std = d3.deviation(sorted) ?? 0
        const iqr = q3 - q1
        const min = d3.max([d3.min(sorted) ?? q1, q1 - 1.5 * iqr]) ?? q1
        const max = d3.min([d3.max(sorted) ?? q3, q3 + 1.5 * iqr]) ?? q3
        const label = `${start}-${start + binSize - 1}`

        return { binLabel: label, binStart: start, values: sorted, q1, median, mean, std, q3, iqr, min, max }
    })
}

function updateStats() {
    const filtered = selectedGenre.value
        ? allRows.value.filter((d) => d.genre === selectedGenre.value)
        : allRows.value
    computeStats(filtered)
}

async function read() {
    const rows = await d3.csv('../../data/top_1000_most_swapped_books.csv')
    const cleaned = rows
        .map((d) => ({
            genre: (d.genre ?? '').trim(),
            pageCount: Number(d.pageCount),
            rating: Number(d.rating_average),
        }))
        .filter((d) => d.genre.length > 0 && Number.isFinite(d.pageCount) && Number.isFinite(d.rating))

    allRows.value = cleaned
    updateStats()
}

function onResize() {
    const target = plotContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chart = d3.select('#pagecount-boxplot')
    const isFiltering = lastGenre.value !== selectedGenre.value
    lastGenre.value = selectedGenre.value
    const innerWidth = size.value.width - margin.left - margin.right
    const innerHeight = size.value.height - margin.top - margin.bottom
    const tooltipSel = tooltip.value ? d3.select(tooltip.value) : null

    const xScale = d3
        .scaleBand<string>()
        .domain(stats.value.map((d) => d.binLabel))
        .range([margin.left, margin.left + innerWidth])
        .padding(0.35)

    const yScale = d3
        .scaleLinear()
        .domain(d3.extent(stats.value.flatMap((d) => [d.min, d.max])) as [number, number])
        .nice()
        .range([margin.top + innerHeight, margin.top])

    const pastel = d3.schemePastel2

    chart
        .append('g')
        .attr('transform', `translate(0, ${margin.top + innerHeight})`)
        .call(d3.axisBottom(xScale))
        .selectAll('text')
        .attr('text-anchor', 'end')
        .attr('transform', 'rotate(-25)')
        .attr('dx', '-0.4em')
        .attr('dy', '0.3em')
        .style('font-size', '0.85rem')

    chart
        .append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(yScale))
        .selectAll('text')
        .style('font-size', '0.85rem')

    chart
        .append('g')
        .attr('transform', `translate(${margin.left}, 0)`)
        .call(d3.axisLeft(yScale).tickSize(-innerWidth).tickFormat(() => ''))
        .call((g) => g.select('.domain').remove())
        .selectAll('line')
        .attr('stroke', '#e6e8ee')

    chart
        .append('g')
        .attr('transform', `translate(${size.value.width / 2 - 24}, ${size.value.height - margin.bottom + 75})`)
        .append('text')
        .text('Book Length (Pages)')
        .style('font-size', '0.95rem')
        .style('font-weight', 'bold')

    chart
        .append('g')
        .attr('transform', `translate(${margin.left / 2 - 14}, ${size.value.height / 2}) rotate(-90)`)
        .append('text')
        .text('Rating')
        .style('font-size', '0.95rem')
        .style('font-weight', 'bold')

    const boxWidth = xScale.bandwidth()
    const baselineY = margin.top + innerHeight

    const whiskers = chart
        .append('g')
        .selectAll('line.whisker')
        .data(stats.value)
        .join('line')
        .attr('class', 'whisker')
        .attr('x1', (d) => (xScale(d.binLabel) ?? 0) + boxWidth / 2)
        .attr('x2', (d) => (xScale(d.binLabel) ?? 0) + boxWidth / 2)
        .attr('y1', (d) => yScale(d.min))
        .attr('y2', (d) => yScale(d.max))
        .attr('stroke', '#4b5563')
        .attr('stroke-width', 1)

    const boxes = chart
        .append('g')
        .selectAll('rect.box')
        .data(stats.value)
        .join('rect')
        .attr('class', 'box')
        .attr('x', (d) => xScale(d.binLabel) ?? 0)
        .attr('y', (d) => yScale(d.q3))
        .attr('width', boxWidth)
        .attr('height', (d) => yScale(d.q1) - yScale(d.q3))
        .attr('fill', (_, i) => pastel[i % pastel.length])
        .attr('stroke', 'rgba(0, 0, 0, 0.25)')
        .on('mouseenter', (event, d) => {
            if (!tooltipSel || !plotContainer.value) return
            tooltipSel
                .style('display', 'block')
                .html(
                    `<div><strong>${d.binLabel}</strong></div>` +
                        `<div>Median: ${d.median.toFixed(2)}</div>` +
                        `<div>Min: ${d.min.toFixed(2)}</div>` +
                        `<div>Max: ${d.max.toFixed(2)}</div>`
                )
            const rect = plotContainer.value.getBoundingClientRect()
            const left = event.clientX - rect.left + 12
            const top = event.clientY - rect.top + 12
            tooltipSel.style('left', `${left}px`).style('top', `${top}px`)
        })
        .on('mousemove', (event) => {
            if (!tooltipSel || !plotContainer.value) return
            const rect = plotContainer.value.getBoundingClientRect()
            const left = event.clientX - rect.left + 12
            const top = event.clientY - rect.top + 12
            tooltipSel.style('left', `${left}px`).style('top', `${top}px`)
        })
        .on('mouseleave', () => {
            if (!tooltipSel) return
            tooltipSel.style('display', 'none')
        })

    const medians = chart
        .append('g')
        .selectAll('line.median')
        .data(stats.value)
        .join('line')
        .attr('class', 'median')
        .attr('x1', (d) => xScale(d.binLabel) ?? 0)
        .attr('x2', (d) => (xScale(d.binLabel) ?? 0) + boxWidth)
        .attr('y1', (d) => yScale(d.median))
        .attr('y2', (d) => yScale(d.median))
        .attr('stroke', '#1f2937')
        .attr('stroke-width', 2)

    const caps = chart
        .append('g')
        .selectAll('line.whisker-cap')
        .data(stats.value.flatMap((d) => [{ binLabel: d.binLabel, value: d.min }, { binLabel: d.binLabel, value: d.max }]))
        .join('line')
        .attr('class', 'whisker-cap')
        .attr('x1', (d) => (xScale(d.binLabel) ?? 0) + boxWidth * 0.2)
        .attr('x2', (d) => (xScale(d.binLabel) ?? 0) + boxWidth * 0.8)
        .attr('y1', (d) => yScale(d.value))
        .attr('y2', (d) => yScale(d.value))
        .attr('stroke', '#4b5563')
        .attr('stroke-width', 1)

    if (isFiltering) {
        const transition = d3.transition().duration(450).ease(d3.easeCubicOut)

        whiskers
            .attr('y1', baselineY)
            .attr('y2', baselineY)
            .transition(transition)
            .attr('y1', (d) => yScale(d.min))
            .attr('y2', (d) => yScale(d.max))

        boxes
            .attr('y', baselineY)
            .attr('height', 0)
            .transition(transition)
            .attr('y', (d) => yScale(d.q3))
            .attr('height', (d) => yScale(d.q1) - yScale(d.q3))

        medians
            .attr('y1', baselineY)
            .attr('y2', baselineY)
            .transition(transition)
            .attr('y1', (d) => yScale(d.median))
            .attr('y2', (d) => yScale(d.median))

        caps
            .attr('y1', baselineY)
            .attr('y2', baselineY)
            .transition(transition)
            .attr('y1', (d) => yScale(d.value))
            .attr('y2', (d) => yScale(d.value))
    }
}

watch(
    [stats, size],
    ([statsVal, sizeVal]) => {
        if (!isEmpty(statsVal) && sizeVal.width > 0 && sizeVal.height > 0) {
            d3.select('#pagecount-boxplot').selectAll('*').remove()
            initChart()
        }
    },
    { deep: true }
)

watch([selectedGenre, allRows], updateStats)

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
            <h2>{{ titleText }}</h2>
            <p>How does rating vary with the length of the book?</p>
        </div>
        <div class="chart-container d-flex" ref="plotContainer">
            <svg id="pagecount-boxplot" width="100%" height="100%"></svg>
            <div ref="tooltip" class="chart-tooltip"></div>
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
    font-size: 1.1rem;
    font-weight: 700;
    color: #121826;
}

.chart-header p {
    margin: 0.25rem 0 0 0;
    font-size: 0.9rem;
    color: #5b6474;
}

.chart-container {
    height: 100%;
    flex: 1 1 auto;
    min-height: 260px;
    background: #ffffff;
    border-radius: 10px;
    border: 1px solid #e6e8ee;
    position: relative;
}

.chart-tooltip {
    position: absolute;
    display: none;
    min-width: 140px;
    padding: 0.5rem 0.65rem;
    background: #111827;
    color: #f9fafb;
    border-radius: 8px;
    font-size: 0.8rem;
    line-height: 1.35;
    pointer-events: none;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.25);
}
</style>
