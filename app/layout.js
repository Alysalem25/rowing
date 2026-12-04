import { Barlow_Condensed, Inter } from "next/font/google";
import NavBar from "@/components/NavBar";
import "./globals.css";

const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], style: ["normal", "italic"], variable: "--f-display" });
const body = Inter({ subsets: ["latin"], variable: "--f-body" });

export const metadata = {
  title: "Stroke Log",
  description: "Weekly training plan and session tracker",
  appleWebApp: { capable: true, title: "Stroke Log", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#061a2e" };
export default function RootLayout({ children }) {
  return (
    <html lang="en" dir="ltr">
      <body className={`${display.variable} ${body.variable}`}>
        <NavBar />
        <main className="wrap">{children}</main>
      </body>
    </html>
  );
}
