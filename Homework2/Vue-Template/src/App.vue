<script setup lang="ts">
import GenreBarChartHorizontal from './components/GenreBarChartHorizontal.vue'
import PageCountRatingBoxPlot from './components/PageCountRatingBoxPlot.vue'
import GenreSankey from './components/GenreSankey.vue'
// Local components are available in the template automatically with `script setup`.
</script>

<!-- Using Vuetify components (Vuetify should be registered in the app entry). -->
<template>
  <VContainer id="main-container" class="d-flex flex-column" fluid>
    <VRow class="pa-0 dashboard-row">
      <VCol cols="5" class="pa-0 panel-full">
        <GenreBarChartHorizontal />
      </VCol>
      <VCol cols="7" class="pa-0 panel-right">
        <div class="panel-half">
          <PageCountRatingBoxPlot />
        </div>
        <div class="panel-half">
          <GenreSankey />
        </div>
      </VCol>
    </VRow>

  </VContainer>
</template>

<style scoped>
#main-container{
  height: 100%;
}

.dashboard-row {
  height: 100vh;
}

.panel-right {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.panel-half {
  height: 50%;
}

.panel-full {
  height: 100%;
}
</style>
