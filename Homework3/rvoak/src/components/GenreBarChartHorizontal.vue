<script setup lang="ts">
import * as d3 from 'd3'
import { debounce, isEmpty } from 'lodash'
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { useStore } from '../stores/exampleStore'

import { Bar, ComponentSize, Margin } from '../types'

interface GenreBar extends Bar {
    genreRaw: string
    genreLabel: string
    adapted: number
    notAdapted: number
    total: number
}

const bars = ref<GenreBar[]>([])
const allBars = ref<GenreBar[]>([])
const coveragePercent = ref(0)
const subsetTotal = ref(0)
const overallTotal = ref(0)
const store = useStore()
const activeGenre = computed(() => store.genreFilter)
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 170, right: 40, top: 30, bottom: 60 }

const barContainer = ref<HTMLElement | null>(null)
const tooltip = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)
const displayMode = ref<'top' | 'bottom'>('top')
const displayCount = ref(30)
const showBreakdown = ref(true)
const lastBreakdown = ref(showBreakdown.value)

const maxCount = computed(() => allBars.value.length)
const normalizedCount = computed(() => {
    const max = maxCount.value
    if (max === 0) return 0
    const raw = Number.isFinite(displayCount.value) ? Math.floor(displayCount.value) : 1
    return Math.min(Math.max(raw, 1), max)
})
const headerTitle = computed(() => {
    if (normalizedCount.value === 0) return 'Genres'
    return `${displayMode.value === 'top' ? 'Top' : 'Bottom'} ${normalizedCount.value} Genres`
})
const coverageLabel = computed(() => {
    if (overallTotal.value === 0) return 'Covers 0 books (0.0% of total)'
    return `Covers ${subsetTotal.value} books (${coveragePercent.value.toFixed(1)}% of total)`
})

async function read() {
    const rows = await d3.csv('../../data/top_1000_most_swapped_books.csv')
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

    const labelOverrides = new Map([['Historiographic Metafiction', 'Hist. Metafiction']])

    const sorted = counts
        .map(([genre, count]) => ({
            genreRaw: genre,
            genreLabel: labelOverrides.get(genre) ?? genre,
            adapted: count.adapted,
            notAdapted: count.notAdapted,
            total: count.adapted + count.notAdapted,
            value: count.adapted + count.notAdapted,
        }))
        .sort((a, b) => d3.descending(a.total, b.total))

    allBars.value = sorted
}

function updateBars() {
    const max = maxCount.value
    if (max === 0) {
        bars.value = []
        coveragePercent.value = 0
        subsetTotal.value = 0
        overallTotal.value = 0
        return
    }
    const count = normalizedCount.value
    const totalCount = d3.sum(allBars.value, (d) => d.total)
    const sliced =
        displayMode.value === 'top'
            ? allBars.value.slice(0, count)
            : allBars.value.slice(-count).slice().sort((a, b) => d3.ascending(a.total, b.total))
    const subsetCount = d3.sum(sliced, (d) => d.total)
    overallTotal.value = totalCount
    subsetTotal.value = subsetCount
    coveragePercent.value = totalCount > 0 ? (subsetCount / totalCount) * 100 : 0
    bars.value = sliced
}

function onResize() {
    const target = barContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chartContainer = d3.select('#genre-bar-horizontal-svg')
    const xMax = d3.max(bars.value, (d) => d.total) ?? 0
    const yCategories: string[] = bars.value.map((d) => d.genreLabel)
    const toggled = lastBreakdown.value !== showBreakdown.value
    const transition = d3.transition().duration(450).ease(d3.easeCubicOut)
    const tooltipSel = tooltip.value ? d3.select(tooltip.value) : null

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
    const adaptedColor = pastel[0]
    const notAdaptedColor = pastel[2] ?? pastel[1]

    const xAxis = d3.axisBottom(xScale)
    if (displayMode.value === 'bottom') {
        xAxis.tickValues([1, 2, 3]).tickFormat(d3.format('d'))
    }

    chartContainer
        .append('g')
        .attr('transform', `translate(0, ${size.value.height - margin.bottom})`)
        .call(xAxis)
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

    const layerGroups = chartContainer
        .append('g')
        .selectAll<SVGGElement, d3.Series<GenreBar, 'adapted' | 'notAdapted'>>('g.layer')
        .data(layers, (d) => (d as d3.Series<GenreBar, 'adapted' | 'notAdapted'>).key)
        .join('g')
        .attr('class', (d) => `layer layer-${d.key}`)
        .attr('fill', (d) => (d.key === 'adapted' ? adaptedColor : notAdaptedColor))

    const stackedX = (d: d3.SeriesPoint<GenreBar>) => xScale(d[0])
    const stackedWidth = (d: d3.SeriesPoint<GenreBar>) => xScale(d[1]) - xScale(d[0])
    const collapsedX = (d: d3.SeriesPoint<GenreBar>, key: string) =>
        key === 'adapted' ? xScale(0) : xScale(d.data.total)
    const collapsedWidth = (d: d3.SeriesPoint<GenreBar>, key: string) =>
        key === 'adapted' ? xScale(d.data.total) - xScale(0) : 0
    const isSelectedGenre = (genre: string) => !activeGenre.value || activeGenre.value === genre

    layerGroups.each(function (layer) {
        const key = layer.key
        const fromStacked = toggled ? lastBreakdown.value : showBreakdown.value
        const toStacked = showBreakdown.value
        const initialX = fromStacked ? stackedX : (d: d3.SeriesPoint<GenreBar>) => collapsedX(d, key)
        const initialWidth = fromStacked ? stackedWidth : (d: d3.SeriesPoint<GenreBar>) => collapsedWidth(d, key)
        const initialOpacity =
            fromStacked || key === 'adapted' ? 1 : 0
        const targetX = toStacked ? stackedX : (d: d3.SeriesPoint<GenreBar>) => collapsedX(d, key)
        const targetWidth = toStacked ? stackedWidth : (d: d3.SeriesPoint<GenreBar>) => collapsedWidth(d, key)
        const targetOpacity = toStacked || key === 'adapted' ? 1 : 0

        const rects = d3
            .select(this)
            .selectAll('rect')
            .data(layer, (d) => (d as d3.SeriesPoint<GenreBar>).data.genreRaw)
            .join('rect')
            .attr('y', (d) => yScale(d.data.genreLabel) as number)
            .attr('x', initialX)
            .attr('height', yScale.bandwidth())
            .attr('width', initialWidth)
            .attr('stroke', '#000000')
            .attr('stroke-width', (d) => (activeGenre.value === d.data.genreRaw ? 2.5 : 1))
            .attr('opacity', (d) => (isSelectedGenre(d.data.genreRaw) ? initialOpacity : 0.25))
            .style('cursor', 'pointer')
            .on('mouseenter', (event, d) => {
                if (!tooltipSel || !barContainer.value) return
                const value = Math.max(0, d[1] - d[0])
                tooltipSel
                    .style('display', 'block')
                    .html(
                        `<div><strong>${d.data.genreLabel}</strong></div>` +
                            `<div>${key === 'adapted' ? 'Adapted' : 'Not adapted'}: ${Math.round(value)} books</div>`
                    )
                const rect = barContainer.value.getBoundingClientRect()
                const left = event.clientX - rect.left + 12
                const top = event.clientY - rect.top + 12
                tooltipSel.style('left', `${left}px`).style('top', `${top}px`)
            })
            .on('mousemove', (event) => {
                if (!tooltipSel || !barContainer.value) return
                const rect = barContainer.value.getBoundingClientRect()
                const left = event.clientX - rect.left + 12
                const top = event.clientY - rect.top + 12
                tooltipSel.style('left', `${left}px`).style('top', `${top}px`)
            })
            .on('mouseleave', () => {
                if (!tooltipSel) return
                tooltipSel.style('display', 'none')
            })
            .on('click', (_, d) => {
                store.toggleGenreFilter(d.data.genreRaw)
            })

        if (toggled) {
            rects
                .transition(transition)
                .attr('x', targetX)
                .attr('width', targetWidth)
                .attr('opacity', (d) => (isSelectedGenre(d.data.genreRaw) ? targetOpacity : 0.25))
        } else {
            rects
                .attr('x', targetX)
                .attr('width', targetWidth)
                .attr('opacity', (d) => (isSelectedGenre(d.data.genreRaw) ? targetOpacity : 0.25))
        }
    })

    const shouldRenderLegend = showBreakdown.value || (toggled && lastBreakdown.value && !showBreakdown.value)
    if (shouldRenderLegend) {
        const legendWidth = 260
        const legendX = size.value.width - margin.right - legendWidth
        const legendY = Math.max(0, margin.top - 16)
        const legend = chartContainer.append('g')

        const legendFromY = showBreakdown.value ? legendY - 10 : legendY
        const legendToY = showBreakdown.value ? legendY : legendY - 10
        const legendFromOpacity = showBreakdown.value ? 0 : 1
        const legendToOpacity = showBreakdown.value ? 1 : 0

        legend
            .attr('transform', `translate(${legendX}, ${legendFromY})`)
            .attr('opacity', legendFromOpacity)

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

        const secondX = 150
        legend
            .append('rect')
            .attr('x', secondX)
            .attr('y', 0)
            .attr('width', 14)
            .attr('height', 14)
            .attr('fill', notAdaptedColor)
            .attr('stroke', '#000000')

        legend
            .append('text')
            .attr('x', secondX + 20)
            .attr('y', 12)
            .style('font-size', '0.9rem')
            .text('No Movie Adaption')

        if (toggled) {
            legend
                .transition(transition)
                .attr('transform', `translate(${legendX}, ${legendToY})`)
                .attr('opacity', legendToOpacity)
                .on('end', () => {
                    if (!showBreakdown.value) legend.remove()
                })
        } else {
            legend.attr('transform', `translate(${legendX}, ${legendY})`).attr('opacity', showBreakdown.value ? 1 : 0)
            if (!showBreakdown.value) legend.remove()
        }
    }

    if (!showBreakdown.value) {
        chartContainer
            .append('g')
            .attr('class', 'total-bars')
            .selectAll('rect')
            .data(bars.value)
            .join('rect')
            .attr('y', (d) => yScale(d.genreLabel) as number)
            .attr('x', xScale(0))
            .attr('height', yScale.bandwidth())
            .attr('width', (d) => xScale(d.total) - xScale(0))
            .attr('fill', adaptedColor)
            .attr('stroke', '#000000')
            .attr('stroke-width', (d) => (activeGenre.value === d.genreRaw ? 2.5 : 1))
            .attr('opacity', (d) => {
                const base = toggled && lastBreakdown.value ? 0 : 1
                return isSelectedGenre(d.genreRaw) ? base : 0.25
            })
            .style('cursor', 'pointer')
            .on('mouseenter', (event, d) => {
                if (!tooltipSel || !barContainer.value) return
                tooltipSel
                    .style('display', 'block')
                    .html(`<div><strong>${d.genreLabel}</strong></div><div>Total: ${d.total} books</div>`)
                const rect = barContainer.value.getBoundingClientRect()
                const left = event.clientX - rect.left + 12
                const top = event.clientY - rect.top + 12
                tooltipSel.style('left', `${left}px`).style('top', `${top}px`)
            })
            .on('mousemove', (event) => {
                if (!tooltipSel || !barContainer.value) return
                const rect = barContainer.value.getBoundingClientRect()
                const left = event.clientX - rect.left + 12
                const top = event.clientY - rect.top + 12
                tooltipSel.style('left', `${left}px`).style('top', `${top}px`)
            })
            .on('mouseleave', () => {
                if (!tooltipSel) return
                tooltipSel.style('display', 'none')
            })
            .on('click', (_, d) => {
                store.toggleGenreFilter(d.genreRaw)
            })
            .call((selection) => {
                if (toggled && lastBreakdown.value) {
                    selection.transition(transition).attr('opacity', 1)
                }
            })
    }

    lastBreakdown.value = showBreakdown.value
}

watch(
    [bars, size, activeGenre],
    ([barsVal, sizeVal]) => {
        if (!isEmpty(barsVal) && sizeVal.width > 0 && sizeVal.height > 0) {
            d3.select('#genre-bar-horizontal-svg').selectAll('*').remove()
            initChart()
        }
    },
    { deep: true }
)

watch([allBars, displayMode, displayCount, showBreakdown], () => {
    if (maxCount.value > 0) {
        if (normalizedCount.value !== displayCount.value) {
            displayCount.value = normalizedCount.value
        }
    }
    updateBars()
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
            <div>
                <h2>Genre Overview</h2>
                <!-- <p>Which are the most popular book genres?</p> -->
                <p>{{ coverageLabel }}</p>
                <p><b>Click Genre to Filter!</b></p>
            </div>
            <div class="header-controls">
                <div class="controls-grid">
                    <div class="controls-left">
                        <VBtnToggle v-model="displayMode" class="mode-toggle" density="compact" divided>
                            <VBtn value="top">Top</VBtn>
                            <VBtn value="bottom">Bottom</VBtn>
                        </VBtnToggle>
                    </div>
                    <div class="controls-right">
                        <VTextField
                            v-model.number="displayCount"
                            class="count-input"
                            label="Limit"
                            type="number"
                            min="1"
                            :max="maxCount"
                            density="compact"
                            hide-details
                        />
                    </div>
                    <div class="controls-left">
                        <VSwitch
                            v-model="showBreakdown"
                            label="Movie Adaptation Breakdown"
                            class="breakdown-toggle"
                            density="compact"
                            color="primary"
                            hide-details
                            inset
                        />
                    </div>
                </div>
            </div>
        </div>
        <div class="chart-container d-flex" ref="barContainer">
            <svg id="genre-bar-horizontal-svg" width="100%" height="100%"></svg>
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
    font-size: 1.3rem;
    font-weight: 700;
    color: #121826;
}

.chart-header p {
    margin: 0.25rem 0 0 0;
    font-size: 0.95rem;
    color: #5b6474;
}

.chart-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
}

.header-controls {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
}

.controls-grid {
    display: grid;
    grid-template-columns: auto auto;
    column-gap: 1rem;
    row-gap: 0.5rem;
    align-items: start;
}

.controls-left {
    display: flex;
    align-items: center;
}

.controls-right {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.35rem;
}

.count-input {
    max-width: 90px;
    margin-top: 0;
}

.mode-toggle {
    white-space: nowrap;
}

:deep(.breakdown-toggle .v-label) {
    font-size: 0.85rem;
    color: #4b5563;
}

:deep(.breakdown-toggle .v-selection-control__input) {
    color: #1f2937;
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
