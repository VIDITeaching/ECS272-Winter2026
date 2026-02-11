import * as d3 from "d3";

export const Charts = () => `
  <h1>Spotify Drill-Down Dashboard</h1>
  
  <p class="dashboard-description">
    Explore the evolution of music popularity on Spotify from 1950 to 2025. 
    Discover how track releases have grown over time, identify top artists in any era, 
    and drill down to analyze individual track popularity patterns.
  </p>
  
  <div class="how-to-use">
    <strong>How to Use:</strong>
    <span class="instruction">1️⃣ Drag on the timeline to select years</span>
    <span class="instruction">2️⃣ Click an artist bar to drill down</span>
    <span class="instruction">3️⃣ Hover over any element for details</span>
  </div>
  
  <div class="filter-controls">
    <div id="filter-state">Showing: All Years (1950-2025) | All Artists</div>
    <button id="reset-btn">Reset Filters</button>
  </div>
  
  <div class="dashboard">
    <div class="top">
      <div class="card"><svg id="year-svg"></svg></div>
      <div class="card"><svg id="artist-svg"></svg></div>
    </div>
    <div class="card"><svg id="track-svg"></svg></div>
  </div>
`;

let fullData = [];
let selectedYears = [1950, 2025];
let selectedArtist = null;

function updateFilterState() {
  const yearRange = selectedYears[0] === 1950 && selectedYears[1] === 2025 
    ? "All Years (1950-2025)" 
    : `Years ${selectedYears[0]}-${selectedYears[1]}`;
  
  const artistFilter = selectedArtist 
    ? `Artist: ${selectedArtist}` 
    : "All Artists";
  
  const filterStateEl = document.getElementById("filter-state");
  if (filterStateEl) {
    filterStateEl.textContent = `Showing: ${yearRange} | ${artistFilter}`;
  }
}

export async function mountCharts() {
  const data = await d3.csv("./data/spotify_data_clean.csv", d => ({
    track_id: d.track_id,
    track_name: d.track_name,
    track_number: +d.track_number,
    track_popularity: +d.track_popularity,
    explicit: d.explicit === "True" || d.explicit === "true" || d.explicit === "1",
    artist_name: d.artist_name,
    artist_popularity: +d.artist_popularity,
    artist_followers: +d.artist_followers,
    artist_genres: d.artist_genres ? d.artist_genres.split(",").map(g => g.trim()) : [],
    album_id: d.album_id,
    album_name: d.album_name,
    album_release_date: d.album_release_date,
    album_total_tracks: +d.album_total_tracks,
    album_type: d.album_type,
    track_duration_min: +d.track_duration_min,
    year: d.album_release_date ? +d.album_release_date.slice(0, 4) : null
  }));

  fullData = data.filter(d => d.year && d.year >= 1950 && d.year <= 2025);

  drawYearChart();
  updateArtistChart();
  updateTrackChart();
  updateFilterState();
  
  // Add reset button functionality
  const resetBtn = document.getElementById("reset-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      selectedYears = [1950, 2025];
      selectedArtist = null;
      drawYearChart();
      updateArtistChart();
      updateTrackChart();
      updateFilterState();
    });
  }
}

function drawYearChart() {
  const svg = d3.select("#year-svg");
  svg.selectAll("*").remove();

  const width = svg.node().clientWidth;
  const height = svg.node().clientHeight;
  const margin = { top: 40, right: 20, bottom: 40, left: 50 };

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;

  const counts = d3.rollups(fullData, v => v.length, d => d.year)
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year - b.year);

  const x = d3.scaleLinear()
    .domain(d3.extent(counts, d => d.year))
    .range([0, w]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(counts, d => d.count)])
    .nice()
    .range([h, 0]);

  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).tickFormat(d3.format("d")).tickValues(d3.range(1950, 2030, 10)));

  g.append("g").call(d3.axisLeft(y));

  // Create line generator
  const line = d3.line()
    .x(d => x(d.year))
    .y(d => y(d.count))
    .curve(d3.curveMonotoneX);

  // Create area generator for fill
  const area = d3.area()
    .x(d => x(d.year))
    .y0(h)
    .y1(d => y(d.count))
    .curve(d3.curveMonotoneX);

  // Add area fill
  g.append("path")
    .datum(counts)
    .attr("fill", "#1db954")
    .attr("opacity", 0.3)
    .attr("d", area);

  // Add line
  g.append("path")
    .datum(counts)
    .attr("fill", "none")
    .attr("stroke", "#1db954")
    .attr("stroke-width", 2.5)
    .attr("d", line);

  // Add dots for interaction
  g.selectAll("circle")
    .data(counts)
    .join("circle")
    .attr("cx", d => x(d.year))
    .attr("cy", d => y(d.count))
    .attr("r", 3)
    .attr("fill", "#1db954")
    .attr("opacity", 0.8)
    .append("title")
    .text(d => `${d.year}: ${d.count} tracks`);

  const brush = d3.brushX()
    .extent([[0, 0], [w, h]])
    .on("brush end", ({ selection }) => {
      if (selection) {
        const [x0, x1] = selection.map(x.invert);
        selectedYears = [Math.round(x0), Math.round(x1)];
        updateArtistChart();
        updateTrackChart();
        updateFilterState();
      }
    });

  g.append("g").call(brush);

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 20)
    .attr("text-anchor", "middle")
    .style("font-weight", "bold")
    .text("Tracks Over Time (Brush to Filter)");

  g.append("text")
    .attr("x", w / 2)
    .attr("y", h + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Year");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -h / 2)
    .attr("y", -35)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Number of Tracks");
}

function updateArtistChart() {
  const svg = d3.select("#artist-svg");
  svg.selectAll("*").remove();

  const width = svg.node().clientWidth;
  const height = svg.node().clientHeight;
  const margin = { top: 40, right: 100, bottom: 40, left: 140 };

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;

  const filtered = fullData.filter(d => d.year >= selectedYears[0] && d.year <= selectedYears[1]);

  const byArtist = d3.rollups(
    filtered.filter(d => d.artist_name && d.artist_name !== 'FALSE' && d.artist_name.trim() !== ''),
    v => ({ popularity: v[0].artist_popularity, trackCount: v.length }),
    d => d.artist_name
  )
    .map(([artist, data]) => ({ artist, popularity: data.popularity, trackCount: data.trackCount }))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 10);

  const y = d3.scaleBand()
    .domain(byArtist.map(d => d.artist))
    .range([0, h])
    .padding(0.2);

  const x = d3.scaleLinear()
    .domain([0, 100])
    .range([0, w]);

  g.append("g").call(d3.axisLeft(y));
  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x));

  const bars = g.selectAll("rect")
    .data(byArtist, d => d.artist);

  bars.join(
    enter => {
      const rects = enter.append("rect")
        .attr("y", d => y(d.artist))
        .attr("height", y.bandwidth())
        .attr("x", 0)
        .attr("width", 0)
        .attr("fill", d => d.artist === selectedArtist ? "#e15759" : "#4e79a7")
        .attr("opacity", 0.85)
        .style("cursor", "pointer")
        .on("click", (e, d) => {
          selectedArtist = d.artist;
          updateArtistChart();
          updateTrackChart();
          updateFilterState();
        })
        .on("mouseenter", function(e, d) {
          if (d.artist !== selectedArtist) {
            d3.select(this)
              .transition()
              .duration(200)
              .attr("opacity", 1);
          }
        })
        .on("mouseleave", function(e, d) {
          if (d.artist !== selectedArtist) {
            d3.select(this)
              .transition()
              .duration(200)
              .attr("opacity", 0.85);
          }
        });
      
      rects.append("title")
        .text(d => `${d.artist}\nArtist popularity: ${d.popularity}\nTracks in selection: ${d.trackCount}`);
      
      rects.transition()
        .duration(800)
        .attr("width", d => x(d.popularity));
      
      return rects;
    },

    update => {
      update
        .style("cursor", "pointer")
        .on("mouseenter", function(e, d) {
          if (d.artist !== selectedArtist) {
            d3.select(this)
              .transition()
              .duration(200)
              .attr("opacity", 1);
          }
        })
        .on("mouseleave", function(e, d) {
          if (d.artist !== selectedArtist) {
            d3.select(this)
              .transition()
              .duration(200)
              .attr("opacity", 0.85);
          }
        })
        .transition()
        .duration(800)
        .attr("width", d => x(d.popularity))
        .attr("fill", d => d.artist === selectedArtist ? "#e15759" : "#4e79a7");
      
      return update;
    },

    exit => {
      exit.transition()
        .duration(500)
        .attr("width", 0)
        .remove();
      
      return exit;
    }
  );

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 20)
    .attr("text-anchor", "middle")
    .style("font-weight", "bold")
    .text("Top Artists in Selection (Click to Drill Down)");

  g.append("text")
    .attr("x", w / 2)
    .attr("y", h + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Artist Popularity");

  const legend = svg.append("g")
    .attr("transform", `translate(${width - margin.right + 10}, ${margin.top})`);

  legend.append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", 15)
    .attr("height", 15)
    .attr("fill", "#e15759")
    .attr("opacity", 0.85);

  legend.append("text")
    .attr("x", 20)
    .attr("y", 12)
    .style("font-size", "11px")
    .text("Selected");

  legend.append("rect")
    .attr("x", 0)
    .attr("y", 25)
    .attr("width", 15)
    .attr("height", 15)
    .attr("fill", "#4e79a7")
    .attr("opacity", 0.85);

  legend.append("text")
    .attr("x", 20)
    .attr("y", 37)
    .style("font-size", "11px")
    .text("Unselected");
}

function updateTrackChart() {
  const svg = d3.select("#track-svg");
  svg.selectAll("*").remove();

  const width = svg.node().clientWidth;
  const height = svg.node().clientHeight;
  const margin = { top: 40, right: 120, bottom: 120, left: 60 };

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;

  let filtered = fullData.filter(d => d.year >= selectedYears[0] && d.year <= selectedYears[1]);
  if (selectedArtist) {
    filtered = filtered.filter(d => d.artist_name === selectedArtist);
  }

  const tracks = filtered
    .sort((a, b) => b.track_popularity - a.track_popularity)
    .slice(0, 15);

  const x = d3.scaleBand()
    .domain(d3.range(tracks.length))
    .range([0, w])
    .padding(0.3);

  const y = d3.scaleLinear()
    .domain([0, 100])
    .range([h, 0]);

  const sizeScale = d3.scaleSqrt()
    .domain(d3.extent(tracks, d => d.track_duration_min))
    .range([4, 8]);

  const colorScale = d3.scaleSequential(d3.interpolateViridis)
    .domain([0, tracks.length - 1]);

  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).tickFormat((i) => {
      const track = tracks[i];
      if (!track) return '';
      return track.track_name.length > 15 
        ? track.track_name.substring(0, 15) + '...' 
        : track.track_name;
    }))
    .selectAll("text")
    .attr("transform", "rotate(-45)")
    .style("text-anchor", "end")
    .style("font-size", "10px");

  g.append("g").call(d3.axisLeft(y));

  // Draw lollipop stems and circles
  const lollipops = g.selectAll(".lollipop")
    .data(tracks)
    .join("g")
    .attr("class", "lollipop");

  lollipops.each(function(d, i) {
    const group = d3.select(this);
    
    // Stem (line)
    const line = group.selectAll("line")
      .data([d])
      .join("line")
      .attr("x1", x(i) + x.bandwidth() / 2)
      .attr("x2", x(i) + x.bandwidth() / 2)
      .attr("y1", h)
      .attr("y2", h)
      .attr("stroke", colorScale(i))
      .attr("stroke-width", 2);
    
    line.transition()
      .duration(800)
      .attr("y2", y(d.track_popularity));
    
    // Circle at top
    const circle = group.selectAll("circle")
      .data([d])
      .join("circle")
      .attr("cx", x(i) + x.bandwidth() / 2)
      .attr("cy", h)
      .attr("r", sizeScale(d.track_duration_min))
      .attr("fill", colorScale(i))
      .attr("stroke", "#fff")
      .attr("stroke-width", 1.5);
    
    circle.transition()
      .duration(800)
      .attr("cy", y(d.track_popularity));
    
    // Tooltip
    circle.append("title")
      .text(`${d.track_name}\nArtist: ${d.artist_name}\nPopularity: ${d.track_popularity}\nDuration: ${d.track_duration_min} min`);
  });

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 20)
    .attr("text-anchor", "middle")
    .style("font-weight", "bold")
    .text(selectedArtist ? `Top Tracks by ${selectedArtist}` : "Top Tracks in Selection");

  g.append("text")
    .attr("x", w / 2)
    .attr("y", h + 100)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Track Name");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -h / 2)
    .attr("y", -40)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Track Popularity");

  const legendHeight = 100;
  const legendWidth = 15;
  const legend = svg.append("g")
    .attr("transform", `translate(${width - margin.right + 20}, ${margin.top + 20})`);

  const legendScale = d3.scaleLinear()
    .domain([0, legendHeight])
    .range([0, tracks.length - 1]);

  const gradient = svg.append("defs")
    .append("linearGradient")
    .attr("id", "viridis-gradient")
    .attr("x1", "0%")
    .attr("y1", "0%")
    .attr("x2", "0%")
    .attr("y2", "100%");

  for (let i = 0; i <= 10; i++) {
    gradient.append("stop")
      .attr("offset", `${i * 10}%`)
      .attr("stop-color", colorScale(legendScale(i * legendHeight / 10)));
  }

  legend.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .style("fill", "url(#viridis-gradient)");

  legend.append("text")
    .attr("x", legendWidth + 5)
    .attr("y", 0)
    .style("font-size", "10px")
    .text("Rank 1");

  legend.append("text")
    .attr("x", legendWidth + 5)
    .attr("y", legendHeight)
    .style("font-size", "10px")
    .text(`Rank ${tracks.length}`);

  legend.append("text")
    .attr("x", 0)
    .attr("y", -10)
    .style("font-size", "11px")
    .style("font-weight", "bold")
    .text("Track Rank");
}