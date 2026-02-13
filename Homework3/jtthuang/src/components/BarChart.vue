<script setup lang="ts">
import { defineProps, defineEmits, ref, watchEffect } from 'vue';
import * as d3 from 'd3';

const props = defineProps<{
  data: any[];
  selectedGenre: string | null;
}>();

const emit = defineEmits(['genre-selected']); // Define the event we send to App.vue

const chartContainer = ref(null);

const drawChart = () => {
  if (!props.data || props.data.length === 0) return;

  const genreCounts = d3.rollups(props.data, v => v.length, d => d.genre)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const margin = { top: 40, right: 30, bottom: 50, left: 120 };
  const width = 800 - margin.left - margin.right;
  const height = 400 - margin.top - margin.bottom;

  const container = d3.select(chartContainer.value);
  container.selectAll('*').remove();

  const svg = container.append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(genreCounts, d => d[1]) as number])
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(genreCounts.map(d => d[0]))
    .range([0, height])
    .padding(0.2);

  // Draw Bars with Click Event
  svg.selectAll('rect')
    .data(genreCounts)
    .enter()
    .append('rect')
    .attr('x', x(0))
    .attr('y', d => y(d[0]) as number)
    .attr('width', d => x(d[1]))
    .attr('height', y.bandwidth())
    // COLOR LOGIC: If a genre is selected, gray out the others
    .attr('fill', d => {
        if (props.selectedGenre && props.selectedGenre !== d[0]) return '#ccc'; // Gray
        return '#4caf50'; // Green
    })
    .style('cursor', 'pointer') // Show hand cursor
    .on('click', (event, d) => {
        emit('genre-selected', d[0]); // Send click to App.vue
    });

  // Axes and Labels...
  svg.append('g').call(d3.axisLeft(y));
  svg.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x));
  
  svg.append('text')
    .attr('x', width / 2).attr('y', -10).attr('text-anchor', 'middle')
    .style('font-weight', 'bold').text('Top Genres (Click to Filter)');
};

watchEffect(() => {
  drawChart();
});
</script>

<template>
  <div ref="chartContainer" class="chart-wrapper"></div>
</template>

<style scoped>
.chart-wrapper { display: flex; justify-content: center; }
</style>