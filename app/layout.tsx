import type { Metadata } from "next";
import { Outfit, Merriweather, Fira_Code } from "next/font/google";
import { LanguageProvider } from "@/modules/shared/language";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

// Merriweather is not a variable font, so specifying weights is required
const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["300", "400", "700", "900"],
  variable: "--font-merriweather",
  display: "swap",
});

const firaCode = Fira_Code({
  subsets: ["latin"],
  variable: "--font-fira-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Afix Gadget",
  description: "Repair intake, point of sale, and inventory management.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`dark ${outfit.variable} ${merriweather.variable} ${firaCode.variable}`}
    >
      <body className="min-h-full flex flex-col font-sans text-base antialiased">
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
