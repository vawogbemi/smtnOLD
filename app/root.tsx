import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@mantine/spotlight/styles.css";
import "@mantine/dropzone/styles.css";
import "./styles/app.css";
import "./styles/customer.css";

import {
  Button,
  ColorSchemeScript,
  Container,
  MantineProvider,
  Stack,
  Text,
  Title,
  mantineHtmlProps,
} from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  isRouteErrorResponse,
} from "react-router";
import type { Route } from "./+types/root";
import { theme } from "./theme";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.ico" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,100..900&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#000000" />
        <Meta />
        <Links />
        <ColorSchemeScript defaultColorScheme="light" />
      </head>
      <body>
        <MantineProvider theme={theme} defaultColorScheme="light">
          <ModalsProvider>
            <Notifications position="top-right" />
            {children}
          </ModalsProvider>
        </MantineProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound ? "We can't find that page" : "Something went wrong";
  const detail = notFound
    ? "Check the address, or look up your order by its reference number."
    : isRouteErrorResponse(error)
      ? error.data || error.statusText
      : "The error was logged. Try again in a moment.";
  if (!notFound && !isRouteErrorResponse(error)) console.error(error);

  return (
    <Container size="sm" py={120}>
      <Stack gap="md" align="flex-start">
        <Text className="wide num" fw={900} fz={72} lh={1} c="smtn.6">
          {isRouteErrorResponse(error) ? error.status : "500"}
        </Text>
        <Title order={1}>{title}</Title>
        <Text c="dimmed" maw={480}>
          {String(detail)}
        </Text>
        <Button component="a" href={notFound ? "/tracking" : "/"} mt="sm">
          {notFound ? "Track an order" : "Go to the home page"}
        </Button>
      </Stack>
    </Container>
  );
}
