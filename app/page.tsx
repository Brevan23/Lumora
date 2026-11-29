import { Header } from "@/components/site/Header";
import { ScrollHero } from "@/components/site/hero/ScrollHero";
import { HowItWorks } from "@/components/site/HowItWorks";
import { Gallery } from "@/components/site/Gallery";
import { Testimonials } from "@/components/site/Testimonials";
import { TrustStrip } from "@/components/site/TrustStrip";
import { Faq } from "@/components/site/Faq";
import { Closing } from "@/components/site/Closing";
import { Footer } from "@/components/site/Footer";
import { Atmosphere } from "@/components/site/Atmosphere";
import { TrackViewContent } from "@/components/TrackViewContent";

export default function Home() {
  return (
    <>
      <Header overHero />
      {/* Dust and grain for everything below the hero; they wait for #top. */}
      <Atmosphere afterId="top" />
      <main className="relative z-[1] text-bone">
        <ScrollHero />
        <HowItWorks />
        <Gallery />
        <Testimonials />
        <div className="container-content py-6">
          <TrustStrip />
        </div>
        <Faq />
        <Closing />
      </main>
      <Footer />
      <TrackViewContent />
    </>
  );
}
