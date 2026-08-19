import { Header } from "@/components/site/Header";
import { Hero } from "@/components/site/Hero";
import { HowItWorks } from "@/components/site/HowItWorks";
import { Showcase } from "@/components/site/Showcase";
import { Gallery } from "@/components/site/Gallery";
import { UploadSection } from "@/components/site/UploadSection";
import { Testimonials } from "@/components/site/Testimonials";
import { Faq } from "@/components/site/Faq";
import { Footer } from "@/components/site/Footer";

export default function Home() {
  return (
    <>
      <Header overHero />
      <main>
        <Hero />
        <HowItWorks />
        <Showcase />
        <Gallery />
        <UploadSection />
        <Testimonials />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
