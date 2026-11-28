# wardrobe

Sito (PWA per iPhone) del guardaroba. I dati stanno nel repository privato `wardrobe-data`:
il sito li legge con un token di sola lettura che si incolla una volta sul telefono e non è mai nel codice.

## Primo avvio sull'iPhone

1. Crea il token su GitHub: Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate.
   - Repository access: **Only select repositories** → `wardrobe-data`
   - Permissions → Repository → **Contents: Read-only** (nient'altro)
2. Apri `https://lukkitos.github.io/wardrobe/` in Safari → Condividi → **Aggiungi alla schermata Home**.
3. Apri l'app **dalla schermata Home** e incolla lì il token (l'app installata ha un archivio separato da Safari).

Token scaduto o revocato: l'app lo chiede di nuovo. Tocco su WW = ricarica il catalogo.

## Sviluppo

```
npm install
npm run dev      # http://localhost:5173/wardrobe/
npm run build
```

Ogni push su `main` pubblica su GitHub Pages (`.github/workflows/deploy.yml`).
