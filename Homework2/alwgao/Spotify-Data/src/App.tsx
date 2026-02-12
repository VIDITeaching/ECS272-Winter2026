import ArtistBar from './components/ArtistBar';
import GenreSankey from './components/GenreSankey';
import OverviewMap from './components/OverviewMap';

import Box from '@mui/material/Box';
import { grey } from '@mui/material/colors';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import { createTheme, ThemeProvider } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    primary: { main: grey[700] },
    secondary: { main: grey[700] }
  },
})

function Layout() {
  return (
    <Box id='main-container' sx={{ height: '100vh', width: '100vw', p: 1 }}>
      <Stack spacing={1} sx={{ height: '100%' }}>

        <Grid container spacing={1} sx={{ height: '55%' }}>
          <Grid size={12} sx={{ height: '100%' }}>
            <OverviewMap />
          </Grid>
        </Grid>


        <Grid container spacing={1} sx={{ height: '45%' }}>
          <Grid size={6} sx={{ height: '100%' }}>
            <GenreSankey />
          </Grid>
          <Grid size={6} sx={{ height: '100%' }}>
            <ArtistBar />
          </Grid>
        </Grid>

      </Stack>
    </Box>
  )
}

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <Layout />
    </ThemeProvider>
  )
}
