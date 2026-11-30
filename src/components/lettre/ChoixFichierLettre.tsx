// Import d'une lettre, étape 1 : déposer un fichier ou coller le texte
import { useState } from 'react';
import { ClipboardPaste, FileUp, Loader2, ShieldCheck } from 'lucide-react';

export function ChoixFichierLettre({ chargement, erreur, onFichier, onTexte }: {
  chargement: boolean; erreur: string; onFichier: (f: File) => void; onTexte: (t: string) => void;
}) {
  const [survol, setSurvol] = useState(false);
  const [texte, setTexte] = useState('');
  return (
    <>
      <label
        onDragOver={e => { e.preventDefault(); setSurvol(true); }}
        onDragLeave={() => setSurvol(false)}
        onDrop={e => { e.preventDefault(); setSurvol(false); const f = e.dataTransfer.files[0]; if (f && !chargement) onFichier(f); }}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition focus-within:ring-2 focus-within:ring-brand-2 ${survol ? 'border-brand-2 bg-sky-50' : 'border-gray-300 hover:border-gray-400'}`}>
        {chargement ? <Loader2 className="animate-spin text-brand-2" size={30} /> : <FileUp className="text-brand-2" size={30} />}
        <b>{chargement ? 'Lecture du fichier…' : 'Déposez votre lettre ici ou cliquez pour la choisir'}</b>
        <span className="text-xs text-gray-500">PDF, Word (.docx), LibreOffice (.odt) ou texte (.txt)</span>
        <span className="text-[11px] text-gray-500">Google Docs : Fichier › Télécharger › Microsoft Word (.docx).</span>
        <input type="file" accept=".pdf,.docx,.odt,.txt" className="sr-only" disabled={chargement}
          onChange={e => { const f = e.target.files?.[0]; if (f) onFichier(f); e.target.value = ''; }} />
      </label>
      {erreur && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 mt-3">{erreur}</p>}
      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-medium text-gray-700"><ClipboardPaste size={15} className="inline mr-1" /> Ou coller le texte de la lettre</summary>
        <textarea className="input mt-2 min-h-[160px] text-xs" aria-label="Texte de la lettre à importer" value={texte} onChange={e => setTexte(e.target.value)} />
        <button type="button" className="btn-primary mt-2" disabled={texte.trim().length < 20} onClick={() => onTexte(texte)}>Lire le texte</button>
      </details>
      <p className="flex gap-1.5 text-xs text-gray-500 mt-4">
        <ShieldCheck size={15} className="shrink-0 text-emerald-600" />
        Le fichier est lu directement dans votre navigateur : il n'est envoyé nulle part.
      </p>
    </>
  );
}
