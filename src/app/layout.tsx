import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/components/LanguageProvider";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Chatbot from "@/components/Chatbot";

export const metadata: Metadata = {
  title: "भूमि अभिलेख सत्यापन — Land Record Verification System",
  description:
    "Government portal for rural land record verification, 3D boundary visualization, conflict resolution, and weighted RAG farmer assistance.",
  keywords: [
    "land records",
    "bhumi abhilekh",
    "land verification",
    "polygon visualization",
    "khatauni",
    "digital india",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-gray-50 antialiased text-gray-900">
        <LanguageProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <Chatbot />
        </LanguageProvider>
      </body>
    </html>
  );
}
