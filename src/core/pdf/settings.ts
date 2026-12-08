import type { PdfSettings, PdfTheme } from '@/types';

const PX_PER_MM = 96 / 25.4;

const PAGE_FORMATS_MM = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
} as const;

export interface PdfPageGeometry {
  pageWidthMm: number;
  pageHeightMm: number;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  contentWidthPx: number;
  pageHeightPx: number;
}

export interface PdfThemePalette {
  backgroundHex: string;
  footerTextHex: string;
  footerDividerHex: string;
}

export function getPdfPageGeometry(settings: PdfSettings): PdfPageGeometry {
  const base = PAGE_FORMATS_MM[settings.pageSize];
  const isLandscape = settings.orientation === 'landscape';

  const pageWidthMm = isLandscape ? base.height : base.width;
  const pageHeightMm = isLandscape ? base.width : base.height;

  const marginTopMm = 14;
  const marginRightMm = 14;
  const marginBottomMm = 16; // Extra space for page number footer
  const marginLeftMm = 14;

  const contentWidthMm = pageWidthMm - marginLeftMm - marginRightMm;
  const contentHeightMm = pageHeightMm - marginTopMm - marginBottomMm;

  return {
    pageWidthMm,
    pageHeightMm,
    marginTopMm,
    marginRightMm,
    marginBottomMm,
    marginLeftMm,
    contentWidthMm,
    contentHeightMm,
    contentWidthPx: Math.round(contentWidthMm * PX_PER_MM),
    pageHeightPx: Math.floor(contentHeightMm * PX_PER_MM),
  };
}

export function getPdfThemePalette(theme: PdfTheme): PdfThemePalette {
  if (theme === 'dark') {
    return {
      backgroundHex: '#0d1117',
      footerTextHex: '#8b949e',
      footerDividerHex: '#30363d',
    };
  }
  return {
    backgroundHex: '#ffffff',
    footerTextHex: '#6e7781',
    footerDividerHex: '#e1e4e8',
  };
}
