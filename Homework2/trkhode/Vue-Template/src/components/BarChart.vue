<script setup lang="ts">
import * as d3 from 'd3'
import { debounce, isEmpty } from 'lodash'
import { storeToRefs } from 'pinia'
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'

import { Bar, ComponentSize, Margin } from '../types'
import { useDashboardStore } from '../stores/dashboardStore'

interface GenreBar extends Bar {
    genre: string
    adapted: number
    notAdapted: number
    total: number
}

type RatingBucket = '4.5-5.0' | '4.0-4.49' | '3.5-3.99' | '<3.5' | 'Unknown'

interface RawRow {
    genre: string
    adapted: boolean
    age: 'Children' | 'Young Adult' | 'Adult'
    rating: RatingBucket
    year: number | null
}

const bars = ref<GenreBar[]>([])
const rawRows = ref<RawRow[]>([])
const coveragePercent = ref(0)
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 170, right: 40, top: 30, bottom: 60 }

const barContainer = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)
const tooltipRef = ref<HTMLDivElement | null>(null)

const dashboardStore = useDashboardStore()
const { selectedGenre, selectedAudience, selectedAdapted, selectedRating } = storeToRefs(dashboardStore)

const OTHER_GENRES_LIMIT = 8

function normalizeAge(value: string): 'Children' | 'Young Adult' | 'Adult' {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'children') return 'Children'
    if (normalized === 'young adult') return 'Young Adult'
    return 'Adult'
}

function getRatingBucket(value: string): RatingBucket {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return 'Unknown'
    if (parsed >= 4.5) return '4.5-5.0'
    if (parsed >= 4.0) return '4.0-4.49'
    if (parsed >= 3.5) return '3.5-3.99'
    return '<3.5'
}

function getTopGenres(rows: RawRow[], limit: number) {
    return d3
        .rollups(
            rows,
            (v) => v.length,
            (d) => d.genre
        )
        .sort((a, b) => d3.descending(a[1], b[1]))
        .slice(0, limit)
        .map(([genre]) => genre)
}

function applyFilters(rows: RawRow[]) {
    let filtered = rows

    if (selectedAudience.value) {
        filtered = filtered.filter((d) => d.age === selectedAudience.value)
    }

    if (selectedAdapted.value) {
        const isAdapted = selectedAdapted.value === 'Adapted'
        filtered = filtered.filter((d) => d.adapted === isAdapted)
    }

    if (selectedRating.value) {
        filtered = filtered.filter((d) => d.rating === selectedRating.value)
    }

    if (selectedGenre.value) {
        if (selectedGenre.value === 'Other genres') {
            const topGenres = getTopGenres(filtered, OTHER_GENRES_LIMIT)
            filtered = filtered.filter((d) => !topGenres.includes(d.genre))
        } else {
            filtered = filtered.filter((d) => d.genre === selectedGenre.value)
        }
    }

    return filtered
}

function computeBars() {
    if (rawRows.value.length === 0) return
    const filtered = applyFilters(rawRows.value)

    const counts = d3.rollups(
        filtered,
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
}

async function read() {
    // Use the dataset that actually ships with the repo
    const dataUrl = new URL('../../data/top_1000_most_swapped_books.csv', import.meta.url).href

    try {
        const rows = await d3.csv(dataUrl)
        const cleaned: RawRow[] = rows
            .map((d) => ({
                genre: (d.genre ?? '').trim(),
                adapted: (d.adapted_to_movie ?? '').trim().toLowerCase() === 'true',
                age: normalizeAge((d.age_category ?? '').trim()),
                rating: getRatingBucket((d.rating_average ?? '').trim()),
                year: Number.isFinite(Number(d.publicationYear)) ? Number(d.publicationYear) : null,
            }))
            .filter((d) => d.genre.length > 0)

        rawRows.value = cleaned
        computeBars()
    } catch (err) {
        console.error('Failed to load top_1000_most_swapped_books.csv for GenreBarChartHorizontal', err)
        bars.value = []
        rawRows.value = []
    }
}

function onResize() {
    const target = barContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chartContainer = d3.select('#genre-bar-horizontal-svg')
    chartContainer.selectAll('*').remove()
    updateChart()
}

function updateChart() {
    if (bars.value.length === 0 || size.value.width === 0 || size.value.height === 0) {
        d3.select('#genre-bar-horizontal-svg').selectAll('*').remove()
        return
    }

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

    // Match Sankey adaptation colors for consistency
    const adaptedColor = '#4caf50'
    const notAdaptedColor = '#c4c4c4'

    const t = chartContainer.transition().duration(500).ease(d3.easeCubicInOut)

    const xAxisGroup = chartContainer.select<SVGGElement>('g.x-axis')
    if (xAxisGroup.empty()) {
        chartContainer.append('g').attr('class', 'x-axis')
    }

    const yAxisGroup = chartContainer.select<SVGGElement>('g.y-axis')
    if (yAxisGroup.empty()) {
        chartContainer.append('g').attr('class', 'y-axis')
    }

    chartContainer
        .select<SVGGElement>('g.x-axis')
        .attr('transform', `translate(0, ${size.value.height - margin.bottom})`)
        .transition(t as any)
        .call(d3.axisBottom(xScale))

    chartContainer
        .select<SVGGElement>('g.y-axis')
        .attr('transform', `translate(${margin.left}, 0)`)
        .transition(t as any)
        .call(d3.axisLeft(yScale))

    chartContainer.selectAll('g.x-axis text, g.y-axis text').style('font-size', '0.9rem')

    const xLabel = chartContainer.select<SVGTextElement>('text.x-label')
    if (xLabel.empty()) {
        chartContainer
            .append('text')
            .attr('class', 'x-label')
            .style('font-size', '1rem')
            .style('font-weight', 'bold')
            .attr('text-anchor', 'middle')
    }

    chartContainer
        .select<SVGTextElement>('text.x-label')
        .attr('transform', `translate(${size.value.width / 2}, ${size.value.height - margin.bottom + 40})`)
        .text('Number of Books')

    const yLabel = chartContainer.select<SVGTextElement>('text.y-label')
    if (yLabel.empty()) {
        chartContainer
            .append('text')
            .attr('class', 'y-label')
            .style('font-size', '1rem')
            .style('font-weight', 'bold')
            .attr('text-anchor', 'middle')
    }

    chartContainer
        .select<SVGTextElement>('text.y-label')
        .attr('transform', `translate(${margin.left - 140}, ${size.value.height / 2}) rotate(-90)`)
        .text('Genre')

    const stack = d3.stack<GenreBar>().keys(['adapted', 'notAdapted'])
    const layers = stack(bars.value)

    const layerGroup = chartContainer
        .selectAll<SVGGElement, d3.Series<GenreBar, 'adapted' | 'notAdapted'>>('g.layer')
        .data(layers, (d: any) => d.key)

    const layerEnter = layerGroup
        .enter()
        .append('g')
        .attr('class', 'layer')
        .attr('fill', (d) => (d.key === 'adapted' ? adaptedColor : notAdaptedColor))

    const mergedLayers = layerEnter.merge(layerGroup as any)

    mergedLayers.attr('fill', (d) => (d.key === 'adapted' ? adaptedColor : notAdaptedColor))

    layerGroup.exit().remove()

    const rects = mergedLayers.selectAll<SVGRectElement, d3.SeriesPoint<GenreBar>>('rect').data(
        (d) => d,
        (d: any) => d.data.genre
    )

    const rectsEnter = rects
        .enter()
        .append('rect')
        .attr('class', 'bar-segment')
        .attr('data-genre', (d) => d.data.genre)
        .attr('y', (d) => yScale(d.data.genre) as number)
        .attr('x', xScale(0))
        .attr('height', yScale.bandwidth())
        .attr('width', 0)
        .attr('stroke', '#000000')
        .attr('stroke-width', 1)

    const rectsMerged = rectsEnter.merge(rects as any)

    rectsMerged
        .transition(t as any)
        .attr('y', (d) => yScale(d.data.genre) as number)
        .attr('x', (d) => xScale(d[0]))
        .attr('height', yScale.bandwidth())
        .attr('width', (d) => xScale(d[1]) - xScale(d[0]))

    rects
        .exit()
        .transition(t as any)
        .attr('width', 0)
        .remove()

    rectsMerged
        .on('mousemove', (event, d) => {
            showTooltip(event, d.data)
            applySelection(d.data.genre)
        })
        .on('mouseleave', () => {
            hideTooltip()
            applySelection()
        })
        .on('click', (_event, d) => {
            dashboardStore.setSelectedGenre(selectedGenre.value === d.data.genre ? null : d.data.genre)
            applySelection()
        })

    const legendX = size.value.width - margin.right - 180
    const legendY = size.value.height - margin.bottom - 50
    const legend = chartContainer.select<SVGGElement>('g.legend')
    if (legend.empty()) {
        chartContainer.append('g').attr('class', 'legend')
    }
    const legendGroup = chartContainer.select<SVGGElement>('g.legend').attr('transform', `translate(${legendX}, ${legendY})`)

    if (legendGroup.selectAll('*').empty()) {
        legendGroup
            .append('rect')
            .attr('x', 0)
            .attr('y', 0)
            .attr('width', 14)
            .attr('height', 14)
            .attr('fill', adaptedColor)
            .attr('stroke', '#000000')

        legendGroup
            .append('text')
            .attr('x', 20)
            .attr('y', 12)
            .style('font-size', '0.9rem')
            .text('Movie Adaption')

        legendGroup
            .append('rect')
            .attr('x', 0)
            .attr('y', 20)
            .attr('width', 14)
            .attr('height', 14)
            .attr('fill', notAdaptedColor)
            .attr('stroke', '#000000')

        legendGroup
            .append('text')
            .attr('x', 20)
            .attr('y', 32)
            .style('font-size', '0.9rem')
            .text('No Movie Adaption')
    }

    rectsMerged.style('cursor', 'pointer')
    applySelection()
}

function showTooltip(event: MouseEvent, data: GenreBar) {
    const tooltip = tooltipRef.value
    const container = barContainer.value
    if (!tooltip || !container) return

    const total = data.total
    const adaptedPct = total > 0 ? (data.adapted / total) * 100 : 0
    const notAdaptedPct = total > 0 ? (data.notAdapted / total) * 100 : 0

    tooltip.innerHTML = `
        <div class="tooltip-title">${data.genre}</div>
        <div class="tooltip-row"><span>Total:</span><strong>${total}</strong></div>
        <div class="tooltip-row"><span>Adapted:</span><strong>${data.adapted} (${adaptedPct.toFixed(1)}%)</strong></div>
        <div class="tooltip-row"><span>Not adapted:</span><strong>${data.notAdapted} (${notAdaptedPct.toFixed(1)}%)</strong></div>
    `

    const rect = container.getBoundingClientRect()
    const x = event.clientX - rect.left + 12
    const y = event.clientY - rect.top + 12

    tooltip.style.opacity = '1'
    tooltip.style.transform = `translate(${x}px, ${y}px)`
}

function hideTooltip() {
    const tooltip = tooltipRef.value
    if (!tooltip) return
    tooltip.style.opacity = '0'
}

function applySelection(genre?: string | null) {
    const current = genre ?? selectedGenre.value
    const rects = d3.select('#genre-bar-horizontal-svg').selectAll<SVGRectElement, any>('rect.bar-segment')
    if (!current || current === 'Other genres') {
        rects.attr('opacity', 1)
        return
    }

    rects.attr('opacity', (d) => (d.data.genre === current ? 1 : 0.2))
}

watch(
    [bars, size],
    ([barsVal, sizeVal]) => {
        if (!isEmpty(barsVal) && sizeVal.width > 0 && sizeVal.height > 0) {
            updateChart()
        }
    },
    { deep: true }
)

watch([selectedGenre, selectedAudience, selectedAdapted, selectedRating], () => {
    computeBars()
    applySelection()
})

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
            <div ref="tooltipRef" class="chart-tooltip"></div>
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
    position: relative;
}

.chart-tooltip {
    position: absolute;
    top: 0;
    left: 0;
    opacity: 0;
    pointer-events: none;
    background: #111827;
    color: #f9fafb;
    padding: 0.6rem 0.75rem;
    border-radius: 10px;
    font-size: 0.85rem;
    min-width: 160px;
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.25);
    transition: opacity 0.15s ease;
    z-index: 3;
}

.chart-tooltip .tooltip-title {
    font-weight: 700;
    margin-bottom: 0.35rem;
}

.chart-tooltip .tooltip-row {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    font-weight: 500;
}
</style>
