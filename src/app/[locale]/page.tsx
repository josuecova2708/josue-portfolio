import { setRequestLocale } from 'next-intl/server';
import HeroSection from '@/components/sections/HeroSection';
import AboutSection from '@/components/sections/AboutSection';
import ServicesSection from '@/components/sections/ServicesSection';
import TechStackSection from '@/components/sections/TechStackSection';
import WhyMeSection from '@/components/sections/WhyMeSection';
import ProcessSection from '@/components/sections/ProcessSection';
import LandingPagesSection from '@/components/sections/LandingPagesSection';
import PortfolioSection from '@/components/sections/PortfolioSection';
import ContactSection from '@/components/sections/ContactSection';

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <main>
      <HeroSection />
      <AboutSection />
      <ServicesSection />
      <TechStackSection />
      <WhyMeSection />
      <ProcessSection />
      <LandingPagesSection />
      <PortfolioSection />
      <ContactSection />
    </main>
  );
}
