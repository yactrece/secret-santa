# 🎄 Secret Santa WebSocket

Un'applicazione web per assegnare il Secret Santa in tempo reale usando WebSocket!

## 🚀 Come usare

### 1. Installa le dipendenze

```bash
npm install
```

### 2. Avvia il server

```bash
npm start
```

Il server sarà disponibile su `http://localhost:3000`

### 3. Condividi l'URL

Condividi l'URL con i tuoi colleghi. Puoi usare servizi come:
- **ngrok**: `ngrok http 3000` (per esporre il server localmente)
- **localtunnel**: `npx localtunnel --port 3000`
- O qualsiasi altro servizio di tunneling

### 4. Gioca!

1. **Il primo utente** che si connette diventa automaticamente **admin**
2. Gli altri utenti si collegano e inseriscono il loro nome
3. Quando tutti sono connessi, l'admin clicca su "🎁 Avvia Assegnazione"
4. Ogni partecipante riceve il nome del suo Secret Santa!

## ✨ Funzionalità

- ✅ Connessione in tempo reale con WebSocket
- ✅ Lista partecipanti aggiornata automaticamente
- ✅ Assegnazione casuale garantita (nessuno riceve se stesso)
- ✅ Interfaccia moderna e responsive
- ✅ Design natalizio 🎄

## 🔧 Tecnologie

- **Node.js** + **Express** (server)
- **Socket.IO** (WebSocket)
- **HTML/CSS/JavaScript** (frontend)

## 📝 Note

- Il server mantiene le connessioni attive finché non vengono chiuse
- Se l'admin si disconnette, il prossimo utente diventa admin automaticamente
- Le assegnazioni vengono calcolate in modo che nessuno riceva il proprio nome

## 🎯 Per hostare per 10 minuti

Usa un servizio di tunneling come:

```bash
# Con ngrok (richiede account gratuito)
ngrok http 3000

# Con localtunnel (gratuito, nessun account)
npx localtunnel --port 3000
```

Poi condividi l'URL generato con i tuoi colleghi!

