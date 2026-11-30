// Liste d'éléments du CV à cocher : ceux liés à l'offre d'abord, le reste derrière « Voir tout »
import { useState } from 'react';

interface Element { id: string; texte: string; precision?: string; /** Nombre de mots-clés de l'offre */ liens: number }
const NB_AFFICHES = 6;

export function ListeACocher({ titre, conseil, elements, coches, onBasculer }: {
  titre: string; conseil: string; elements: Element[]; coches: string[]; onBasculer: (id: string) => void;
}) {
  const [tout, setTout] = useState(false);
  // un élément coché reste toujours visible
  const affiches = tout ? elements : elements.filter((e, i) => i < NB_AFFICHES || coches.includes(e.id));
  return (
    <fieldset className="mb-3 min-w-0">
      <legend className="text-xs font-semibold text-gray-500 mb-1">{titre} <span className="font-normal">— {conseil}</span></legend>
      {!elements.length && <p className="text-xs text-gray-500">Rien à citer dans le CV relié.</p>}
      {affiches.map(e => (
        <label key={e.id} className="flex items-start gap-2 py-1 text-[12.5px] leading-snug cursor-pointer">
          <input type="checkbox" className="mt-0.5 shrink-0" checked={coches.includes(e.id)} onChange={() => onBasculer(e.id)} />
          <span className="min-w-0 break-words">
            {e.texte}
            {e.precision && <span className="block text-[11px] text-gray-500">{e.precision}</span>}
            {e.liens > 0 && <span className="block text-[11px] font-medium text-emerald-700">Répond à l’offre</span>}
          </span>
        </label>
      ))}
      {elements.length > affiches.length && <button type="button" className="text-xs text-brand-2 underline" onClick={() => setTout(true)}>Voir tout ({elements.length})</button>}
    </fieldset>
  );
}
