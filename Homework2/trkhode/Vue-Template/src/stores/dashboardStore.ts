import { defineStore } from 'pinia'

export type AudienceFilter = 'Children' | 'Adult' | null
export type AdaptedFilter = 'Adapted' | 'Not adapted' | null

export const useDashboardStore = defineStore('dashboard', {
  state: () => ({
    selectedGenre: null as string | null,
    selectedAudience: null as AudienceFilter,
    selectedAdapted: null as AdaptedFilter,
  }),
  actions: {
    setSelectedGenre(genre: string | null) {
      this.selectedGenre = genre
    },
    setSelectedAudience(audience: AudienceFilter) {
      this.selectedAudience = audience
    },
    setSelectedAdapted(adapted: AdaptedFilter) {
      this.selectedAdapted = adapted
    },
    clearFilters() {
      this.selectedGenre = null
      this.selectedAudience = null
      this.selectedAdapted = null
    },
  },
})
