import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense, type ReactNode } from 'react';
import SiteHeader from '@/components/SiteHeader';
import { ViewerProvider } from '@/components/ViewerProvider';
import { getViewer } from '@/lib/session';
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Wolfiehood",
  description: "Simulated stock trading platform",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-svh flex-col">
        <Suspense fallback={<div aria-hidden="true" className="h-14 shrink-0 bg-red-900" />}>
            <SiteFrame>{children}</SiteFrame>
        </Suspense>
    </body>
    </html>
  );
}

async function SiteFrame({ children }: { children: ReactNode }) {
    const viewer = await getViewer();
    return (
        <ViewerProvider viewer={viewer}>
            <SiteHeader />
            {children}
        </ViewerProvider>
    );
}
