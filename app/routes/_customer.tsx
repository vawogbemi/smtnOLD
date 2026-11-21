import { ClerkProvider, useAuth, useClerk, useUser } from "@clerk/react-router";
import { clerkMiddleware, rootAuthLoader } from "@clerk/react-router/server";
import { Button, Container, Group, Menu, Stack, Text, Title } from "@mantine/core";
import { IconCalculator, IconLogout, IconPackages, IconPlus, IconUser, IconUsers } from "@tabler/icons-react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { PublicPage, SiteFooter } from "~/components/site";
import { clerkConfigured, customerPreview } from "~/lib/customer-auth.server";
import { CustomerSessionContext, useCustomerSession, type CustomerSession } from "~/lib/customer-session";
import "~/styles/customer.css";
import type { Route } from "./+types/_customer";

// The customer self-serve app: /form, /account and the sign-in pages.
// Clerk only runs on these routes, so staff pages and tracking links are
// unaffected by it.

const clerk = clerkMiddleware();

// Until the Clerk keys are set, these pages say "coming soon" instead of erroring.
export const middleware: Route.MiddlewareFunction[] = [(args, next) => (clerkConfigured() ? clerk(args, next) : next())];

export async function loader(args: Route.LoaderArgs) {
  if (customerPreview(args.request)) return { ready: "preview" as const };
  if (!clerkConfigured()) return { ready: false as const };
  return { ready: true as const, clerk: await rootAuthLoader(args) };
}

const PREVIEW: CustomerSession = {
  signedIn: true,
  name: "Ada Okafor",
  email: "ada@example.com",
  imageUrl: null,
  signOut: () => alert("Local preview: signing out is off."),
  preview: true,
};

const TABS = [
  { to: "/account", label: "My orders", short: "Orders", icon: IconPackages, end: true },
  { to: "/account/receivers", label: "Receivers", short: "Receivers", icon: IconUsers },
  { to: "/form", label: "New drop-off", short: "New form", icon: IconPlus, fab: true },
  { to: "/account/estimate", label: "Prices", short: "Prices", icon: IconCalculator },
];

export default function CustomerLayout({ loaderData }: Route.ComponentProps) {
  if (!loaderData.ready) return <ComingSoon />;
  if (loaderData.ready === "preview") {
    return (
      <CustomerSessionContext.Provider value={PREVIEW}>
        <Shell />
      </CustomerSessionContext.Provider>
    );
  }
  return (
    <ClerkProvider
      loaderData={loaderData.clerk}
      signInUrl="/sign-in"
      signUpUrl="/sign-in"
      signInFallbackRedirectUrl="/account"
      signUpFallbackRedirectUrl="/account"
      afterSignOutUrl="/"
    >
      <ClerkSession>
        <Shell />
      </ClerkSession>
    </ClerkProvider>
  );
}

function ClerkSession({ children }: { children: React.ReactNode }) {
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const value: CustomerSession = {
    signedIn: !!isSignedIn,
    name: user?.fullName ?? "",
    email: user?.primaryEmailAddress?.emailAddress ?? "",
    imageUrl: user?.hasImage ? user.imageUrl : null,
    signOut: () => signOut({ redirectUrl: "/" }),
    preview: false,
  };
  return <CustomerSessionContext.Provider value={value}>{children}</CustomerSessionContext.Provider>;
}

function Shell() {
  const { signedIn: isSignedIn } = useCustomerSession();
  const { pathname } = useLocation();
  const onAuthPage = pathname.startsWith("/sign-in") || pathname.startsWith("/sso-callback");
  const tabs = isSignedIn && !onAuthPage;
  // The drop-off form is a focused flow: on phones its own buttons replace the tab bar.
  const bar = tabs && pathname !== "/form";
  return (
    <div className="cust" data-tabs={bar || undefined} data-flow={(tabs && !bar) || undefined}>
      <header className="cust-top">
        <div className="cust-top-inner">
          <Link to={isSignedIn ? "/account" : "/"} className="cust-brand" aria-label="SMTN Cargo">
            <img src="/logo.png" alt="" />
          </Link>
          {tabs && (
            <nav className="cust-tabs" aria-label="Your account">
              {TABS.map((t) => (
                <NavLink key={t.to} to={t.to} end={t.end} prefetch="intent" className={({ isActive }) => (isActive ? "active" : "")}>
                  {t.label}
                </NavLink>
              ))}
            </nav>
          )}
          {isSignedIn && !onAuthPage ? (
            <AccountMenu />
          ) : (
            <Button component={Link} to="/tracking" variant="subtle" color="dark" size="sm">
              Track an order
            </Button>
          )}
        </div>
      </header>
      <main className={pathname.startsWith("/sign-in") ? undefined : "cust-main"}>
        <Outlet />
      </main>
      <SiteFooter />
      {bar && (
        <nav className="cust-bar" aria-label="Your account">
          {TABS.slice(0, 2).map((t) => (
            <Tab key={t.to} {...t} />
          ))}
          <Tab {...TABS[2]} />
          <Tab {...TABS[3]} />
          <MeTab />
        </nav>
      )}
    </div>
  );
}

function Tab({ to, short, icon: Icon, end, fab }: (typeof TABS)[number]) {
  return (
    <NavLink to={to} end={end} prefetch="intent" className={({ isActive }) => [fab ? "cust-fab" : "", isActive ? "active" : ""].join(" ")}>
      <span>
        <Icon size={fab ? 26 : 22} stroke={fab ? 2.4 : 1.8} />
      </span>
      <span>{short}</span>
    </NavLink>
  );
}

function initials(name: string | null | undefined, email: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length) return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
  return (email[0] ?? "?").toUpperCase();
}

function useMe() {
  const me = useCustomerSession();
  return { ...me, initials: initials(me.name, me.email) };
}

function AccountMenu() {
  const { name, email, imageUrl, signOut, initials: letters } = useMe();
  return (
    <Menu position="bottom-end" width={240} withinPortal>
      <Menu.Target>
        <button type="button" className="cust-avatar" aria-label="Your account">
          {imageUrl ? <img src={imageUrl} alt="" /> : letters}
        </button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>
          <Text fw={700} c="var(--ink)" fz="sm" truncate>
            {name || "Your account"}
          </Text>
          <Text fz="xs" truncate>
            {email}
          </Text>
        </Menu.Label>
        <Menu.Divider />
        <Menu.Item component={Link} to="/account" leftSection={<IconPackages size={16} />}>
          My orders
        </Menu.Item>
        <Menu.Item component={Link} to="/account/receivers" leftSection={<IconUsers size={16} />}>
          Receivers
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<IconLogout size={16} />} onClick={signOut}>
          Sign out
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

function MeTab() {
  const { email, imageUrl, signOut, initials: letters } = useMe();
  return (
    <Menu position="top-end" width={220} withinPortal>
      <Menu.Target>
        <button type="button" aria-label="Your account">
          <span className="cust-avatar" style={{ width: 24, height: 24, fontSize: 10 }}>
            {imageUrl ? <img src={imageUrl} alt="" /> : letters || <IconUser size={14} />}
          </span>
          <span>Me</span>
        </button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{email}</Menu.Label>
        <Menu.Item color="red" leftSection={<IconLogout size={16} />} onClick={signOut}>
          Sign out
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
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
