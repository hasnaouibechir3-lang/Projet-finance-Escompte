# Escompte Finance Lab — Version finale

## Les fichiers
- `index.html` : page principale.
- `main.py` : moteur de calcul écrit en Python.
- `assets/style.css` : design et mise en page.
- `assets/app.js` : interactions et appel du moteur Python.
- `netlify.toml` : configuration de publication statique.

## IMPORTANT — Publication sur Netlify
1. Téléchargez l'archive ZIP.
2. Dans Windows, faites clic droit sur le ZIP puis **Extraire tout...**
3. Ouvrez le dossier extrait. Vous devez voir directement `index.html`, `main.py` et le dossier `assets`.
4. Glissez-déposez **ce dossier extrait complet** dans https://app.netlify.com/drop.
5. Ne déposez pas le ZIP, ni le seul fichier `index.html`.

Le fichier `index.html` charge `assets/style.css` pour le design, `assets/app.js` pour les interactions et `main.py` pour les calculs Python. Les quatre éléments doivent rester ensemble avec les mêmes noms et la même arborescence.

## Aperçu local (facultatif)
Un navigateur ne peut pas charger `main.py` avec `fetch()` depuis un fichier ouvert directement en `file://`. Pour un aperçu local, ouvrez un terminal dans ce dossier et exécutez :

```bash
python -m http.server 8000
```

Puis ouvrez http://localhost:8000. Pour le professeur, le lien Netlify fonctionne directement dans son navigateur.

## Architecture
Python est exécuté dans le navigateur au moyen de Pyodide. Aucun serveur Flask ou installation Python n'est nécessaire sur l'ordinateur du professeur. JavaScript assure uniquement la liaison entre les champs HTML et le moteur Python.

## Exemple de démonstration
Le bouton « Charger un exemple de démonstration » reproduit l'exemple du cours (CH02) : agios 67,210 DT et net 4 432,790 DT.
Il faut saisir 9,5 % comme taux d'escompte et 0,5 % dans « Commission d'endossement (liée au temps) » : ne pas ajouter l'endossement au taux d'escompte, sinon il est compté deux fois.
