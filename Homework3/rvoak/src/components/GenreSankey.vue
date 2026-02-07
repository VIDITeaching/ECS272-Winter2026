<script setup lang="ts">
import * as d3 from 'd3'
import { sankey, sankeyLinkHorizontal, type SankeyGraph, type SankeyNode, type SankeyLink } from 'd3-sankey'
import { debounce, isEmpty } from 'lodash'
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { useStore } from '../stores/exampleStore'

import { ComponentSize, Margin } from '../types'

type StepKey = 'country' | 'age' | 'language' | 'adapted'

interface BookRow {
    genre: string
    country: string
    age: string
    language: string
    adapted: string
}

interface NodeDatum extends SankeyNode<{}, {}> {
    name: string
    step: StepKey
}

interface LinkDatum extends SankeyLink<{}, {}> {
    value: number
}

const nodes = ref<NodeDatum[]>([])
const links = ref<LinkDatum[]>([])
const size = ref<ComponentSize>({ width: 0, height: 0 })
const margin: Margin = { left: 20, right: 20, top: 20, bottom: 20 }

const store = useStore()
const selectedGenre = computed(() => store.genreFilter)
const titleText = computed(() =>
    selectedGenre.value ? `Movie Adaptation Flow: ${selectedGenre.value}` : 'Movie Adaptation Flow'
)
const lastGenre = ref<string | null>(selectedGenre.value)
const allRows = ref<BookRow[]>([])

const sankeyContainer = ref<HTMLElement | null>(null)
const resizeObserver = ref<ResizeObserver | null>(null)

const steps: StepKey[] = ['country', 'age', 'language', 'adapted']
const stepLabels: Record<StepKey, string> = {
    country: 'Most Popular Country',
    age: 'Age Category',
    language: 'Language',
    adapted: 'Movie Adaptation',
}

function topCategories(values: string[], limit: number) {
    const counts = d3.rollups(
        values,
        (group) => group.length,
        (d) => d
    )
    return new Set(
        counts
            .sort((a, b) => d3.descending(a[1], b[1]))
            .slice(0, limit)
            .map(([name]) => name)
    )
}

function updateSankey() {
    const filtered = selectedGenre.value
        ? allRows.value.filter((d) => d.genre === selectedGenre.value)
        : allRows.value

    if (filtered.length === 0) {
        nodes.value = []
        links.value = []
        return
    }

    const topCountry = topCategories(filtered.map((d) => d.country || 'Unknown'), 10)
    const topAge = topCategories(filtered.map((d) => d.age || 'Unknown'), 10)
    const topLanguage = topCategories(filtered.map((d) => d.language || 'Unknown'), 10)
    const topAdapted = new Set(['Yes', 'No'])

    const mapped = filtered.map((d) => ({
        country: topCountry.has(d.country) ? d.country : 'Other',
        age: topAge.has(d.age) ? d.age : 'MISC',
        language: topLanguage.has(d.language) ? d.language : 'MISC',
        adapted: topAdapted.has(d.adapted) ? d.adapted : 'MISC',
    }))

    const nodeMap = new Map<string, NodeDatum>()
    function nodeId(step: StepKey, name: string) {
        return `${step}:${name}`
    }

    mapped.forEach((row) => {
        steps.forEach((step) => {
            const name = row[step]
            const id = nodeId(step, name)
            if (!nodeMap.has(id)) {
                nodeMap.set(id, { name, step })
            }
        })
    })

    const linkCounts = new Map<string, number>()
    mapped.forEach((row) => {
        for (let i = 0; i < steps.length - 1; i += 1) {
            const source = nodeId(steps[i], row[steps[i]])
            const target = nodeId(steps[i + 1], row[steps[i + 1]])
            const key = `${source}__${target}`
            linkCounts.set(key, (linkCounts.get(key) ?? 0) + 1)
        }
    })

    const nodeList = Array.from(nodeMap.values())
    const nodeIndex = new Map(nodeList.map((n, i) => [nodeId(n.step, n.name), i]))
    const linkList: LinkDatum[] = []

    linkCounts.forEach((value, key) => {
        const [sourceKey, targetKey] = key.split('__')
        const source = nodeIndex.get(sourceKey)
        const target = nodeIndex.get(targetKey)
        if (source != null && target != null) {
            linkList.push({ source, target, value })
        }
    })

    nodes.value = nodeList
    links.value = linkList
}

async function read() {
    const rows = await d3.csv('../../data/top_1000_most_swapped_books.csv')
    const cleaned: BookRow[] = rows
        .map((d) => {
            const rawCountry = (d.most_popular_country ?? '').trim()
            const normalizedCountry = rawCountry.toLowerCase() === 'us' ? 'USA' : rawCountry
            return {
                genre: (d.genre ?? '').trim(),
                country: normalizedCountry,
                age: (d.age_category ?? '').trim(),
                language: (d.language ?? '').trim(),
                adapted: (d.adapted_to_movie ?? '').trim().toLowerCase() === 'true' ? 'Yes' : 'No',
            }
        })
        .filter((d) => d.genre.length > 0 && d.country.length > 0)

    allRows.value = cleaned
    updateSankey()
}
function onResize() {
    const target = sankeyContainer.value
    if (!target) return
    size.value = { width: target.clientWidth, height: target.clientHeight }
}

function initChart() {
    const chart = d3.select('#genre-sankey')
    const isFiltering = lastGenre.value !== selectedGenre.value
    lastGenre.value = selectedGenre.value
    const innerWidth = size.value.width - margin.left - margin.right
    const innerHeight = size.value.height - margin.top - margin.bottom

    const sankeyLayout = sankey<NodeDatum, LinkDatum>()
        .nodeWidth(12)
        .nodePadding(10)
        .extent([
            [margin.left, margin.top],
            [margin.left + innerWidth, margin.top + innerHeight],
        ])

    const graph = sankeyLayout({
        nodes: nodes.value.map((d) => ({ ...d })),
        links: links.value.map((d) => ({ ...d })),
    } as SankeyGraph<NodeDatum, LinkDatum>)

    const stepColors = d3.scaleOrdinal<StepKey, string>()
        .domain(steps)
        .range(d3.schemePastel1)

    chart
        .append('g')
        .selectAll('path')
        .data(graph.links)
        .join('path')
        .attr('d', sankeyLinkHorizontal())
        .attr('fill', 'none')
        .attr('stroke', (d) => stepColors((d.source as NodeDatum).step))
        .attr('stroke-opacity', 0.35)
        .attr('stroke-width', (d) => Math.max(1, d.width ?? 1))

    const nodeGroup = chart.append('g')

    nodeGroup
        .selectAll('rect')
        .data(graph.nodes)
        .join('rect')
        .attr('x', (d) => d.x0 ?? 0)
        .attr('y', (d) => d.y0 ?? 0)
        .attr('width', (d) => (d.x1 ?? 0) - (d.x0 ?? 0))
        .attr('height', (d) => Math.max(1, (d.y1 ?? 0) - (d.y0 ?? 0)))
        .attr('fill', (d) => stepColors(d.step))
        .attr('stroke', '#1f2937')
        .attr('stroke-width', 0.6)

    nodeGroup
        .selectAll('text')
        .data(graph.nodes)
        .join('text')
        .attr('x', (d) => (d.x0 ?? 0) + 16)
        .attr('y', (d) => ((d.y0 ?? 0) + (d.y1 ?? 0)) / 2)
        .attr('dy', '0.35em')
        .style('font-size', '0.7rem')
        .style('fill', '#111827')
        .text((d) => d.name)

    const stepPositions = new Map<StepKey, number>()
    graph.nodes.forEach((node) => {
        const x0 = node.x0 ?? 0
        if (!stepPositions.has(node.step)) {
            stepPositions.set(node.step, x0)
        }
    })

    chart
        .append('g')
        .selectAll('text')
        .data(steps)
        .join('text')
        .attr('x', (d) => {
            const base = (stepPositions.get(d) ?? 0) + 4
            if (d === 'adapted') return base - 96
            if (d === 'age' || d === 'language') return base - 18
            return base
        })
        .attr('y', margin.top - 6)
        .style('font-size', '0.8rem')
        .style('font-weight', 'bold')
        .style('fill', '#111827')
        .text((d) => stepLabels[d])

    if (isFiltering) {
        chart
            .attr('opacity', 0)
            .transition()
            .duration(450)
            .ease(d3.easeCubicOut)
            .attr('opacity', 1)
    }
}

watch(
    [nodes, links, size],
    ([nodesVal, linksVal, sizeVal]) => {
        if (!isEmpty(nodesVal) && !isEmpty(linksVal) && sizeVal.width > 0 && sizeVal.height > 0) {
            d3.select('#genre-sankey').selectAll('*').remove()
            initChart()
        }
    },
    { deep: true }
)

watch([selectedGenre, allRows], updateSankey)

const debouncedOnResize = debounce(onResize, 100)

onMounted(() => {
    read()
    if (sankeyContainer.value) {
        resizeObserver.value = new ResizeObserver(() => onResize())
        resizeObserver.value.observe(sankeyContainer.value)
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
            <p>Which segments of the catalog contribute most to movie adaptations?</p>
        </div>
        <div class="chart-container d-flex" ref="sankeyContainer">
            <svg id="genre-sankey" width="100%" height="100%"></svg>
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
}
</style>
