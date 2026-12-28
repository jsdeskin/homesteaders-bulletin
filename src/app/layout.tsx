import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Homesteaders' Bulletin",
  description:
    "A free, local board for homegrown food — eggs, dairy, honey, meat shares, bread and more, from homesteaders all around your area.",
};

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
