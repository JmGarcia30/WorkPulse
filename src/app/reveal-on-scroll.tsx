'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './landing-clean.module.css';

export function RevealOnScroll({
  children,
  className = '',
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !('IntersectionObserver' in window))
  );

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;

    const revealIfInOrAboveViewport = () => {
      const rect = node.getBoundingClientRect();
      if (rect.top <= window.innerHeight * 1.05) {
        setVisible(true);
        return true;
      }
      return false;
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px 80px 0px', threshold: 0.01 }
    );
    observer.observe(node);

    const onScrollOrHash = () => {
      if (revealIfInOrAboveViewport()) {
        observer.disconnect();
        window.removeEventListener('scroll', onScrollOrHash);
        window.removeEventListener('hashchange', onScrollOrHash);
      }
    };
    window.addEventListener('scroll', onScrollOrHash, { passive: true });
    window.addEventListener('hashchange', onScrollOrHash);

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScrollOrHash);
      window.removeEventListener('hashchange', onScrollOrHash);
    };
  }, [visible]);

  return (
    <div
      ref={ref}
      className={`${styles.revealBlock} ${visible ? styles.revealVisible : ''} ${className}`}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  );
}
