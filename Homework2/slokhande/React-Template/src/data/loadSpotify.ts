import * as d3 from "d3";

export type SpotifyRow = {
  track_id: string;
  track_name: string;
  track_number: number | null;
  track_popularity: number | null;
  explicit: boolean;

  artist_name: string;
  artist_popularity: number | null;
  artist_followers: number | null;
  artist_genres: string;

  album_id: string;
  album_name: string;
  album_release_date: Date | null;
  album_total_tracks: number | null;
  album_type: string;

  track_duration_min: number | null;
};

function parseReleaseDate(s: string): Date | null {
  if (!s) return null;
  const str = String(s).trim();
  if (/^\d{4}$/.test(str)) return new Date(+str, 0, 1);
  if (/^\d{4}-\d{2}$/.test(str)) {
    const [y, m] = str.split("-").map(Number);
    return new Date(y, m - 1, 1);
  }
  const d = new Date(str);
  return Number.isNaN(+d) ? null : d;
}

const toNum = (x: any) => {
  const v = +x;
  return Number.isFinite(v) ? v : null;
};

const toBool = (x: any) => {
  const s = String(x).trim().toLowerCase();
  return s === "true" || s === "1";
};

export async function loadSpotify(): Promise<SpotifyRow[]> {
  const raw = await d3.csv("/data/spotify_data.csv");

  return raw.map((d) => ({
    track_id: d.track_id ?? "",
    track_name: d.track_name ?? "",
    track_number: toNum(d.track_number),
    track_popularity: toNum(d.track_popularity),
    explicit: toBool(d.explicit),

    artist_name: d.artist_name ?? "",
    artist_popularity: toNum(d.artist_popularity),
    artist_followers: toNum(d.artist_followers),
    artist_genres: d.artist_genres ?? "",

    album_id: d.album_id ?? "",
    album_name: d.album_name ?? "",
    album_release_date: parseReleaseDate(d.album_release_date ?? ""),
    album_total_tracks: toNum(d.album_total_tracks),
    album_type: d.album_type ?? "",

    track_duration_min: toNum(d.track_duration_min),
  }));
}
