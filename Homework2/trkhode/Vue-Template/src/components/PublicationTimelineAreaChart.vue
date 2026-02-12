<script setup lang="ts">
import * as d3 from 'd3'
import { debounce } from 'lodash'
import { storeToRefs } from 'pinia'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDashboardStore } from '../stores/dashboardStore'

interface DecadeStack {
  decade: number
  children: number
  youngAdult: number
  adult: number
  total: number
}

type RatingBucket = '4.5-5.0' | '4.0-4.49' | '3.5-3.99' | '<3.5' | 'Unknown'

interface RawRow {
  genre: string
  age: 'Children' | 'Young Adult' | 'Adult'
  adapted: boolean
  rating: RatingBucket
  year: number | null
}

const series = ref<DecadeStack[]>([])
const displaySeries = ref<DecadeStack[]>([])
const rawRows = ref<RawRow[]>([])
const size = ref({ width: 0, height: 0 })
const margin = { top: 56, right: 32, bottom: 72, left: 72 }
const container = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)
const yearSpan = ref('')
const tooltipRef = ref<HTMLDivElement | null>(null)

const dashboardStore = useDashboardStore()
const { selectedGenre, selectedAudience, selectedAdapted, selectedRating } = storeToRefs(dashboardStore)

const colors = {
  children: '#1e88e5', // darker blue for contrast
  youngAdult: '#8e6ac8', // purple for young adult
  adult: '#ffb703', // amber
}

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

function computeSeries() {
  if (rawRows.value.length === 0) return
  const filtered = applyFilters(rawRows.value)

  if (filtered.length === 0) {
    series.value = []
    displaySeries.value = []
    yearSpan.value = ''
    return
  }

  const minYear = d3.min(filtered, (d) => d.year!)!
  const maxYear = d3.max(filtered, (d) => d.year!)!

  const byDecade = d3.rollups(
    filtered,
    (group) => ({
      children: group.filter((d) => d.age.toLowerCase() === 'children').length,
      youngAdult: group.filter((d) => d.age.toLowerCase() === 'young adult').length,
      adult: group.filter((d) => d.age.toLowerCase() === 'adult').length,
    }),
    (d) => Math.floor(d.year! / 10) * 10
  )

  const aggregated = byDecade
    .map(([decade, counts]) => ({
      decade,
      children: counts.children,
      youngAdult: counts.youngAdult,
      adult: counts.adult,
      total: counts.children + counts.youngAdult + counts.adult,
    }))
    .sort((a, b) => d3.ascending(a.decade, b.decade))

  series.value = aggregated

  const maxDecade = d3.max(aggregated, (d) => d.decade) ?? 0
  const minDecade = d3.min(aggregated, (d) => d.decade) ?? 0
  const focusSpan = 170
  const focusStart = Math.max(minDecade, maxDecade - focusSpan)
  displaySeries.value = aggregated.filter((d) => d.decade >= focusStart)

  const displayedMin = d3.min(displaySeries.value, (d) => d.decade) ?? minDecade
  const displayedMax = d3.max(displaySeries.value, (d) => d.decade) ?? maxDecade
  yearSpan.value = `${displayedMin}–${displayedMax + 9}`
}

async function read() {
  const dataUrl = new URL('../../data/top_1000_most_swapped_books.csv', import.meta.url).href
  try {
    const rows = await d3.csv(dataUrl)

    const cleaned: RawRow[] = rows
      .map((d) => {
        const year = Number(d.publicationYear)
        const age = normalizeAge((d.age_category ?? '').trim())
        return {
          year: Number.isFinite(year) ? year : null,
          age,
          genre: (d.genre ?? '').trim(),
          adapted: (d.adapted_to_movie ?? '').trim().toLowerCase() === 'true',
          rating: getRatingBucket((d.rating_average ?? '').trim()),
        }
      })
      .filter((d) => d.year !== null && d.age.length > 0 && d.genre.length > 0)

    rawRows.value = cleaned
    computeSeries()
  } catch (err) {
    console.error('Failed to load data for publication timeline', err)
    series.value = []
    displaySeries.value = []
    rawRows.value = []
  }
}

function onResize() {
  const el = container.value
  if (!el) return
  size.value = { width: el.clientWidth, height: el.clientHeight }
}

function render() {
  if (displaySeries.value.length === 0 || size.value.width === 0 || size.value.height === 0) {
    d3.select('#publication-area-svg').selectAll('*').remove()
    return
  }

  const svg = d3.select<SVGSVGElement, unknown>('#publication-area-svg')

  const xDomain: [number, number] = [
    d3.min(displaySeries.value, (d) => d.decade)!,
    d3.max(displaySeries.value, (d) => d.decade)! + 10,
  ]
  const yMax = d3.max(displaySeries.value, (d) => d.total)! || 1

  const xScale = d3
    .scaleLinear()
    .domain(xDomain)
    .range([margin.left, size.value.width - margin.right])

  const yScale = d3
    .scaleLinear()
    .domain([0, yMax])
    .nice()
    .range([size.value.height - margin.bottom, margin.top])

  const stackGen = d3
    .stack<DecadeStack>()
    .keys(['children', 'youngAdult', 'adult'] as const)
    .order(d3.stackOrderNone)
    .offset(d3.stackOffsetNone)

  const stacked = stackGen(displaySeries.value)

  const area = d3
    .area<d3.SeriesPoint<DecadeStack>>()
    .x((d) => xScale(d.data.decade))
    .y0((d) => yScale(d[0]))
    .y1((d) => yScale(d[1]))
    .curve(d3.curveMonotoneX)

  const t = svg.transition().duration(500).ease(d3.easeCubicInOut)

  const xAxisGroup = svg.select<SVGGElement>('g.x-axis')
  if (xAxisGroup.empty()) {
    svg.append('g').attr('class', 'x-axis')
  }

  const yAxisGroup = svg.select<SVGGElement>('g.y-axis')
  if (yAxisGroup.empty()) {
    svg.append('g').attr('class', 'y-axis')
  }

  svg
    .select<SVGGElement>('g.x-axis')
    .attr('transform', `translate(0, ${size.value.height - margin.bottom})`)
    .transition(t as any)
    .call(
      d3
        .axisBottom(xScale)
        .ticks(8)
        .tickFormat((d) => `${d}s`)
    )

  svg
    .select<SVGGElement>('g.y-axis')
    .attr('transform', `translate(${margin.left}, 0)`)
    .transition(t as any)
    .call(d3.axisLeft(yScale).ticks(6))

  svg.selectAll('g.x-axis text, g.y-axis text').style('font-size', '0.9rem')

  const gridGroup = svg.select<SVGGElement>('g.grid')
  if (gridGroup.empty()) {
    svg.append('g').attr('class', 'grid')
  }

  svg
    .select<SVGGElement>('g.grid')
    .attr('transform', `translate(${margin.left}, 0)`)
    .transition(t as any)
    .call(
      d3
        .axisLeft(yScale)
        .ticks(6)
        .tickSize(-(size.value.width - margin.left - margin.right))
        .tickFormat(() => '')
    )
    .selection()
    .selectAll('line')
    .attr('stroke', '#e6e8ee')

  const areaLayer = svg.select<SVGGElement>('g.area-layer')
  if (areaLayer.empty()) {
    svg.append('g').attr('class', 'area-layer')
  }

  const baseArea = d3
    .area<d3.SeriesPoint<DecadeStack>>()
    .x((d) => xScale(d.data.decade))
    .y0(yScale(0))
    .y1(yScale(0))
    .curve(d3.curveMonotoneX)

  const areaPaths = svg
    .select<SVGGElement>('g.area-layer')
    .selectAll<SVGPathElement, d3.Series<DecadeStack, 'children' | 'youngAdult' | 'adult'>>('path')
    .data(stacked, (d: any) => d.key)

  const areaEnter = areaPaths
    .enter()
    .append('path')
    .attr('fill', (d) => {
      if (d.key === 'children') return colors.children
      if (d.key === 'youngAdult') return colors.youngAdult
      return colors.adult
    })
    .attr('stroke', '#111')
    .attr('stroke-width', 0.6)
    .attr('opacity', 0.95)
    .attr('d', baseArea as any)

  areaEnter
    .merge(areaPaths as any)
    .transition(t as any)
    .attr('d', area as any)

  areaPaths.exit().transition(t as any).attr('opacity', 0).remove()

  // Title
  const title = svg.select<SVGTextElement>('text.chart-title')
  if (title.empty()) {
    svg.append('text').attr('class', 'chart-title').attr('font-size', '1.2rem').attr('font-weight', '700')
  }

  svg
    .select<SVGTextElement>('text.chart-title')
    .attr('x', margin.left)
    .attr('y', margin.top - 20)
    .text('Publication timeline by audience')

  // Subtitle
  const subtitle = svg.select<SVGTextElement>('text.chart-subtitle')
  if (subtitle.empty()) {
    svg.append('text').attr('class', 'chart-subtitle').attr('font-size', '0.9rem').attr('fill', '#5b6474')
  }

  svg
    .select<SVGTextElement>('text.chart-subtitle')
    .attr('x', margin.left)
    .attr('y', margin.top - 4)
    .text(`Books ${yearSpan.value}`)

  // Axis labels
  const xLabel = svg.select<SVGTextElement>('text.axis-label-x')
  if (xLabel.empty()) {
    svg.append('text').attr('class', 'axis-label-x').attr('text-anchor', 'middle').attr('font-size', '1rem').attr('font-weight', '600')
  }

  svg
    .select<SVGTextElement>('text.axis-label-x')
    .attr('x', (margin.left + size.value.width - margin.right) / 2)
    .attr('y', size.value.height - 16)
    .text('Publication decade')

  const yLabel = svg.select<SVGTextElement>('text.axis-label-y')
  if (yLabel.empty()) {
    svg.append('text').attr('class', 'axis-label-y').attr('text-anchor', 'middle').attr('font-size', '1rem').attr('font-weight', '600')
  }

  svg
    .select<SVGTextElement>('text.axis-label-y')
    .attr('transform', `translate(${margin.left - 46}, ${(margin.top + size.value.height - margin.bottom) / 2}) rotate(-90)`)
    .text('Number of books')

  // Legend
  const legend = svg.select<SVGGElement>('g.legend')
  if (legend.empty()) {
    const legendGroup = svg.append('g').attr('class', 'legend')
    legendGroup
      .append('rect')
      .attr('class', 'legend-bg')
      .attr('x', -12)
      .attr('y', -8)
      .attr('width', 240)
      .attr('height', 46)
      .attr('rx', 6)
      .attr('fill', 'rgba(255,255,255,0.9)')
      .attr('stroke', '#d3d6dd')
      .attr('stroke-width', 0.8)
  }

  const legendGroup = svg
    .select<SVGGElement>('g.legend')
    .attr('transform', `translate(${size.value.width - margin.right - 240}, ${margin.top - 40})`)

  const entries = [
    { key: 'Children', color: colors.children },
    { key: 'Young Adult', color: colors.youngAdult },
    { key: 'Adult', color: colors.adult },
  ]

  const legendItems = legendGroup.selectAll('g.legend-item').data(entries, (d: any) => d.key)

  const legendEnter = legendItems.enter().append('g').attr('class', 'legend-item')
  legendEnter.append('rect').attr('width', 14).attr('height', 14).attr('stroke', '#111')
  legendEnter.append('text').attr('x', 20).attr('y', 12).attr('font-size', '0.9rem')

  const legendPositions = [
    { x: 0, y: 0 },     // Children
    { x: 120, y: 0 },   // Young Adult
    { x: 0, y: 20 },    // Adult (second row)
  ]

  legendEnter
    .merge(legendItems as any)
    .attr('transform', (_d, i) => {
      const pos = legendPositions[i] ?? { x: i * 100, y: 0 }
      return `translate(${pos.x}, ${pos.y})`
    })

  legendEnter
    .merge(legendItems as any)
    .select('rect')
    .attr('fill', (d) => d.color)

  legendEnter
    .merge(legendItems as any)
    .select('text')
    .text((d) => d.key)

  svg.selectAll('g.hover-group, rect.hover-overlay').remove()

  const hoverGroup = svg.append('g').attr('class', 'hover-group').style('pointer-events', 'none')
  const hoverLine = hoverGroup
    .append('line')
    .attr('y1', margin.top)
    .attr('y2', size.value.height - margin.bottom)
    .attr('stroke', '#111827')
    .attr('stroke-width', 1)
    .attr('stroke-dasharray', '4 4')
    .attr('opacity', 0)

  const overlay = svg
    .append('rect')
    .attr('class', 'hover-overlay')
    .attr('x', margin.left)
    .attr('y', margin.top)
    .attr('width', size.value.width - margin.left - margin.right)
    .attr('height', size.value.height - margin.top - margin.bottom)
    .attr('fill', 'transparent')
    .style('cursor', 'crosshair')

  const bisect = d3.bisector((d: DecadeStack) => d.decade).left

  function showTooltip(event: MouseEvent, data: DecadeStack) {
    const tooltip = tooltipRef.value
    const chart = container.value
    if (!tooltip || !chart) return
    const total = data.total
    const childPct = total > 0 ? (data.children / total) * 100 : 0
    const youngAdultPct = total > 0 ? (data.youngAdult / total) * 100 : 0
    const adultPct = total > 0 ? (data.adult / total) * 100 : 0

    tooltip.innerHTML = `
      <div class="tooltip-title">${data.decade}s</div>
      <div class="tooltip-row"><span>Total:</span><strong>${total}</strong></div>
      <div class="tooltip-row"><span>Children:</span><strong>${data.children} (${childPct.toFixed(1)}%)</strong></div>
      <div class="tooltip-row"><span>Young Adult:</span><strong>${data.youngAdult} (${youngAdultPct.toFixed(1)}%)</strong></div>
      <div class="tooltip-row"><span>Adult:</span><strong>${data.adult} (${adultPct.toFixed(1)}%)</strong></div>
    `

    const rect = chart.getBoundingClientRect()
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

  overlay
    .on('mousemove', (event: MouseEvent) => {
      const [mx] = d3.pointer(event, svg.node() as SVGSVGElement)
      const x0 = xScale.invert(mx)
      const idx = bisect(displaySeries.value, x0)
      const d0 = displaySeries.value[idx - 1]
      const d1 = displaySeries.value[idx]
      const d =
        !d0
          ? d1
          : !d1
            ? d0
            : x0 - d0.decade > d1.decade - x0
              ? d1
              : d0

      if (!d) return

      const x = xScale(d.decade)
      hoverLine.attr('x1', x).attr('x2', x).attr('opacity', 1)
      showTooltip(event, d)
    })
    .on('mouseleave', () => {
      hoverLine.attr('opacity', 0)
      hideTooltip()
    })
}

const debouncedResize = debounce(onResize, 120)

onMounted(() => {
  read()
  if (container.value) {
    resizeObserver.value = new ResizeObserver(() => onResize())
    resizeObserver.value.observe(container.value)
  }
  window.addEventListener('resize', debouncedResize)
  onResize()
})

onBeforeUnmount(() => {
  resizeObserver.value?.disconnect()
  window.removeEventListener('resize', debouncedResize)
})

watch([series, size], () => render(), { deep: true })
watch([selectedGenre, selectedAudience, selectedAdapted, selectedRating], () => {
  computeSeries()
})
</script>

<template>
  <div class="chart-wrapper">
    <div class="chart-header">
      <h2>When were these books published?</h2>
      <p>Stacked area shows counts by audience (Children, Young Adult, Adult) over decades. Hover for details.</p>
    </div>
    <div class="chart-container" ref="container">
      <svg id="publication-area-svg" width="100%" height="100%"></svg>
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
