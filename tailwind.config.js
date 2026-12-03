/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{html,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'Fira Code',
          'Cascadia Code',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
      },
      colors: {
        // A deliberate, minimal palette — not a rainbow.
        surface: {
          0: '#ffffff',
          1: '#f8f9fa',
          2: '#f1f3f4',
          3: '#e8eaed',
        },
        ink: {
          primary: '#1f2328',
          secondary: '#57606a',
          muted: '#8c959f',
        },
        accent: {
          DEFAULT: '#0969da',
          hover: '#0860ca',
          subtle: '#ddf4ff',
        },
        border: {
          DEFAULT: '#d0d7de',
          subtle: '#e1e4e8',
        },
        success: { DEFAULT: '#1a7f37', bg: '#dafbe1' },
        warning: { DEFAULT: '#9a6700', bg: '#fff8c5' },
        danger: { DEFAULT: '#cf222e', bg: '#ffebe9' },
      },
      borderRadius: {
        DEFAULT: '6px',
        sm: '4px',
        md: '8px',
        lg: '12px',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(0,0,0,0.07)',
        DEFAULT:
          '0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)',
        md: '0 4px 6px -1px rgba(0,0,0,0.08), 0 2px 4px -1px rgba(0,0,0,0.04)',
        popup: '0 8px 24px rgba(0,0,0,0.15)',
      },
      fontSize: {
        // Extension popup has limited space — use a compact type scale.
        '2xs': ['10px', '14px'],
        xs: ['11px', '16px'],
        sm: ['12px', '18px'],
        base: ['13px', '20px'],
        md: ['14px', '20px'],
        lg: ['15px', '22px'],
        xl: ['17px', '24px'],
      },
    },
  },
  plugins: [],
};
