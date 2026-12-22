import { render } from 'preact';
import { App } from './app';
import { demanderStockagePersistant } from './core/persistance';
import { demarrerMiseAJour } from './core/miseAJour';
import { amorcerCouleur } from './core/couleurApp';
import { amorcerBibliotheque } from './data/amorcage';

amorcerCouleur(); // avant le premier rendu : pas d'éclair orange
demarrerMiseAJour();
void demanderStockagePersistant();
void amorcerBibliotheque(); // idempotent : bibliothèque + modèles dès le 1er lancement (03)

render(<App />, document.getElementById('app')!);
