<script setup lang="ts">
import BarChart from './components/BarChart.vue'
import PublicationTimelineAreaChart from './components/PublicationTimelineAreaChart.vue'
import GenreSankey from './components/GenreSankey.vue'
</script>

<!-- Using Vuetify components (Vuetify should be registered in the app entry). -->
<template>
  <VContainer id="main-container" class="d-flex flex-column" fluid>
    <VRow class="pa-0 dashboard-row">
      <VCol cols="5" class="pa-0 panel-full">
        <BarChart />
      </VCol>
      <VCol cols="7" class="pa-0 panel-right">
        <div class="panel-half">
          <PublicationTimelineAreaChart />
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
