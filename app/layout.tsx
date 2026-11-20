import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Courtside / WBB — Broadcast stat pack",
  description: "Live NCAA D1 women's basketball scores, team and player statistics, and play-by-play from ESPN.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
