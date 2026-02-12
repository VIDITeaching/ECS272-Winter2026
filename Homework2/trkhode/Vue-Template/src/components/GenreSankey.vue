<script setup lang="ts">
import * as d3 from 'd3'
import { sankey, sankeyLinkHorizontal, sankeyJustify } from 'd3-sankey'
import { debounce } from 'lodash'
import { storeToRefs } from 'pinia'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDashboardStore } from '../stores/dashboardStore'

type NodeGroup = 'genre' | 'audience' | 'rating' | 'adapted'

type NodeDatum = {
  name: string
  group: NodeGroup
}

type LinkDatum = {
  source: string
  target: string
  value: number
}

type RatingBucket = '4.5-5.0' | '4.0-4.49' | '3.5-3.99' | '<3.5' | 'Unknown'

const nodes = ref<NodeDatum[]>([])
const links = ref<LinkDatum[]>([])
const totalCount = ref(0)
const rawRows = ref<Array<{ genre: string; age: 'Children' | 'Young Adult' | 'Adult'; adapted: boolean; rating: RatingBucket }>>([])

const size = ref({ width: 0, height: 0 })
const margin = { top: 56, right: 48, bottom: 32, left: 48 }
const container = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)
const tooltipRef = ref<HTMLDivElement | null>(null)

const dashboardStore = useDashboardStore()
const { selectedGenre, selectedAudience, selectedAdapted, selectedRating } = storeToRefs(dashboardStore)

const audienceColors: Record<string, string> = {
  Children: '#1e88e5', // darker blue
  'Young Adult': '#8e6ac8',
  Adult: '#ffb703',
}
const adaptedColors: Record<string, string> = {
  Adapted: '#4caf50',
  'Not adapted': '#c4c4c4',
}
const ratingColor = '#cbd5e1'

const GENRE_LIMIT = 8

function normalizeAge(age: string): 'Children' | 'Young Adult' | 'Adult' {
  const normalized = age.trim().toLowerCase()
  if (normalized === 'children') return 'Children'
  if (normalized === 'young adult') return 'Young Adult'
  return 'Adult'
}

function normalizeAdapted(val: string) {
  return val.toLowerCase() === 'true' ? 'Adapted' : 'Not adapted'
}

function getRatingBucket(value: string): RatingBucket {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return 'Unknown'
  if (parsed >= 4.5) return '4.5-5.0'
  if (parsed >= 4.0) return '4.0-4.49'
  if (parsed >= 3.5) return '3.5-3.99'
  return '<3.5'
}

function getTopGenres(rows: Array<{ genre: string }>, limit: number) {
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

function applyFilters(rows: Array<{ genre: string; age: 'Children' | 'Young Adult' | 'Adult'; adapted: boolean; rating: RatingBucket }>) {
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
      const topGenres = getTopGenres(filtered, GENRE_LIMIT)
      filtered = filtered.filter((d) => !topGenres.includes(d.genre))
    } else {
      filtered = filtered.filter((d) => d.genre === selectedGenre.value)
    }
  }

  return filtered
}

function computeGraph() {
  if (rawRows.value.length === 0) return
  const filtered = applyFilters(rawRows.value)

  totalCount.value = filtered.length

  if (filtered.length === 0) {
    nodes.value = []
    links.value = []
    return
  }

  // Determine top genres and bucket the rest as "Other genres"
  const genreCounts = d3
    .rollups(
      filtered,
      (v) => v.length,
      (d) => d.genre
    )
    .sort((a, b) => d3.descending(a[1], b[1]))

  const topGenres = genreCounts.slice(0, GENRE_LIMIT).map(([g]) => g)
  const genreSet = new Set(topGenres)
  const hasOther = genreCounts.length > GENRE_LIMIT

  function mappedGenre(g: string) {
    return genreSet.has(g) ? g : 'Other genres'
  }

  // Build nodes
  const genreNodes: NodeDatum[] = topGenres.map((g) => ({ name: g, group: 'genre' }))
  if (hasOther) genreNodes.push({ name: 'Other genres', group: 'genre' })

  const audienceNodes: NodeDatum[] = [
    { name: 'Children', group: 'audience' },
    { name: 'Young Adult', group: 'audience' },
    { name: 'Adult', group: 'audience' },
  ]

  const ratingOrder: RatingBucket[] = ['4.5-5.0', '4.0-4.49', '3.5-3.99', '<3.5', 'Unknown']
  const ratingCounts = d3.rollups(
    filtered,
    (v) => v.length,
    (d) => d.rating
  )
  const ratingSet = new Set(ratingCounts.map(([r]) => r))
  const ratingNodes: NodeDatum[] = ratingOrder
    .filter((bucket) => ratingSet.has(bucket))
    .map((bucket) => ({ name: bucket, group: 'rating' }))

  const adaptedNodes: NodeDatum[] = [
    { name: 'Adapted', group: 'adapted' },
    { name: 'Not adapted', group: 'adapted' },
  ]

  nodes.value = [...genreNodes, ...audienceNodes, ...ratingNodes, ...adaptedNodes]

  // Links: genre -> audience
  const ga = d3.rollups(
    filtered,
    (v) => v.length,
    (d) => mappedGenre(d.genre),
    (d) => d.age
  )

  const linksGA: LinkDatum[] = []
  ga.forEach(([genre, audienceArr]) => {
    audienceArr.forEach(([aud, count]) => {
      if (count > 0) linksGA.push({ source: genre, target: aud, value: count })
    })
  })

  // Links: audience -> rating
  const ar = d3.rollups(
    filtered,
    (v) => v.length,
    (d) => d.age,
    (d) => d.rating
  )

  const linksAR: LinkDatum[] = []
  ar.forEach(([aud, ratingArr]) => {
    ratingArr.forEach(([bucket, count]) => {
      if (count > 0) linksAR.push({ source: aud, target: bucket, value: count })
    })
  })

  // Links: rating -> adapted
  const ra = d3.rollups(
    filtered,
    (v) => v.length,
    (d) => d.rating,
    (d) => (d.adapted ? 'Adapted' : 'Not adapted')
  )

  const linksRA: LinkDatum[] = []
  ra.forEach(([bucket, adaptArr]) => {
    adaptArr.forEach(([status, count]) => {
      if (count > 0) linksRA.push({ source: bucket, target: status, value: count })
    })
  })

  links.value = [...linksGA, ...linksAR, ...linksRA]
}

async function read() {
  const dataUrl = new URL('../../data/top_1000_most_swapped_books.csv', import.meta.url).href
  try {
    const rows = await d3.csv(dataUrl)

    const cleaned = rows
      .map((d) => {
        const genre = (d.genre ?? '').trim()
        const age = normalizeAge((d.age_category ?? '').trim())
        const adapted = normalizeAdapted((d.adapted_to_movie ?? '').trim())
        const rating = getRatingBucket((d.rating_average ?? '').trim())
        return { genre, age, adapted, rating }
      })
      .filter((d) => d.genre.length > 0)

    rawRows.value = cleaned.map((d) => ({
      genre: d.genre,
      age: d.age,
      adapted: d.adapted === 'Adapted',
      rating: d.rating,
    }))

    computeGraph()
  } catch (err) {
    console.error('Failed to load data for sankey', err)
    nodes.value = []
    links.value = []
    totalCount.value = 0
    rawRows.value = []
  }
}

function onResize() {
  const el = container.value
  if (!el) return
  size.value = { width: el.clientWidth, height: el.clientHeight }
}

function nodeColor(node: any) {
  if (node.group === 'genre') return '#9aa0a6'
  if (node.group === 'audience') return audienceColors[node.name] ?? '#999'
  if (node.group === 'rating') return ratingColor
  if (node.group === 'adapted') return adaptedColors[node.name] ?? '#777'
  return '#999'
}

function render() {
  if (nodes.value.length === 0 || links.value.length === 0 || size.value.width === 0 || size.value.height === 0) return

  const svg = d3.select<SVGSVGElement, unknown>('#genre-sankey-svg')
  svg.selectAll('*').remove()

  const graphInput = {
    nodes: nodes.value.map((d) => ({ ...d })), // defensive copy
    links: links.value.map((d) => ({ ...d })),
  }

  const sankeyGen = sankey<any, any>()
    .nodeId((d: NodeDatum) => d.name)
    .nodeWidth(16)
    .nodePadding(18)
    .nodeAlign(sankeyJustify)
    .extent([
      [margin.left, margin.top],
      [size.value.width - margin.right, size.value.height - margin.bottom],
    ])

  const { nodes: layoutNodes, links: layoutLinks } = sankeyGen(graphInput)

  const linkGroup = svg.append('g').attr('fill', 'none')

  const linkSelection = linkGroup
    .selectAll('path')
    .data(layoutLinks)
    .join('path')
    .attr('d', sankeyLinkHorizontal())
    .attr('stroke', '#b0b7c3')
    .attr('stroke-width', (d: any) => Math.max(1, d.width))
    .attr('class', 'sankey-link')
    .attr('stroke-opacity', 0.35)

  const nodeGroup = svg.append('g').selectAll('g').data(layoutNodes).join('g').attr('class', 'sankey-node')

  nodeGroup
    .append('rect')
    .attr('x', (d: any) => d.x0)
    .attr('y', (d: any) => d.y0)
    .attr('height', (d: any) => Math.max(1, d.y1 - d.y0))
    .attr('width', (d) => sankeyGen.nodeWidth())
    .attr('fill', (d: any) => nodeColor(d))
    .attr('stroke', '#222')
    .attr('stroke-width', 0.8)

  const midX = (margin.left + size.value.width - margin.right) / 2

  nodeGroup
    .append('text')
    .attr('x', (d: any) => (d.x0 < midX ? d.x1 + 8 : d.x0 - 8))
    .attr('y', (d: any) => (d.y0 + d.y1) / 2)
    .attr('dy', '0.35em')
    .attr('text-anchor', (d: any) => (d.x0 < midX ? 'start' : 'end'))
    .attr('font-size', '0.9rem')
    .attr('font-weight', 600)
    .text((d: any) => d.name)

  function showTooltip(event: MouseEvent, html: string) {
    const tooltip = tooltipRef.value
    const chart = container.value
    if (!tooltip || !chart) return
    const rect = chart.getBoundingClientRect()
    const x = event.clientX - rect.left + 12
    const y = event.clientY - rect.top + 12
    tooltip.innerHTML = html
    tooltip.style.opacity = '1'
    tooltip.style.transform = `translate(${x}px, ${y}px)`
  }

  function hideTooltip() {
    const tooltip = tooltipRef.value
    if (!tooltip) return
    tooltip.style.opacity = '0'
  }

  function applySelection() {
    const active = new Set<string>()
    if (selectedGenre.value) active.add(selectedGenre.value)
    if (selectedAudience.value) active.add(selectedAudience.value)
    if (selectedAdapted.value) active.add(selectedAdapted.value)
    if (selectedRating.value) active.add(selectedRating.value)

    if (active.size === 0) {
      linkSelection.attr('stroke-opacity', 0.35)
      nodeGroup.attr('opacity', 1)
      return
    }

    linkSelection.attr('stroke-opacity', (d: any) => (active.has(d.source.name) || active.has(d.target.name) ? 0.6 : 0.08))
    nodeGroup.attr('opacity', (d: any) => (active.has(d.name) ? 1 : 0.2))
  }

  function highlightNode(node: any) {
    const connectedLinks = new Set<any>([...node.sourceLinks, ...node.targetLinks])
    const connectedNodes = new Set<any>([node])
    connectedLinks.forEach((l) => {
      connectedNodes.add(l.source)
      connectedNodes.add(l.target)
    })

    linkSelection.attr('stroke-opacity', (l: any) => (connectedLinks.has(l) ? 0.7 : 0.06))
    nodeGroup.attr('opacity', (n: any) => (connectedNodes.has(n) ? 1 : 0.15))
  }

  function highlightLink(link: any) {
    linkSelection.attr('stroke-opacity', (l: any) => (l === link ? 0.7 : 0.06))
    nodeGroup.attr('opacity', (n: any) => (n === link.source || n === link.target ? 1 : 0.15))
  }

  linkSelection
    .on('mousemove', (event: MouseEvent, d: any) => {
      const pct = totalCount.value > 0 ? ((d.value / totalCount.value) * 100).toFixed(1) : '0.0'
      showTooltip(
        event,
        `
        <div class="tooltip-title">${d.source.name} → ${d.target.name}</div>
        <div class="tooltip-row"><span>Books:</span><strong>${d.value}</strong></div>
        <div class="tooltip-row"><span>Share:</span><strong>${pct}%</strong></div>
        `
      )
      highlightLink(d)
    })
    .on('mouseleave', () => {
      hideTooltip()
      applySelection()
    })

  nodeGroup
    .style('cursor', 'pointer')
    .on('mousemove', (event: MouseEvent, d: any) => {
      const pct = totalCount.value > 0 ? ((d.value / totalCount.value) * 100).toFixed(1) : '0.0'
      showTooltip(
        event,
        `
        <div class="tooltip-title">${d.name}</div>
        <div class="tooltip-row"><span>Books:</span><strong>${d.value}</strong></div>
        <div class="tooltip-row"><span>Share:</span><strong>${pct}%</strong></div>
        `
      )
      highlightNode(d)
    })
    .on('mouseleave', () => {
      hideTooltip()
      applySelection()
    })
    .on('click', (_event: MouseEvent, d: any) => {
      if (d.group === 'genre') {
        dashboardStore.setSelectedGenre(selectedGenre.value === d.name ? null : d.name)
      } else if (d.group === 'audience') {
        dashboardStore.setSelectedAudience(selectedAudience.value === d.name ? null : d.name)
      } else if (d.group === 'rating') {
        dashboardStore.setSelectedRating(selectedRating.value === d.name ? null : d.name)
      } else if (d.group === 'adapted') {
        dashboardStore.setSelectedAdapted(selectedAdapted.value === d.name ? null : d.name)
      }
      applySelection()
    })

  // Title
  svg
    .append('text')
    .attr('x', margin.left)
    .attr('y', margin.top - 22)
    .attr('font-size', '1.15rem')
    .attr('font-weight', '700')
    .text('How genres flow to audience, ratings, and adaptations')

  // Subtitle
  svg
    .append('text')
    .attr('x', margin.left)
    .attr('y', margin.top - 6)
    .attr('font-size', '0.92rem')
    .attr('fill', '#5b6474')
    .text(`Top ${GENRE_LIMIT} genres (others grouped) • ${totalCount.value} books`)

  applySelection()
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

watch([nodes, links, size], () => render(), { deep: true })
watch([selectedGenre, selectedAudience, selectedAdapted, selectedRating], () => {
  computeGraph()
})
</script>

<template>
  <div class="chart-wrapper">
    <div class="chart-header">
      <h2>How genres lead to adaptations</h2>
      <p>Flow from Genre → Audience → Rating → Adapted vs Not adapted. Hover for details, click to filter.</p>
    </div>
    <div class="chart-container" ref="container">
      <svg id="genre-sankey-svg" width="100%" height="100%"></svg>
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
