// ============================================================================
//  Page « Lettre de motivation » : saisie guidée à gauche, feuille A4 à droite.
//  La lettre reprend les coordonnées et la police du CV relié.
// ============================================================================
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle2, ClipboardList, Copy, FileDown, FileUp, FileText, Loader2, Mail, Plus, Sparkles, Trash2,
} from 'lucide-react';
import { useAppStore, useCvActif } from '../store/useAppStore';
import { infosVisibles, nomComplet } from '../lib/cv';
import { confirmer, saisirTexte } from '../store/dialogues';
import { useImpression } from '../store/impression';
import { ChampTexte, ZoneTexte, Astuce, Champ } from '../components/commun/Champs';
import { ChoixSituation } from '../components/lettre/ChoixSituation';
import { EcritureGuidee } from '../components/lettre/EcritureGuidee';
import { ModaleImportLettre } from '../components/lettre/ModaleImportLettre';
import { PanneauOffre } from '../components/lettre/PanneauOffre';
import { FeuilleLettre } from '../components/lettre/FeuilleLettre';
import { ModaleExportPdf } from '../components/export/ModaleExportPdf';
import { BasculeVue, classesVue, type Vue } from '../components/commun/BasculeVue';
import { EVENEMENT_PDF } from '../components/commun/useRaccourcis';
import { LARGEUR_A4_PX, useMesurePage } from '../lib/mesurePage';
import { imprimer } from '../lib/export/exportPdf';
import {
  adresseConnue, ajouterParagraphe, brouillonLettre, candidatureVide, changerMode, copierLettre, definirCorps, destinataireAuto, definirPartie, entreprisesOubliees,
  lettreVierge, lieuDateAuto, modifierAvecObjet, nomFichierLettre, verifierLettre,
} from '../lib/lettre';
import { contratLettre } from '../lib/brouillon';
import type { LettreMotivation } from '../types';
import { phraseRqthLettre, rqthDansLettre } from '../lib/rqth';

const CLE_LETTRE_ACTIVE = 'cvstudio.v3.lettreActive';
const lire = () => { try { return localStorage.getItem(CLE_LETTRE_ACTIVE) ?? ''; } catch { return ''; } };

export function PageLettre() {
  const { id: idUrl } = useParams();
  const naviguer = useNavigate();
  const lettres = useAppStore(e => e.lettres);
  const cvs = useAppStore(e => e.cvs);
  const cvActif = useCvActif();
  const { ajouterLettre, modifierLettre, supprimerLettres } = useAppStore.getState();
  const [importer, setImporter] = useState(false);

  const id = idUrl ?? lire();
  const lettre = lettres.find(l => l.id === id) ?? lettres[0];
  useEffect(() => {
    if (lettre) try { localStorage.setItem(CLE_LETTRE_ACTIVE, lettre.id); } catch { /* ignoré */ }
  }, [lettre]);

  const nouvelle = () => {
    const l = lettreVierge(cvActif, adresseConnue(cvActif, lettres, cvs));
    ajouterLettre(l);
    naviguer(`/lettre/${l.id}`);
  };

  const modaleImport = importer && (
    <ModaleImportLettre onFermer={() => setImporter(false)}
      onImportee={l => { ajouterLettre(l); setImporter(false); naviguer(`/lettre/${l.id}`); }} />
  );

  if (!lettre) {
    return (
      <main className="flex-1 grid place-items-center p-6">
        <div className="max-w-md text-center bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <Mail size={32} className="mx-auto text-brand-2 mb-3" />
          <h2 className="font-semibold text-lg mb-2">Lettre de motivation</h2>
          <p className="text-sm text-gray-600 mb-4">
            La lettre reprend automatiquement le nom, les coordonnées et la police de votre CV « {cvActif.nom} ».
            Exportez-la ensuite en PDF ou en Word.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button className="btn-primary" onClick={nouvelle}><Plus size={15} /> Créer ma première lettre</button>
            <button className="btn" onClick={() => setImporter(true)}><FileUp size={15} /> Importer une lettre</button>
          </div>
        </div>
        {modaleImport}
      </main>
    );
  }
  return <><EditeurLettre key={lettre.id} lettre={lettre} lettres={lettres} cvs={cvs}
    onChoisir={i => naviguer(`/lettre/${i}`)} onNouvelle={nouvelle} onImporter={() => setImporter(true)}
    onDupliquer={async () => {
      const entreprise = await saisirTexte({ titre: 'Dupliquer pour une autre entreprise', message: 'Le texte est copié. Le destinataire, la date et l’offre repartent à zéro.', valeur: '', libelleOk: 'Dupliquer' });
      if (entreprise === null) return;
      const copie = copierLettre(lettre, entreprise);
      ajouterLettre(copie);
      naviguer(`/lettre/${copie.id}`);
    }}
    onModifier={m => modifierLettre(lettre.id, m)}
    onSupprimer={async () => {
      if (!await confirmer({ titre: 'Supprimer cette lettre ?', message: `« ${lettre.nom} » sera supprimée (Ctrl+Z pour annuler).`, libelleOk: 'Supprimer', danger: true })) return;
      supprimerLettres([lettre.id]);
      naviguer('/lettre');
    }} />{modaleImport}</>;
}

interface PropsEditeur {
  lettre: LettreMotivation;
  lettres: LettreMotivation[];
  cvs: ReturnType<typeof useAppStore.getState>['cvs'];
  onChoisir: (id: string) => void;
  onNouvelle: () => void;
  onImporter: () => void;
  onDupliquer: () => void;
  onModifier: (m: (l: LettreMotivation) => void) => void;
  onSupprimer: () => void;
}

function EditeurLettre({ lettre: l, lettres, cvs, onChoisir, onNouvelle, onImporter, onDupliquer, onModifier, onSupprimer }: PropsEditeur) {
  const naviguer = useNavigate();
  const cv = cvs.find(c => c.id === l.cvId) ?? cvs[0];
  const pageRef = useRef<HTMLDivElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const { hauteur, tient, depassementPct } = useMesurePage(pageRef);
  const [largeur, setLargeur] = useState(800);
  const [aidePdf, setAidePdf] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState('');
  const [vue, setVue] = useState<Vue>('saisie');
  const cl = classesVue(vue);
  const candidature = useAppStore(e => e.candidatures.find(c => c.lettreId === l.id));

  useEffect(() => {
    const el = zoneRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setLargeur(el.clientWidth));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  // Ctrl+P sur cette page : PDF de la lettre (et non du CV)
  useEffect(() => {
    const surPdf = (e: Event) => { e.preventDefault(); setAidePdf(true); };
    window.addEventListener(EVENEMENT_PDF, surPdf);
    return () => window.removeEventListener(EVENEMENT_PDF, surPdf);
  }, []);
  // En quittant la lettre, la zone d'impression revient au CV
  useEffect(() => () => useImpression.setState({ lettreId: null }), []);
  const zoom = Math.min(1.1, Math.max(0.3, (largeur - 48) / LARGEUR_A4_PX));

  const notifier = (m: string) => { setMessage(m); window.setTimeout(() => setMessage(''), 3500); };
  const champ = <K extends keyof LettreMotivation>(k: K) => (v: LettreMotivation[K]) => onModifier(x => { x[k] = v; });
  const alertes = verifierLettre(cv, l);
  const oubliees = entreprisesOubliees(l);
  const mots = l.corps.split(/\s+/).filter(Boolean).length;

  /** Autre CV : si c'est celui d'une autre personne, l'adresse ne doit pas suivre */
  const changerCv = (id: string) => onModifier(x => {
    const nouveau = cvs.find(c => c.id === id);
    x.cvId = id;
    if (nouveau && nomComplet(nouveau) !== nomComplet(cv)) Object.assign(x, adresseConnue(nouveau, lettres.filter(y => y.id !== x.id), cvs));
  });

  const preremplir = async () => {
    if (l.corps.trim() && !await confirmer({ titre: 'Remplacer le texte ?', message: 'Le corps actuel sera remplacé par un brouillon (Ctrl+Z pour revenir en arrière).', libelleOk: 'Remplacer' })) return;
    onModifier(x => { definirCorps(x, brouillonLettre(cv, x)); });
  };

  const changerEntreprise = (v: string) => onModifier(x => {
    const ancien = x.entreprise;
    x.entreprise = v;
    // le nom et le destinataire suivent tant qu'ils n'ont pas été personnalisés
    if (x.nom === 'Nouvelle lettre' || x.nom === `Lettre — ${ancien}`) x.nom = v.trim() ? `Lettre — ${v.trim()}` : 'Nouvelle lettre';
    if (!x.destinataire.trim() || x.destinataire === destinataireAuto(ancien)) x.destinataire = destinataireAuto(v);
  });
  // l'objet suit le poste et la situation tant qu'il n'a pas été personnalisé
  const changerAvecObjet = (modif: (x: LettreMotivation) => void) => onModifier(x => modifierAvecObjet(cv, x, modif));

  const word = async () => {
    setEnCours(true);
    try { const { exporterLettreWord } = await import('../lib/export/exportLettreWord'); await exporterLettreWord(cv, l); notifier('Fichier Word téléchargé ✓'); }
    catch (e) { console.error(e); notifier('Erreur export Word : ' + (e as Error).message); }
    finally { setEnCours(false); }
  };
  const pdf = () => {
    useImpression.setState({ lettreId: l.id });
    imprimer(nomFichierLettre(cv, l), () => useImpression.setState({ lettreId: null }));
  };

  const suivre = () => {
    if (candidature) { naviguer('/candidatures'); return; }
    useAppStore.getState().ajouterCandidature(candidatureVide({
      entreprise: l.entreprise, poste: l.poste, cvId: cv.id, lettreId: l.id,
    }));
    notifier('Candidature ajoutée au suivi ✓');
  };

  return (
    <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
      <BasculeVue vue={vue} onVue={setVue} />
      <aside className={`${cl.saisie} lg:w-[400px] xl:w-[440px] flex-1 lg:flex-none bg-white lg:border-r border-gray-200 flex-col min-h-0`}>
        <div className="flex items-center gap-2 p-3 border-b border-gray-200">
          <select className="input flex-1 min-w-0" value={l.id} onChange={e => onChoisir(e.target.value)} aria-label="Lettre ouverte">
            {lettres.map(x => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
          <button className="icon-btn" onClick={onNouvelle} title="Nouvelle lettre" aria-label="Nouvelle lettre"><Plus size={17} /></button>
          <button className="icon-btn" onClick={onImporter} title="Importer une lettre (PDF, Word, LibreOffice, texte)" aria-label="Importer une lettre"><FileUp size={16} /></button>
          <button className="icon-btn" onClick={onDupliquer} title="Dupliquer pour une autre entreprise" aria-label="Dupliquer cette lettre pour une autre entreprise"><Copy size={16} /></button>
          <button className="icon-btn" onClick={onSupprimer} title="Supprimer cette lettre" aria-label="Supprimer cette lettre"><Trash2 size={16} /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-4">
          <Champ libelle="CV relié (nom, téléphone, email et police)">
            <select className="input" value={cv.id} onChange={e => changerCv(e.target.value)}>
              {cvs.map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
          </Champ>
          <div className="grid grid-cols-2 gap-x-3">
            <ChampTexte libelle="Votre adresse" valeur={l.adresse} onValeur={champ('adresse')} placeholder="12 rue des Lilas" />
            <ChampTexte libelle="Code postal, ville" valeur={l.codePostalVille} onValeur={champ('codePostalVille')} placeholder={infosVisibles(cv).ville || '75001 Paris'} />
          </div>
          <p className="text-[11.5px] text-gray-500 leading-snug -mt-2 mb-3">Votre adresse apparaît seulement dans la lettre, jamais sur le CV.</p>
          <div className="grid grid-cols-2 gap-x-3">
            <ChampTexte libelle="Entreprise" valeur={l.entreprise} onValeur={changerEntreprise} placeholder="ex. KPMG" />
            <ChampTexte libelle="Poste visé" valeur={l.poste} onValeur={v => changerAvecObjet(x => { x.poste = v; })} placeholder={cv.donnees.infosPerso.titre || 'ex. Auditeur junior'} />
          </div>
          <ChoixSituation contrat={contratLettre(cv, l)} spontanee={l.spontanee}
            onContrat={c => changerAvecObjet(x => { x.contrat = c; })} onSpontanee={v => changerAvecObjet(x => { x.spontanee = v; })} />
          <ChampTexte libelle="Nom de la lettre" valeur={l.nom} onValeur={champ('nom')} />
          <ZoneTexte libelle="Destinataire" rows={4} valeur={l.destinataire} onValeur={champ('destinataire')}
            placeholder={'Nom de l’entreprise\nNom du destinataire ou service\nAdresse de l’entreprise\nCode postal, ville'}
            aide="Nommez la personne quand vous la connaissez : c'est plus engageant." />
          <ChampTexte libelle="Lieu et date" valeur={l.lieuDate} onValeur={champ('lieuDate')} placeholder={`Automatique : ${lieuDateAuto(cv, new Date(), l.codePostalVille)}`} />
          <ChampTexte libelle="Objet" valeur={l.objet} onValeur={champ('objet')} />
          <ChampTexte libelle="Formule d'appel" valeur={l.appel} onValeur={champ('appel')} />

          <PanneauOffre cv={cv} lettre={l} onModifier={onModifier} />

          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-gray-500 flex-1">Corps de la lettre <span className="font-normal">— {mots} mots</span></span>
            <button className="btn-sm" onClick={preremplir}><Sparkles size={13} /> Préremplir un brouillon</button>
          </div>
          <div role="group" aria-label="Façon d’écrire la lettre" className="flex gap-1 p-1 mb-3 rounded-lg bg-gray-100">
            {([[true, 'Écriture guidée'], [false, 'Texte libre']] as const).map(([guidee, libelle]) => (
              <button key={libelle} type="button" aria-pressed={!!l.parties === guidee} onClick={() => onModifier(x => changerMode(x, guidee))}
                className={`flex-1 rounded-md py-1 text-xs font-semibold ${!!l.parties === guidee ? 'bg-white text-brand-2 shadow-sm' : 'text-gray-600'}`}>{libelle}</button>
            ))}
          </div>
          {l.parties ? (
            <EcritureGuidee langue={cv.langue} parties={l.parties} onPartie={(cle, texte) => onModifier(x => definirPartie(x, cle, texte))} />
          ) : (
            <ZoneTexte libelle="Texte de la lettre" rows={14} valeur={l.corps} onValeur={champ('corps')}
              placeholder="Séparez les paragraphes par une ligne vide."
              aide={<>Plan conseillé en 3 paragraphes : <b>vous</b> (pourquoi cette entreprise), <b>moi</b> (2 réalisations chiffrées liées au poste), <b>nous</b> (ce que vous apporterez, demande d'entretien). Les passages entre [crochets] sont à remplacer.</>} />
          )}
          {rqthDansLettre(cv) && !/RQTH/i.test(l.corps) && (
            <Astuce>
              Vous avez choisi d’indiquer la RQTH dans la lettre (Infos & photo). Phrase proposée : « {phraseRqthLettre(cv)} »
              <button className="btn-sm mt-1.5" onClick={() => onModifier(x => ajouterParagraphe(x, phraseRqthLettre(cv)))}>Ajouter la phrase RQTH</button>
            </Astuce>
          )}
          <ZoneTexte libelle="Formule de politesse" rows={2} valeur={l.politesse} onValeur={champ('politesse')} />

          {oubliees.map(nom => (
            <Astuce key={nom} ton="alerte">
              <b className="flex items-center gap-1 mb-1"><AlertTriangle size={14} /> « {nom} » est encore dans la lettre</b>
              Cette lettre est une copie : vérifiez que le nom de l’ancienne entreprise n’est pas resté par erreur.
              <button className="btn-sm mt-1.5" onClick={() => onModifier(x => { x.anciennesEntreprises = x.anciennesEntreprises.filter(a => a !== nom); })}>C’est voulu, ne plus le signaler</button>
            </Astuce>
          ))}
          {alertes.length > 0 ? (
            <Astuce ton="alerte">
              <b className="flex items-center gap-1 mb-1"><AlertTriangle size={14} /> À vérifier avant l'envoi</b>
              <ul className="list-disc pl-4">{alertes.map(a => <li key={a}>{a}</li>)}</ul>
            </Astuce>
          ) : oubliees.length === 0 && (
            <Astuce><span className="flex items-center gap-1"><CheckCircle2 size={14} /> Lettre complète, prête à être exportée.</span></Astuce>
          )}
          <button className="btn w-full" onClick={suivre}>
            <ClipboardList size={15} /> {candidature ? 'Voir dans le suivi des candidatures' : 'Ajouter au suivi des candidatures'}
          </button>
        </div>
      </aside>

      <div ref={zoneRef} className={`${cl.apercu} flex-col flex-1 min-w-0 min-h-0 overflow-auto relative`}>
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 px-4 py-2 bg-gray-100/95 backdrop-blur border-b border-gray-200">
          {tient ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full"><CheckCircle2 size={14} /> Tient sur 1 page A4</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-red-600 px-2.5 py-1 rounded-full"><AlertTriangle size={14} /> Dépasse la page A4 (+{depassementPct} %)</span>
          )}
          <div className="flex-1" />
          <button className="btn" onClick={() => setAidePdf(true)}><FileDown size={15} /> PDF</button>
          <button className="btn" onClick={word} disabled={enCours}>
            {enCours ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} Word
          </button>
        </div>
        <div className="p-6 flex justify-center">
          <div style={{ width: LARGEUR_A4_PX * zoom, height: hauteur * zoom }} className="relative">
            <div className="absolute top-0 left-0 shadow-lg origin-top-left" style={{ transform: `scale(${zoom})` }}>
              <FeuilleLettre ref={pageRef} cv={cv} lettre={l} />
            </div>
          </div>
        </div>
        {message && <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white text-sm px-4 py-2 rounded-lg shadow-lg">{message}</div>}
      </div>

      {aidePdf && <ModaleExportPdf nom={nomFichierLettre(cv, l)} quoi="lettre" tient={tient} onImprimer={pdf} onFermer={() => setAidePdf(false)} />}
    </main>
  );
}
