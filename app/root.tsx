import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import { useEffect } from "react";
import type { Route } from "./+types/root";
import "./app.css";
import { launchImageLinks } from "./utils/launch-images";
import { useNavMotion } from "./utils/nav-motion";
import { RouteErrorPanel } from "./components/RouteErrorPanel";
import { useNavigationTiming } from "./hooks/useNavigationTiming";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
  { rel: "manifest", href: "/manifest.webmanifest" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
  // What iOS shows while the installed app opens, instead of a blank screen
  ...launchImageLinks,
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@600;700&family=Geist:wght@400..700&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#FFFFFF" />
        {/* Installed to the Home Screen it runs full screen, which iOS requires for push */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="BenchTalk" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <Meta />
        <Links />
        {/* Chrome offers its install prompt before hydration: keep it for the Add to Home Screen sheet */}
        <script
          dangerouslySetInnerHTML={{
            __html: `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installPrompt=e});addEventListener("appinstalled",function(){window.__installPrompt=null});`,
          }}
        />
      </head>
      <body>
        {/* Solid cover for the status bar area (app.css, .status-strip) */}
        <div aria-hidden className="status-strip" />
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  useNavMotion();
  useNavigationTiming();

  // The service worker only handles push (see public/sw.js)
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => console.error("Service worker failed:", error));
    }
  }, []);

  return <Outlet />;
}

// The last resort: only reached when a layout's own boundary can't render either
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorPanel error={error} where="root" />;
}
