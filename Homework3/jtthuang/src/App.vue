<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import * as d3 from 'd3';

import BarChart from './components/BarChart.vue';
import ScatterPlot from './components/ScatterPlot.vue';
import ParallelCoordinates from './components/ParallelCoordinates.vue';

interface Book {
  id: string;
  title: string;
  genre: string;
  year: number;
  pages: number;
  rating: number;
}

const books = ref<Book[]>([]);
const selectedGenre = ref<string | null>(null);
// NEW: Track which book is being hovered
const hoveredBook = ref<Book | null>(null);

const filteredBooks = computed(() => {
  if (!selectedGenre.value) return books.value;
  return books.value.filter(d => d.genre === selectedGenre.value);
});

const handleGenreSelect = (genre: string) => {
  selectedGenre.value = selectedGenre.value === genre ? null : genre;
};

// NEW: Handle hover event from Scatter Plot
const handleHover = (book: Book | null) => {
  hoveredBook.value = book;
};

onMounted(async () => {
  try {
    const rawData = await d3.csv('/data/books.csv');
    books.value = rawData.map((d: any, i) => ({
      id: d.id || `book-${i}`,
      title: d.title,
      genre: d.genre,
      year: +d.publicationYear,
      pages: +d.pageCount,
      rating: +d.rating_average
    })).filter(d => d.genre && d.year > 0);
  } catch (error) {
    console.error("Error loading CSV:", error);
  }
});
</script>

<template>
  <VContainer fluid>
    <VRow>
      <VCol cols="12" class="text-center">
        <h1>Book Dashboard (Interactive)</h1>
        <p>
          <span v-if="selectedGenre">Filtering by: <strong>{{ selectedGenre }}</strong></span>
          <span v-else>Click a bar to filter details</span>
          <br/>
          <span v-if="hoveredBook" style="color: #e91e63; font-weight: bold;">
            Selected: {{ hoveredBook.title }}
          </span>
          <span v-else style="color: #ccc;">Hover over a dot to see details</span>
        </p>
      </VCol>
    </VRow>

    <div v-if="books.length > 0">
      <VRow>
        <VCol cols="12" class="d-flex justify-center">
          <BarChart 
            :data="books" 
            :selectedGenre="selectedGenre"
            @genre-selected="handleGenreSelect" 
          />
        </VCol>
      </VRow>

      <VRow>
        <VCol cols="12" class="d-flex justify-center">
          <ScatterPlot 
            :data="filteredBooks" 
            @book-hover="handleHover"
          />
        </VCol>
      </VRow>

      <VRow>
        <VCol cols="12" class="d-flex justify-center">
          <ParallelCoordinates 
            :data="filteredBooks" 
            :hoveredBook="hoveredBook"
          />
        </VCol>
      </VRow>
    </div>

    <VRow v-else>
      <VCol cols="12" class="text-center">
        <p>Loading data...</p>
      </VCol>
    </VRow>
  </VContainer>
</template>