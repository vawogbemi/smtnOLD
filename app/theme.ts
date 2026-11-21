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

// Cargo-label amber, used sparingly for "in transit" and highlights.
const amber: MantineColorsTuple = [
  "#FFF8E1",
  "#FFEDB3",
  "#FFE180",
  "#FFD54D",
  "#FFC926",
  "#F2A900",
  "#D99600",
  "#B37C00",
  "#8C6100",
  "#664700",
];

export const theme = createTheme({
  primaryColor: "smtn",
  primaryShade: { light: 6, dark: 4 },
  colors: { smtn, amber },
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
  black: "#0E1B2C",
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
