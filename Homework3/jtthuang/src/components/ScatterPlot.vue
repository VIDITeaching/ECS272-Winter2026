<script setup lang="ts">
import { defineProps, defineEmits, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';

const props = defineProps<{ data: any[] }>();
// NEW: Define emit to talk to App.vue
const emit = defineEmits(['book-hover']);

const chartContainer = ref(null);
let svg: any = null;
let g: any = null;
let tooltip: any = null;

const initChart = () => {
  const margin = { top: 40, right: 150, bottom: 50, left: 60 };
  const width = 800 - margin.left - margin.right;
  const height = 450 - margin.top - margin.bottom;

  const container = d3.select(chartContainer.value);
  container.selectAll('*').remove();

  svg = container.append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom);
    
  g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  tooltip = container.append('div')
    .style('position', 'absolute')
    .style('background', 'white')
    .style('border', '1px solid #333')
    .style('padding', '5px')
    .style('border-radius', '5px')
    .style('pointer-events', 'none')
    .style('opacity', 0);

  g.append('text').attr('x', width/2).attr('y', height + 40).text('Page Count');
  g.append('text').attr('transform', 'rotate(-90)').attr('y', -40).attr('x', -height/2).text('Rating');
};

const updateChart = () => {
  if (!g || !props.data) return;

  const width = 800 - 60 - 150;
  const height = 450 - 40 - 50;

  const filteredData = props.data.filter(d => d.pages < 1500 && d.pages > 0);
  const x = d3.scaleLinear().domain([0, 1500]).range([0, width]);
  const y = d3.scaleLinear().domain([2, 5]).range([height, 0]);
  const color = d3.scaleOrdinal(d3.schemeTableau10);

  g.selectAll('.x-axis').remove();
  g.selectAll('.y-axis').remove();
  g.append('g').attr('class', 'x-axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x));
  g.append('g').attr('class', 'y-axis').call(d3.axisLeft(y));

  const circles = g.selectAll('circle')
    .data(filteredData, (d: any) => d.id);

  circles.join(
    enter => enter.append('circle')
      .attr('cx', (d: any) => x(d.pages))
      .attr('cy', (d: any) => y(d.rating))
      .attr('r', 0)
      .attr('fill', (d: any) => color(d.genre))
      .attr('opacity', 0)
      .call(enter => enter.transition().duration(1000)
        .attr('r', 5).attr('opacity', 0.7)),
    update => update.call(update => update.transition().duration(1000)
      .attr('cx', (d: any) => x(d.pages))
      .attr('cy', (d: any) => y(d.rating))),
    exit => exit.call(exit => exit.transition().duration(500)
      .attr('r', 0).remove())
  )
  .on('mouseover', (event: any, d: any) => {
    // 1. Show Tooltip
    tooltip.transition().duration(200).style('opacity', 0.9);
    tooltip.html(`<strong>${d.title}</strong><br/>Rating: ${d.rating}<br/>Pages: ${d.pages}`)
      .style('left', (event.pageX + 10) + 'px')
      .style('top', (event.pageY - 28) + 'px');
    
    // 2. Visual Feedback (make dot bigger)
    d3.select(event.currentTarget).transition().attr('r', 10).style('stroke', 'black');

    // 3. EMIT EVENT TO APP (Crucial Step!)
    emit('book-hover', d);
  })
  .on('mouseout', (event: any, d: any) => {
    tooltip.transition().duration(500).style('opacity', 0);
    d3.select(event.currentTarget).transition().attr('r', 5).style('stroke', 'none');
    
    // 4. Clear Event
    emit('book-hover', null);
  });
};

onMounted(() => { initChart(); updateChart(); });
watch(() => props.data, updateChart, { deep: true });
</script>

<template>
  <div ref="chartContainer" class="chart-wrapper"></div>
</template>