import { defineStore } from 'pinia'

export type AudienceFilter = 'Children' | 'Young Adult' | 'Adult' | null
export type AdaptedFilter = 'Adapted' | 'Not adapted' | null
export type RatingFilter = '4.5-5.0' | '4.0-4.49' | '3.5-3.99' | '<3.5' | 'Unknown' | null

export const useDashboardStore = defineStore('dashboard', {
  state: () => ({
    selectedGenre: null as string | null,
    selectedAudience: null as AudienceFilter,
    selectedAdapted: null as AdaptedFilter,
    selectedRating: null as RatingFilter,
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
    setSelectedRating(rating: RatingFilter) {
      this.selectedRating = rating
    },
    clearFilters() {
      this.selectedGenre = null
      this.selectedAudience = null
      this.selectedAdapted = null
      this.selectedRating = null
    },
  },
})
