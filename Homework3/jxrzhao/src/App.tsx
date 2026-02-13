// import Example from './components/Example'
import { useState } from 'react';
import AgeHistogram from './components/AgeHistogram'
import AgeBeeSwarm from './components/AgeBeeSwarm'
import MedalSankey from './components/MedalSankey';
import Notes from './components/Notes'
import { NotesWithReducer, CountProvider } from './components/NotesWithReducer';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { grey } from '@mui/material/colors';

// Adjust the color theme for material ui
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

// For how Grid works, refer to https://mui.com/material-ui/react-grid/

function Layout() {
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);

  return (
    <Box id='main-container' sx={{ p: 2, boxSizing: 'border-box' }}>
      <Grid container spacing={2} sx={{ height: '100%' }}>
        {/* Left Panel: Chart 1 */}
        <Grid size={6} sx={{ height: '100%' }}>
          <Paper sx={{ height: '100%', p: 2, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <AgeBeeSwarm selectedCountry={selectedCountry} />
          </Paper>
        </Grid>

        {/* Right Panel: Split into two rows */}
        <Grid size={6} sx={{ height: '100%' }}>
          <Stack spacing={2} sx={{ height: '100%' }}>
            {/* Top Right: Chart 2 */}
            <Paper sx={{ flex: 1, p: 2, display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column' }}>
              <AgeHistogram selectedCountry={selectedCountry} setSelectedCountry={setSelectedCountry} />
            </Paper>
            {/* Bottom Right: Chart 3 */}
            <Paper sx={{ flex: 1, p: 2, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <MedalSankey />
            </Paper>
          </Stack>
        </Grid>
      </Grid>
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
