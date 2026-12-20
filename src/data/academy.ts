import type { Bbox } from '@/domain/models';

export const academySource =
  'https://firms.modaps.eosdis.nasa.gov/content/notebooks/sample_viirs_snpp_071223.csv';
export const academyDocumentation =
  'https://firms.modaps.eosdis.nasa.gov/content/academy/data_ingest/firms_data_ingest.html';

export const academyCases = [
  {
    id: 'ecuador',
    title: 'Ecuador continental',
    subtitle: 'Ecuador · 12 julio 2023',
    bbox: [-81.2, -5.1, -74.8, 1.7],
  },
  { id: 'quebec', title: 'Quebec', subtitle: 'Canadá · 12 julio 2023', bbox: [-80, 48, -70, 56] },
  {
    id: 'ontario',
    title: 'Norte de Ontario',
    subtitle: 'Canadá · 12 julio 2023',
    bbox: [-92, 48, -82, 56],
  },
  {
    id: 'mato-grosso',
    title: 'Mato Grosso',
    subtitle: 'Brasil · 12 julio 2023',
    bbox: [-61, -18, -51, -9],
  },
] satisfies { id: string; title: string; subtitle: string; bbox: Bbox }[];
