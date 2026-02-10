# Spotify Music Trends Dashboard
## View 1 — Genre Evolution Over Time (Stacked Area)
This view visualizes the distribution of the top 10 music genres using a stacked area chart.
Tracks associated with multiple genres are proportionally weighted to avoid over-counting.
### Design rationale
Stacked area charts effectively convey changes in composition and aggregate volume over time, enabling users to identify long-term genre trends and shifts in dominance.
### Interactivity
- Users can select a year range filter, which dynamically updates View 2 and View 3
- Hovering reveals genre-specific values for individual years
- The chart provides a natural entry point for further exploration of specific periods
### Analytical purpose
To provide a high-level overview of how genre popularity evolves across years and to reveal macro-level temporal patterns before deeper exploration.
Also, select meaningful time ranges for deeper analysis in other views
## View 2 — Popularity vs. Artist Scale (Scatter plot)
This view maps track popularity against artist follower counts, with color encoding track duration. Only the top 300 most popular tracks are shown to reduce visual clutter.
### Design rationale
A scatter-based representation supports multi-variable relationship analysis, while logarithmic scaling improves readability across large follower ranges. Color encoding enables an additional quantitative dimension without extra axes.
### Interactivity
- Duration filtering supports three modes:
    - All durations
    - ≥ threshold
    - ≤ threshold
- Adjusting the duration slider dynamically updates the plot
- Hovering over points reveals detailed track information
- Album type filters from View 3 are reflected here through coordinated interaction
### Analytical purpose
To explore whether popularity correlates with artist scale (top 300) and to examine potential duration trends among highly popular tracks (There's a saying that recent popular songs tend to be shorter). How do popularity patterns change across selected time ranges? Does higher artist popularity correlate with track popularity?
Also, the duration legend takes 3-97% data to filter outliers.
## View 3 — Popularity Distribution by Album Type (Boxplot)
This view summarizes popularity distributions across album types using boxplots with overlaid jittered points, including albums, singles, compilations.
### Design rationale
Boxplots provide robust statistical summaries (median, interquartile range, and spread), while jittered points preserve visibility of underlying distributions and outliers.
### Interactivity
- Hovering over a category temporarily filters View 2
- Clicking a category locks the filter for focused analysis
- Sample points can be toggled on or off to reduce clutter
### Analytical purpose
To compare variability and central tendency of popularity across release formats and assess structural differences between albums, singles, and compilations. For this chart, the main purpose is to introduce more factors mentioned in the dataset rather than using existing ones on the two charts above again.