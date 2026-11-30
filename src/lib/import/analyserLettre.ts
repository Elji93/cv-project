// ============================================================================
//  Découpage d'une lettre importée : coordonnées, destinataire, lieu et date,
//  objet, formule d'appel, texte, formule de politesse.
//  Ce qui n'est pas reconnu va dans « restes » : rien n'est perdu.
// ============================================================================
import type { CV, LangueCV, LettreMotivation } from '../../types';
import { detecterLangue, sansAccents } from '../ats/normalisation';
import { nomComplet } from '../cv';
import { lettreVierge } from '../lettre';
import { EMAIL, TELEPHONE } from './decouperSections';
import type { LigneLettre } from './lireLettre';

export interface LettreLue {
  /** Nom, email et téléphone lus : ils servent à retrouver le bon CV (la lettre affiche ceux du CV relié) */
  nom: string; email: string; telephone: string;
  adresse: string; codePostalVille: string;
  entreprise: string; poste: string;
  destinataire: string; lieuDate: string; objet: string; appel: string; corps: string; politesse: string;
  langue: LangueCV;
  restes: string[];
}

const OBJET = /^(?:objet|object|subject|re)\s*:\s*/i;
const DEBUT_APPEL = /^(?:madame|monsieur|mesdames|messieurs|mademoiselle|bonjour|chers?|ch[èe]res?|dear|to whom it may concern)(?![\p{L}])/iu;
/** « Madame, Monsieur, je vous écris… » : appel et texte sur la même ligne */
const APPEL_ET_TEXTE = /^((?:madame|monsieur|mesdames|messieurs)(?:\s*(?:,|et|ou|\/)\s*(?:madame|monsieur|mesdames|messieurs))?\s*,)\s+(\S.{20,})$/i;
const MOIS = 'janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre|january|february|march|april|may|june|july|august|october|november|december';
const DATE = new RegExp(`(?:\\b\\d{1,2}(?:er|st|nd|rd|th)?\\s+(?:${MOIS}|september)\\s+\\d{4}|\\b(?:${MOIS}|september)\\s+\\d{1,2},?\\s+\\d{4}|\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4})(?!\\d)`, 'i');
const POLITESSE = /\b(?:agr[ée]er|salutations|sentiments (?:distingu|respectueu|les meilleurs)|consid[ée]ration distingu|yours (?:sincerely|faithfully|truly))/i;
const POLITESSE_COURTE = /^(?:(?:bien |tr[èe]s )?cordialement|respectueusement|bien à vous|sincerely|(?:kind|best|warm) regards|regards)(?![\p{L}])/iu;
const PAS_ENTREPRISE = /^(?:madame|monsieur|mme|mlle|mr|mrs|ms|m\.|à l[’']attention|a l[’']attention|attn|service|direction|d[ée]partement|responsable|recrut|ressources|drh|rh\b|hr\b|human|hiring|cabinet du)/i;
const VOIE = /\b(?:rue|avenue|av\.|boulevard|bd|place|all[ée]e|chemin|impasse|route|quai|cours|square|r[ée]sidence|b[âa]t(?:iment)?|appartement|appt|street|road|lane|bp \d)/i;
const CODE_POSTAL = /^(.*?)[\s,–-]*(?<!\d)(\d{5}[\s,]+\p{L}.*)$/u;

const motsNom = (t: string) => sansAccents(t).toLowerCase().split(/[^a-z]+/).filter(Boolean).sort().join(' ');
/** Même personne, quel que soit l'ordre (« MARTIN Camille » = « Camille Martin ») */
export const memeNom = (a: string, b: string) => !!motsNom(a) && motsNom(a) === motsNom(b);
const ressembleNom = (t: string) => /^[\p{L}][\p{L}'’ -]{3,50}$/u.test(t) && t.split(/\s+/).length >= 2 && t.split(/\s+/).length <= 5 && !VOIE.test(t) && !PAS_ENTREPRISE.test(t);

const joindre = (a: string, b: string) => (/\p{L}-$/u.test(a) && /^\p{Ll}/u.test(b) ? a + b : `${a} ${b}`);

/** Réunit les lignes d'un même paragraphe */
function enParagraphes(lignes: LigneLettre[]): string[] {
  const out: string[] = [];
  lignes.forEach((l, i) => { if (i === 0 || l.nouveau) out.push(l.texte); else out[out.length - 1] = joindre(out[out.length - 1], l.texte); });
  return out;
}

/** Sépare le bloc de la personne qui écrit et celui du destinataire */
function separerBlocs(entete: LigneLettre[]): { exp: LigneLettre[]; dest: LigneLettre[] } {
  const contact = (l: LigneLettre) => EMAIL.test(l.texte) || TELEPHONE.test(l.texte);
  const gauche = entete.filter(l => !l.droite), droite = entete.filter(l => l.droite);
  if (gauche.length && droite.length) {
    return droite.some(contact) && !gauche.some(contact) ? { exp: droite, dest: gauche } : { exp: gauche, dest: droite };
  }
  const dernier = entete.map(contact).lastIndexOf(true);
  if (dernier >= 0) {
    // jusqu'à la fin du bloc qui contient le dernier contact (sinon juste après ce contact)
    const suite = entete.findIndex((l, i) => i > dernier && l.vide);
    const fin = suite > 0 ? suite : dernier + 1;
    return { exp: entete.slice(0, fin), dest: entete.slice(fin) };
  }
  const coupe = entete.findIndex((l, i) => i > 0 && l.vide);
  if (coupe > 0) return { exp: entete.slice(0, coupe), dest: entete.slice(coupe) };
  return entete.length && ressembleNom(entete[0].texte) && entete.length > 1 && VOIE.test(entete[1].texte) ? { exp: entete, dest: [] } : { exp: [], dest: entete };
}

function lireExpediteur(lignes: string[], r: LettreLue) {
  const adresses: string[] = [];
  for (const morceau of lignes.flatMap(l => l.split(/\s*\|\s*|\s+[•·]\s+/))) {
    let t = morceau;
    const email = t.match(EMAIL)?.[0];
    if (email && !r.email) { r.email = email; t = t.replace(email, ''); }
    const tel = t.match(TELEPHONE)?.[0];
    if (tel && !r.telephone) { r.telephone = tel.trim(); t = t.replace(tel, ''); }
    t = t.replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '').replace(/^(?:t[ée]l[ée]phone|t[ée]l|portable|mobile|phone|e-?mail|mail|courriel|adresse|address)\b\.?\s*:?\s*/i, '').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');
    if (!t) continue;
    const cp = t.match(CODE_POSTAL);
    if (cp && !r.codePostalVille) { r.codePostalVille = cp[2].trim(); if (cp[1].trim()) adresses.push(cp[1].trim()); continue; }
    if (VOIE.test(t) || /^\d+\s*(?:bis|ter)?[\s,]+\p{L}/iu.test(t)) { adresses.push(t); continue; }
    if (!r.nom && ressembleNom(t)) { r.nom = t; continue; }
    r.restes.push(t);
  }
  r.adresse = adresses.join(', ');
}

/** Sépare le texte, la formule de politesse et ce qui suit (signature, pièces jointes) */
function lireFin(paragraphes: string[], r: LettreLue) {
  const debut = Math.max(0, paragraphes.length - 6);
  const i = paragraphes.findIndex((p, n) => n >= debut && (POLITESSE.test(p) || (POLITESSE_COURTE.test(p) && p.length <= 80)));
  const estSignature = (t: string) => (r.nom ? memeNom(t, r.nom) : ressembleNom(t));
  if (i < 0) {
    const dernier = paragraphes[paragraphes.length - 1];
    const signe = paragraphes.length > 1 && !!r.nom && memeNom(dernier, r.nom);
    r.corps = (signe ? paragraphes.slice(0, -1) : paragraphes).join('\n\n');
    return;
  }
  // « Je reste disponible. Je vous prie d'agréer… » : la première phrase appartient au texte
  const phrases = paragraphes[i].split(/(?<=[.!?])\s+(?=\p{Lu})/u);
  const n = Math.max(0, phrases.findIndex(p => POLITESSE.test(p) || POLITESSE_COURTE.test(p)));
  r.corps = [...paragraphes.slice(0, i), phrases.slice(0, n).join(' ')].filter(Boolean).join('\n\n');
  const politesse: string[] = [];
  let fin = phrases.slice(n).join(' ');
  // Signature collée à la formule : « Cordialement, Camille Martin »
  const colle = fin.match(/^(.*[,.])\s+([^,.]{4,50})$/);
  if (colle && r.nom && memeNom(colle[2], r.nom)) fin = colle[1];
  politesse.push(fin);
  for (const p of paragraphes.slice(i + 1)) {
    if (POLITESSE.test(p) || (POLITESSE_COURTE.test(p) && p.length <= 80)) politesse.push(p);
    else if (estSignature(p)) { if (!r.nom) r.nom = p; } // la signature vient du CV relié
    else r.restes.push(p);
  }
  r.politesse = politesse.join('\n\n');
}

export function analyserLettre(lignes: LigneLettre[]): LettreLue {
  const r: LettreLue = {
    nom: '', email: '', telephone: '', adresse: '', codePostalVille: '', entreprise: '', poste: '',
    destinataire: '', lieuDate: '', objet: '', appel: '', corps: '', politesse: '', langue: 'fr', restes: [],
  };
  const iObjet = lignes.findIndex(l => OBJET.test(l.texte));
  // Après l'objet, ou sans objet si la ligne se termine par une virgule (« Madame Dupont » seule est le destinataire)
  const iAppel = lignes.findIndex((l, i) => i > iObjet && (APPEL_ET_TEXTE.test(l.texte)
    || (DEBUT_APPEL.test(l.texte) && l.texte.length <= 80 && (/[,:]$/.test(l.texte) || (iObjet >= 0 && !DATE.test(l.texte))))));

  // Objet, parfois sur deux lignes (ou sur la ligne qui suit « Objet : »)
  let finObjet = iObjet;
  if (iObjet >= 0) {
    r.objet = lignes[iObjet].texte.replace(OBJET, '');
    const limite = iAppel >= 0 ? iAppel : lignes.length;
    while (finObjet + 1 < limite && (!r.objet || !lignes[finObjet + 1].nouveau)) { finObjet++; r.objet = joindre(r.objet, lignes[finObjet].texte).trim(); }
  }

  let debut: number;
  let premier: LigneLettre[] = [];
  if (iAppel >= 0) {
    debut = iAppel + 1;
    const colle = lignes[iAppel].texte.match(APPEL_ET_TEXTE);
    r.appel = colle ? colle[1] : lignes[iAppel].texte;
    if (colle) premier = [{ ...lignes[iAppel], texte: colle[2] }];
  } else if (iObjet >= 0) debut = finObjet + 1;
  else {
    // Ni objet ni appel : le texte commence à la première longue ligne
    debut = lignes.findIndex(l => l.texte.length >= 70);
    if (debut < 0) debut = 0;
  }

  let entete = lignes.filter((_, i) => i < (iAppel >= 0 ? iAppel : debut) && !(iObjet >= 0 && i >= iObjet && i <= finObjet));
  const iDate = entete.findIndex(l => l.texte.length <= 60 && DATE.test(l.texte) && !/\bn[ée]e?\b/i.test(l.texte));
  if (iDate >= 0) {
    r.lieuDate = entete[iDate].texte;
    // l'espace avant la date sépare aussi les blocs qui l'entourent
    entete = entete.flatMap((l, i) => (i === iDate ? [] : i === iDate + 1 ? [{ ...l, vide: true }] : [l]));
  }
  const { exp, dest } = separerBlocs(entete);
  lireExpediteur(exp.map(l => l.texte), r);
  r.destinataire = dest.map(l => l.texte).join('\n');
  r.entreprise = dest.map(l => l.texte).find(t => !PAS_ENTREPRISE.test(t) && !VOIE.test(t) && !/^\d/.test(t) && !EMAIL.test(t) && !CODE_POSTAL.test(t)) ?? '';
  r.poste = r.objet.match(/\b(?:au|pour (?:le|un)) poste (?:de |d[’'])\s*(.+)$/i)?.[1].replace(/[\s.]+$/, '') ?? r.objet.match(/^application for the (.+) position$/i)?.[1] ?? '';

  lireFin(enParagraphes([...premier, ...lignes.slice(debut)]), r);
  r.langue = detecterLangue(r.corps);
  return r;
}

/** CV de la personne qui a écrit la lettre, si on le reconnaît (nom, sinon email) */
export const cvDeLaLettre = (r: LettreLue, cvs: CV[]): CV | undefined =>
  (r.nom ? cvs.find(c => memeNom(nomComplet(c), r.nom)) : undefined)
  ?? (r.email && !r.nom ? cvs.find(c => c.donnees.infosPerso.email.trim().toLowerCase() === r.email.toLowerCase()) : undefined);

/** Lettre à enregistrer. La date reste automatique ; les formules absentes du fichier prennent leur valeur habituelle. */
export function lettreDepuisImport(cv: CV, r: LettreLue, nomFichier = ''): LettreMotivation {
  const base = lettreVierge(cv, { entreprise: r.entreprise, poste: r.poste, adresse: r.adresse, codePostalVille: r.codePostalVille });
  return {
    ...base,
    nom: r.entreprise.trim() ? base.nom : `Lettre importée${nomFichier ? ` — ${nomFichier}` : ''}`,
    destinataire: r.destinataire, objet: r.objet, corps: r.corps,
    appel: r.appel || base.appel, politesse: r.politesse || base.politesse,
    contrat: /alternan|apprenti|work-study/i.test(r.objet) ? 'alternance' : /\bstag|intern(?:ship)?\b/i.test(r.objet) ? 'stage' : 'emploi',
    spontanee: /spontan|speculative/i.test(r.objet),
  };
}
