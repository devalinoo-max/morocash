import React from 'react';
import { motion } from 'motion/react';

/**
 * Apparition douce à l'entrée dans l'écran (une seule fois).
 * Le mouvement réduit est géré par <MotionConfig reducedMotion="user"> dans LandingV2.
 */
export const Apparait: React.FC<{ children: React.ReactNode; delai?: number; className?: string }> = ({
  children,
  delai = 0,
  className,
}) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: 24 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '0px 0px -12% 0px' }}
    transition={{ duration: 0.6, delay: delai, ease: [0.2, 0.7, 0.2, 1] }}
  >
    {children}
  </motion.div>
);

/** Petite étoile à quatre branches des maquettes. */
export const Etincelle: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M12 0c.9 6.6 4.4 10.1 12 12-7.6 1.9-11.1 5.4-12 12-.9-6.6-4.4-10.1-12-12C7.6 10.1 11.1 6.6 12 0Z" fill="currentColor" />
  </svg>
);
