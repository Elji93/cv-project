// Contrat visé et candidature spontanée : adaptent l'objet et le brouillon
import type { ContratLettre } from '../../types';
import { CONTRATS } from '../../lib/lettre';
import { Champ } from '../commun/Champs';

export function ChoixSituation({ contrat, spontanee, onContrat, onSpontanee }: {
  contrat: ContratLettre; spontanee: boolean; onContrat: (c: ContratLettre) => void; onSpontanee: (s: boolean) => void;
}) {
  return (
    <div className="mb-3">
      <Champ libelle="Je cherche">
        <select className="input" value={contrat} onChange={e => onContrat(e.target.value as ContratLettre)}>
          {CONTRATS.map(c => <option key={c.id} value={c.id}>{c.libelle}</option>)}
        </select>
      </Champ>
      <label className="flex items-center gap-2 text-sm text-gray-700 -mt-1">
        <input type="checkbox" checked={spontanee} onChange={e => onSpontanee(e.target.checked)} />
        Candidature spontanée (sans annonce)
      </label>
    </div>
  );
}
