<script setup lang="ts">
import { defineProps, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';

const props = defineProps<{
  data: any[];
  hoveredBook: any | null; // NEW: Receive the hovered book
}>();

const chartContainer = ref(null);
let svg: any = null;
let pathGroup: any = null;

// Scales need to be accessible for updates
let x: any, y: any;
const dimensions = ['year', 'pages', 'rating'];

const initChart = () => {
  const margin = { top: 60, right: 50, bottom: 20, left: 50 };
  const width = 800 - margin.left - margin.right;
  const height = 400 - margin.top - margin.bottom;

  const container = d3.select(chartContainer.value);
  container.selectAll('*').remove();

  svg = container.append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  // Initialize scales
  y = {};
  dimensions.forEach(dim => {
    y[dim] = d3.scaleLinear().range([height, 0]);
  });
  x = d3.scalePoint().range([0, width]).padding(1).domain(dimensions);

  // Add a group strictly for paths (so axes are always on top)
  pathGroup = svg.append('g').attr('class', 'paths');

  // Draw Axes (Static)
  svg.selectAll("myAxis")
    .data(dimensions).enter()
    .append("g")
    .attr("transform", (d: any) => `translate(${x(d)})`)
    .each(function(d: any) { d3.select(this).call(d3.axisLeft(y[d])); })
    .append("text")
    .style("text-anchor", "middle")
    .attr("y", -9)
    .text((d: any) => d)
    .style("fill", "black")
    .style("font-weight", "bold");
    
  svg.append("text")
    .attr("x", width / 2).attr("y", -30)
    .attr("text-anchor", "middle").style("font-size", "16px").style("font-weight", "bold")
    .text("Multivariate Analysis (Parallel Coordinates)");
};

const updateChart = () => {
  if (!props.data || props.data.length === 0 || !svg) return;

  // 1. Update Domains based on current data
  dimensions.forEach(dim => {
    // @ts-ignore
    y[dim].domain(d3.extent(props.data, (d: any) => d[dim]));
  });

  // 2. Line Generator
  const path = (d: any) => d3.line()(dimensions.map(p => [x(p), y[p](d[p])]));

  // 3. BIND DATA & ANIMATE (d3.join)
  const paths = pathGroup.selectAll("path")
    .data(props.data, (d: any) => d.id); // Use ID for tracking

  paths.join(
    (enter: any) => enter.append("path")
      .attr("d", path)
      .style("fill", "none")
      .style("stroke", "#69b3a2")
      .style("opacity", 0) // Start invisible
      .call((enter: any) => enter.transition().duration(1000) // Fade in
        .style("opacity", 0.3)),
    
    (update: any) => update.call((update: any) => update.transition().duration(1000)
      .attr("d", path)), // Move to new position

    (exit: any) => exit.call((exit: any) => exit.transition().duration(500)
      .style("opacity", 0) // Fade out
      .remove())
  );
};

// NEW: Watch for Hover changes to Highlight lines
watch(() => props.hoveredBook, (newBook) => {
  if (!pathGroup) return;

  if (newBook) {
    // Dim all lines
    pathGroup.selectAll("path")
      .style("stroke", "#ddd")
      .style("opacity", 0.1);

    // Highlight the specific book (Red and Thick)
    pathGroup.selectAll("path")
      .filter((d: any) => d.id === newBook.id)
      .raise() // Bring to front
      .transition().duration(200)
      .style("stroke", "#e91e63")
      .style("stroke-width", 3)
      .style("opacity", 1);
  } else {
    // Reset to normal
    pathGroup.selectAll("path")
      .transition().duration(200)
      .style("stroke", "#69b3a2")
      .style("stroke-width", 1)
      .style("opacity", 0.3);
  }
});

onMounted(() => {
  initChart();
  updateChart();
});

watch(() => props.data, updateChart, { deep: true });
</script>

<template>
  <div ref="chartContainer" class="chart-wrapper"></div>
</template>

<style scoped>
.chart-wrapper { display: flex; justify-content: center; }
</style>