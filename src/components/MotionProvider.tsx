'use client';

import { LazyMotion, domAnimation } from 'framer-motion';

// Loads only the animation features the site uses (incl. whileInView and exit),
// instead of the full framer-motion bundle. Components use `m.*` instead of `motion.*`.
export default function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      {children}
    </LazyMotion>
  );
}
