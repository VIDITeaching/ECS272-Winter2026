<script setup lang="ts">
import * as d3 from 'd3'
import { sankey, sankeyLinkHorizontal, sankeyJustify } from 'd3-sankey'
import { debounce } from 'lodash'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

type NodeGroup = 'genre' | 'audience' | 'adapted'

type NodeDatum = {
  name: string
  group: NodeGroup
}

type LinkDatum = {
  source: string
  target: string
  value: number
}

const nodes = ref<NodeDatum[]>([])
const links = ref<LinkDatum[]>([])
const totalCount = ref(0)

const size = ref({ width: 0, height: 0 })
const margin = { top: 56, right: 48, bottom: 32, left: 48 }
const container = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)

const genrePalette = d3.scaleOrdinal<string, string>(d3.schemeTableau10)
const audienceColors: Record<string, string> = {
  Children: '#1e88e5', // darker blue
  Adult: '#ffb703',
}
const adaptedColors: Record<string, string> = {
  Adapted: '#4caf50',
  'Not adapted': '#c4c4c4',
}

const GENRE_LIMIT = 8

function normalizeAge(age: string) {
  return age.toLowerCase() === 'children' ? 'Children' : 'Adult'
}

function normalizeAdapted(val: string) {
  return val.toLowerCase() === 'true' ? 'Adapted' : 'Not adapted'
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
        return { genre, age, adapted }
      })
      .filter((d) => d.genre.length > 0)

    totalCount.value = cleaned.length

    // Determine top genres and bucket the rest as "Other genres"
    const genreCounts = d3
      .rollups(
        cleaned,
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
      { name: 'Adult', group: 'audience' },
    ]

    const adaptedNodes: NodeDatum[] = [
      { name: 'Adapted', group: 'adapted' },
      { name: 'Not adapted', group: 'adapted' },
    ]

    nodes.value = [...genreNodes, ...audienceNodes, ...adaptedNodes]

    // Links: genre -> audience
    const ga = d3.rollups(
      cleaned,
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

    // Links: audience -> adapted
    const aa = d3.rollups(
      cleaned,
      (v) => v.length,
      (d) => d.age,
      (d) => d.adapted
    )

    const linksAA: LinkDatum[] = []
    aa.forEach(([aud, adaptArr]) => {
      adaptArr.forEach(([status, count]) => {
        if (count > 0) linksAA.push({ source: aud, target: status, value: count })
      })
    })

    links.value = [...linksGA, ...linksAA]
  } catch (err) {
    console.error('Failed to load data for sankey', err)
    nodes.value = []
    links.value = []
    totalCount.value = 0
  }
}

function onResize() {
  const el = container.value
  if (!el) return
  size.value = { width: el.clientWidth, height: el.clientHeight }
}

function nodeColor(node: any) {
  if (node.group === 'genre') return genrePalette(node.name)
  if (node.group === 'audience') return audienceColors[node.name] ?? '#999'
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

  const linkGroup = svg.append('g').attr('fill', 'none').attr('stroke-opacity', 0.35)

  linkGroup
    .selectAll('path')
    .data(layoutLinks)
    .join('path')
    .attr('d', sankeyLinkHorizontal())
    .attr('stroke', (d: any) => nodeColor(d.source))
    .attr('stroke-width', (d: any) => Math.max(1, d.width))

  const nodeGroup = svg.append('g').selectAll('g').data(layoutNodes).join('g')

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

  // Title
  svg
    .append('text')
    .attr('x', margin.left)
    .attr('y', margin.top - 22)
    .attr('font-size', '1.15rem')
    .attr('font-weight', '700')
    .text('How genres flow to audience and movie adaptations')

  // Subtitle
  svg
    .append('text')
    .attr('x', margin.left)
    .attr('y', margin.top - 6)
    .attr('font-size', '0.92rem')
    .attr('fill', '#5b6474')
    .text(`Top ${GENRE_LIMIT} genres (others grouped) • ${totalCount.value} books`)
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
</script>

<template>
  <div class="chart-wrapper">
    <div class="chart-header">
      <h2>How genres lead to adaptations</h2>
      <p>Flow from Genre → Audience → Adapted vs Not adapted.</p>
    </div>
    <div class="chart-container" ref="container">
      <svg id="genre-sankey-svg" width="100%" height="100%"></svg>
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
