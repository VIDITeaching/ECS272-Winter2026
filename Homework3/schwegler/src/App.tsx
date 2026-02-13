import Bar_chart from './components/Bar_chart';
import SankeyChart from './components/Sankey_chart';
import ScatterPlot from './components/Scatter_plot'; 
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { grey } from '@mui/material/colors';
import Typography from '@mui/material/Typography';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';

import { useState, useEffect } from 'react';
import * as d3 from 'd3';

const theme = createTheme({
  palette: {
    primary: { main: grey[700] },
    secondary: { main: grey[700] }
  }
});

function Layout() {
  const [allGenres, setAllGenres] = useState<string[]>([]);
  const [selectedGenres, setSelectedGenres] = useState<Set<string>>(new Set());

  useEffect(() => {
    d3.csv('../../data/top_1000_most_swapped_books.csv', d3.autoType)
      .then(raw => {
        const counts: Record<string, number> = {};

        for (const row of raw as any[]) {
          if (!row.genre) continue;
          for (const g of row.genre.split(',')) {
            const genre = g.trim();
            if (!genre) continue;
            counts[genre] = (counts[genre] || 0) + 1;
          }
        }

        const sortedGenres = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(d => d[0]);

        setAllGenres(sortedGenres);
        setSelectedGenres(new Set(sortedGenres.slice(0, 5)));
      });
  }, []);

  const numGenres = selectedGenres.size;

  return (
    <Box id="main-container">
      <Stack spacing={1} sx={{ height: '100%', paddingTop: 4, paddingX: 4 }}>
        <Typography variant="h4" align="center" fontWeight={700}>
          Patterns in Genre Popularity, Ratings, and Film Adaptations
        </Typography>
        <Grid container spacing={2} sx={{ height: '40%' }}>
          <Grid size={6}>
            <Bar_chart numGenres={numGenres} selectedGenres={selectedGenres} />
          </Grid>
          <Grid size={6}>
            <ScatterPlot selectedGenres={selectedGenres} />
          </Grid>
        </Grid>
        <Grid container spacing={2} sx={{ height: '60%' }} justifyContent="center">
          <Grid size={8}>
            <SankeyChart numGenres={numGenres} selectedGenres={selectedGenres} />
          </Grid>
          <Grid size={3}>
            <Stack spacing={2} sx={{}}>
              <Typography variant="subtitle1" fontWeight={600}>
                Select genres ({numGenres} selected)
              </Typography>
              <Box
                sx={{
                  maxHeight: 260,
                  overflowY: 'auto',
                  overflowX: 'hidden',
                  border: '1px solid #ccc',
                  borderRadius: 1,
                  padding: 1
                }}>
                <FormGroup sx={{ flexDirection: 'column' }}>
                  {allGenres.map(genre => (
                    <FormControlLabel
                      key={genre}
                      control={
                        <Checkbox
                          checked={selectedGenres.has(genre)}
                          onChange={(e) => {
                            const next = new Set(selectedGenres);
                            if (e.target.checked){
                              next.add(genre);
                            }
                            else{
                              if(next.size === 1) return;
                              next.delete(genre);
                            }
                            setSelectedGenres(next);
                          }}
                        />
                      }
                      label={genre}
                    />
                  ))}
                </FormGroup>
              </Box>
            </Stack>
          </Grid>
        </Grid>
      </Stack>
    </Box>
  );
}

function App() {
  return (
    <ThemeProvider theme={theme}>
      <Layout />
    </ThemeProvider>
  );
}

export default App;
