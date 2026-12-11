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

1. Ognuno apre il link e **scrive il proprio nome**
2. Il **primo che entra** diventa **admin**
3. Quando tutti sono dentro, l'admin imposta nel suo pannello:
   - il **budget** massimo (lo vedono tutti in tempo reale)
   - le **coppie da non abbinare** (le vede solo lui)
4. L'admin clicca su "🎁 Avvia Assegnazione"
5. Ognuno apre il pacco e scopre il suo Secret Santa!

Regole dell'estrazione: nessuno pesca se stesso, nessuna coppia vietata, niente scambi reciproci (A→B e B→A) quando possibile.
Se il telefono si blocca o la pagina viene ricaricata, si rientra in automatico con lo stesso nome e lo stesso risultato.
L'admin può usare "↺ Ricomincia da capo" per rifare tutto (budget e coppie restano).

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
- Se l'admin resta offline per più di 30 secondi, il primo partecipante online diventa admin
- Le assegnazioni vengono calcolate in modo che nessuno riceva il proprio nome né una coppia vietata

## 🎯 Per hostare per 10 minuti

Usa un servizio di tunneling come:

```bash
# Con ngrok (richiede account gratuito)
ngrok http 3000

# Con localtunnel (gratuito, nessun account)
npx localtunnel --port 3000
```

Poi condividi l'URL generato con i tuoi colleghi!

