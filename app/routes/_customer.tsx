import { ClerkProvider, UserButton, useAuth } from "@clerk/react-router";
import { clerkMiddleware, rootAuthLoader } from "@clerk/react-router/server";
import { Button, Container, Group, Stack, Text, Title } from "@mantine/core";
import { IconCalculator, IconClipboardList, IconPackages, IconUsers } from "@tabler/icons-react";
import { Link, NavLink, Outlet } from "react-router";
import { PublicPage, SiteFooter } from "~/components/site";
import { clerkConfigured } from "~/lib/customer-auth.server";
import type { Route } from "./+types/_customer";

// The customer self-serve app: /form, /account and the sign-in pages.
// Clerk only runs on these routes, so staff pages and tracking links are
// unaffected by it.

const clerk = clerkMiddleware();

// Until the Clerk keys are set, these pages say "coming soon" instead of erroring.
export const middleware: Route.MiddlewareFunction[] = [(args, next) => (clerkConfigured() ? clerk(args, next) : next())];

export async function loader(args: Route.LoaderArgs) {
  if (!clerkConfigured()) return { ready: false as const };
  return { ready: true as const, clerk: await rootAuthLoader(args) };
}

const TABS = [
  { to: "/account", label: "My orders", short: "Orders", icon: IconPackages, end: true },
  { to: "/form", label: "Drop-off form", short: "New form", icon: IconClipboardList },
  { to: "/account/receivers", label: "Receivers", short: "Receivers", icon: IconUsers },
  { to: "/account/estimate", label: "Price estimate", short: "Prices", icon: IconCalculator },
];

export const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: "#1766d1",
    colorText: "#000000",
    colorBackground: "#ffffff",
    fontFamily: "Archivo, system-ui, sans-serif",
    borderRadius: "10px",
  },
};

export default function CustomerLayout({ loaderData }: Route.ComponentProps) {
  if (!loaderData.ready) return <ComingSoon />;
  return (
    <ClerkProvider
      loaderData={loaderData.clerk}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/account"
      signUpFallbackRedirectUrl="/account"
      afterSignOutUrl="/"
      appearance={CLERK_APPEARANCE}
    >
      <Shell />
    </ClerkProvider>
  );
}

function Shell() {
  const { isSignedIn } = useAuth();
  return (
    <div className="cust">
      <header className="site-header">
        <Container size="lg" h={64}>
          <Group h="100%" justify="space-between" wrap="nowrap">
            <Link to="/" aria-label="SMTN Cargo home" style={{ display: "flex" }}>
              <img src="/logo.png" alt="" width={56} height={56} style={{ margin: "-4px 0" }} />
            </Link>
            {isSignedIn ? (
              <Group gap={4} wrap="nowrap">
                <Group gap={4} className="site-nav" visibleFrom="sm" component="nav" aria-label="Your account">
                  {TABS.map((t) => (
                    <NavLink key={t.to} to={t.to} end={t.end} prefetch="intent">
                      {t.label}
                    </NavLink>
                  ))}
                </Group>
                <div style={{ marginLeft: 8, display: "flex" }}>
                  <UserButton />
                </div>
              </Group>
            ) : (
              <Button component={Link} to="/tracking" variant="subtle" color="dark">
                Track an order
              </Button>
            )}
          </Group>
        </Container>
      </header>
      <main className="cust-main">
        <Outlet />
      </main>
      <SiteFooter />
      {isSignedIn && (
        <nav className="cust-bar" aria-label="Your account">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => (isActive ? "active" : "")}>
              <t.icon size={20} />
              {t.short}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}

function ComingSoon() {
  return (
    <PublicPage>
      <Container size="sm" py={{ base: 56, sm: 96 }}>
        <Stack gap="md">
          <Title order={1}>Customer accounts are almost here</Title>
          <Text className="muted" fz="lg">
            Soon you'll be able to fill in your drop-off form online. For now, bring your boxes to the office and we'll do it with
            you at the counter.
          </Text>
          <Group>
            <Button component={Link} to="/tracking">
              Track an order
            </Button>
            <Button component={Link} to="/contact" variant="default">
              Contact us
            </Button>
          </Group>
        </Stack>
      </Container>
    </PublicPage>
  );
}
