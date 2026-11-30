// Lettre de motivation (étape 6)
export interface LettreMotivation {
  id: string;
  /** Nom affiché dans la liste, ex. « Lettre — KPMG » */
  nom: string;
  /** Reprend le nom, le téléphone, l'email et la police de ce CV */
  cvId: string;
  /** Entreprise et poste visés (pour le nom du fichier et le suivi) */
  entreprise: string;
  poste: string;
  /** Adresse de l'expéditrice ou de l'expéditeur (lettre seulement, jamais sur le CV) */
  adresse: string;
  /** « 75001 Paris » — vide : ville du CV */
  codePostalVille: string;
  /** Bloc destinataire, sur plusieurs lignes (entreprise, personne ou service, adresse, ville) */
  destinataire: string;
  /** « Paris, le 18 novembre 2026 » — vide : ville du CV + date du jour */
  lieuDate: string;
  objet: string;
  /** « Madame, Monsieur, » */
  appel: string;
  /** Paragraphes séparés par une ligne vide */
  corps: string;
  /** Formule de politesse */
  politesse: string;
  /** Contrat visé (absent : alternance si le CV indique un rythme, sinon emploi) */
  contrat?: ContratLettre;
  /** Candidature spontanée (sans annonce) */
  spontanee: boolean;
  /** Texte de l'offre visée, propre à cette lettre */
  offre: string;
  /** Compétences du CV à citer */
  competencesChoisies: string[];
  /** Missions du CV à citer (identifiants des puces) */
  missionsChoisies: string[];
  /** Écriture guidée : les 3 parties, réunies dans « corps » (absent : texte libre) */
  parties?: PartiesLettre;
  /** Entreprises des lettres dont celle-ci est une copie : leur nom ne doit pas y rester */
  anciennesEntreprises: string[];
  dateCreation: string;
  dateModification: string;
}

export type ContratLettre = 'emploi' | 'stage' | 'alternance';

/** Les 3 parties de l'écriture guidée */
export interface PartiesLettre {
  vous: string;
  moi: string;
  nous: string;
}
