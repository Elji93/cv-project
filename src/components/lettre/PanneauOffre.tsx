// ============================================================================
//  Adapter la lettre à l'offre : offre (collée ou reprise de l'analyseur),
//  mots-clés communs avec le CV, compétences et missions à citer.
// ============================================================================
import { useMemo, useState } from 'react';
import { ChevronDown, Plus, Target } from 'lucide-react';
import type { CV, LettreMotivation } from '../../types';
import { useAppStore } from '../../store/useAppStore';
import { confirmer } from '../../store/dialogues';
import { choixValides, phrasesChoisies } from '../../lib/brouillon';
import { ajouterParagraphe } from '../../lib/lettre';
import { analyserOffreLettre, elementsCitables } from '../../lib/lettreOffre';
import { CLE_OFFRE, lireLocal, LONGUEUR_MIN_OFFRE } from '../../lib/offreAnalyseur';
import { Astuce, ZoneTexte } from '../commun/Champs';
import { ListeACocher } from './ListeACocher';

const basculer = (liste: string[], x: string) => (liste.includes(x) ? liste.filter(y => y !== x) : [...liste, x]);

export function PanneauOffre({ cv, lettre: l, onModifier }: {
  cv: CV; lettre: LettreMotivation; onModifier: (m: (l: LettreMotivation) => void) => void;
}) {
  const perso = useAppStore(e => e.synonymesPerso);
  const [ouvert, setOuvert] = useState(false);
  const [offreAnalyseur] = useState(() => lireLocal(CLE_OFFRE).trim());
  const analyse = useMemo(() => (ouvert ? analyserOffreLettre(cv, l.offre, l.corps, perso) : null), [ouvert, cv, l.offre, l.corps, perso]);
  const elements = useMemo(() => elementsCitables(cv, analyse), [cv, analyse]);
  const choix = choixValides(cv, l);
  const nbChoix = choix.competences.length + choix.missions.length;

  const reprendre = async () => {
    if (l.offre.trim() && !await confirmer({ titre: 'Remplacer l’offre ?', message: 'L’offre de cette lettre sera remplacée par celle de l’analyseur ATS (Ctrl+Z pour revenir en arrière).', libelleOk: 'Remplacer' })) return;
    onModifier(x => { x.offre = offreAnalyseur; });
  };

  return (
    <section className="mb-4 rounded-lg border border-gray-200">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="w-full flex items-center gap-2 px-3 py-2 text-sm font-semibold text-gray-700 text-left">
        <Target size={15} className="text-brand-2 shrink-0" />
        <span className="flex-1">Adapter la lettre à l’offre</span>
        {nbChoix > 0 && <span className="text-[11px] font-medium text-emerald-700">{nbChoix} à citer</span>}
        <ChevronDown size={15} className={ouvert ? 'rotate-180' : ''} />
      </button>
      {ouvert && (
        <div className="px-3 pb-3">
          {offreAnalyseur.length >= LONGUEUR_MIN_OFFRE && offreAnalyseur !== l.offre.trim() && (
            <button type="button" className="btn-sm mb-2" onClick={reprendre}>Reprendre l’offre de l’analyseur ATS</button>
          )}
          <ZoneTexte libelle="Offre visée" rows={4} valeur={l.offre} onValeur={v => onModifier(x => { x.offre = v; })}
            placeholder="Collez ici le texte complet de l’offre"
            aide="Elle sert seulement à comparer, dans votre navigateur : elle n’apparaît pas dans la lettre." />
          {l.offre.trim() && !analyse && <p className="text-xs text-amber-700 mb-3">Collez au moins quelques lignes de l’offre.</p>}
          {analyse && analyse.langueOffre !== cv.langue && (
            <Astuce ton="alerte">L’offre semble rédigée en {analyse.langueOffre === 'en' ? 'anglais' : 'français'}, mais le CV relié est en {cv.langue === 'en' ? 'anglais' : 'français'}. La lettre suit la langue du CV.</Astuce>
          )}
          {analyse && (
            <div className="mb-3 text-xs">
              <p className="font-semibold text-gray-500 mb-1">Mots-clés communs avec votre CV <span className="font-normal">({analyse.communs.filter(k => k.cite).length}/{analyse.communs.length} dans la lettre)</span></p>
              {analyse.communs.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {analyse.communs.map(k => (
                    <li key={k.terme} className={`rounded-full border px-2 py-0.5 ${k.cite ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-gray-300 text-gray-700'}`}>
                      {k.cite && '✓ '}{k.terme}{k.cite && <span className="sr-only"> (déjà dans la lettre)</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-gray-500">Aucun mot-clé commun trouvé.</p>}
              {analyse.absents.length > 0 && <p className="text-gray-500 mt-2">Absents de votre CV : {analyse.absents.join(', ')}. N’en parlez que si c’est vrai pour vous.</p>}
            </div>
          )}
          <ListeACocher titre="Compétences à citer" conseil="3 ou 4 suffisent"
            elements={elements.competences.map(c => ({ id: c.texte, texte: c.texte, liens: c.liens }))} coches={l.competencesChoisies}
            onBasculer={id => onModifier(x => { x.competencesChoisies = basculer(x.competencesChoisies, id); })} />
          <ListeACocher titre="Missions à citer" conseil="1 ou 2 suffisent"
            elements={elements.missions.map(m => ({ id: m.id, texte: m.texte, precision: [m.experience.poste, m.experience.entreprise].filter(Boolean).join(', '), liens: m.liens }))}
            coches={l.missionsChoisies} onBasculer={id => onModifier(x => { x.missionsChoisies = basculer(x.missionsChoisies, id); })} />
          <p className="text-[11.5px] text-gray-500 leading-snug mb-2">Ces choix servent au bouton « Préremplir un brouillon ». Si votre lettre est déjà écrite, ajoutez-les simplement :</p>
          <button type="button" className="btn-sm" disabled={!nbChoix} onClick={() => onModifier(x => ajouterParagraphe(x, phrasesChoisies(cv, x)))}>
            <Plus size={13} /> Ajouter ces choix à mon texte
          </button>
        </div>
      )}
    </section>
  );
}
