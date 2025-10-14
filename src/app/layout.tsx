import type {Metadata} from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";

const APP_NAME = "FacturaPro33";
const APP_DESCRIPTION = "Sistema de Facturación Profesional";

const manifest = {
  name: APP_NAME,
  short_name: APP_NAME,
  description: APP_DESCRIPTION,
  start_url: "/",
  display: "standalone",
  orientation: "portrait",
  background_color: "#FFFFFF",
  theme_color: "#A855F7",
  icons: [
    {
      src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='192' height='192' viewBox='0 0 24 24' fill='none' stroke='%23A855F7' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' class='lucide lucide-gem'%3E%3Cpath d='M6 3h12l4 6-10 13L2 9Z'/%3E%3Cpath d='M12 22 2 9l10-13 10 13-4 6h-12Z'/%3E%3Cpath d='m2 9 10 13 10-13'/%3E%3Cpath d='M12 22 6 3'/%3E%3Cpath d='m18 3-10 13'/%3E%3C/svg%3E",
      sizes: "192x192",
      type: "image/svg+xml",
    },
    {
      src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='512' height='512' viewBox='0 0 24 24' fill='none' stroke='%23A855F7' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' class='lucide lucide-gem'%3E%3Cpath d='M6 3h12l4 6-10 13L2 9Z'/%3E%3Cpath d='M12 22 2 9l10-13 10 13-4 6h-12Z'/%3E%3Cpath d='m2 9 10 13 10-13'/%3E%3Cpath d='M12 22 6 3'/%3E%3Cpath d='m18 3-10 13'/%3E%3C/svg%3E",
      sizes: "512x512",
      type: "image/svg+xml",
    },
  ],
};

const manifestAsDataUrl = `data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifest))}`;

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
  manifest: manifestAsDataUrl,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
  },
  formatDetection: {
    telephone: false,
  },
};


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content={manifest.theme_color} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter&display=swap" rel="stylesheet"></link>
      </head>
      <body className="font-body antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
