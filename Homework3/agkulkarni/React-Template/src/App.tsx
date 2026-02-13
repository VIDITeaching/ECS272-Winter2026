import Box from '@mui/material/Box';
import { useState } from 'react'
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { grey } from '@mui/material/colors';
import GenreBarChart from './components/GenreBarChart.jsx'
import RatingYearHeatmap from './components/RatingYearHeatmap.jsx'
import ParallelCoords from './components/ParallelCoords.jsx'

const theme = createTheme({
  palette: {
    primary:{
      main: grey[700],
    },
    secondary:{
      main: grey[700],
    }
  },
})

function Layout() {
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null)

  return (
    <Box id='main-container'>
      <div className="dashboard-page">
        <div className="dashboard-grid">
          <div className="dash-cell dash-context">
            <GenreBarChart topN={10} height={255} selectedGenre={selectedGenre} onSelectGenre={setSelectedGenre} />
          </div>

          <div className="dash-cell dash-focus">
            <RatingYearHeatmap height={255} selectedGenre={selectedGenre} />
          </div>

          <div className="dash-cell dash-advanced">
            <ParallelCoords height={255} maxDims={6} minDims={4} maxLines={550} selectedGenre={selectedGenre} />
          </div>
        </div>
      </div>
    </Box>
  )
}

function App() {
  return (
    <ThemeProvider theme={theme}>
      <Layout />
    </ThemeProvider>
  )
}

export default App
