// Zone de texte qui grandit avec son contenu (pas de barre de défilement interne)
import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

export function ZoneAuto({ value, ...reste }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'style'> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ajuster = () => {
      el.style.height = 'auto';
      // + bordures ; une zone masquée (hauteur 0) garde sa hauteur normale
      if (el.scrollHeight) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    ajuster();
    // Largeur changée (rotation du téléphone, zone réaffichée) : on remesure
    let largeur = el.clientWidth;
    const obs = new ResizeObserver(() => { if (el.clientWidth !== largeur) { largeur = el.clientWidth; ajuster(); } });
    obs.observe(el);
    return () => obs.disconnect();
  }, [value]);
  return <textarea ref={ref} value={value} {...reste} />;
}
