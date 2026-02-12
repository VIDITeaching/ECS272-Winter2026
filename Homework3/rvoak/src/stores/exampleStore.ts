import { defineStore } from 'pinia'


export const useStore = defineStore('theStore', {
    state: () => ({
        count: 0,
        genreFilter: null as string | null,
    }),
    actions: {
        increment() {
            console.log('why')
            this.count++;
        },
        setGenreFilter(genre: string | null) {
            this.genreFilter = genre
        },
        toggleGenreFilter(genre: string) {
            this.genreFilter = this.genreFilter === genre ? null : genre
        },
    }
})
