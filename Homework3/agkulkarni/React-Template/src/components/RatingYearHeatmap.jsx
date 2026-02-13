import { useEffect, useMemo, useRef, useState } from 'react'
import * as d3 from 'd3'

function normalizeGenreKey(row) {
  if (!row) return null
  const keys = Object.keys(row)
  const key = keys.find((k) => {
    const lower = k.toLowerCase()
    return lower === 'genres' || lower === 'genre'
  })
  return key ?? null
}

function rowMatchesGenre(row, selectedGenre) {
  if (!selectedGenre) return true
  const key = normalizeGenreKey(row)
  if (!key) return false
  const raw = row?.[key]
  if (!raw) return false
  const target = String(selectedGenre).trim().toLowerCase()
  if (!target) return true
  const parts = String(raw)
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean)
  return parts.some((g) => String(g).toLowerCase() === target)
}

function pickKey(row, candidates) {
  if (!row) return null
  const keys = Object.keys(row)
  const lowerToActual = new Map(keys.map((k) => [k.toLowerCase(), k]))
  for (const c of candidates) {
    const actual = lowerToActual.get(c)
    if (actual) return actual
  }
  return null
}

function toNumber(v) {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

function decadeOf(year) {
  return Math.floor(year / 10) * 10
}

function ratingBinOf(rating) {
  const b = Math.floor(rating / 0.5) * 0.5
  return Math.round(b * 10) / 10
}

function ratingRangeLabel(bin) {
  const lo = bin.toFixed(1)
  const hi = (bin + 0.5).toFixed(1)
  return `${lo}–${hi}`
}

export default function RatingYearHeatmap({ height = 400, minYear = 1900, maxYear = null, selectedGenre = null }) {
  const containerRef = useRef(null)
  const tooltipRef = useRef(null)

  const [rows, setRows] = useState([])
  const [width, setWidth] = useState(0)

  useEffect(() => {
    let cancelled = false
    d3.csv('/data/top_1000_most_swapped_books.csv', d3.autoType)
      .then((loaded) => {
        if (cancelled) return
        setRows(loaded)
      })
      .catch((err) => {
        console.error('Failed to load CSV:', err)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      if (tooltipRef.current) {
        tooltipRef.current.remove()
        tooltipRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!containerRef.current) return
    const el = containerRef.current
    const ro = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0].contentRect.width)
      setWidth(next)
    })
    ro.observe(el)
    setWidth(Math.floor(el.getBoundingClientRect().width))
    return () => ro.disconnect()
  }, [])

  const prepared = useMemo(() => {
    if (!rows || rows.length === 0) return { data: [], decades: [], ratingBins: [], maxCount: 0 }

    const filteredRows = selectedGenre ? rows.filter((r) => rowMatchesGenre(r, selectedGenre)) : rows
    if (!filteredRows || filteredRows.length === 0) return { data: [], decades: [], ratingBins: [], maxCount: 0 }

    const row0 = filteredRows[0]
    const titleKey = pickKey(row0, ['title', 'book_title', 'name'])
    const yearKey = pickKey(row0, [
      'publication_year',
      'published_year',
      'original_publication_year',
      'year',
      'publicationyear',
      'publicationYear',
    ])
    const ratingKey = pickKey(row0, ['average_rating', 'avg_rating', 'rating', 'rating_average'])

    if (!yearKey || !ratingKey) return { data: [], decades: [], ratingBins: [], maxCount: 0 }

    const items = filteredRows
      .map((r) => {
        const year = toNumber(r?.[yearKey])
        const rating = toNumber(r?.[ratingKey])
        if (year === null || rating === null) return null
        if (typeof minYear === 'number' && Number.isFinite(minYear) && year < minYear) return null
        if (typeof maxYear === 'number' && Number.isFinite(maxYear) && year > maxYear) return null
        const dec = decadeOf(year)
        const bin = ratingBinOf(rating)
        const title = titleKey ? String(r?.[titleKey] ?? '') : ''
        return { decade: dec, ratingBin: bin, title }
      })
      .filter(Boolean)

    const decades = Array.from(new Set(items.map((d) => d.decade))).sort((a, b) => d3.ascending(a, b))
    const ratingBins = Array.from(new Set(items.map((d) => d.ratingBin))).sort((a, b) => d3.ascending(a, b))

    const counts = new Map()
    for (const d of items) {
      const key = `${d.decade}|${d.ratingBin}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }

    const data = []
    let maxCount = 0
    for (const dec of decades) {
      for (const bin of ratingBins) {
        const key = `${dec}|${bin}`
        const count = counts.get(key) ?? 0
        if (count > maxCount) maxCount = count
        data.push({ decade: dec, ratingBin: bin, count })
      }
    }

    return { data, decades, ratingBins, maxCount }
  }, [rows, selectedGenre, minYear, maxYear])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    if (width <= 0) return

    const margin = { top: 20, right: 20, bottom: 70, left: 80 }
    const legendHeight = 46
    const innerWidth = Math.max(0, width - margin.left - margin.right)
    const innerHeight = Math.max(0, height - margin.top - margin.bottom - legendHeight)

    const root = d3.select(container)
    const svg = root
      .selectAll('svg.heatmap-svg')
      .data([null])
      .join('svg')
      .attr('class', 'heatmap-svg')
      .attr('width', '100%')
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('preserveAspectRatio', 'xMidYMid meet')

    const g = svg
      .selectAll('g.heatmap-g')
      .data([null])
      .join('g')
      .attr('class', 'heatmap-g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    const tooltip =
      tooltipRef.current ??
      (() => {
        const div = document.createElement('div')
        div.className = 'd3-tooltip'
        div.style.opacity = '0'
        container.parentElement?.appendChild(div)
        tooltipRef.current = div
        return div
      })()

    const moveTooltip = (event) => {
      const rect = container.getBoundingClientRect()
      tooltip.style.left = `${event.clientX - rect.left + 12}px`
      tooltip.style.top = `${event.clientY - rect.top + 12}px`
    }

    const showTooltip = (event, d) => {
      tooltip.style.opacity = '1'
      tooltip.innerHTML = `<div><strong>Decade: ${d.decade}s</strong></div><div>Rating: ${ratingRangeLabel(d.ratingBin)}</div><div>Books: ${d.count}</div>`
      moveTooltip(event)
    }

    const hideTooltip = () => {
      tooltip.style.opacity = '0'
    }

    const decades = prepared.decades ?? []
    const ratingBins = prepared.ratingBins ?? []

    const x = d3
      .scaleBand()
      .domain(decades.map(String))
      .range([0, innerWidth])
      .paddingInner(0.08)
      .paddingOuter(0.02)

    const y = d3
      .scaleBand()
      .domain(ratingBins.map((d) => d.toFixed(1)))
      .range([innerHeight, 0])
      .paddingInner(0.08)
      .paddingOuter(0.02)

    const maxCount = Math.max(1, prepared.maxCount ?? 1)
    const color = d3
      .scaleSequential((t) => d3.interpolateBlues(0.25 + 0.75 * t))
      .domain([1, maxCount])

    const xAxis = d3
      .axisBottom(x)
      .tickSizeOuter(0)
      .tickValues(decades.filter((d, i) => i % Math.max(1, Math.floor(decades.length / 10)) === 0).map(String))

    const yAxis = d3.axisLeft(y).tickSizeOuter(0)

    g.selectAll('g.heatmap-x-axis')
      .data([null])
      .join('g')
      .attr('class', 'heatmap-x-axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis)

    g.selectAll('g.heatmap-y-axis').data([null]).join('g').attr('class', 'heatmap-y-axis').call(yAxis)

    svg
      .selectAll('text.heatmap-x-label')
      .data([null])
      .join('text')
      .attr('class', 'axis-label heatmap-x-label')
      .attr('x', margin.left + innerWidth / 2)
      .attr('y', height - 12)
      .attr('text-anchor', 'middle')
      .text('Publication Decade')

    svg
      .selectAll('text.heatmap-y-label')
      .data([null])
      .join('text')
      .attr('class', 'axis-label heatmap-y-label')
      .attr('transform', 'rotate(-90)')
      .attr('x', -(margin.top + innerHeight / 2))
      .attr('y', 18)
      .attr('text-anchor', 'middle')
      .text('Average Rating')

    const t = d3.transition().duration(650).ease(d3.easeCubicInOut)

    const cellOpacity = (d) => (d.count <= 0 ? 0.35 : 1)
    const cellFill = (d) => (d.count <= 0 ? '#eef2f7' : color(d.count))

    const cellsG = g.selectAll('g.heatmap-cells').data([null]).join('g').attr('class', 'heatmap-cells')

    const keyFn = (d) => `${d.decade}|${d.ratingBin}`

    const cells = cellsG.selectAll('rect.heatmap-cell').data(prepared.data ?? [], keyFn)

    cells
      .join(
        (enter) =>
          enter
            .append('rect')
            .attr('class', 'heatmap-cell')
            .attr('x', (d) => x(String(d.decade)) ?? 0)
            .attr('y', (d) => y(d.ratingBin.toFixed(1)) ?? 0)
            .attr('width', x.bandwidth())
            .attr('height', y.bandwidth())
            .attr('fill', cellFill)
            .attr('opacity', 0)
            .attr('stroke', 'rgba(0,0,0,0.06)')
            .attr('stroke-width', 1)
            .on('mouseenter', (event, d) => showTooltip(event, d))
            .on('mousemove', (event) => moveTooltip(event))
            .on('mouseleave', hideTooltip)
            .on('mouseenter.highlight', function (event) {
              d3.select(this).attr('stroke', '#1b3a57').attr('stroke-width', 2).attr('opacity', 1)
            })
            .on('mouseleave.highlight', function () {
              d3.select(this).attr('stroke', 'rgba(0,0,0,0.06)').attr('stroke-width', 1)
            })
            .call((sel) => sel.transition(t).attr('opacity', cellOpacity)),
        (update) =>
          update.call((sel) =>
            sel
              .transition(t)
              .attr('x', (d) => x(String(d.decade)) ?? 0)
              .attr('y', (d) => y(d.ratingBin.toFixed(1)) ?? 0)
              .attr('width', x.bandwidth())
              .attr('height', y.bandwidth())
              .attr('fill', cellFill)
              .attr('opacity', cellOpacity),
          ),
        (exit) => exit.call((sel) => sel.transition(t).attr('opacity', 0).remove()),
      )

    const legendWidth = Math.min(260, innerWidth)
    const legendX = margin.left + innerWidth - legendWidth
    const legendY = margin.top + innerHeight + 34

    const gradId = 'heatmapLegendGradient'
    const defs = svg.selectAll('defs.heatmap-defs').data([null]).join('defs').attr('class', 'heatmap-defs')

    const gradient = defs
      .selectAll(`linearGradient#${gradId}`)
      .data([null])
      .join('linearGradient')
      .attr('id', gradId)
      .attr('x1', '0%')
      .attr('x2', '100%')
      .attr('y1', '0%')
      .attr('y2', '0%')

    if (gradient.selectAll('stop').empty()) {
      const stops = 18
      const stopData = d3.range(stops + 1).map((i) => i / stops)
      gradient
        .selectAll('stop')
        .data(stopData)
        .join('stop')
        .attr('offset', (d) => `${d * 100}%`)
        .attr('stop-color', (d) => d3.interpolateBlues(0.25 + 0.75 * d))
    }

    svg
      .selectAll('rect.heatmap-legend-bar')
      .data([null])
      .join('rect')
      .attr('class', 'heatmap-legend-bar')
      .attr('x', legendX)
      .attr('y', legendY)
      .attr('width', legendWidth)
      .attr('height', 10)
      .attr('fill', `url(#${gradId})`)
      .attr('stroke', 'rgba(0,0,0,0.18)')
      .attr('rx', 2)

    const legendScale = d3.scaleLinear().domain([1, maxCount]).range([0, legendWidth])
    const legendAxis = d3.axisBottom(legendScale).ticks(4).tickSizeOuter(0)

    svg
      .selectAll('g.heatmap-legend-axis')
      .data([null])
      .join('g')
      .attr('class', 'heatmap-legend-axis')
      .attr('transform', `translate(${legendX},${legendY + 10})`)
      .call(legendAxis)

    svg
      .selectAll('text.heatmap-legend-label')
      .data([null])
      .join('text')
      .attr('class', 'legend-label heatmap-legend-label')
      .attr('x', legendX)
      .attr('y', legendY - 6)
      .attr('text-anchor', 'start')
      .text('Number of Books')
  }, [prepared, width, height])

  return (
    <div className="chart-card">
      <div className="chart-title">Distribution of Book Ratings Over Time</div>
      <div className="chart-subtitle">Displays how book rating distributions vary across publication decades.</div>
      <div className="chart-wrapper">
        <div ref={containerRef} className="chart-root" />
      </div>
    </div>
  )
}

