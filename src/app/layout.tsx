import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Homesteaders' Bulletin",
  appleWebApp: { capable: true, title: "Homesteaders", statusBarStyle: "default" },
  description:
    "Discover local food, handmade goods, livestock and animal shares. Connect directly with local growers and neighbors.",
};

export const viewport: Viewport = { themeColor: "#244b43", viewportFit: "cover" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
