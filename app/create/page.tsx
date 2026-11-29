import type { Metadata } from "next";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { CreateExperience } from "@/components/create/CreateExperience";
import { BRAND } from "@/lib/constants";

export const metadata: Metadata = {
  title: `Create yours, ${BRAND}`,
};

export default function CreatePage() {
  return (
    <>
      <Header overHero />
      <main className="bg-[#0b0907]">
        <CreateExperience />
      </main>
      <Footer />
    </>
  );
}
