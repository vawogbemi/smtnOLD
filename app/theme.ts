import { createTheme, type MantineColorsTuple } from "@mantine/core";

// SMTN blue, taken from the logo, as a 10-step scale.
const smtn: MantineColorsTuple = [
  "#EAF2FD",
  "#D3E3FA",
  "#A6C6F4",
  "#76A7EE",
  "#4D8CE8",
  "#2F7AE3",
  "#1766D1",
  "#0F57B5",
  "#0A4895",
  "#063870",
];

// Neutral scale for black-and-white surfaces.
const ink: MantineColorsTuple = [
  "#F5F5F5",
  "#E6E6E6",
  "#CCCCCC",
  "#B3B3B3",
  "#808080",
  "#4D4D4D",
  "#1A1A1A",
  "#0D0D0D",
  "#050505",
  "#000000",
];

export const theme = createTheme({
  primaryColor: "smtn",
  primaryShade: { light: 6, dark: 4 },
  colors: { smtn, ink },
  fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif",
  headings: {
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif",
    fontWeight: "800",
    sizes: {
      h1: { fontSize: "2.25rem", lineHeight: "1.1" },
      h2: { fontSize: "1.625rem", lineHeight: "1.2" },
      h3: { fontSize: "1.25rem", lineHeight: "1.3" },
      h4: { fontSize: "1.0625rem", lineHeight: "1.35" },
    },
  },
  black: "#000000",
  defaultRadius: "md",
  radius: { xs: "4px", sm: "6px", md: "10px", lg: "14px", xl: "20px" },
  cursorType: "pointer",
  focusRing: "auto",
  components: {
    Button: { defaultProps: { radius: "md" } },
    Paper: { defaultProps: { radius: "lg" } },
    Badge: { defaultProps: { radius: "sm", variant: "light" } },
    TextInput: { defaultProps: { radius: "md" } },
    Select: { defaultProps: { radius: "md", allowDeselect: false } },
    Table: { defaultProps: { verticalSpacing: "sm", horizontalSpacing: "md" } },
  },
});
