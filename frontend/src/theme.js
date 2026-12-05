// theme.js — single Chakra theme for the whole app
import { extendTheme } from '@chakra-ui/react'

// Brand: FLAME deep teal (existing dashboard colour) + FLAME gold accent from the logo
const colors = {
  vrv: {
    // kept for backwards compatibility with existing pages (colorScheme="vrv")
    50: '#e8f3f2',
    100: '#c9e2df',
    200: '#9fcac5',
    300: '#6fada7',
    400: '#3f8f88',
    500: '#1f6f69',
    600: '#195a55',
    700: '#134541',
    800: '#0d302d',
    900: '#071b19',
  },
  brand: {
    50: '#e8f3f2',
    100: '#c9e2df',
    200: '#9fcac5',
    300: '#6fada7',
    400: '#3f8f88',
    500: '#1f6f69',
    600: '#195a55',
    700: '#134541',
    800: '#0d302d',
    900: '#071b19',
  },
  gold: {
    50: '#fff8e6',
    100: '#feecbf',
    200: '#fddc8c',
    300: '#fcc94f',
    400: '#f7b524',
    500: '#e59e0b',
    600: '#b97c06',
    700: '#8c5d07',
    800: '#5e3f07',
    900: '#332204',
  },
  ink: {
    50: '#f6f7f8',
    100: '#eceef0',
    200: '#dcdfe3',
    300: '#c2c7ce',
    400: '#98a0aa',
    500: '#6b7480',
    600: '#4d5560',
    700: '#363d46',
    800: '#21262d',
    900: '#12161b',
  },
}

const theme = extendTheme({
  config: {
    initialColorMode: 'light',
    useSystemColorMode: false,
  },
  colors,
  fonts: {
    heading: '"Space Grotesk", system-ui, sans-serif',
    body: '"Space Grotesk", system-ui, sans-serif',
  },
  radii: {
    card: '16px',
  },
  shadows: {
    card: '0 1px 2px rgba(16, 24, 40, 0.04), 0 1px 3px rgba(16, 24, 40, 0.06)',
    cardHover: '0 4px 12px rgba(16, 24, 40, 0.08)',
    outline: '0 0 0 3px rgba(31, 111, 105, 0.35)',
  },
  styles: {
    global: (props) => ({
      'html, body': {
        bg: props.colorMode === 'dark' ? 'ink.900' : '#f5f7f7',
        color: props.colorMode === 'dark' ? 'ink.50' : 'ink.800',
        WebkitFontSmoothing: 'antialiased',
      },
      '::selection': { bg: 'brand.100' },
    }),
  },
  components: {
    Button: {
      baseStyle: { fontWeight: 600, borderRadius: '10px' },
      defaultProps: { colorScheme: 'brand' },
    },
    Card: {
      baseStyle: {
        container: {
          borderRadius: 'card',
          boxShadow: 'card',
          border: '1px solid',
          borderColor: 'blackAlpha.100',
        },
      },
    },
    Input: {
      defaultProps: { focusBorderColor: 'brand.500' },
      variants: {
        outline: {
          field: { borderRadius: '10px', bg: 'white', borderColor: 'ink.200', _hover: { borderColor: 'ink.300' } },
        },
      },
    },
    Select: { defaultProps: { focusBorderColor: 'brand.500' } },
    Textarea: { defaultProps: { focusBorderColor: 'brand.500' } },
    Tabs: { defaultProps: { colorScheme: 'brand' } },
    Badge: { baseStyle: { borderRadius: '6px', textTransform: 'none', fontWeight: 600 } },
    Heading: { baseStyle: { letterSpacing: '-0.01em', color: 'ink.900' } },
  },
})

export default theme
