// Écriture guidée : Vous / Moi / Nous, avec des questions et des débuts de phrases à insérer
import { Plus } from 'lucide-react';
import type { LangueCV, PartiesLettre } from '../../types';
import { GUIDE_LETTRE } from '../../data/lettreGuidee';
import { ZoneAuto } from './ZoneAuto';

export function EcritureGuidee({ langue, parties, onPartie }: {
  langue: LangueCV; parties: PartiesLettre; onPartie: (cle: keyof PartiesLettre, texte: string) => void;
}) {
  return (
    <>
      {GUIDE_LETTRE.map((g, i) => (
        <section key={g.cle} className="mb-3 rounded-lg border border-gray-200 p-3">
          <label htmlFor={`partie-${g.cle}`} className="block text-sm font-semibold text-gray-700">{i + 1}. {g.titre} <span className="font-normal text-gray-500">— {g.sousTitre}</span></label>
          <ul id={`questions-${g.cle}`} className="list-disc pl-4 my-1.5 text-[11.5px] text-gray-500 leading-snug">{g.questions.map(q => <li key={q}>{q}</li>)}</ul>
          <ZoneAuto id={`partie-${g.cle}`} aria-describedby={`questions-${g.cle}`} className="input resize-none leading-relaxed" rows={4}
            value={parties[g.cle]} onChange={e => onPartie(g.cle, e.target.value)} />
          <details className="mt-1.5">
            <summary className="cursor-pointer text-xs font-medium text-brand-2">Exemples de phrases</summary>
            {g.exemples[langue].map(ex => (
              <button key={ex} type="button" className="flex w-full items-start gap-1.5 mt-1 rounded px-2 py-1 text-left text-xs text-gray-700 bg-gray-50 hover:bg-gray-100"
                onClick={() => onPartie(g.cle, [parties[g.cle].trimEnd(), ex].filter(Boolean).join(' '))}>
                <Plus size={12} className="shrink-0 mt-0.5" /><span><span className="sr-only">Ajouter : </span>{ex}</span>
              </button>
            ))}
          </details>
        </section>
      ))}
    </>
  );
}
