// ============================================================================
//  Import d'une lettre existante : 1. lecture du fichier  2. vérification.
//  L'import crée toujours une nouvelle lettre : aucune n'est remplacée.
// ============================================================================
import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import type { LettreMotivation } from '../../types';
import { useAppStore, useCvActif } from '../../store/useAppStore';
import { nomComplet } from '../../lib/cv';
import { analyserLettre, cvDeLaLettre, lettreDepuisImport, memeNom, type LettreLue } from '../../lib/import/analyserLettre';
import { lignesDepuisTexteLettre, lireFichierLettre, type LigneLettre } from '../../lib/import/lireLettre';
import { Astuce, Champ, ChampTexte, ZoneTexte } from '../commun/Champs';
import { Modale } from '../commun/Modale';
import { ChoixFichierLettre } from './ChoixFichierLettre';

type ChampEditable = 'adresse' | 'codePostalVille' | 'entreprise' | 'poste' | 'destinataire' | 'objet' | 'appel' | 'corps' | 'politesse';

export function ModaleImportLettre({ onFermer, onImportee }: { onFermer: () => void; onImportee: (l: LettreMotivation) => void }) {
  const cvs = useAppStore(e => e.cvs);
  const cvActif = useCvActif();
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');
  const [lue, setLue] = useState<LettreLue | null>(null);
  const [lettre, setLettre] = useState<LettreMotivation | null>(null);

  const analyser = (lignes: LigneLettre[], nomFichier = '') => {
    const r = analyserLettre(lignes);
    setLue(r);
    setLettre(lettreDepuisImport(cvDeLaLettre(r, cvs) ?? cvActif, r, nomFichier));
  };
  const lireFichier = async (f: File) => {
    setChargement(true);
    setErreur('');
    try { analyser(await lireFichierLettre(f), f.name.replace(/\.[a-z]+$/i, '')); }
    catch (e) { setErreur((e as Error).message || 'Lecture impossible.'); }
    finally { setChargement(false); }
  };

  if (!lue || !lettre) {
    return (
      <Modale titre="Importer une lettre de motivation" onFermer={onFermer}>
        <ChoixFichierLettre chargement={chargement} erreur={erreur} onFichier={lireFichier} onTexte={t => analyser(lignesDepuisTexteLettre(t))} />
      </Modale>
    );
  }

  const cv = cvs.find(c => c.id === lettre.cvId) ?? cvActif;
  const p = cv.donnees.infosPerso;
  const chiffres = (t: string) => t.replace(/\D/g, '').slice(-9);
  const champ = (k: ChampEditable) => ({ valeur: lettre[k], onValeur: (v: string) => setLettre({ ...lettre, [k]: v }) });
  const differents = [
    lue.email && lue.email.toLowerCase() !== p.email.trim().toLowerCase() ? 'email' : '',
    lue.telephone && chiffres(lue.telephone) !== chiffres(p.telephone) ? 'téléphone' : '',
  ].filter(Boolean);

  return (
    <Modale titre="Vérifier la lettre importée" onFermer={onFermer} large>
      <div className="grid lg:grid-cols-2 gap-x-6">
        <div className="min-w-0">
          <Champ libelle="CV relié (nom, téléphone, email et police)">
            <select className="input" value={cv.id} onChange={e => setLettre({ ...lettre, cvId: e.target.value })}>
              {cvs.map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
          </Champ>
          {lue.nom && !memeNom(lue.nom, nomComplet(cv)) ? (
            <Astuce ton="alerte">La lettre semble écrite par <b>{lue.nom}</b>, mais elle affichera les coordonnées du CV relié : <b>{nomComplet(cv) || 'sans nom'}</b>. Choisissez le CV de la bonne personne.</Astuce>
          ) : differents.length > 0 && (
            <Astuce>Différent de votre CV : {differents.join(' et ')}. La lettre utilisera les coordonnées du CV, sauf celles que vous avez masquées.</Astuce>
          )}
          {lue.langue !== cv.langue && lettre.corps.length > 80 && (
            <Astuce ton="alerte">La lettre semble être en {lue.langue === 'en' ? 'anglais' : 'français'}, mais le CV relié est en {cv.langue === 'en' ? 'anglais' : 'français'} : la date et le mot « Objet » suivront la langue du CV.</Astuce>
          )}
          <div className="grid grid-cols-2 gap-x-3">
            <ChampTexte libelle="Votre adresse" {...champ('adresse')} />
            <ChampTexte libelle="Code postal, ville" {...champ('codePostalVille')} />
            <ChampTexte libelle="Entreprise" {...champ('entreprise')} />
            <ChampTexte libelle="Poste visé" {...champ('poste')} />
          </div>
          <ZoneTexte libelle="Destinataire" rows={4} {...champ('destinataire')} aide="Dans l’ordre : entreprise, personne ou service, adresse, code postal et ville." />
          <p className="text-xs text-gray-500 mb-3">La date sera celle du jour{lue.lieuDate && <> (date lue dans le fichier : « {lue.lieuDate} »)</>}. Vous pourrez la modifier ensuite.</p>
          {lue.restes.length > 0 && (
            <Astuce ton="alerte">
              <b>Non repris dans la lettre</b> (à recopier si besoin) :
              <ul className="list-disc pl-4 mt-1 select-text">{lue.restes.map((t, i) => <li key={i} className="break-words">{t}</li>)}</ul>
            </Astuce>
          )}
        </div>
        <div className="min-w-0">
          <ChampTexte libelle="Objet" {...champ('objet')} />
          <ChampTexte libelle="Formule d’appel" {...champ('appel')} aide={lue.appel ? undefined : 'Absente du fichier : formule habituelle proposée.'} />
          <ZoneTexte libelle="Texte" rows={14} {...champ('corps')} aide="Une ligne vide sépare deux paragraphes." />
          <ZoneTexte libelle="Formule de politesse" rows={3} {...champ('politesse')} aide={lue.politesse ? undefined : 'Absente du fichier : formule habituelle proposée. Vérifiez qu’elle n’est pas déjà dans le texte.'} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-gray-200">
        <button type="button" className="btn" onClick={() => { setLue(null); setLettre(null); }}><ArrowLeft size={14} /> Autre fichier</button>
        <div className="flex-1" />
        <button type="button" className="btn-primary" onClick={() => onImportee(lettre)}><Check size={15} /> Créer la lettre</button>
      </div>
    </Modale>
  );
}
