// ============================================================================
//  Lecture du fichier d'une lettre (PDF, Word, LibreOffice, texte) : contrairement
//  à un CV, il faut garder les paragraphes, les lignes vides et les blocs de droite.
// ============================================================================
import { ligneVide } from './nettoyage';
import { LETTRES_ESPACEES, lirePagesPdf, PdfImageErreur, type Morceau, type PagePdf } from './lirePdf';

export interface LigneLettre {
  texte: string;
  /** Commence un nouveau paragraphe */
  nouveau: boolean;
  /** Précédée d'un espace vertical */
  vide: boolean;
  /** Dans la partie droite de la page (destinataire, date) */
  droite: boolean;
}

/** Espaces normales, sans tirets de coupure invisibles ni icônes */
const propre = (t: string) => t.replace(/[­​﻿-]/g, '').replace(/\s+/g, ' ').trim();
const FIN_PHRASE = /[.!?:;»”]$/;

// ---------------------------------------------------------------------------
//  Word, LibreOffice, texte
// ---------------------------------------------------------------------------
/** « Nom<tab><tab>Entreprise » : deux informations ; des tabulations au début : bloc de droite */
function morceauxDeLigne(brut: string): { texte: string; droite: boolean }[] {
  const decalee = /^(?:\t{2,}| {12,})/.test(brut);
  return brut.trim().split(/\t+| {6,}/).map(propre).filter(Boolean).map((texte, i) => ({ texte, droite: decalee || i > 0 }));
}

/** Suite de lignes : une ligne vide sépare deux blocs ; « nouveau » dit si une ligne ouvre un paragraphe */
function construire(brutes: { brut: string; nouveau: boolean; droite?: boolean }[]): LigneLettre[] {
  const out: LigneLettre[] = [];
  let vide = false;
  for (const b of brutes) {
    const parts = morceauxDeLigne(b.brut);
    if (!parts.length) { vide = true; continue; }
    parts.forEach((p, i) => out.push({ texte: p.texte, nouveau: b.nouveau || vide || i > 0 || !out.length, vide: vide && i === 0, droite: !!b.droite || p.droite }));
    vide = false;
  }
  return out;
}

/** Texte collé ou .txt : lignes coupées à largeur fixe (copie d'un PDF) ou un paragraphe par ligne */
export function lignesDepuisTexteLettre(texte: string): LigneLettre[] {
  const lignes = texte.replace(/\r\n?/g, '\n').split('\n');
  const max = Math.max(0, ...lignes.map(l => l.trim().length));
  return construire(lignes.map((brut, i) => {
    const prec = (lignes[i - 1] ?? '').trim();
    return { brut, nouveau: max > 130 || (FIN_PHRASE.test(prec) && prec.length < max * 0.75) };
  }));
}

/** Word, converti en HTML par mammoth : un élément = un paragraphe, <br> = retour à la ligne */
export function lignesDepuisHtml(html: string): LigneLettre[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const texte = (n: Node): string => Array.from(n.childNodes).map(x => {
    if (x.nodeType === 3) return x.nodeValue ?? '';
    const nom = x.nodeName.toLowerCase();
    return nom === 'br' ? '\n' : nom === 'ul' || nom === 'ol' || nom === 'p' ? '' : texte(x);
  }).join('');
  return construire(Array.from(doc.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li')).flatMap(el => {
    const cellule = el.closest('td, th');
    const droite = !!cellule && (cellule as HTMLTableCellElement).cellIndex > 0;
    const morceaux = texte(el).split('\n');
    if (el.nodeName === 'LI' && !morceaux.join('').trim()) return []; // son texte est dans un <p> à l'intérieur
    const puce = el.nodeName === 'LI' ? '– ' : '';
    return morceaux.map((brut, i) => ({ brut: (i ? '' : puce) + brut, droite, nouveau: i === 0 || FIN_PHRASE.test(morceaux[i - 1].trim()) }));
  }));
}

// ---------------------------------------------------------------------------
//  PDF : paragraphes retrouvés d'après les positions
// ---------------------------------------------------------------------------
interface LignePosee { texte: string; x: number; fin: number; y: number; taille: number; page: number; droite: boolean }

function lignesDePage({ morceaux, largeur }: PagePdf, page: number): LignePosee[] {
  const rangees: Morceau[][] = [];
  for (const m of morceaux.filter(x => x.texte.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const r = rangees[rangees.length - 1];
    if (r && Math.abs(r[0].y - m.y) < Math.max(2, m.taille * 0.45)) r.push(m); else rangees.push([m]);
  }
  return rangees.flatMap(r => {
    r.sort((a, b) => a.x - b.x);
    // Deux blocs côte à côte : grand vide au milieu, texte de droite dans la moitié droite
    // (les espaces élargies d'un texte justifié sont bien plus petites)
    const blocs: Morceau[][] = [[r[0]]];
    for (let i = 1; i < r.length; i++) {
      const ecart = r[i].x - (r[i - 1].x + r[i - 1].largeur);
      if (ecart > r[i].taille * 3 && r[i].x > largeur * 0.42) blocs.push([r[i]]); else blocs[blocs.length - 1].push(r[i]);
    }
    return blocs.map(b => {
      const espacees = b.some(m => m.texte.trim().length >= 5 && LETTRES_ESPACEES.test(m.texte.trim()));
      const texte = b.map((m, i) => {
        const t = espacees && LETTRES_ESPACEES.test(m.texte.trim()) ? m.texte.replace(/ /g, '') : m.texte;
        return (i && m.x - (b[i - 1].x + b[i - 1].largeur) > m.taille * 0.15 ? ' ' : '') + t;
      }).join('');
      const fin = b[b.length - 1];
      return { texte: propre(texte), x: b[0].x, fin: fin.x + fin.largeur, y: b[0].y, taille: Math.max(...b.map(m => m.taille)), page, droite: b[0].x > largeur * 0.42 };
    });
  }).filter(l => !ligneVide(l.texte));
}

export function lignesDepuisPdf(pages: PagePdf[]): LigneLettre[] {
  const lignes = pages.flatMap((p, i) => lignesDePage(p, i));
  // Interligne habituel : écart le plus courant entre deux lignes (médiane basse)
  const ecarts = lignes.slice(1).map((l, i) => (l.page === lignes[i].page ? lignes[i].y - l.y : 0)).filter(e => e > 1).sort((a, b) => a - b);
  const interligne = ecarts[Math.floor((ecarts.length - 1) * 0.4)] ?? 14;
  const bord = Math.max(0, ...lignes.map(l => l.fin));
  return lignes.map((l, i) => {
    // ligne précédente du même côté (les blocs de gauche et de droite peuvent être à la même hauteur)
    const prec = lignes.slice(0, i).reverse().find(p => p.droite === l.droite);
    if (!prec) return { texte: l.texte, droite: l.droite, nouveau: true, vide: false };
    const ecart = prec.page === l.page ? prec.y - l.y : 0;
    const premierMot = l.texte.split(' ')[0].length * ((l.fin - l.x) / l.texte.length);
    // le mot suivant tenait sur la ligne précédente : elle a été terminée volontairement
    const finVolontaire = FIN_PHRASE.test(prec.texte) && prec.fin + premierMot + l.taille < bord;
    const alinea = prec.page === l.page && !l.droite && l.x > prec.x + l.taille;
    return { texte: l.texte, droite: l.droite, nouveau: ecart > interligne * 1.3 || finVolontaire || alinea, vide: ecart > interligne * 1.6 };
  });
}

// ---------------------------------------------------------------------------
//  Fichier
// ---------------------------------------------------------------------------
export async function lireFichierLettre(f: File): Promise<LigneLettre[]> {
  const nom = f.name.toLowerCase();
  let lignes: LigneLettre[];
  if (nom.endsWith('.pdf')) {
    lignes = lignesDepuisPdf((await lirePagesPdf(f)).pages);
    if (lignes.reduce((n, l) => n + l.texte.length, 0) < 60) throw new PdfImageErreur();
  } else if (nom.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const { value } = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() }, {
      ignoreEmptyParagraphs: false, convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
    });
    lignes = lignesDepuisHtml(value);
  } else if (nom.endsWith('.odt')) {
    const [{ default: JSZip }, { lignesOdt }] = await Promise.all([import('jszip'), import('./lireOdt')]);
    const contenu = (await JSZip.loadAsync(await f.arrayBuffer())).file('content.xml');
    if (!contenu) throw new Error('Ce fichier .odt est illisible. Réenregistrez-le depuis LibreOffice ou exportez-le en .docx.');
    lignes = construire(lignesOdt(await contenu.async('string')).map(brut => ({ brut, nouveau: true })));
  } else if (nom.endsWith('.txt')) {
    lignes = lignesDepuisTexteLettre(await f.text());
  } else if (nom.endsWith('.doc') || nom.endsWith('.rtf')) {
    throw new Error('Ancien format : ouvrez le fichier et réenregistrez-le en .docx (Word) ou .odt (LibreOffice).');
  } else {
    throw new Error('Format non pris en charge : choisissez un PDF, un document Word (.docx), LibreOffice (.odt) ou un .txt.');
  }
  if (!lignes.length) throw new Error('Aucun texte trouvé dans ce fichier.');
  return lignes;
}
