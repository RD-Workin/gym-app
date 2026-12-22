/** Pilule qui glisse sous l'onglet actif de la barre du bas (position en %, aucune mesure). */
export function BarrePilule({ index, nombre }: { index: number; nombre: number }) {
  if (index < 0) return null;
  return <span class="anim-pilule" aria-hidden="true" style={{ '--i': String(index), '--n': String(nombre) }} />;
}
