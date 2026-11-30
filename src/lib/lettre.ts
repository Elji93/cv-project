// ============================================================================
//  Lettre de motivation : création, brouillon guidé, lieu et date, nom de fichier
//  et petites vérifications avant l'envoi.
// ============================================================================
import type { Candidature, ContratLettre, CV, LettreMotivation, PartiesLettre, StatutCandidature } from '../types';
import { infosVisibles, maintenant, nomComplet, uid } from './cv';
import { contratLettre, elision } from './brouillon';

export { brouillonLettre } from './brouillon';

const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Date du jour en AAAA-MM-JJ (heure locale) */
export function aujourdhui(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/** « Paris, le 18 novembre 2026 » / « Paris, 18 November 2026 » */
export function lieuDateAuto(cv: CV, d = new Date(), codePostalVille = ''): string {
  const ville = (codePostalVille.trim() || infosVisibles(cv).ville).split(/[,(]/)[0].replace(/^\d{5}\s*/, '').trim();
  if (cv.langue === 'en') return `${ville ? ville + ', ' : ''}${d.getDate()} ${MOIS_EN[d.getMonth()]} ${d.getFullYear()}`;
  const jour = d.getDate() === 1 ? '1er' : String(d.getDate());
  return `${ville ? ville + ', ' : ''}le ${jour} ${MOIS_FR[d.getMonth()]} ${d.getFullYear()}`;
}

/** Lieu et date affichés : ceux saisis, sinon ville du CV + date du jour */
export const lieuDate = (cv: CV, l: LettreMotivation) => l.lieuDate.trim() || lieuDateAuto(cv, new Date(), l.codePostalVille);

/** Bloc en haut à gauche : NOM Prénom, adresse, code postal et ville, téléphone, email (sans ce qui est masqué) */
export function lignesExpediteur(cv: CV, l: Pick<LettreMotivation, 'adresse' | 'codePostalVille'>): string[] {
  const p = infosVisibles(cv);
  return [[p.nom.trim().toUpperCase(), p.prenom.trim()].filter(Boolean).join(' '), l.adresse, l.codePostalVille.trim() || p.ville, p.telephone, p.email]
    .map(x => x.trim()).filter(Boolean);
}

/** Destinataire par défaut : l'entreprise, puis le service */
export const destinataireAuto = (entreprise: string) => (entreprise.trim() ? `${entreprise.trim()}\nService Recrutement` : '');

/** Adresse déjà saisie dans une autre lettre de la même personne (jamais celle d'une autre personne) */
export function adresseConnue(cv: CV, lettres: LettreMotivation[], cvs: CV[]): Pick<LettreMotivation, 'adresse' | 'codePostalVille'> {
  const nom = normal(nomComplet(cv));
  const l = nom ? lettres.find(x => (x.adresse || x.codePostalVille) && cvs.some(c => c.id === x.cvId && normal(nomComplet(c)) === nom)) : undefined;
  return { adresse: l?.adresse ?? '', codePostalVille: l?.codePostalVille ?? '' };
}

/** Formules par défaut selon la langue du CV */
export const formules = (langue: CV['langue']) => langue === 'en'
  ? { appel: 'Dear Hiring Manager,', politesse: 'Thank you for considering my application. I look forward to the opportunity to discuss it with you.\n\nYours sincerely,' }
  : { appel: 'Madame, Monsieur,', politesse: 'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.' };

/** Contrats proposés */
export const CONTRATS: { id: ContratLettre; libelle: string }[] = [
  { id: 'emploi', libelle: 'Emploi (CDI, CDD…)' },
  { id: 'stage', libelle: 'Stage' },
  { id: 'alternance', libelle: 'Alternance' },
];

/** Objet par défaut : « Candidature au poste de … », « Candidature spontanée en alternance : … » */
export function objetAuto(cv: CV, poste: string, o: { contrat?: ContratLettre; spontanee?: boolean } = {}): string {
  const p = poste.trim() || cv.donnees.infosPerso.titre.trim();
  // « Stagiaire RH », « Analyste en alternance » : l'intitulé dit déjà le contrat
  const contrat = /\b(stage|stagiaire|alternan|apprenti|intern\b|internship|work-study)/i.test(p) ? 'emploi' : o.contrat ?? 'emploi';
  const suite = p ? ` : ${p}` : '';
  if (cv.langue === 'en') {
    const quoi = contrat === 'stage' ? ' for an internship' : contrat === 'alternance' ? ' for a work-study position' : '';
    if (o.spontanee || quoi) return `${o.spontanee ? 'Speculative application' : 'Application'}${quoi}${p ? `: ${p}` : ''}`;
    return p ? `Application for the ${p} position` : 'Application';
  }
  const quoi = contrat === 'stage' ? ' pour un stage' : contrat === 'alternance' ? ' en alternance' : '';
  if (o.spontanee || quoi) return `Candidature${o.spontanee ? ' spontanée' : ''}${quoi}${suite}`;
  return p ? `Candidature au ${elision('poste de', p)}` : 'Candidature spontanée';
}

/** Objet automatique de cette lettre */
export const objetDeLettre = (cv: CV, l: Pick<LettreMotivation, 'poste' | 'contrat' | 'spontanee'>) =>
  objetAuto(cv, l.poste, { contrat: contratLettre(cv, l), spontanee: l.spontanee });

/** Modifie la lettre ; l'objet suit s'il n'a pas été personnalisé (lettres plus anciennes comprises) */
export function modifierAvecObjet(cv: CV, l: LettreMotivation, modif: (l: LettreMotivation) => void) {
  const auto = l.objet === objetDeLettre(cv, l) || l.objet === objetAuto(cv, l.poste);
  modif(l);
  if (auto) l.objet = objetDeLettre(cv, l);
}

/** Nouvelle lettre, reliée à un CV */
export function lettreVierge(cv: CV, o: { entreprise?: string; poste?: string; offre?: string; adresse?: string; codePostalVille?: string } = {}): LettreMotivation {
  const entreprise = o.entreprise?.trim() ?? '';
  const poste = o.poste?.trim() ?? '';
  const f = formules(cv.langue);
  const contrat = contratLettre(cv, {});
  return {
    id: uid(),
    nom: entreprise ? `Lettre — ${entreprise}` : 'Nouvelle lettre',
    cvId: cv.id,
    entreprise, poste,
    adresse: o.adresse ?? '', codePostalVille: o.codePostalVille ?? '',
    destinataire: destinataireAuto(entreprise),
    lieuDate: '',
    objet: objetAuto(cv, poste, { contrat }),
    appel: f.appel,
    corps: '',
    politesse: f.politesse,
    contrat,
    spontanee: false,
    offre: o.offre?.trim() ?? '',
    competencesChoisies: [],
    missionsChoisies: [],
    anciennesEntreprises: [],
    dateCreation: maintenant(),
    dateModification: maintenant(),
  };
}

/** Marque des passages à compléter dans le brouillon */
export const A_COMPLETER = /\[[^\]\n]{2,}\]/g;

/** Paragraphes du corps (séparés par une ligne vide) */
export const paragraphes = (corps: string) => corps.replace(/\r/g, '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

// ---------------------------------------------------------------------------
//  Écriture guidée : 3 parties (Vous / Moi / Nous) réunies dans le corps.
//  Le corps reste la référence (feuille, PDF, Word, vérifications).
// ---------------------------------------------------------------------------
/** 1er paragraphe = Vous, dernier = Nous, le reste = Moi (2 paragraphes : Vous et Moi) */
export function partiesDepuisCorps(corps: string): PartiesLettre {
  const p = paragraphes(corps);
  if (p.length <= 2) return { vous: p[0] ?? '', moi: p[1] ?? '', nous: '' };
  return { vous: p[0], moi: p.slice(1, -1).join('\n\n'), nous: p[p.length - 1] };
}
export const corpsDepuisParties = (p: PartiesLettre) => [p.vous, p.moi, p.nous].flatMap(paragraphes).join('\n\n');

/** Remplace tout le corps, dans les deux modes d'écriture */
export function definirCorps(l: LettreMotivation, corps: string) {
  l.corps = corps;
  if (l.parties) l.parties = partiesDepuisCorps(corps);
}
/** Modifie une des 3 parties */
export function definirPartie(l: LettreMotivation, cle: keyof PartiesLettre, texte: string) {
  l.parties = { ...(l.parties ?? partiesDepuisCorps(l.corps)), [cle]: texte };
  l.corps = corpsDepuisParties(l.parties);
}
/** Passe de l'écriture guidée au texte libre, et inversement : le texte est gardé */
export function changerMode(l: LettreMotivation, guidee: boolean) {
  if (guidee) l.parties ??= partiesDepuisCorps(l.corps);
  else delete l.parties;
}
/** Ajoute un paragraphe : à la fin de « Moi », ou avant le dernier paragraphe en texte libre */
export function ajouterParagraphe(l: LettreMotivation, texte: string) {
  if (!texte.trim() || paragraphes(l.corps).includes(texte.trim())) return;
  if (l.parties) definirPartie(l, 'moi', [l.parties.moi.trim(), texte.trim()].filter(Boolean).join('\n\n'));
  else l.corps = insererAvantDernier(l.corps, texte.trim());
}

// ---------------------------------------------------------------------------
//  Copie d'une lettre pour une autre entreprise
// ---------------------------------------------------------------------------
/** Copie : le destinataire, la date et l'offre (propres à l'ancienne entreprise) repartent à zéro */
export function copierLettre(l: LettreMotivation, entreprise: string): LettreMotivation {
  const ent = entreprise.trim();
  const anciennes = [...l.anciennesEntreprises, l.entreprise.trim()].filter((x, i, t) => x && t.findIndex(y => normal(y) === normal(x)) === i);
  return {
    ...structuredClone(l),
    id: uid(),
    nom: ent ? `Lettre — ${ent}` : 'Nouvelle lettre',
    entreprise: ent,
    destinataire: destinataireAuto(ent),
    lieuDate: '', offre: '',
    anciennesEntreprises: anciennes,
    dateCreation: maintenant(), dateModification: maintenant(),
  };
}

const motif = (nom: string) => new RegExp(`(?<![\\p{L}\\p{N}])${normal(nom).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
/** Le texte cite-t-il ce nom, en mots entiers ? (« EY » n'est pas dans « Meyer ») */
export const citeNom = (texte: string, nom: string) => !!nom.trim() && motif(nom).test(normal(texte));

const texteLettre = (l: LettreMotivation) => [l.destinataire, l.objet, l.appel, l.corps, l.politesse].join('\n');

/** Anciennes entreprises encore citées dans une copie (« BNP » dans « BNP Paribas », la nouvelle, ne compte pas) */
export function entreprisesOubliees(l: LettreMotivation): string[] {
  const actuelle = l.entreprise.trim();
  const texte = actuelle ? normal(texteLettre(l)).replace(motif(actuelle), ' ') : texteLettre(l);
  return l.anciennesEntreprises.filter(a => normal(a) !== normal(actuelle) && citeNom(texte, a));
}

/** Points à vérifier avant d'envoyer la lettre */
export function verifierLettre(cv: CV, l: LettreMotivation): string[] {
  const alertes: string[] = [];
  const texte = texteLettre(l);
  const trous = texte.match(A_COMPLETER) ?? [];
  if (trous.length) alertes.push(`${trous.length} passage(s) entre crochets à compléter, ex. ${trous[0]}`);
  if (!l.corps.trim()) alertes.push('Le corps de la lettre est vide.');
  if (!nomComplet(cv)) alertes.push('Votre nom est vide dans le CV relié.');
  if (l.entreprise.trim() && !citeNom(texte, l.entreprise)) alertes.push(`Le nom de l’entreprise « ${l.entreprise} » n’apparaît nulle part dans la lettre.`);
  const mots = l.corps.split(/\s+/).filter(Boolean).length;
  if (mots > 0 && mots < 120) alertes.push(`Lettre courte (${mots} mots) : visez 200 à 350 mots.`);
  if (mots > 400) alertes.push(`Lettre longue (${mots} mots) : visez 200 à 350 mots pour tenir sur une page.`);
  return alertes;
}
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Nom de fichier : Lettre_Prenom_Nom_Entreprise */
export function nomFichierLettre(cv: CV, l: LettreMotivation): string {
  const p = cv.donnees.infosPerso;
  const morceaux = ['Lettre', p.prenom, p.nom, l.entreprise || l.poste].map(s => s.trim()).filter(Boolean);
  return morceaux.join('_')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, 'and').replace(/[^\w-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
    .slice(0, 80);
}

// ---------------------------------------------------------------------------
//  Suivi des candidatures
// ---------------------------------------------------------------------------
export const STATUTS: { id: StatutCandidature; libelle: string; classe: string }[] = [
  { id: 'envoyee', libelle: 'Envoyée', classe: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'relance', libelle: 'Relancée', classe: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'entretien', libelle: 'Entretien', classe: 'bg-violet-50 text-violet-800 border-violet-200' },
  { id: 'refus', libelle: 'Refus', classe: 'bg-gray-100 text-gray-600 border-gray-200' },
  { id: 'offre', libelle: 'Offre', classe: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
];

export function candidatureVide(o: Partial<Candidature> = {}): Candidature {
  return {
    id: uid(), entreprise: '', poste: '', dateEnvoi: aujourdhui(), cvId: null, lettreId: null,
    scoreAts: null, statut: 'envoyee', lien: '', notes: '', ...o,
  };
}

/** Nombre de jours depuis l'envoi */
export function joursDepuis(dateIso: string, maintenant = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const jour = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  return Math.round((jour.getTime() - d.getTime()) / 86400000);
}

/** Une candidature envoyée sans réponse depuis 10 jours ou plus est à relancer */
export const DELAI_RELANCE = 10;
export const aRelancer = (c: Candidature, d = new Date()) => c.statut === 'envoyee' && (joursDepuis(c.dateEnvoi, d) ?? 0) >= DELAI_RELANCE;

export type ColonneTri = 'entreprise' | 'poste' | 'dateEnvoi' | 'scoreAts' | 'statut';

/** Tri des candidatures (les valeurs vides toujours à la fin) */
export function trierCandidatures(liste: Candidature[], col: ColonneTri, sens: 1 | -1): Candidature[] {
  const ordreStatut = Object.fromEntries(STATUTS.map((s, i) => [s.id, i]));
  const valeur = (c: Candidature): string | number | null => {
    if (col === 'scoreAts') return c.scoreAts;
    if (col === 'statut') return ordreStatut[c.statut];
    const v = c[col].trim();
    return v ? (col === 'dateEnvoi' ? v : normal(v)) : null;
  };
  return [...liste].sort((a, b) => {
    const va = valeur(a), vb = valeur(b);
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    return (va < vb ? -1 : va > vb ? 1 : 0) * sens;
  });
}

/** Filtre : statuts cochés + recherche libre (entreprise, poste, notes) */
export function filtrerCandidatures(liste: Candidature[], statuts: StatutCandidature[], recherche: string): Candidature[] {
  const q = normal(recherche);
  return liste.filter(c => (!statuts.length || statuts.includes(c.statut))
    && (!q || normal(`${c.entreprise} ${c.poste} ${c.notes}`).includes(q)));
}

/** Insère la phrase RQTH avant le dernier paragraphe (demande d'entretien), ou à la fin */
export function ajouterPhraseRqth(corps: string, phrase: string): string {
  const p = paragraphes(corps);
  return p.some(x => /RQTH/i.test(x)) ? corps : insererAvantDernier(corps, phrase);
}

function insererAvantDernier(corps: string, texte: string): string {
  const p = paragraphes(corps);
  return (p.length < 2 ? [...p, texte] : [...p.slice(0, -1), texte, p[p.length - 1]]).join('\n\n');
}
