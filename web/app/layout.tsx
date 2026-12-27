import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { AmbientWaterCanvas } from "@/components/shared/AmbientWaterCanvas";
import { ThemeProvider } from "@/components/shared/ThemeProvider";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/authCookie";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["300", "400"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: "Kano",
  description: "Simple Kanban task management",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialAccessToken = cookieStore.get(ACCESS_COOKIE)?.value ?? null;
  const initialRefreshToken = cookieStore.get(REFRESH_COOKIE)?.value ?? null;

  return (
    <html
      lang="en"
      data-theme="morning"
      className={`${fraunces.variable} ${plusJakartaSans.variable}`}
    >
      <body className="min-h-screen bg-canvas text-ink">
        <ThemeProvider>
          <AmbientWaterCanvas />
          <div className="relative z-10 min-h-screen flex flex-col">
            <AuthProvider
              initialAccessToken={initialAccessToken}
              initialRefreshToken={initialRefreshToken}
            >
              <Header />
              <main className="flex-1 min-w-0">{children}</main>
              <Footer />
              <Toaster
                position="bottom-right"
                toastOptions={{
                  style: {
                    background: "var(--surface-glass-strong)",
                    color: "var(--ink-primary)",
                    border: "1px solid var(--surface-border)",
                    boxShadow: "var(--shadow-rest)",
                    backdropFilter: "blur(18px)",
                    borderRadius: "18px",
                  },
                }}
              />
            </AuthProvider>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
