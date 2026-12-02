import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { Theme } from "@radix-ui/themes/components/index";

// Radix Themes CSS is imported inside globals.css, in its own
// cascade layer under Tailwind's utilities.
import "./globals.css";

import { cn } from "@/lib/utils";
import { NavTracker } from "./lib/appNav";

/* shadcn preset beEhf1qy: Inter for headings and body. */
const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Messenger",
  description: "Talk to the people you love.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("font-sans", inter.variable)}
    >
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {/*
            Radix Themes, tuned to the shadcn preset
            (luma · zinc · blue · small radius). Its
            surfaces and font are mapped onto the
            preset's tokens in globals.css.
          */}
          <Theme
            accentColor="blue"
            grayColor="mauve"
            radius="large"
            panelBackground="solid"
          >
            <NavTracker />
            {children}
            <Toaster richColors closeButton />
          </Theme>
        </ThemeProvider>
      </body>
    </html>
  );
}
