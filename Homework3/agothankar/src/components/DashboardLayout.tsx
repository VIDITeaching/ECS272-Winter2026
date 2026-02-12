import React, { useState, useEffect } from "react";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";

import PanelCard from "./PanelCard";
import MedalStreamgraph from "./MedalStreamgraph";
import MedalStackedBarDDI from "./MedalStackedBarDDI";
import DisciplineWaffle from "./DisciplineWaffle";

export default function DashboardLayout() {
  const [selectedDateRange, setSelectedDateRange] = useState<
    [Date, Date] | null
  >(null);

  useEffect(() => {
    console.log("selectedDateRange:", selectedDateRange);
  }, [selectedDateRange]);

  return (
    <Box id="main-container">
      <Stack spacing={1} sx={{ height: "100%" }}>
        <Paper elevation={1} sx={{ p: 1.25, borderRadius: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
            Paris 2024 Medal Story: All-Rounders vs Specialists, Momentum Over
            Time, and What Powered Their Success
          </Typography>

          <Typography variant="body2" sx={{ opacity: 0.75, mt: 0.4 }}>
            This dashboard presents three perspectives on Olympic medal success:
            how broadly countries win across disciplines, how medal momentum
            evolves over time, and which disciplines contributed most to each
            country’s results.
          </Typography>

          <Box component="ul" sx={{ mt: 0.9, mb: 0, pl: 2.25, opacity: 0.9 }}>
            <li>
              <Typography variant="body2">
                In the first view, the streamgraph shows day by day momentum for
                the top countries. It highlights how medal volume rises and
                falls across the Games and makes shifts in momentum easier to
                see over time.
              </Typography>
            </li>

            <li>
              <Typography variant="body2">
                In the second view, stacked bars show total medals by type,
                while countries are ordered by Discipline Diversity Index (DDI).
                This helps compare medal composition while also contrasting
                countries based on how broadly they won across different
                disciplines.
              </Typography>
            </li>

            <li>
              <Typography variant="body2">
                In the final view, the waffle chart shows a country’s medal mix
                by discipline using medallist counts. It highlights the main
                contributing disciplines and groups smaller ones into “Other”
                for clarity
              </Typography>
            </li>
          </Box>
        </Paper>

        <Grid container spacing={1} sx={{ height: "50%" }}>
          <Grid size={12}>
            <PanelCard
              title="Medal Momentum Over Time: Daily Medal Surges by Country"
              subtitle="Streamgraph showing daily medal counts for top countries, highlighting shifts in competitive momentum throughout the Games."
              caption={
                <>
                  Each band represents a country’s daily medal count. Thicker
                  bands indicate more medals. Because the streamgraph uses a
                  wiggle baseline, compare band thickness rather than vertical
                  position.
                </>
              }
            >
              <MedalStreamgraph
                selectedDateRange={selectedDateRange}
                onDateRangeChange={setSelectedDateRange}
              />
            </PanelCard>
          </Grid>
        </Grid>

        <Grid container spacing={1} sx={{ height: "50%" }}>
          <Grid size={7}>
            <PanelCard
              title="Medal Outcomes Ranked by Discipline Diversity Index (DDI)"
              subtitle="Stacked medals by country (Gold/Silver/Bronze), ordered by DDI to compare specialists and all-rounders."
              caption={
                <>
                  DDI (Discipline Diversity Index) is computed as:
                  <span style={{ whiteSpace: "nowrap" }}> </span>
                  <b>
                    Number of disciplines with 1 or more medals ÷ Total medals.
                  </b>
                  &thinsp; Higher DDI indicates medals are spread across many
                  disciplines (all-rounders), while lower DDI indicates medals
                  are concentrated in fewer disciplines (specialists).
                </>
              }
            >
              <MedalStackedBarDDI selectedDateRange={selectedDateRange} />
            </PanelCard>
          </Grid>

          <Grid size={5}>
            <PanelCard
              title="A Country’s Medal Drivers: Discipline Mix"
              subtitle="Waffle chart where each tile represents approximately 1% of medallists (includes team sports)"
              caption={
                <>
                  This view counts medallists (individual athletes), so totals
                  reflect athlete medals rather than unique medal events. Colors
                  show medal contributions by discipline.
                </>
              }
            >
              <DisciplineWaffle selectedDateRange={selectedDateRange} />
            </PanelCard>
          </Grid>
        </Grid>
      </Stack>
    </Box>
  );
}
